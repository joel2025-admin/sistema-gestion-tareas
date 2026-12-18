// Aplicación Express. Recibe el repositorio por parámetro para poder probarla sin base de datos.
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ErrorHttp } from './errores.js';
import { logger } from './logger.js';
import {
  validarCredenciales, validarEstado, validarFiltros, validarId, validarTarea,
} from './validacion.js';

const asincrono = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const COOKIE_SESION = 'sesion_tareas';
const DURACION_SESION_MS = 8 * 60 * 60 * 1000;
const HASH_INEXISTENTE = '$2b$12$Gjb1w3FtNWV32tkTfJIXquNM8w.7VyJjTcNCc1kLVFV2NhuHEFrv.';
const usuarioPublico = ({ id, nombre, correo, rol }) => ({ id, nombre, correo, rol });

export function crearApp({ repositorio, repositorioUsuarios, jwtSecret, cookieSecure = false }) {
  if (!repositorioUsuarios) throw new Error('Se requiere un repositorio de usuarios');
  if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 bytes');
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(cookieParser());

  app.use((req, res, next) => {
    const inicio = Date.now();
    res.on('finish', () => {
      logger.info('Solicitud atendida', {
        metodo: req.method,
        ruta: req.originalUrl,
        estado: res.statusCode,
        duracionMs: Date.now() - inicio,
      });
    });
    next();
  });

  const requerirSesion = asincrono(async (req, res, next) => {
    const token = req.cookies[COOKIE_SESION];
    if (!token) throw new ErrorHttp(401, 'Debes iniciar sesión');

    let contenido;
    try {
      contenido = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    } catch {
      res.clearCookie(COOKIE_SESION, {
        httpOnly: true, sameSite: 'strict', secure: cookieSecure, path: '/api',
      });
      throw new ErrorHttp(401, 'La sesión venció o no es válida');
    }
    if (typeof contenido === 'string' || !/^\d+$/.test(contenido.sub || '')) {
      throw new ErrorHttp(401, 'La sesión venció o no es válida');
    }

    const usuario = await repositorioUsuarios.obtenerPorId(Number(contenido.sub));
    if (!usuario) throw new ErrorHttp(401, 'La sesión ya no es válida');
    req.usuario = usuario;
    next();
  });

  app.use('/api/tareas', requerirSesion);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', asincrono(async (req, res) => {
    const base = {
      servidor: 'activo',
      tiempoActivoSegundos: Math.round(process.uptime()),
      fecha: new Date().toISOString(),
    };
    try {
      await repositorio.verificarConexion();
      res.json({ estado: 'ok', ...base, baseDeDatos: 'conectada' });
    } catch (error) {
      logger.error('Falló la conexión con la base de datos', { causa: error.message });
      res.status(503).json({ estado: 'degradado', ...base, baseDeDatos: 'desconectada' });
    }
  }));

  app.post('/api/login', asincrono(async (req, res) => {
    const { correo, contrasena } = validarCredenciales(req.body);
    const usuario = await repositorioUsuarios.buscarPorCorreo(correo);
    const coincide = await bcrypt.compare(contrasena, usuario?.contrasena_hash || HASH_INEXISTENTE);
    if (!usuario || !coincide) throw new ErrorHttp(401, 'Correo o contraseña incorrectos');

    const token = jwt.sign({ sub: String(usuario.id) }, jwtSecret, { expiresIn: '8h' });
    res.cookie(COOKIE_SESION, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: cookieSecure,
      maxAge: DURACION_SESION_MS,
      path: '/api',
    });
    res.json({ usuario: usuarioPublico(usuario) });
  }));

  app.post('/api/logout', (req, res) => {
    res.clearCookie(COOKIE_SESION, {
      httpOnly: true,
      sameSite: 'strict',
      secure: cookieSecure,
      path: '/api',
    });
    res.json({ mensaje: 'Sesión cerrada correctamente' });
  });

  const requiereAdministrador = (req, res, next) => {
    if (req.usuario.rol !== 'administrador') {
      return next(new ErrorHttp(403, 'No tienes permiso para realizar esta acción'));
    }
    return next();
  };

  app.get('/api/sesion', requerirSesion, (req, res) => {
    res.json({ usuario: usuarioPublico(req.usuario) });
  });

  app.get('/api/tareas', asincrono(async (req, res) => {
    const filtroPropietario = req.usuario.rol === 'empleado' ? { usuarioId: req.usuario.id } : undefined;
    const tareas = await repositorio.listar(validarFiltros(req.query), filtroPropietario);
    res.json({ total: tareas.length, tareas });
  }));

  app.post('/api/tareas', requiereAdministrador, asincrono(async (req, res) => {
    const tarea = await repositorio.crear(validarTarea(req.body));
    res.status(201).json({ mensaje: 'Tarea creada correctamente', tarea });
  }));

  app.put('/api/tareas/:id', requiereAdministrador, asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const tarea = await repositorio.actualizar(id, validarTarea(req.body));
    if (!tarea) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Tarea actualizada correctamente', tarea });
  }));

  app.patch('/api/tareas/:id/estado', asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const filtroPropietario = req.usuario.rol === 'empleado' ? { usuarioId: req.usuario.id } : undefined;
    const tarea = await repositorio.cambiarEstado(id, validarEstado(req.body), filtroPropietario);
    if (!tarea) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Estado actualizado correctamente', tarea });
  }));

  app.delete('/api/tareas/:id', requiereAdministrador, asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const eliminada = await repositorio.eliminar(id);
    if (!eliminada) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Tarea eliminada correctamente' });
  }));

  app.get('/api/usuarios', requerirSesion, requiereAdministrador, asincrono(async (req, res) => {
    const usuarios = await repositorioUsuarios.listarEmpleados();
    res.json({ usuarios: usuarios.map(usuarioPublico) });
  }));

  app.use((req, res, next) => next(new ErrorHttp(404, 'Ruta no encontrada')));

  // Manejo centralizado de errores
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ErrorHttp) {
      return res.status(error.estado).json({ error: error.message, detalles: error.detalles });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'El cuerpo de la solicitud no es un JSON válido' });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'El cuerpo de la solicitud es demasiado grande' });
    }
    logger.error('Error interno no controlado', { causa: error.message, pila: error.stack });
    return res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

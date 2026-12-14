// Aplicación Express. Recibe el repositorio por parámetro para poder probarla sin base de datos.
import express from 'express';
import { ErrorHttp } from './errores.js';
import { logger } from './logger.js';
import { validarEstado, validarFiltros, validarId, validarTarea } from './validacion.js';

const asincrono = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function crearApp({ repositorio }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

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

  app.get('/api/tareas', asincrono(async (req, res) => {
    const tareas = await repositorio.listar(validarFiltros(req.query));
    res.json({ total: tareas.length, tareas });
  }));

  app.post('/api/tareas', asincrono(async (req, res) => {
    const tarea = await repositorio.crear(validarTarea(req.body));
    res.status(201).json({ mensaje: 'Tarea creada correctamente', tarea });
  }));

  app.put('/api/tareas/:id', asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const tarea = await repositorio.actualizar(id, validarTarea(req.body));
    if (!tarea) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Tarea actualizada correctamente', tarea });
  }));

  app.patch('/api/tareas/:id/estado', asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const tarea = await repositorio.cambiarEstado(id, validarEstado(req.body));
    if (!tarea) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Estado actualizado correctamente', tarea });
  }));

  app.delete('/api/tareas/:id', asincrono(async (req, res) => {
    const id = validarId(req.params.id);
    const eliminada = await repositorio.eliminar(id);
    if (!eliminada) throw new ErrorHttp(404, `No existe una tarea con el identificador ${id}`);
    res.json({ mensaje: 'Tarea eliminada correctamente' });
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

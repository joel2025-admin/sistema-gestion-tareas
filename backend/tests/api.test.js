import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { crearRepositorioMemoria } from './repositorioMemoria.js';
import { crearRepositorioUsuariosMemoria } from './usuariosMemoria.js';

let app;
let cliente;
let repositorio;
const jwtSecret = 'secreto-de-pruebas-de-32-caracteres-minimo';

function crearAppPrueba(repo) {
  return crearApp({
    repositorio: repo,
    repositorioUsuarios: crearRepositorioUsuariosMemoria(),
    jwtSecret,
  });
}

async function iniciarSesion(agent, correo = 'admin@negocio.com', contrasena = 'Admin123!') {
  return agent.post('/api/login').send({ correo, contrasena });
}

beforeEach(async () => {
  repositorio = crearRepositorioMemoria();
  await repositorio.crear({ titulo: 'Pedir harina', descripcion: 'Proveedor local', usuario_id: 2, categoria: 'Compras y Proveedores', prioridad: 'Alta', estado: 'Pendiente', fecha_limite: null });
  await repositorio.crear({ titulo: 'Limpiar horno', descripcion: '', usuario_id: 3, categoria: 'Mantenimiento y Limpieza', prioridad: 'Baja', estado: 'En progreso', fecha_limite: '2030-01-15' });
  await repositorio.crear({ titulo: 'Cerrar caja', descripcion: '', usuario_id: 2, categoria: 'Ventas y Atención', prioridad: 'Media', estado: 'Completada', fecha_limite: null });
  app = crearAppPrueba(repositorio);
  cliente = request.agent(app);
  const login = await iniciarSesion(cliente);
  expect(login.status).toBe(200);
});

describe('autenticación y permisos', () => {
  it('inicia sesión y entrega solo datos públicos del usuario', async () => {
    const r = await iniciarSesion(request.agent(app));
    expect(r.status).toBe(200);
    expect(r.body.usuario).toMatchObject({ correo: 'admin@negocio.com', rol: 'administrador' });
    expect(r.body.usuario.contrasena_hash).toBeUndefined();
    expect(r.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rechaza credenciales incorrectas con un mensaje genérico', async () => {
    const r = await iniciarSesion(request.agent(app), 'admin@negocio.com', 'incorrecta');
    expect(r.status).toBe(401);
    expect(r.body.error).toBe('Correo o contraseña incorrectos');
  });

  it('protege todas las rutas de tareas cuando no hay sesión', async () => {
    const anonimo = request(app);
    const respuestas = await Promise.all([
      anonimo.get('/api/tareas'),
      anonimo.post('/api/tareas').send({ titulo: 'x' }),
      anonimo.put('/api/tareas/1').send({ titulo: 'x' }),
      anonimo.patch('/api/tareas/1/estado').send({ estado: 'Pendiente' }),
      anonimo.delete('/api/tareas/1'),
    ]);
    expect(respuestas.map((r) => r.status)).toEqual([401, 401, 401, 401, 401]);
    const jsonMalformado = await anonimo
      .post('/api/tareas')
      .set('Content-Type', 'application/json')
      .send('{roto');
    expect(jsonMalformado.status).toBe(401);
  });

  it('un empleado solo ve y cambia el estado de sus tareas', async () => {
    const empleado = request.agent(app);
    await iniciarSesion(empleado, 'ana@negocio.com', 'Ana123!');
    const lista = await empleado.get('/api/tareas');
    expect(lista.body.total).toBe(2);
    expect(lista.body.tareas.every((tarea) => tarea.usuario_id === 2)).toBe(true);
    expect((await empleado.post('/api/tareas').send({ titulo: 'No permitido' })).status).toBe(403);
    expect((await empleado.put('/api/tareas/1').send({ titulo: 'No permitido' })).status).toBe(403);
    expect((await empleado.delete('/api/tareas/1')).status).toBe(403);
    expect((await empleado.get('/api/usuarios')).status).toBe(403);
    expect((await empleado.patch('/api/tareas/1/estado').send({ estado: 'En progreso' })).status).toBe(200);
    expect((await empleado.patch('/api/tareas/2/estado').send({ estado: 'Completada' })).status).toBe(404);
  });

  it('solo el administrador obtiene los empleados asignables y puede cerrar sesión', async () => {
    const usuarios = await cliente.get('/api/usuarios');
    expect(usuarios.status).toBe(200);
    expect(usuarios.body.usuarios).toHaveLength(2);
    expect(JSON.stringify(usuarios.body)).not.toContain('contrasena_hash');
    expect((await cliente.post('/api/logout')).status).toBe(200);
    expect((await cliente.get('/api/tareas')).status).toBe(401);
  });
});

describe('GET /api/health', () => {
  it('informa que el servidor y la base de datos están bien', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'ok', servidor: 'activo', baseDeDatos: 'conectada' });
  });
  it('responde 503 si la base de datos no responde', async () => {
    const r = await request(crearAppPrueba(crearRepositorioMemoria({ fallaConexion: true }))).get('/api/health');
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ estado: 'degradado', baseDeDatos: 'desconectada' });
  });
});

describe('GET /api/tareas', () => {
  it('lista todas las tareas', async () => {
    const r = await cliente.get('/api/tareas');
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(3);
  });
  it('filtra por estado, prioridad y texto', async () => {
    expect((await cliente.get('/api/tareas?estado=En progreso')).body.total).toBe(1);
    expect((await cliente.get('/api/tareas?prioridad=Alta')).body.tareas[0].titulo).toBe('Pedir harina');
    expect((await cliente.get('/api/tareas?q=ana')).body.total).toBe(2);
    expect((await cliente.get('/api/tareas?q=mantenimiento')).body.total).toBe(1);
    expect((await cliente.get('/api/tareas?q=ana&estado=Completada')).body.total).toBe(1);
    expect((await cliente.get('/api/tareas?categoria=Mantenimiento%20y%20Limpieza')).body.total).toBe(1);
  });
  it('rechaza filtros inválidos', async () => {
    const r = await cliente.get('/api/tareas?estado=Inexistente');
    expect(r.status).toBe(400);
    expect(r.body.detalles).toHaveLength(1);
  });
});

describe('POST /api/tareas', () => {
  it('crea una tarea con valores por defecto', async () => {
    const r = await cliente.post('/api/tareas').send({ titulo: 'Nueva tarea' });
    expect(r.status).toBe(201);
    expect(r.body.mensaje).toBe('Tarea creada correctamente');
    expect(r.body.tarea).toMatchObject({ titulo: 'Nueva tarea', categoria: 'Producción', prioridad: 'Media', estado: 'Pendiente' });
  });
  it('guarda y filtra una categoría elegida', async () => {
    const creada = await cliente.post('/api/tareas').send({
      titulo: 'Preparar campaña', categoria: 'Marketing y Promoción',
    });
    expect(creada.status).toBe(201);
    expect(creada.body.tarea.categoria).toBe('Marketing y Promoción');
    expect((await cliente.get('/api/tareas?categoria=Marketing%20y%20Promoci%C3%B3n')).body.total).toBe(1);
  });
  it('devuelve 400 con el detalle de los errores', async () => {
    const r = await cliente.post('/api/tareas').send({ prioridad: 'Urgente', fecha_limite: '31/12/2030' });
    expect(r.status).toBe(400);
    expect(r.body.detalles.length).toBeGreaterThanOrEqual(3);
  });
  it('devuelve 400 si el JSON está mal formado', async () => {
    const r = await cliente.post('/api/tareas').set('Content-Type', 'application/json').send('{roto');
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('JSON');
  });
});

describe('PUT, PATCH y DELETE', () => {
  it('actualiza una tarea completa', async () => {
    const r = await cliente.put('/api/tareas/1').send({
      titulo: 'Pedir harina y azúcar', categoria: 'Mantenimiento y Limpieza', prioridad: 'Media', estado: 'En progreso',
    });
    expect(r.status).toBe(200);
    expect(r.body.tarea).toMatchObject({
      titulo: 'Pedir harina y azúcar', categoria: 'Mantenimiento y Limpieza', estado: 'En progreso',
    });
  });
  it('valida y responde 404 en PUT', async () => {
    expect((await cliente.put('/api/tareas/1').send({})).status).toBe(400);
    expect((await cliente.put('/api/tareas/99').send({ titulo: 'x' })).status).toBe(404);
  });
  it('cambia solo el estado', async () => {
    const r = await cliente.patch('/api/tareas/1/estado').send({ estado: 'Completada' });
    expect(r.status).toBe(200);
    expect(r.body.tarea.estado).toBe('Completada');
    expect(r.body.tarea.titulo).toBe('Pedir harina');
  });
  it('valida y responde 404 en PATCH', async () => {
    expect((await cliente.patch('/api/tareas/1/estado').send({ estado: 'Hecho' })).status).toBe(400);
    expect((await cliente.patch('/api/tareas/99/estado').send({ estado: 'Pendiente' })).status).toBe(404);
  });
  it('elimina una tarea y luego responde 404', async () => {
    expect((await cliente.delete('/api/tareas/2')).status).toBe(200);
    expect((await cliente.delete('/api/tareas/2')).status).toBe(404);
    expect((await cliente.get('/api/tareas')).body.total).toBe(2);
  });
  it('rechaza identificadores inválidos', async () => {
    expect((await cliente.delete('/api/tareas/abc')).status).toBe(400);
  });
});

describe('errores generales', () => {
  it('responde 404 en rutas inexistentes', async () => {
    const r = await request(app).get('/api/nada');
    expect(r.status).toBe(404);
    expect(r.body.error).toBe('Ruta no encontrada');
  });
  it('responde 500 sin filtrar detalles internos', async () => {
    const repositorio = crearRepositorioMemoria();
    repositorio.listar = async () => { throw new Error('secreto interno'); };
    const agent = request.agent(crearAppPrueba(repositorio));
    await iniciarSesion(agent);
    const r = await agent.get('/api/tareas');
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });
});

import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { crearRepositorioMemoria } from './repositorioMemoria.js';

let app;
beforeEach(async () => {
  const repositorio = crearRepositorioMemoria();
  await repositorio.crear({ titulo: 'Pedir harina', descripcion: 'Proveedor local', responsable: 'Ana', categoria: 'Compras y Proveedores', prioridad: 'Alta', estado: 'Pendiente', fecha_limite: null });
  await repositorio.crear({ titulo: 'Limpiar horno', descripcion: '', responsable: 'Luis', categoria: 'Mantenimiento', prioridad: 'Baja', estado: 'En progreso', fecha_limite: '2030-01-15' });
  await repositorio.crear({ titulo: 'Cerrar caja', descripcion: '', responsable: 'Ana', categoria: 'Administración', prioridad: 'Media', estado: 'Completada', fecha_limite: null });
  app = crearApp({ repositorio });
});

describe('GET /api/health', () => {
  it('informa que el servidor y la base de datos están bien', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ estado: 'ok', servidor: 'activo', baseDeDatos: 'conectada' });
  });
  it('responde 503 si la base de datos no responde', async () => {
    const r = await request(crearApp({ repositorio: crearRepositorioMemoria({ fallaConexion: true }) })).get('/api/health');
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ estado: 'degradado', baseDeDatos: 'desconectada' });
  });
});

describe('GET /api/tareas', () => {
  it('lista todas las tareas', async () => {
    const r = await request(app).get('/api/tareas');
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(3);
  });
  it('filtra por estado, prioridad y texto', async () => {
    expect((await request(app).get('/api/tareas?estado=En progreso')).body.total).toBe(1);
    expect((await request(app).get('/api/tareas?prioridad=Alta')).body.tareas[0].titulo).toBe('Pedir harina');
    expect((await request(app).get('/api/tareas?q=ana')).body.total).toBe(2);
    expect((await request(app).get('/api/tareas?q=mantenimiento')).body.total).toBe(1);
    expect((await request(app).get('/api/tareas?q=ana&estado=Completada')).body.total).toBe(1);
    expect((await request(app).get('/api/tareas?categoria=Mantenimiento')).body.total).toBe(1);
  });
  it('rechaza filtros inválidos', async () => {
    const r = await request(app).get('/api/tareas?estado=Inexistente');
    expect(r.status).toBe(400);
    expect(r.body.detalles).toHaveLength(1);
  });
});

describe('POST /api/tareas', () => {
  it('crea una tarea con valores por defecto', async () => {
    const r = await request(app).post('/api/tareas').send({ titulo: 'Nueva tarea' });
    expect(r.status).toBe(201);
    expect(r.body.mensaje).toBe('Tarea creada correctamente');
    expect(r.body.tarea).toMatchObject({ titulo: 'Nueva tarea', categoria: 'Operaciones', prioridad: 'Media', estado: 'Pendiente' });
  });
  it('guarda y filtra una categoría elegida', async () => {
    const creada = await request(app).post('/api/tareas').send({
      titulo: 'Preparar campaña', categoria: 'Ventas y Promoción',
    });
    expect(creada.status).toBe(201);
    expect(creada.body.tarea.categoria).toBe('Ventas y Promoción');
    expect((await request(app).get('/api/tareas?categoria=Ventas%20y%20Promoci%C3%B3n')).body.total).toBe(1);
  });
  it('devuelve 400 con el detalle de los errores', async () => {
    const r = await request(app).post('/api/tareas').send({ prioridad: 'Urgente', fecha_limite: '31/12/2030' });
    expect(r.status).toBe(400);
    expect(r.body.detalles.length).toBeGreaterThanOrEqual(3);
  });
  it('devuelve 400 si el JSON está mal formado', async () => {
    const r = await request(app).post('/api/tareas').set('Content-Type', 'application/json').send('{roto');
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('JSON');
  });
});

describe('PUT, PATCH y DELETE', () => {
  it('actualiza una tarea completa', async () => {
    const r = await request(app).put('/api/tareas/1').send({
      titulo: 'Pedir harina y azúcar', categoria: 'Mantenimiento', prioridad: 'Media', estado: 'En progreso',
    });
    expect(r.status).toBe(200);
    expect(r.body.tarea).toMatchObject({
      titulo: 'Pedir harina y azúcar', categoria: 'Mantenimiento', estado: 'En progreso',
    });
  });
  it('valida y responde 404 en PUT', async () => {
    expect((await request(app).put('/api/tareas/1').send({})).status).toBe(400);
    expect((await request(app).put('/api/tareas/99').send({ titulo: 'x' })).status).toBe(404);
  });
  it('cambia solo el estado', async () => {
    const r = await request(app).patch('/api/tareas/1/estado').send({ estado: 'Completada' });
    expect(r.status).toBe(200);
    expect(r.body.tarea.estado).toBe('Completada');
    expect(r.body.tarea.titulo).toBe('Pedir harina');
  });
  it('valida y responde 404 en PATCH', async () => {
    expect((await request(app).patch('/api/tareas/1/estado').send({ estado: 'Hecho' })).status).toBe(400);
    expect((await request(app).patch('/api/tareas/99/estado').send({ estado: 'Pendiente' })).status).toBe(404);
  });
  it('elimina una tarea y luego responde 404', async () => {
    expect((await request(app).delete('/api/tareas/2')).status).toBe(200);
    expect((await request(app).delete('/api/tareas/2')).status).toBe(404);
    expect((await request(app).get('/api/tareas')).body.total).toBe(2);
  });
  it('rechaza identificadores inválidos', async () => {
    expect((await request(app).delete('/api/tareas/abc')).status).toBe(400);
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
    const r = await request(crearApp({ repositorio })).get('/api/tareas');
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });
});

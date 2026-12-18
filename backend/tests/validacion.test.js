import { describe, expect, it } from 'vitest';
import {
  validarCredenciales, validarEstado, validarFiltros, validarId, validarTarea,
} from '../src/validacion.js';

describe('validarCredenciales', () => {
  it('normaliza el correo y valida los campos de acceso', () => {
    expect(validarCredenciales({ correo: ' Admin@Negocio.com ', contrasena: 'secreto' }))
      .toEqual({ correo: 'admin@negocio.com', contrasena: 'secreto' });
    expect(() => validarCredenciales({ correo: 'no-es-correo', contrasena: 'x' })).toThrow();
    expect(() => validarCredenciales({ correo: 'a@b.com', contrasena: 'x'.repeat(73) })).toThrow();
  });
});

describe('validarTarea', () => {
  it('aplica valores por defecto y recorta espacios', () => {
    expect(validarTarea({ titulo: '  Hola  ' })).toEqual({
      titulo: 'Hola', descripcion: '', usuario_id: null, categoria: 'Producción',
      prioridad: 'Media', estado: 'Pendiente', fecha_limite: null,
    });
  });
  it('rechaza título vacío, fechas imposibles y valores fuera de catálogo', () => {
    expect(() => validarTarea({ titulo: ' ' })).toThrow('Los datos enviados no son válidos');
    expect(() => validarTarea({ titulo: 'a', fecha_limite: '2025-02-30' })).toThrow();
    expect(() => validarTarea({ titulo: 'a', prioridad: 'Urgente' })).toThrow();
    expect(() => validarTarea({ titulo: 'a', categoria: 'Sin categoría' })).toThrow();
    expect(() => validarTarea({ titulo: 'a', usuario_id: -1 })).toThrow();
    expect(validarTarea({ titulo: 'a', usuario_id: '2' }).usuario_id).toBe(2);
    expect(() => validarTarea([])).toThrow();
  });
});

describe('otras validaciones', () => {
  it('valida identificadores', () => {
    expect(validarId('7')).toBe(7);
    for (const malo of ['0', '-1', 'abc', '1.5', '99999999999']) expect(() => validarId(malo)).toThrow();
  });
  it('valida estado y filtros', () => {
    expect(validarEstado({ estado: 'Completada' })).toBe('Completada');
    expect(() => validarEstado({ estado: 'x' })).toThrow();
    expect(validarFiltros({ q: '  luz ' })).toEqual({
      estado: undefined, prioridad: undefined, categoria: undefined, q: 'luz',
    });
    expect(validarFiltros({ categoria: 'Mantenimiento y Limpieza' }).categoria).toBe('Mantenimiento y Limpieza');
    expect(() => validarFiltros({ estado: 'x' })).toThrow();
    expect(() => validarFiltros({ categoria: 'x' })).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { validarEstado, validarFiltros, validarId, validarTarea } from '../src/validacion.js';

describe('validarTarea', () => {
  it('aplica valores por defecto y recorta espacios', () => {
    expect(validarTarea({ titulo: '  Hola  ' })).toEqual({
      titulo: 'Hola', descripcion: '', responsable: '', categoria: 'Operaciones',
      prioridad: 'Media', estado: 'Pendiente', fecha_limite: null,
    });
  });
  it('rechaza título vacío, fechas imposibles y valores fuera de catálogo', () => {
    expect(() => validarTarea({ titulo: ' ' })).toThrow('Los datos enviados no son válidos');
    expect(() => validarTarea({ titulo: 'a', fecha_limite: '2025-02-30' })).toThrow();
    expect(() => validarTarea({ titulo: 'a', prioridad: 'Urgente' })).toThrow();
    expect(() => validarTarea({ titulo: 'a', categoria: 'Sin categoría' })).toThrow();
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
    expect(validarFiltros({ categoria: 'Mantenimiento' }).categoria).toBe('Mantenimiento');
    expect(() => validarFiltros({ estado: 'x' })).toThrow();
    expect(() => validarFiltros({ categoria: 'x' })).toThrow();
  });
});

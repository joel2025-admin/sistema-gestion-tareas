// Validación y normalización de los datos de entrada.
import { ErrorHttp } from './errores.js';

export const PRIORIDADES = ['Baja', 'Media', 'Alta'];
export const ESTADOS = ['Pendiente', 'En progreso', 'Completada'];
export const CATEGORIAS = [
  'Producción',
  'Compras y Proveedores',
  'Ventas y Atención',
  'Marketing y Promoción',
  'Mantenimiento y Limpieza',
];

const esTexto = (v) => typeof v === 'string';

export function validarCredenciales(cuerpo) {
  if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    throw new ErrorHttp(400, 'Indica un correo y una contraseña válidos');
  }
  const correo = typeof cuerpo.correo === 'string' ? cuerpo.correo.trim().toLowerCase() : '';
  const contrasena = cuerpo.contrasena;
  if (correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
      || typeof contrasena !== 'string' || Buffer.byteLength(contrasena, 'utf8') > 72) {
    throw new ErrorHttp(400, 'Indica un correo y una contraseña válidos');
  }
  return { correo, contrasena };
}

function esFechaValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

// Valida el cuerpo de POST/PUT. Devuelve los datos normalizados o lanza ErrorHttp 400.
export function validarTarea(cuerpo) {
  if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    throw new ErrorHttp(400, 'El cuerpo de la solicitud debe ser un objeto JSON');
  }
  const errores = [];
  const limpiar = (v) => (esTexto(v) ? v.trim() : v);

  const titulo = limpiar(cuerpo.titulo);
  if (!esTexto(titulo) || titulo === '') errores.push('El título es obligatorio');
  else if (titulo.length > 150) errores.push('El título no puede superar los 150 caracteres');

  const descripcion = cuerpo.descripcion == null ? '' : limpiar(cuerpo.descripcion);
  if (!esTexto(descripcion)) errores.push('La descripción debe ser texto');
  else if (descripcion.length > 1000) errores.push('La descripción no puede superar los 1000 caracteres');

  let usuarioId = cuerpo.usuario_id ?? null;
  if (usuarioId === '') usuarioId = null;
  if (usuarioId !== null) {
    usuarioId = Number(usuarioId);
    if (!Number.isSafeInteger(usuarioId) || usuarioId < 1 || usuarioId > 2147483647) {
      errores.push('El responsable seleccionado no es válido');
    }
  }

  const categoria = cuerpo.categoria ?? 'Producción';
  if (!CATEGORIAS.includes(categoria)) {
    errores.push(`La categoría debe ser una de: ${CATEGORIAS.join(', ')}`);
  }

  const prioridad = cuerpo.prioridad ?? 'Media';
  if (!PRIORIDADES.includes(prioridad)) {
    errores.push(`La prioridad debe ser una de: ${PRIORIDADES.join(', ')}`);
  }

  const estado = cuerpo.estado ?? 'Pendiente';
  if (!ESTADOS.includes(estado)) errores.push(`El estado debe ser uno de: ${ESTADOS.join(', ')}`);

  let fechaLimite = cuerpo.fecha_limite ?? null;
  if (fechaLimite === '') fechaLimite = null;
  if (fechaLimite !== null && !(esTexto(fechaLimite) && esFechaValida(fechaLimite))) {
    errores.push('La fecha límite debe tener el formato AAAA-MM-DD y ser una fecha real');
  }

  if (errores.length > 0) throw new ErrorHttp(400, 'Los datos enviados no son válidos', errores);
  return { titulo, descripcion, usuario_id: usuarioId, categoria, prioridad, estado, fecha_limite: fechaLimite };
}

export function validarEstado(cuerpo) {
  const estado = cuerpo?.estado;
  if (!ESTADOS.includes(estado)) {
    throw new ErrorHttp(400, 'Los datos enviados no son válidos', [
      `El estado debe ser uno de: ${ESTADOS.join(', ')}`,
    ]);
  }
  return estado;
}

export function validarFiltros(consulta) {
  const { estado, prioridad, categoria, q } = consulta;
  const errores = [];
  if (estado !== undefined && estado !== '' && !ESTADOS.includes(estado)) {
    errores.push(`El filtro de estado debe ser uno de: ${ESTADOS.join(', ')}`);
  }
  if (prioridad !== undefined && prioridad !== '' && !PRIORIDADES.includes(prioridad)) {
    errores.push(`El filtro de prioridad debe ser uno de: ${PRIORIDADES.join(', ')}`);
  }
  if (categoria !== undefined && categoria !== '' && !CATEGORIAS.includes(categoria)) {
    errores.push(`El filtro de categoría debe ser una de: ${CATEGORIAS.join(', ')}`);
  }
  if (q !== undefined && !esTexto(q)) errores.push('El texto de búsqueda no es válido');
  if (errores.length > 0) throw new ErrorHttp(400, 'Los filtros indicados no son válidos', errores);
  return {
    estado: estado || undefined,
    prioridad: prioridad || undefined,
    categoria: categoria || undefined,
    q: q && q.trim() !== '' ? q.trim().slice(0, 100) : undefined,
  };
}

export function validarId(valor) {
  const id = Number(valor);
  if (!/^\d+$/.test(valor) || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    throw new ErrorHttp(400, 'El identificador debe ser un número entero positivo');
  }
  return id;
}

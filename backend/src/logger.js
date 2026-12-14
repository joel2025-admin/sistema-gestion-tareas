// Registro (log) sencillo en español, con formato JSON por línea.
// En pruebas (NODE_ENV=test) se silencia para no ensuciar la salida.
function escribir(nivel, mensaje, datos = {}) {
  if (process.env.NODE_ENV === 'test') return;
  const linea = JSON.stringify({ fecha: new Date().toISOString(), nivel, mensaje, ...datos });
  (nivel === 'error' ? console.error : console.log)(linea);
}

export const logger = {
  info: (mensaje, datos) => escribir('info', mensaje, datos),
  aviso: (mensaje, datos) => escribir('aviso', mensaje, datos),
  error: (mensaje, datos) => escribir('error', mensaje, datos),
};

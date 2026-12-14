// Creación del pool de conexiones a PostgreSQL a partir de variables de entorno.
import pg from 'pg';

const REQUERIDAS = ['POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD'];

export function crearPool(entorno = process.env) {
  const faltantes = REQUERIDAS.filter((nombre) => !entorno[nombre]);
  if (faltantes.length > 0) {
    throw new Error(`Faltan variables de entorno obligatorias: ${faltantes.join(', ')}`);
  }
  return new pg.Pool({
    host: entorno.DB_HOST || 'localhost',
    port: Number(entorno.DB_PORT || 5432),
    database: entorno.POSTGRES_DB,
    user: entorno.POSTGRES_USER,
    password: entorno.POSTGRES_PASSWORD,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
}

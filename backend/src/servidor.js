// Punto de entrada: conecta con PostgreSQL, levanta el servidor y gestiona el apagado ordenado.
import { crearApp } from './app.js';
import { crearPool } from './db.js';
import { logger } from './logger.js';
import { crearRepositorioPostgres } from './repositorio.js';
import { crearRepositorioUsuariosPostgres } from './usuarios.js';

const puerto = Number(process.env.PORT || 3000);
const pool = crearPool();
pool.on('error', (error) => logger.error('Error en una conexión inactiva de la base de datos', { causa: error.message }));

const repositorio = crearRepositorioPostgres(pool);
const repositorioUsuarios = crearRepositorioUsuariosPostgres(pool);
const app = crearApp({
  repositorio,
  repositorioUsuarios,
  jwtSecret: process.env.JWT_SECRET,
  cookieSecure: process.env.COOKIE_SECURE === 'true',
});
let servidor;

try {
  await repositorio.prepararEsquema();
  servidor = app.listen(puerto, () => logger.info(`Servidor escuchando en el puerto ${puerto}`));
} catch (error) {
  logger.error('No se pudo preparar el esquema de la base de datos', { causa: error.message });
  await pool.end();
  process.exitCode = 1;
}

function apagar(senal) {
  logger.info(`Señal ${senal} recibida: cerrando el servidor de forma ordenada`);
  const temporizador = setTimeout(() => process.exit(1), 10000);
  temporizador.unref();
  servidor.close(async () => {
    await pool.end();
    logger.info('Servidor detenido correctamente');
    process.exit(0);
  });
}
process.on('SIGTERM', () => apagar('SIGTERM'));
process.on('SIGINT', () => apagar('SIGINT'));

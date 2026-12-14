// Punto de entrada: conecta con PostgreSQL, levanta el servidor y gestiona el apagado ordenado.
import { crearApp } from './app.js';
import { crearPool } from './db.js';
import { logger } from './logger.js';
import { crearRepositorioPostgres } from './repositorio.js';

const puerto = Number(process.env.PORT || 3000);
const pool = crearPool();
pool.on('error', (error) => logger.error('Error en una conexión inactiva de la base de datos', { causa: error.message }));

const app = crearApp({ repositorio: crearRepositorioPostgres(pool) });
const servidor = app.listen(puerto, () => logger.info(`Servidor escuchando en el puerto ${puerto}`));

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

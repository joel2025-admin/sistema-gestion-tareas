// Validación de sintaxis de todos los archivos .js del backend (usa `node --check`).
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpetas = ['src', 'tests', 'scripts'];

function listarJs(carpeta) {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return listarJs(ruta);
    return ruta.endsWith('.js') ? [ruta] : [];
  });
}

let errores = 0;
const archivos = carpetas.flatMap((c) => listarJs(join(raiz, c)));
for (const archivo of archivos) {
  const r = spawnSync(process.execPath, ['--check', archivo], { encoding: 'utf8' });
  if (r.status !== 0) {
    errores++;
    console.error(`✖ Error de sintaxis en ${archivo}\n${r.stderr}`);
  }
}
if (errores > 0) {
  console.error(`Se encontraron errores de sintaxis en ${errores} archivo(s).`);
  process.exit(1);
}
console.log(`✔ Sintaxis correcta en ${archivos.length} archivos.`);

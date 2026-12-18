// Acceso a datos de tareas sobre PostgreSQL (consultas siempre parametrizadas).
import { ErrorHttp } from './errores.js';

const COLUMNAS = `id, titulo, descripcion, responsable, usuario_id, categoria, prioridad, estado,
  to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite, creado_en`;

const escaparLike = (texto) => texto.replace(/[\\%_]/g, '\\$&');

async function obtenerResponsable(pool, usuarioId) {
  if (usuarioId === null || usuarioId === undefined) return { id: null, nombre: '' };
  const { rows } = await pool.query(
    `SELECT id, nombre FROM usuarios
     WHERE id = $1 AND rol = 'empleado' AND correo IS NOT NULL AND contrasena_hash IS NOT NULL`,
    [usuarioId],
  );
  if (!rows[0]) throw new ErrorHttp(400, 'El responsable seleccionado no está disponible');
  return rows[0];
}

export function crearRepositorioPostgres(pool) {
  return {
    async prepararEsquema() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS usuarios (
          id SERIAL PRIMARY KEY,
          nombre VARCHAR(100) NOT NULL UNIQUE,
          correo VARCHAR(254),
          contrasena_hash TEXT,
          rol VARCHAR(20) NOT NULL DEFAULT 'empleado'
        );
        CREATE TABLE IF NOT EXISTS categorias (nombre VARCHAR(40) PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS estados (nombre VARCHAR(20) PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS prioridades (nombre VARCHAR(10) PRIMARY KEY);
        INSERT INTO categorias (nombre) VALUES
          ('Producción'), ('Compras y Proveedores'), ('Ventas y Atención'), ('Marketing y Promoción'), ('Mantenimiento y Limpieza')
          ON CONFLICT (nombre) DO NOTHING;
        INSERT INTO estados (nombre) VALUES ('Pendiente'), ('En progreso'), ('Completada')
          ON CONFLICT (nombre) DO NOTHING;
        INSERT INTO prioridades (nombre) VALUES ('Baja'), ('Media'), ('Alta')
          ON CONFLICT (nombre) DO NOTHING;

        ALTER TABLE tareas ADD COLUMN IF NOT EXISTS categoria VARCHAR(40) NOT NULL DEFAULT 'Producción';
        ALTER TABLE tareas ADD COLUMN IF NOT EXISTS usuario_id INTEGER;
        ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo VARCHAR(254);
        ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS contrasena_hash TEXT;
        ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS rol VARCHAR(20) NOT NULL DEFAULT 'empleado';
        INSERT INTO usuarios (nombre)
        SELECT DISTINCT responsable FROM tareas
        WHERE btrim(responsable) <> ''
        ON CONFLICT (nombre) DO NOTHING;
        UPDATE tareas AS t
        SET usuario_id = u.id
        FROM usuarios AS u
        WHERE t.usuario_id IS NULL AND t.responsable = u.nombre;
        ALTER TABLE tareas DROP CONSTRAINT IF EXISTS chk_tareas_categoria;
        UPDATE tareas SET categoria = CASE categoria
          WHEN 'Operaciones' THEN 'Producción'
          WHEN 'Ventas y Promoción' THEN 'Marketing y Promoción'
          WHEN 'Mantenimiento' THEN 'Mantenimiento y Limpieza'
          WHEN 'Administración' THEN 'Ventas y Atención'
          ELSE categoria
        END;
        ALTER TABLE tareas ALTER COLUMN categoria SET DEFAULT 'Producción';
        DELETE FROM categorias
        WHERE nombre NOT IN ('Producción', 'Compras y Proveedores', 'Ventas y Atención', 'Marketing y Promoción', 'Mantenimiento y Limpieza');
        INSERT INTO usuarios (nombre, correo, contrasena_hash, rol) VALUES
          ('Administración', 'admin@negocio.com', '$2b$12$ij2u842Sg4TNbNqDQg9aAupDSdi/U1tb2y4rgZp9ywjvXpwwzk2vy', 'administrador'),
          ('Rosa Quispe', 'rosa@negocio.com', '$2b$12$hPBAuYYr5R8uk9fpeEvg8.fqX3rm1FSQ3D7m.ZslzExyVGPcu72Pi', 'empleado'),
          ('Mario Huamán', 'mario@negocio.com', '$2b$12$DLy4pLJbTccEbEYCiz0mRezHFMXSRxhL2U9p28WeVYYkE7/TefV.C', 'empleado')
        ON CONFLICT (nombre) DO UPDATE
        SET correo = COALESCE(usuarios.correo, EXCLUDED.correo),
            contrasena_hash = COALESCE(usuarios.contrasena_hash, EXCLUDED.contrasena_hash);

        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_usuarios_correo' AND conrelid = 'usuarios'::regclass) THEN
            ALTER TABLE usuarios ADD CONSTRAINT uq_usuarios_correo UNIQUE (correo);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_usuarios_rol' AND conrelid = 'usuarios'::regclass) THEN
            ALTER TABLE usuarios ADD CONSTRAINT chk_usuarios_rol CHECK (rol IN ('administrador', 'empleado'));
          END IF;
          ALTER TABLE tareas ADD CONSTRAINT chk_tareas_categoria
            CHECK (categoria IN ('Producción', 'Compras y Proveedores', 'Ventas y Atención', 'Marketing y Promoción', 'Mantenimiento y Limpieza'));
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_tareas_categoria' AND conrelid = 'tareas'::regclass) THEN
            ALTER TABLE tareas ADD CONSTRAINT fk_tareas_categoria FOREIGN KEY (categoria) REFERENCES categorias(nombre);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_tareas_prioridad' AND conrelid = 'tareas'::regclass) THEN
            ALTER TABLE tareas ADD CONSTRAINT fk_tareas_prioridad FOREIGN KEY (prioridad) REFERENCES prioridades(nombre);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_tareas_estado' AND conrelid = 'tareas'::regclass) THEN
            ALTER TABLE tareas ADD CONSTRAINT fk_tareas_estado FOREIGN KEY (estado) REFERENCES estados(nombre);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_tareas_usuario' AND conrelid = 'tareas'::regclass) THEN
            ALTER TABLE tareas ADD CONSTRAINT fk_tareas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id);
          END IF;
        END $$;
        CREATE INDEX IF NOT EXISTS idx_tareas_categoria ON tareas (categoria);
      `);
    },

    async verificarConexion() {
      await pool.query('SELECT 1');
    },

    async listar({ estado, prioridad, categoria, q } = {}, { usuarioId } = {}) {
      const condiciones = [];
      const params = [];
      if (estado) {
        params.push(estado);
        condiciones.push(`estado = $${params.length}`);
      }
      if (prioridad) {
        params.push(prioridad);
        condiciones.push(`prioridad = $${params.length}`);
      }
      if (categoria) {
        params.push(categoria);
        condiciones.push(`categoria = $${params.length}`);
      }
      if (usuarioId) {
        params.push(usuarioId);
        condiciones.push(`usuario_id = $${params.length}`);
      }
      if (q) {
        params.push(`%${escaparLike(q)}%`);
        const n = params.length;
        condiciones.push(`(titulo ILIKE $${n} OR descripcion ILIKE $${n} OR responsable ILIKE $${n} OR categoria ILIKE $${n})`);
      }
      const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT ${COLUMNAS} FROM tareas ${donde}
         ORDER BY (estado = 'Completada'), fecha_limite NULLS LAST, id DESC`,
        params,
      );
      return rows;
    },

    async obtener(id, { usuarioId } = {}) {
      const { rows } = await pool.query(
        `SELECT ${COLUMNAS} FROM tareas WHERE id = $1 AND ($2::INTEGER IS NULL OR usuario_id = $2)`,
        [id, usuarioId ?? null],
      );
      return rows[0] ?? null;
    },

    async crear(d) {
      const responsable = await obtenerResponsable(pool, d.usuario_id);
      const { rows } = await pool.query(
        `INSERT INTO tareas (titulo, descripcion, responsable, usuario_id, categoria, prioridad, estado, fecha_limite)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNAS}`,
        [d.titulo, d.descripcion, responsable.nombre, responsable.id, d.categoria, d.prioridad, d.estado, d.fecha_limite],
      );
      return rows[0];
    },

    async actualizar(id, d) {
      const responsable = await obtenerResponsable(pool, d.usuario_id);
      const { rows } = await pool.query(
        `UPDATE tareas SET titulo = $2, descripcion = $3, responsable = $4,
           usuario_id = $9, categoria = $5, prioridad = $6, estado = $7, fecha_limite = $8
         WHERE id = $1 RETURNING ${COLUMNAS}`,
        [id, d.titulo, d.descripcion, responsable.nombre, d.categoria, d.prioridad, d.estado, d.fecha_limite, responsable.id],
      );
      return rows[0] ?? null;
    },

    async cambiarEstado(id, estado, { usuarioId } = {}) {
      const { rows } = await pool.query(
        `UPDATE tareas SET estado = $2
         WHERE id = $1 AND ($3::INTEGER IS NULL OR usuario_id = $3)
         RETURNING ${COLUMNAS}`,
        [id, estado, usuarioId ?? null],
      );
      return rows[0] ?? null;
    },

    async eliminar(id) {
      const { rowCount } = await pool.query('DELETE FROM tareas WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}

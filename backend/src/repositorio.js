// Acceso a datos de tareas sobre PostgreSQL (consultas siempre parametrizadas).
const COLUMNAS = `id, titulo, descripcion, responsable, categoria, prioridad, estado,
  to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite, creado_en`;

const escaparLike = (texto) => texto.replace(/[\\%_]/g, '\\$&');

async function obtenerUsuarioId(pool, nombre) {
  if (!nombre) return null;
  const { rows } = await pool.query(
    `INSERT INTO usuarios (nombre) VALUES ($1)
     ON CONFLICT (nombre) DO UPDATE SET nombre = EXCLUDED.nombre
     RETURNING id`,
    [nombre],
  );
  return rows[0].id;
}

export function crearRepositorioPostgres(pool) {
  return {
    async prepararEsquema() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS usuarios (
          id SERIAL PRIMARY KEY,
          nombre VARCHAR(100) NOT NULL UNIQUE
        );
        CREATE TABLE IF NOT EXISTS categorias (nombre VARCHAR(40) PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS estados (nombre VARCHAR(20) PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS prioridades (nombre VARCHAR(10) PRIMARY KEY);
        INSERT INTO categorias (nombre) VALUES
          ('Operaciones'), ('Compras y Proveedores'), ('Ventas y Promoción'), ('Mantenimiento'), ('Administración')
          ON CONFLICT (nombre) DO NOTHING;
        INSERT INTO estados (nombre) VALUES ('Pendiente'), ('En progreso'), ('Completada')
          ON CONFLICT (nombre) DO NOTHING;
        INSERT INTO prioridades (nombre) VALUES ('Baja'), ('Media'), ('Alta')
          ON CONFLICT (nombre) DO NOTHING;

        ALTER TABLE tareas ADD COLUMN IF NOT EXISTS categoria VARCHAR(40) NOT NULL DEFAULT 'Operaciones';
        ALTER TABLE tareas ADD COLUMN IF NOT EXISTS usuario_id INTEGER;
        INSERT INTO usuarios (nombre)
        SELECT DISTINCT responsable FROM tareas
        WHERE btrim(responsable) <> ''
        ON CONFLICT (nombre) DO NOTHING;
        UPDATE tareas AS t
        SET usuario_id = u.id
        FROM usuarios AS u
        WHERE t.usuario_id IS NULL AND t.responsable = u.nombre;

        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'chk_tareas_categoria' AND conrelid = 'tareas'::regclass
          ) THEN
            ALTER TABLE tareas ADD CONSTRAINT chk_tareas_categoria
              CHECK (categoria IN ('Operaciones', 'Compras y Proveedores', 'Ventas y Promoción', 'Mantenimiento', 'Administración'));
          END IF;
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

    async listar({ estado, prioridad, categoria, q } = {}) {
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

    async obtener(id) {
      const { rows } = await pool.query(`SELECT ${COLUMNAS} FROM tareas WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },

    async crear(d) {
      const usuarioId = await obtenerUsuarioId(pool, d.responsable);
      const { rows } = await pool.query(
        `INSERT INTO tareas (titulo, descripcion, responsable, usuario_id, categoria, prioridad, estado, fecha_limite)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNAS}`,
        [d.titulo, d.descripcion, d.responsable, usuarioId, d.categoria, d.prioridad, d.estado, d.fecha_limite],
      );
      return rows[0];
    },

    async actualizar(id, d) {
      const usuarioId = await obtenerUsuarioId(pool, d.responsable);
      const { rows } = await pool.query(
        `UPDATE tareas SET titulo = $2, descripcion = $3, responsable = $4,
           usuario_id = $9, categoria = $5, prioridad = $6, estado = $7, fecha_limite = $8
         WHERE id = $1 RETURNING ${COLUMNAS}`,
        [id, d.titulo, d.descripcion, d.responsable, d.categoria, d.prioridad, d.estado, d.fecha_limite, usuarioId],
      );
      return rows[0] ?? null;
    },

    async cambiarEstado(id, estado) {
      const { rows } = await pool.query(
        `UPDATE tareas SET estado = $2 WHERE id = $1 RETURNING ${COLUMNAS}`,
        [id, estado],
      );
      return rows[0] ?? null;
    },

    async eliminar(id) {
      const { rowCount } = await pool.query('DELETE FROM tareas WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}

// Acceso a datos de tareas sobre PostgreSQL (consultas siempre parametrizadas).
const COLUMNAS = `id, titulo, descripcion, responsable, prioridad, estado,
  to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite, creado_en`;

const escaparLike = (texto) => texto.replace(/[\\%_]/g, '\\$&');

export function crearRepositorioPostgres(pool) {
  return {
    async verificarConexion() {
      await pool.query('SELECT 1');
    },

    async listar({ estado, prioridad, q } = {}) {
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
      if (q) {
        params.push(`%${escaparLike(q)}%`);
        const n = params.length;
        condiciones.push(`(titulo ILIKE $${n} OR descripcion ILIKE $${n} OR responsable ILIKE $${n})`);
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
      const { rows } = await pool.query(
        `INSERT INTO tareas (titulo, descripcion, responsable, prioridad, estado, fecha_limite)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNAS}`,
        [d.titulo, d.descripcion, d.responsable, d.prioridad, d.estado, d.fecha_limite],
      );
      return rows[0];
    },

    async actualizar(id, d) {
      const { rows } = await pool.query(
        `UPDATE tareas SET titulo = $2, descripcion = $3, responsable = $4,
           prioridad = $5, estado = $6, fecha_limite = $7
         WHERE id = $1 RETURNING ${COLUMNAS}`,
        [id, d.titulo, d.descripcion, d.responsable, d.prioridad, d.estado, d.fecha_limite],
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

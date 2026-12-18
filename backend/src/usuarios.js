// Consultas de usuarios y cuentas de acceso.
export function crearRepositorioUsuariosPostgres(pool) {
  return {
    async buscarPorCorreo(correo) {
      const { rows } = await pool.query(
        `SELECT id, nombre, correo, contrasena_hash, rol
         FROM usuarios
         WHERE lower(correo) = $1 AND contrasena_hash IS NOT NULL`,
        [correo],
      );
      return rows[0] ?? null;
    },

    async obtenerPorId(id) {
      const { rows } = await pool.query(
        `SELECT id, nombre, correo, rol
         FROM usuarios
         WHERE id = $1 AND correo IS NOT NULL AND contrasena_hash IS NOT NULL`,
        [id],
      );
      return rows[0] ?? null;
    },

    async listarEmpleados() {
      const { rows } = await pool.query(
        `SELECT id, nombre, correo, rol
         FROM usuarios
         WHERE rol = 'empleado' AND correo IS NOT NULL AND contrasena_hash IS NOT NULL
         ORDER BY nombre`,
      );
      return rows;
    },
  };
}

const usuarios = [
  {
    id: 1,
    nombre: 'Administración',
    correo: 'admin@negocio.com',
    contrasena_hash: '$2b$12$ij2u842Sg4TNbNqDQg9aAupDSdi/U1tb2y4rgZp9ywjvXpwwzk2vy',
    rol: 'administrador',
  },
  {
    id: 2,
    nombre: 'Ana',
    correo: 'ana@negocio.com',
    contrasena_hash: '$2b$10$PUwHyyd.uvAp76dLfoojIegBJmurZcgk8GbM/BNUz6GggMNOuGCaO',
    rol: 'empleado',
  },
  {
    id: 3,
    nombre: 'Luis',
    correo: 'luis@negocio.com',
    contrasena_hash: '$2b$10$9QNLV0QnwQ4cCbrPivXw8eAOrDQgb9unTec6QkD50Hy92zPBfdoVW',
    rol: 'empleado',
  },
];

const publico = ({ id, nombre, correo, rol }) => ({ id, nombre, correo, rol });

export function crearRepositorioUsuariosMemoria() {
  return {
    async buscarPorCorreo(correo) {
      return usuarios.find((usuario) => usuario.correo === correo) ?? null;
    },
    async obtenerPorId(id) {
      const usuario = usuarios.find((item) => item.id === id);
      return usuario ? publico(usuario) : null;
    },
    async listarEmpleados() {
      return usuarios.filter((usuario) => usuario.rol === 'empleado').map(publico);
    },
  };
}

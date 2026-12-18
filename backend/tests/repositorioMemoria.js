// Repositorio en memoria con la misma interfaz que el de PostgreSQL (solo para pruebas).
export function crearRepositorioMemoria({ fallaConexion = false } = {}) {
  let tareas = [];
  let siguiente = 1;
  const copia = (t) => (t ? { ...t } : null);

  return {
    async verificarConexion() {
      if (fallaConexion) throw new Error('Base de datos no disponible');
    },
    async listar({ estado, prioridad, categoria, q } = {}) {
      const texto = q?.toLowerCase();
      return tareas
        .filter((t) => (!estado || t.estado === estado) && (!prioridad || t.prioridad === prioridad)
          && (!categoria || t.categoria === categoria))
        .filter((t) => !texto || [t.titulo, t.descripcion, t.responsable, t.categoria]
          .some((c) => c.toLowerCase().includes(texto)))
        .map(copia);
    },
    async obtener(id) {
      return copia(tareas.find((t) => t.id === id));
    },
    async crear(datos) {
      const tarea = { id: siguiente++, ...datos, creado_en: new Date().toISOString() };
      tareas.push(tarea);
      return copia(tarea);
    },
    async actualizar(id, datos) {
      const tarea = tareas.find((t) => t.id === id);
      if (!tarea) return null;
      Object.assign(tarea, datos);
      return copia(tarea);
    },
    async cambiarEstado(id, estado) {
      const tarea = tareas.find((t) => t.id === id);
      if (!tarea) return null;
      tarea.estado = estado;
      return copia(tarea);
    },
    async eliminar(id) {
      const antes = tareas.length;
      tareas = tareas.filter((t) => t.id !== id);
      return tareas.length < antes;
    },
  };
}

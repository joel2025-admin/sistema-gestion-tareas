-- Script de inicialización de la base de datos (se ejecuta solo la primera vez que se crea el volumen).
CREATE TABLE IF NOT EXISTS tareas (
    id           SERIAL PRIMARY KEY,
    titulo       VARCHAR(150) NOT NULL CHECK (btrim(titulo) <> ''),
    descripcion  TEXT NOT NULL DEFAULT '',
    responsable  VARCHAR(100) NOT NULL DEFAULT '',
    prioridad    VARCHAR(10) NOT NULL DEFAULT 'Media'
                 CHECK (prioridad IN ('Baja', 'Media', 'Alta')),
    estado       VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                 CHECK (estado IN ('Pendiente', 'En progreso', 'Completada')),
    fecha_limite DATE,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tareas_estado ON tareas (estado);
CREATE INDEX IF NOT EXISTS idx_tareas_prioridad ON tareas (prioridad);

-- Datos de ejemplo de una panadería-cafetería local (solo si la tabla está vacía).
INSERT INTO tareas (titulo, descripcion, responsable, prioridad, estado, fecha_limite)
SELECT * FROM (VALUES
  ('Pedir harina y levadura', 'Hacer el pedido semanal al molino de la zona.', 'Rosa Quispe', 'Alta', 'Pendiente', CURRENT_DATE + 2),
  ('Actualizar la carta de temporada', 'Incluir los nuevos panes con quinua y los precios revisados.', 'Mario Huamán', 'Media', 'En progreso', CURRENT_DATE + 7),
  ('Revisar la caja del fin de semana', 'Cuadrar ventas en efectivo y pagos digitales.', 'Lucía Condori', 'Alta', 'Pendiente', CURRENT_DATE + 1),
  ('Publicar promoción en redes sociales', 'Foto y texto del combo de desayuno para el lunes.', 'Mario Huamán', 'Baja', 'Pendiente', CURRENT_DATE + 5),
  ('Mantenimiento del horno', 'Coordinar la visita del técnico y limpiar los quemadores.', 'Rosa Quispe', 'Media', 'Completada', CURRENT_DATE - 3),
  ('Capacitar al nuevo personal de atención', 'Explicar el uso del punto de venta y el trato al cliente.', 'Lucía Condori', 'Media', 'En progreso', CURRENT_DATE + 10)
) AS ejemplo(titulo, descripcion, responsable, prioridad, estado, fecha_limite)
WHERE NOT EXISTS (SELECT 1 FROM tareas);

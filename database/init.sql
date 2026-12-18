-- Script de inicialización de la base de datos (se ejecuta solo la primera vez que se crea el volumen).
CREATE TABLE IF NOT EXISTS usuarios (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL UNIQUE,
    correo  VARCHAR(254),
    contrasena_hash TEXT,
    rol     VARCHAR(20) NOT NULL DEFAULT 'empleado'
);

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo VARCHAR(254);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS contrasena_hash TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS rol VARCHAR(20) NOT NULL DEFAULT 'empleado';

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
END $$;

CREATE TABLE IF NOT EXISTS categorias (
    nombre VARCHAR(40) PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS estados (
    nombre VARCHAR(20) PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS prioridades (
    nombre VARCHAR(10) PRIMARY KEY
);

INSERT INTO categorias (nombre) VALUES
    ('Operaciones'), ('Compras y Proveedores'), ('Ventas y Promoción'),
    ('Mantenimiento'), ('Administración')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO estados (nombre) VALUES
    ('Pendiente'), ('En progreso'), ('Completada')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO prioridades (nombre) VALUES
    ('Baja'), ('Media'), ('Alta')
ON CONFLICT (nombre) DO NOTHING;

CREATE TABLE IF NOT EXISTS tareas (
    id           SERIAL PRIMARY KEY,
    titulo       VARCHAR(150) NOT NULL CHECK (btrim(titulo) <> ''),
    descripcion  TEXT NOT NULL DEFAULT '',
    responsable  VARCHAR(100) NOT NULL DEFAULT '',
    usuario_id   INTEGER REFERENCES usuarios(id),
    categoria    VARCHAR(40) NOT NULL DEFAULT 'Operaciones'
                 CONSTRAINT chk_tareas_categoria
                 CHECK (categoria IN ('Operaciones', 'Compras y Proveedores', 'Ventas y Promoción', 'Mantenimiento', 'Administración')),
    prioridad    VARCHAR(10) NOT NULL DEFAULT 'Media'
                 CHECK (prioridad IN ('Baja', 'Media', 'Alta')),
    estado       VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                 CHECK (estado IN ('Pendiente', 'En progreso', 'Completada')),
    fecha_limite DATE,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_tareas_categoria FOREIGN KEY (categoria) REFERENCES categorias(nombre),
    CONSTRAINT fk_tareas_prioridad FOREIGN KEY (prioridad) REFERENCES prioridades(nombre),
    CONSTRAINT fk_tareas_estado FOREIGN KEY (estado) REFERENCES estados(nombre)
);

-- También actualiza de forma segura tablas creadas con versiones anteriores.
ALTER TABLE tareas ADD COLUMN IF NOT EXISTS categoria VARCHAR(40) NOT NULL DEFAULT 'Operaciones';
ALTER TABLE tareas ADD COLUMN IF NOT EXISTS usuario_id INTEGER REFERENCES usuarios(id);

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

CREATE INDEX IF NOT EXISTS idx_tareas_estado ON tareas (estado);
CREATE INDEX IF NOT EXISTS idx_tareas_prioridad ON tareas (prioridad);
CREATE INDEX IF NOT EXISTS idx_tareas_categoria ON tareas (categoria);

-- Datos de ejemplo de una panadería-cafetería local (solo si la tabla está vacía).
INSERT INTO tareas (titulo, descripcion, responsable, categoria, prioridad, estado, fecha_limite)
SELECT * FROM (VALUES
  ('Pedir harina y levadura', 'Hacer el pedido semanal al molino de la zona.', 'Rosa Quispe', 'Compras y Proveedores', 'Alta', 'Pendiente', CURRENT_DATE + 2),
  ('Actualizar la carta de temporada', 'Incluir los nuevos panes con quinua y los precios revisados.', 'Mario Huamán', 'Ventas y Promoción', 'Media', 'En progreso', CURRENT_DATE + 7),
  ('Revisar la caja del fin de semana', 'Cuadrar ventas en efectivo y pagos digitales.', 'Lucía Condori', 'Administración', 'Alta', 'Pendiente', CURRENT_DATE + 1),
  ('Publicar promoción en redes sociales', 'Foto y texto del combo de desayuno para el lunes.', 'Mario Huamán', 'Ventas y Promoción', 'Baja', 'Pendiente', CURRENT_DATE + 5),
  ('Mantenimiento del horno', 'Coordinar la visita del técnico y limpiar los quemadores.', 'Rosa Quispe', 'Mantenimiento', 'Media', 'Completada', CURRENT_DATE - 3),
  ('Capacitar al nuevo personal de atención', 'Explicar el uso del punto de venta y el trato al cliente.', 'Lucía Condori', 'Operaciones', 'Media', 'En progreso', CURRENT_DATE + 10)
) AS ejemplo(titulo, descripcion, responsable, categoria, prioridad, estado, fecha_limite)
WHERE NOT EXISTS (SELECT 1 FROM tareas);

INSERT INTO usuarios (nombre)
SELECT DISTINCT responsable FROM tareas
WHERE btrim(responsable) <> ''
ON CONFLICT (nombre) DO NOTHING;

UPDATE tareas AS t
SET usuario_id = u.id
FROM usuarios AS u
WHERE t.usuario_id IS NULL AND t.responsable = u.nombre;

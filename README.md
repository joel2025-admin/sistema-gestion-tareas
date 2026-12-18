# Sistema de gestión — La Casita del Pan

Sistema de gestión para la panadería **La Casita del Pan**. Organiza las tareas de producción, compras, ventas, promoción y mantenimiento; permite asignarlas a responsables, priorizarlas y seguir su avance.

Las cinco categorías disponibles son **Producción**, **Compras y Proveedores**, **Ventas y Atención**, **Marketing y Promoción** y **Mantenimiento y Limpieza**.

El acceso se realiza con los roles **Administrador** y **Empleado**. El administrador puede crear, asignar, editar y eliminar tareas; cada empleado consulta sus tareas asignadas y puede actualizar su estado.

Proyecto de la unidad didáctica **Despliegue y Operación (DevOps)**: contenerización con Docker, orquestación con Docker Compose e integración continua con GitHub Actions.

## Tecnologías

| Capa | Tecnología |
|------|-----------|
| Backend | Node.js 22 + Express 4 (módulos ES) |
| Base de datos | PostgreSQL 16 |
| Frontend | HTML5, CSS3 y JavaScript vanilla, servido por Nginx |
| Pruebas | Vitest + Supertest (sin servicios externos) |
| Contenedores | Docker y Docker Compose |
| CI | GitHub Actions |

## Estructura de carpetas

```
.
├── .github/workflows/ci.yml   # Pipeline de integración continua
├── backend/
│   ├── src/                   # app.js, servidor.js, repositorios, validacion.js, errores.js, logger.js, db.js
│   ├── tests/                 # Pruebas automatizadas (usan un repositorio en memoria)
│   ├── scripts/               # Validación de sintaxis (lint)
│   ├── package.json
│   ├── package-lock.json
│   └── Dockerfile             # Multi-etapa, usuario no-root
├── frontend/
│   ├── index.html · styles.css · app.js
│   ├── nginx.conf             # Plantilla: sirve la web y redirige /api al backend
│   └── Dockerfile
├── database/init.sql          # 5 tablas relacionadas + datos de ejemplo
├── docker-compose.yml         # db + backend + frontend
├── .env.example               # Variables de entorno documentadas
├── .gitignore
└── README.md
```

## Base de datos

PostgreSQL contiene cinco tablas: `usuarios`, `tareas`, `categorias`, `estados` y `prioridades`. Cada tarea se relaciona mediante claves foráneas con su responsable (si se asigna), categoría, estado y prioridad. Al iniciar, la API prepara estas tablas y relaciones incluso si la base ya existía, sin borrar las tareas guardadas.

## Requisitos previos

- [Docker](https://docs.docker.com/get-docker/) con Docker Compose v2 (`docker compose version`).
- Git.
- Opcional, solo para ejecutar las pruebas sin Docker: Node.js 20 o superior.

## Puesta en marcha paso a paso

1. **Clonar el repositorio**
   ```bash
   git clone https://github.com/joel2025-admin/sistema-gestion-tareas.git
   cd sistema-gestion-tareas
   ```
2. **Crear tu archivo de variables de entorno** (en PowerShell de Windows)
   ```powershell
   Copy-Item .env.example .env
   ```
   En `.env`, cambia `POSTGRES_PASSWORD` por una contraseña propia y `JWT_SECRET` por una cadena aleatoria de al menos 32 caracteres. Para desarrollo local, deja `COOKIE_SECURE=false`. El archivo `.env` no se sube al repositorio.
3. **Construir y levantar todo con un solo comando**
   ```bash
   docker compose up -d --build
   ```
   Compose espera a que la base de datos esté sana, luego inicia la API y, al final, la interfaz web.
4. **Verificar que todo funciona**
   ```bash
   docker compose ps                         # los 3 servicios deben aparecer como "healthy"
   curl http://localhost:3000/api/health     # {"estado":"ok", ... ,"baseDeDatos":"conectada"}
   ```
   Abre la interfaz en **http://localhost:8080** (los puertos se cambian en `.env`). No abras `index.html` directamente como archivo: la página necesita que la sirva Nginx y que el backend esté conectado.
5. **Ver los registros (logs)**
   ```bash
   docker compose logs -f              # todos los servicios
   docker compose logs -f backend      # solo la API
   ```
6. **Detener el entorno**
   ```bash
   docker compose down        # detiene y elimina contenedores; conserva los datos
   docker compose down -v     # además borra el volumen de la base de datos (reinicia con los datos de ejemplo)
   ```

> `database/init.sql` se ejecuta al crear el volumen por primera vez. Al iniciar, la API también crea las tablas de referencia y sus relaciones de forma segura en una base existente, sin borrar tareas ni reiniciar la base de datos.

### Cuentas de ejemplo

| Rol | Correo | Contraseña |
|-----|--------|------------|
| Administrador | `admin@negocio.com` | `Admin123!` |
| Empleado | `rosa@negocio.com` | `Rosa123!` |
| Empleado | `mario@negocio.com` | `Mario123!` |

Son cuentas de demostración; no uses estas credenciales en un entorno real.

## API

Prefijo `/api`. Salvo `GET /api/health`, las rutas requieren iniciar sesión y usan una cookie HttpOnly. Los errores devuelven `{ "error": "mensaje", "detalles": ["..."] }`.

### Acceso y cierre de sesión

- La pantalla de inicio de sesión está disponible en **`/login`**.
- El botón de cierre de sesión envía **`POST /api/logout`** y vuelve a mostrar `/login`. No existe una ruta web independiente `/logout`.
- **Administrador:** gestiona y asigna tareas. **Empleado:** consulta sus tareas y puede cambiar su estado.

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/health` | Estado del servidor y de la conexión a la base de datos (200, o 503 si la base no responde) |
| POST | `/api/login` | Inicia sesión con `correo` y `contrasena` |
| POST | `/api/logout` | Cierra la sesión |
| GET | `/api/sesion` | Devuelve los datos públicos del usuario activo |
| GET | `/api/usuarios` | Lista empleados asignables (solo administrador) |
| GET | `/api/tareas` | Lista tareas; los empleados solo ven las suyas. Filtros opcionales: `estado`, `prioridad`, `categoria`, `q` |
| POST | `/api/tareas` | Crea una tarea y asigna responsable (solo administrador) |
| PUT | `/api/tareas/:id` | Reemplaza los datos de una tarea (solo administrador) |
| PATCH | `/api/tareas/:id/estado` | Cambia solo el estado; empleado únicamente de sus tareas |
| DELETE | `/api/tareas/:id` | Elimina una tarea (solo administrador) |

**Campos de una tarea:** `id`, `titulo` (obligatorio, máx. 150), `descripcion`, `usuario_id` (responsable), `categoria`, `prioridad`, `estado`, `fecha_limite` (`AAAA-MM-DD`) y `creado_en`. Si no se indica categoría, se asigna `Producción`.

Ejemplo:
```bash
curl -c cookies.txt -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"correo":"admin@negocio.com","contrasena":"Admin123!"}'
curl -b cookies.txt "http://localhost:3000/api/tareas?estado=Pendiente"
```

Códigos HTTP: `200` correcto · `201` creado · `400` datos o filtros inválidos · `401` sesión no iniciada · `403` permiso insuficiente · `404` tarea o ruta inexistente · `413` cuerpo demasiado grande · `500` error interno · `503` base de datos no disponible.

## Pruebas y validaciones en local

```bash
cd backend
npm ci
npm run lint    # valida la sintaxis de todos los .js
npm test        # 27 pruebas unitarias y de integración, sin base de datos
```

## Flujo de ramas y commits sugerido

- `main`: rama estable; recibe cambios mediante Pull Request.
- `feature/<descripcion-corta>`: una rama por funcionalidad (por ejemplo `feature/filtro-por-responsable`), creada desde `main`.

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/descripcion-corta
# hacer cambios y commits
git push -u origin feature/descripcion-corta
```

Después, abre un Pull Request de `feature/...` hacia `main`, espera que el CI esté en verde, revisa y fusiona.

Mensajes de commit claros, en español y en infinitivo o pasado, con un prefijo opcional:
`feat: agregar filtro por responsable` · `fix: corregir validación de fecha límite` · `docs: actualizar README` · `ci: añadir caché de dependencias`.

## Integración continua (CI)

El archivo `.github/workflows/ci.yml` se ejecuta en cada `push` y en los `pull_request` hacia `main` o `develop`, con dos trabajos:

1. **Validación y pruebas del backend**: instala dependencias con `npm ci`, valida la sintaxis (`npm run lint`) y ejecuta las pruebas (`npm test`).
2. **Construcción de imágenes Docker** (solo si el trabajo anterior pasó): valida `docker compose config` con `.env.example` y construye las imágenes del backend y del frontend para comprobar que compilan sin errores.

Si usas GitLab, el propio `ci.yml` incluye comentado el `.gitlab-ci.yml` equivalente.

## Resolución de incidencias comunes

| Síntoma | Causa probable | Solución |
|---------|----------------|----------|
| `Define POSTGRES_PASSWORD en el archivo .env` | No existe `.env` o falta una variable | `cp .env.example .env` y completa los valores |
| `port is already allocated` / puerto ocupado | Otro programa usa 3000 u 8080 | Cambia `BACKEND_PORT` o `FRONTEND_PORT` en `.env` y repite `docker compose up -d --build` |
| `backend` queda en `unhealthy` o reiniciándose | La base no está accesible o las credenciales no coinciden | Revisa `docker compose logs backend db`. Si cambiaste `POSTGRES_PASSWORD` después de crear el volumen, ejecuta `docker compose down -v` |
| `/api/health` responde 503 | El backend no alcanza la base de datos | Verifica que `DB_HOST=db` y que el servicio `db` esté `healthy` |
| La web muestra «No se pudo conectar con el servidor» | El backend está caído o aún arranca | `docker compose ps` y `docker compose logs backend`; luego pulsa «Reintentar» |
| No aparecen los datos de ejemplo | El volumen ya existía antes de `init.sql` | `docker compose down -v && docker compose up -d --build` |
| `502 Bad Gateway` en el navegador | Nginx no encuentra al backend | Asegúrate de que `backend` esté `healthy`; reinicia con `docker compose restart frontend` |
| El CI falla en «Instalar dependencias» | `package-lock.json` desactualizado | Ejecuta `npm install` en `backend/` y sube el nuevo `package-lock.json` |
| Cambié el código y no veo cambios | Imagen antigua | `docker compose up -d --build` |

## Seguridad

- Los hashes de las contraseñas se guardan con bcrypt; los secretos de sesión se configuran mediante variables de entorno (`.env.example` documenta cada una).
- El backend corre con un usuario sin privilegios (`node`) y las consultas SQL están parametrizadas.
- La base de datos no se publica fuera de la red interna de Docker.
- Antes de un despliegue real, usa contraseñas robustas y publica la web detrás de HTTPS.

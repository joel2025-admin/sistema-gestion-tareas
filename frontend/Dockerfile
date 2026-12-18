# Sirve los archivos estáticos con Nginx y redirige /api al backend.
FROM nginx:1.27-alpine
# Valores por defecto; docker-compose los define explícitamente.
ENV BACKEND_HOST=backend \
    BACKEND_INTERNAL_PORT=3000
# Nginx reemplaza las variables ${...} de las plantillas al iniciar el contenedor.
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY index.html styles.css app.js /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
EXPOSE 80

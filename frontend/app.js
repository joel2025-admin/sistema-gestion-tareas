// Lógica de la interfaz del Sistema de gestión de tareas. Consume la API en /api/tareas.
const API = '/api/tareas';
const $ = (id) => document.getElementById(id);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const ESTADOS = ['Pendiente', 'En progreso', 'Completada'];
const CLASES_ESTADO = {
  Pendiente: 'pendiente',
  'En progreso': 'progreso',
  Completada: 'completada',
};
const ICONOS_ESTADO = {
  Pendiente: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8"></circle><path d="M12 7v5l3 2"></path></svg>',
  'En progreso': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><path d="M20 11a8 8 0 0 0-14-5L4 8"></path><path d="M4 4v4h4"></path><path d="M4 13a8 8 0 0 0 14 5l2-2"></path><path d="M20 20v-4h-4"></path></svg>',
  Completada: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8"></circle><path d="m8.5 12 2.3 2.3 4.8-5"></path></svg>',
};
const CATEGORIAS = [
  'Producción',
  'Compras y Proveedores',
  'Ventas y Atención',
  'Marketing y Promoción',
  'Mantenimiento y Limpieza',
];

const el = {
  pantallaLogin: $('pantalla-login'), formLogin: $('form-login'),
  correoLogin: $('login-correo'), contrasenaLogin: $('login-contrasena'),
  errorLogin: $('error-login'), botonLogin: $('btn-login'), appShell: $('app-shell'),
  nombreUsuario: $('nombre-usuario'), avatarUsuario: $('avatar-usuario'),
  rolUsuario: $('rol-usuario'), botonLogout: $('btn-logout'),
  tituloRendimiento: $('titulo-rendimiento'), tituloLista: $('titulo-lista'),
  panelFormulario: $('panel-formulario'),
  lista: $('lista-tareas'), cargando: $('cargando'), vacio: $('vacio'),
  banner: $('banner-error'), textoError: $('texto-error'), reintentar: $('btn-reintentar'),
  form: $('form-tarea'), tituloForm: $('titulo-formulario'), errores: $('errores-formulario'),
  guardar: $('btn-guardar'), cancelar: $('btn-cancelar'), idTarea: $('tarea-id'),
  buscar: $('buscar'), fEstado: $('filtro-estado'), fPrioridad: $('filtro-prioridad'),
  fCategoria: $('filtro-categoria'), graficaEstados: $('grafica-estados'),
  leyendaEstados: $('leyenda-estados'), graficaCategorias: $('grafica-categorias'),
  totalAnillo: $('total-anillo'), contador: $('contador-tareas'), toast: $('toast'),
  usuarioId: $('usuario_id'),
};
const campos = ['titulo', 'descripcion', 'usuario_id', 'categoria', 'prioridad', 'estado', 'fecha_limite'];

let tareasVisibles = [];
let tareasTodas = [];
let sesion;
let temporizadorToast;

function sincronizarPills(campo) {
  const select = $(campo);
  if (!select) return;
  el.form.querySelectorAll(`button[data-pill-field="${campo}"]`).forEach((opcion) => {
    opcion.setAttribute('aria-pressed', String(opcion.dataset.pillValue === select.value));
  });
}

el.form.addEventListener('click', (evento) => {
  const opcion = evento.target.closest('button[data-pill-field]');
  if (!opcion || !el.form.contains(opcion)) return;
  const campo = opcion.dataset.pillField;
  const select = $(campo);
  if (!select) return;
  select.value = opcion.dataset.pillValue;
  sincronizarPills(campo);
});

sincronizarPills('prioridad');
sincronizarPills('estado');

const esc = (valor) => String(valor ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function formatoFecha(texto) {
  const [a, m, d] = texto.split('-').map(Number);
  return `${d} ${MESES[m - 1]} ${a}`;
}

function hoyLocal() {
  const f = new Date();
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
}

// Llamada a la API con manejo uniforme de errores (de red, del servidor y de validación).
async function solicitar(url, opciones = {}) {
  if (window.location.protocol === 'file:') {
    throw new Error('Abre la aplicación en http://localhost:8080; no abras el archivo index.html directamente.');
  }
  let respuesta;
  try {
    respuesta = await fetch(url, {
      ...opciones,
      headers: { 'Content-Type': 'application/json', ...opciones.headers },
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const error = new Error(datos.error || `El servidor respondió con un error (código ${respuesta.status}).`);
    error.detalles = datos.detalles || [];
    error.status = respuesta.status;
    throw error;
  }
  return datos;
}

function mostrarLogin(mensaje) {
  el.appShell.hidden = true;
  el.pantallaLogin.hidden = false;
  if (window.location.pathname !== '/login') window.history.replaceState(null, '', '/login');
  if (mensaje) {
    el.errorLogin.textContent = mensaje;
    el.errorLogin.hidden = false;
  }
}

async function mostrarAplicacion(usuario) {
  sesion = usuario;
  const esEmpleado = usuario.rol === 'empleado';
  el.appShell.classList.toggle('app-shell--empleado', esEmpleado);
  el.nombreUsuario.textContent = usuario.nombre;
  el.avatarUsuario.textContent = String(usuario.nombre ?? '').trim().split(/\s+/)
    .slice(0, 2).map((parte) => Array.from(parte)[0] || '').join('').toLocaleUpperCase('es') || '?';
  el.rolUsuario.textContent = usuario.rol === 'administrador' ? 'Admin' : 'Empleado';
  el.panelFormulario.hidden = esEmpleado;
  el.tituloRendimiento.textContent = esEmpleado ? 'Mi rendimiento' : 'Rendimiento';
  el.tituloLista.textContent = esEmpleado ? 'Mis tareas asignadas' : 'Tareas';
  if (!esEmpleado) await cargarUsuarios();
  el.pantallaLogin.hidden = true;
  el.appShell.hidden = false;
}

async function cargarUsuarios() {
  const { usuarios } = await solicitar('/api/usuarios');
  el.usuarioId.innerHTML = '<option value="">Sin asignar</option>'
    + usuarios.map((usuario) => `<option value="${usuario.id}">${esc(usuario.nombre)}</option>`).join('');
}

el.formLogin.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  el.botonLogin.disabled = true;
  el.errorLogin.hidden = true;
  try {
    const respuesta = await solicitar('/api/login', {
      method: 'POST',
      body: JSON.stringify({ correo: el.correoLogin.value, contrasena: el.contrasenaLogin.value }),
    });
    await mostrarAplicacion(respuesta.usuario);
    window.history.replaceState(null, '', '/');
    await cargar();
    el.contrasenaLogin.value = '';
  } catch (error) {
    mostrarLogin(error.message);
  } finally {
    el.botonLogin.disabled = false;
  }
});

el.botonLogout.addEventListener('click', async () => {
  try {
    await solicitar('/api/logout', { method: 'POST' });
    sesion = null;
    el.formLogin.reset();
    mostrarLogin();
  } catch (error) {
    mostrarToast(error.message, 'error');
  }
});

function mostrarToast(mensaje, tipo = 'ok') {
  el.toast.textContent = mensaje;
  el.toast.className = `toast ${tipo === 'error' ? 'error' : ''}`;
  el.toast.hidden = false;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => { el.toast.hidden = true; }, 3500);
}

function actualizarMetricas(todas) {
  const cuenta = (estado) => todas.filter((t) => t.estado === estado).length;
  const total = todas.length;
  const [pend, prog, comp] = ESTADOS.map(cuenta);
  $('m-total').querySelector('.kpi-valor').textContent = total;
  $('m-pendientes').querySelector('.kpi-valor').textContent = pend;
  $('m-progreso').querySelector('.kpi-valor').textContent = prog;
  $('m-completadas').querySelector('.kpi-valor').textContent = comp;
  el.totalAnillo.textContent = total;

  let acumulado = 0;
  const colores = ['var(--pendiente)', 'var(--progreso)', 'var(--completada)'];
  const porEstado = ESTADOS.map((estado, indice) => {
    const cantidad = cuenta(estado);
    const inicio = total ? (acumulado / total) * 100 : 0;
    acumulado += cantidad;
    const fin = total ? (acumulado / total) * 100 : 0;
    return { estado, cantidad, color: colores[indice], inicio, fin };
  });
  const tramos = porEstado.map((item) => `${item.color} ${item.inicio}% ${item.fin}%`).join(', ');
  el.graficaEstados.style.background = total
    ? `conic-gradient(${tramos})`
    : 'conic-gradient(var(--borde) 0% 100%)';
  el.graficaEstados.setAttribute(
    'aria-label',
    `Distribución de ${total} tareas: ${porEstado.map((item) => `${item.cantidad} ${item.estado.toLowerCase()}`).join(', ')}`,
  );
  el.leyendaEstados.innerHTML = porEstado.map((item, indice) => `
    <li><span class="punto-leyenda estado-${['pendiente', 'progreso', 'completada'][indice]}"></span>
      <span>${esc(item.estado)}</span><strong>${item.cantidad}</strong></li>
  `).join('');

  el.graficaCategorias.innerHTML = CATEGORIAS.map((categoria, indice) => {
    const cantidad = todas.filter((t) => t.categoria === categoria).length;
    const porcentaje = total ? (cantidad / total) * 100 : 0;
    const textoCantidad = cantidad === 0
      ? '0 · Sin tareas'
      : `${cantidad} ${cantidad === 1 ? 'tarea' : 'tareas'}`;
    return `<div class="barra-categoria">
      <div class="barra-categoria-texto"><span>${esc(categoria)}</span>
        <strong class="${cantidad === 0 ? 'sin-tareas' : ''}">${textoCantidad}</strong></div>
      <div class="barra-fondo categoria-color-${indice + 1}" role="img"
        aria-label="${esc(categoria)}: ${textoCantidad}">
        <span style="width:${porcentaje}%"></span>
      </div>
    </div>`;
  }).join('');
}

function dibujarLista() {
  el.vacio.hidden = tareasVisibles.length > 0;
  el.lista.innerHTML = tareasVisibles.map((t) => {
    const vencida = t.fecha_limite && t.estado !== 'Completada' && t.fecha_limite < hoyLocal();
    const opciones = ESTADOS.map((e) => `<option${e === t.estado ? ' selected' : ''}>${e}</option>`).join('');
    const claseEstado = CLASES_ESTADO[t.estado];
    const iconoEstado = ICONOS_ESTADO[t.estado];
    const responsable = String(t.responsable ?? '').trim();
    const inicialesResponsable = responsable
      ? responsable.split(/\s+/).slice(0, 2).map((parte) => Array.from(parte)[0]).join('').toLocaleUpperCase('es')
      : '?';
    const iconoCompletada = t.estado === 'Completada'
      ? '<svg class="tarea-check-completada" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m8 12 2.5 2.5L16 9"></path></svg>'
      : '';
    const accionesAdministrador = sesion.rol === 'administrador'
      ? `<button type="button" class="btn btn-secundario btn-chico" data-accion="editar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><path d="m14 5 5 5"></path><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z"></path></svg>Editar</button>
         <button type="button" class="btn btn-peligro btn-chico" data-accion="eliminar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><path d="M4 7h16"></path><path d="m10 11 0 6"></path><path d="m14 11 0 6"></path><path d="m5 7 1 13h12l1-13"></path><path d="M9 7V4h6v3"></path></svg>Eliminar</button>`
      : '';
    return `
      <li class="tarea estado-${claseEstado} prio-${t.prioridad.toLowerCase()}${t.estado === 'Completada' ? ' completada' : ''}" data-id="${t.id}">
        <div class="tarea-principal">
          <h3 class="tarea-titulo">${iconoCompletada}<span class="tarea-titulo-texto">${esc(t.titulo)}</span></h3>
          <span class="categoria-tarea">${esc(t.categoria)}</span>
          ${t.descripcion ? `<p class="tarea-desc">${esc(t.descripcion)}</p>` : ''}
        </div>
        <div class="tarea-lateral">
          <div class="tarea-metadatos">
            <span class="responsable-meta">
              <span class="avatar-responsable" aria-hidden="true">${esc(inicialesResponsable)}</span>
              <span class="responsable-detalle"><span class="meta-label">Responsable</span>
                <span class="responsable-nombre">${esc(responsable || 'Sin asignar')}</span></span>
            </span>
            <span class="tarea-fecha ${vencida ? 'vencida' : ''}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M16 3v4M8 3v4M3 10h18"></path></svg>
              <span class="tarea-fecha-texto"><span class="meta-label">${t.fecha_limite ? (vencida ? 'Venció' : 'Vence') : 'Fecha límite'}</span>
                ${t.fecha_limite ? formatoFecha(t.fecha_limite) : 'Sin fecha'}</span>
            </span>
          </div>
          <div class="tarea-etiquetas">
            <span class="etiqueta estado-etiqueta estado-${claseEstado}">${iconoEstado}<span>${esc(t.estado)}</span></span>
            <span class="etiqueta prio-etiqueta prio-${t.prioridad.toLowerCase()}">${esc(t.prioridad)}</span>
          </div>
          <div class="tarea-acciones">
            <select class="selector-estado estado-${claseEstado}" data-accion="estado" aria-label="Cambiar estado de «${esc(t.titulo)}»">${opciones}</select>
            ${accionesAdministrador}
          </div>
        </div>
      </li>`;
  }).join('');
}

function aplicarFiltros() {
  const texto = el.buscar.value.trim().toLocaleLowerCase('es');
  tareasVisibles = tareasTodas.filter((tarea) => {
    const coincideTexto = !texto
      || [tarea.titulo, tarea.descripcion, tarea.responsable, tarea.categoria]
        .some((valor) => String(valor ?? '').toLocaleLowerCase('es').includes(texto));
    return coincideTexto
      && (!el.fEstado.value || tarea.estado === el.fEstado.value)
      && (!el.fPrioridad.value || tarea.prioridad === el.fPrioridad.value)
      && (!el.fCategoria.value || tarea.categoria === el.fCategoria.value);
  });
  el.contador.textContent = `${tareasVisibles.length} ${tareasVisibles.length === 1 ? 'tarea' : 'tareas'}`;
  dibujarLista();
}

async function cargar() {
  el.cargando.hidden = false;
  el.vacio.hidden = true;
  try {
    const respuesta = await solicitar(API);
    tareasTodas = respuesta.tareas;
    actualizarMetricas(tareasTodas);
    aplicarFiltros();
    el.banner.hidden = true;
  } catch (error) {
    if (error.status === 401) {
      mostrarLogin();
      return;
    }
    el.textoError.textContent = error.message;
    el.banner.hidden = false;
    el.lista.innerHTML = '';
  } finally {
    el.cargando.hidden = true;
  }
}

function reiniciarFormulario() {
  el.form.reset();
  sincronizarPills('prioridad');
  sincronizarPills('estado');
  el.idTarea.value = '';
  el.errores.hidden = true;
  el.tituloForm.textContent = '+ Crear Nueva Tarea';
  el.guardar.textContent = 'Crear tarea';
  el.cancelar.hidden = true;
}

function mostrarErroresFormulario(error) {
  const mensajes = error.detalles?.length ? error.detalles : [error.message];
  el.errores.innerHTML = mensajes.map((m) => `<li>${esc(m)}</li>`).join('');
  el.errores.hidden = false;
}

el.form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const cuerpo = Object.fromEntries(campos.map((c) => [c, $(c).value]));
  cuerpo.fecha_limite = cuerpo.fecha_limite || null;
  const id = el.idTarea.value;
  el.guardar.disabled = true;
  el.errores.hidden = true;
  try {
    const datos = await solicitar(id ? `${API}/${id}` : API, { method: id ? 'PUT' : 'POST', body: JSON.stringify(cuerpo) });
    reiniciarFormulario();
    mostrarToast(datos.mensaje);
    await cargar();
  } catch (error) {
    mostrarErroresFormulario(error);
  } finally {
    el.guardar.disabled = false;
  }
});

el.cancelar.addEventListener('click', reiniciarFormulario);
el.reintentar.addEventListener('click', cargar);

function editar(tarea) {
  campos.forEach((c) => { $(c).value = tarea[c] ?? ''; });
  sincronizarPills('prioridad');
  sincronizarPills('estado');
  el.idTarea.value = tarea.id;
  el.tituloForm.textContent = 'Editar tarea';
  el.guardar.textContent = 'Guardar cambios';
  el.cancelar.hidden = false;
  el.errores.hidden = true;
  el.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('titulo').focus();
}

async function eliminar(tarea) {
  if (!window.confirm(`¿Seguro que quieres eliminar la tarea «${tarea.titulo}»? Esta acción no se puede deshacer.`)) return;
  try {
    const datos = await solicitar(`${API}/${tarea.id}`, { method: 'DELETE' });
    if (el.idTarea.value === String(tarea.id)) reiniciarFormulario();
    mostrarToast(datos.mensaje);
  } catch (error) {
    mostrarToast(error.message, 'error');
  }
  await cargar();
}

async function cambiarEstado(tarea, estado) {
  try {
    const datos = await solicitar(`${API}/${tarea.id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado }) });
    mostrarToast(datos.mensaje);
  } catch (error) {
    mostrarToast(error.message, 'error');
  }
  await cargar();
}

const tareaDe = (nodo) => tareasVisibles.find((t) => t.id === Number(nodo.closest('.tarea')?.dataset.id));

el.lista.addEventListener('click', (evento) => {
  const boton = evento.target.closest('button[data-accion]');
  const tarea = boton && tareaDe(boton);
  if (!tarea) return;
  if (boton.dataset.accion === 'editar') editar(tarea);
  if (boton.dataset.accion === 'eliminar') eliminar(tarea);
});

el.lista.addEventListener('change', (evento) => {
  const selector = evento.target.closest('select[data-accion="estado"]');
  const tarea = selector && tareaDe(selector);
  if (tarea) cambiarEstado(tarea, selector.value);
});

el.buscar.addEventListener('input', aplicarFiltros);
el.fEstado.addEventListener('change', aplicarFiltros);
el.fPrioridad.addEventListener('change', aplicarFiltros);
el.fCategoria.addEventListener('change', aplicarFiltros);

async function inicializar() {
  try {
    const respuesta = await solicitar('/api/sesion');
    await mostrarAplicacion(respuesta.usuario);
    if (window.location.pathname === '/login') window.history.replaceState(null, '', '/');
    await cargar();
  } catch (error) {
    if (error.status === 401) {
      mostrarLogin();
      return;
    }
    mostrarLogin('No se pudo verificar la sesión. Inténtalo de nuevo.');
  }
}

inicializar();

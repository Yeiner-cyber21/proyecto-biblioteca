// GUI de la Biblioteca · Grupo 9 (750006C Bases de Datos, Univalle)
// Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
//
// Una sola página para los cuatro perfiles. Todo pasa por la API con fetch():
// la GUI no sabe que hay una base de datos ni tiene sus credenciales
// (documento del proyecto, sección 6.4). El token del login se guarda en
// sessionStorage y viaja en cada petición como "Authorization: Bearer".
// Los datos que llegan de la API se muestran como TEXTO (nunca como HTML),
// para que un nombre con "<script>" no se ejecute en la página.

const sesion = {
  token: sessionStorage.getItem('token'),
  perfil: sessionStorage.getItem('perfil'),
  nombre: sessionStorage.getItem('nombre'),
};

// ------------------------------------------------------------ utilidades

const $ = (selector) => document.querySelector(selector);

// Crea un elemento: el('button', { class: 'boton', onclick: fn }, 'Texto')
function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else if (clave === 'class') nodo.className = valor;
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    nodo.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return nodo;
}

function fecha(valor) {
  if (!valor) return '—';
  const [a, m, d] = String(valor).slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

function insignia(texto) {
  const clase = { 'al día': 'bien', activo: 'bien', 'en mora': 'mal', inactivo: 'mal',
                  devuelto: 'neutro', en_reparacion: 'mal', de_baja: 'neutro' }[texto] ?? 'neutro';
  return el('span', { class: `estado ${clase}` }, texto);
}

// Llamada a la API. Devuelve { ok, estado, datos }.
async function api(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (sesion.token) opciones.headers.Authorization = `Bearer ${sesion.token}`;
  if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  let respuesta;
  try {
    respuesta = await fetch(ruta, opciones);
  } catch {
    return { ok: false, estado: 0, datos: { error: 'No se pudo conectar con la API' } };
  }
  const texto = await respuesta.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = { error: texto }; }
  if (respuesta.status === 401 && ruta !== '/login') {
    olvidarSesion();
    mostrarLogin();
    avisar('error', 'La sesión terminó. Vuelva a iniciar sesión.');
  }
  return { ok: respuesta.ok, estado: respuesta.status, datos };
}

let temporizadorAviso;
function avisar(tipo, texto, mensajes = []) {
  const aviso = $('#aviso');
  aviso.className = `aviso ${tipo}`;
  aviso.replaceChildren(el('div', {}, texto));
  if (mensajes.length > 0) aviso.append(el('ul', {}, mensajes.map((m) => el('li', {}, m))));
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, tipo === 'exito' ? 9000 : 15000);
}

// Respuesta de error de la API → aviso con el código y el mensaje
function avisarError(r) {
  avisar('error', `Error ${r.estado}: ${r.datos?.error ?? 'sin detalle'}`);
}

// Tabla a partir de columnas [{ titulo, valor: fila => texto o nodo }]
function tabla(columnas, filas, acciones) {
  if (!filas || filas.length === 0) return el('p', { class: 'vacio' }, 'No hay registros.');
  const encabezado = el('tr', {}, columnas.map((c) => el('th', {}, c.titulo)),
                        acciones ? el('th', {}, 'Acciones') : null);
  const cuerpo = filas.map((fila) => el('tr', {},
    columnas.map((c) => el('td', {}, c.valor(fila) ?? '—')),
    acciones ? el('td', { class: 'acciones' }, acciones(fila)) : null));
  return el('div', { class: 'tabla-envoltura' }, el('table', {}, el('thead', {}, encabezado), el('tbody', {}, cuerpo)));
}

// Formulario: campos [{ nombre, etiqueta, tipo, requerido, opciones, valor }]
function formulario({ titulo, campos, textoBoton, alEnviar, alCancelar }) {
  const form = el('form', { class: 'formulario tarjeta' }, el('h3', {}, titulo));
  for (const c of campos) {
    let control;
    if (c.tipo === 'select') {
      control = el('select', { name: c.nombre, required: c.requerido },
        c.opciones.map(([valor, texto]) => el('option', { value: valor, selected: valor === c.valor }, texto)));
    } else {
      control = el('input', {
        name: c.nombre, type: c.tipo ?? 'text', required: c.requerido,
        value: c.valor ?? '', min: c.min, max: c.max, placeholder: c.ayuda,
      });
    }
    form.append(el('label', {}, c.etiqueta, control));
  }
  form.append(el('div', { class: 'acciones' },
    el('button', { class: 'boton', type: 'submit' }, textoBoton ?? 'Guardar'),
    alCancelar ? el('button', { class: 'boton secundario', type: 'button', onclick: alCancelar }, 'Cancelar') : null));
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valores = {};
    for (const c of campos) {
      const crudo = form.elements[c.nombre].value.trim();
      valores[c.nombre] = c.tipo === 'number' ? (crudo === '' ? null : Number(crudo)) : crudo;
    }
    await alEnviar(valores);
  });
  return form;
}

// ------------------------------------------------------------ sesión

function olvidarSesion() {
  sesion.token = sesion.perfil = sesion.nombre = null;
  sessionStorage.clear();
}

function mostrarLogin() {
  $('#vista-app').hidden = true;
  $('#usuario').hidden = true;
  $('#vista-login').hidden = false;
}

$('#form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const form = evento.target;
  const r = await api('POST', '/login', {
    correo: form.correo.value.trim(),
    contrasena: form.contrasena.value,
  });
  if (!r.ok) return avisarError(r);
  sesion.token = r.datos.token;
  sesion.perfil = r.datos.perfil;
  sesion.nombre = r.datos.nombre;
  sessionStorage.setItem('token', sesion.token);
  sessionStorage.setItem('perfil', sesion.perfil);
  sessionStorage.setItem('nombre', sesion.nombre);
  form.reset();
  $('#aviso').hidden = true;
  if (r.datos.debe_cambiar_contrasena) {
    avisar('exito', `Bienvenido(a), ${sesion.nombre}. Su contraseña es la inicial: en un sistema real se le pediría cambiarla.`);
  }
  mostrarApp();
});

$('#salir').addEventListener('click', async () => {
  await api('POST', '/logout');
  olvidarSesion();
  mostrarLogin();
});

// ------------------------------------------------------------ navegación

const secciones = {
  lector:        [['Catálogo', vistaCatalogoLector], ['Mis préstamos', vistaMisPrestamos]],
  bibliotecario: [['Préstamos', vistaPrestamos], ['Libros', vistaLibros], ['Lectores', vistaLectores]],
  administrador: [['Cuentas', vistaCuentas]],
  auditor:       [['Reportes', vistaReportes]],
};

function mostrarApp() {
  $('#vista-login').hidden = true;
  $('#vista-app').hidden = false;
  $('#usuario').hidden = false;
  $('#nombre-usuario').textContent = sesion.nombre;
  $('#perfil-usuario').textContent = sesion.perfil;
  const pestanas = $('#pestanas');
  pestanas.replaceChildren();
  for (const [titulo, vista] of secciones[sesion.perfil] ?? []) {
    pestanas.append(el('button', {
      type: 'button',
      onclick: (e) => {
        for (const b of pestanas.children) b.removeAttribute('aria-current');
        e.currentTarget.setAttribute('aria-current', 'page');
        vista();
      },
    }, titulo));
  }
  pestanas.firstElementChild?.click();
}

function contenido(...hijos) {
  $('#contenido').replaceChildren(...hijos);
}

// ------------------------------------------------------------ lector

async function vistaCatalogoLector() {
  const resultados = el('div');
  const buscar = el('input', { type: 'search', placeholder: 'Título, autor o categoría' });
  async function cargar() {
    const r = await api('GET', `/libros?q=${encodeURIComponent(buscar.value.trim())}`);
    if (!r.ok) return avisarError(r);
    resultados.replaceChildren(tabla([
      { titulo: 'Título', valor: (l) => l.titulo },
      { titulo: 'Autores', valor: (l) => l.autores },
      { titulo: 'Categoría', valor: (l) => l.categoria },
      { titulo: 'Año', valor: (l) => l.anio_publicacion },
      { titulo: 'Disponibles', valor: (l) => `${l.disponibles} de ${l.ejemplares}` },
    ], r.datos));
  }
  buscar.addEventListener('input', () => cargar());
  contenido(el('h2', {}, 'Catálogo de libros'),
            el('div', { class: 'herramientas' }, el('label', {}, 'Buscar', buscar)),
            resultados);
  await cargar();
}

async function vistaMisPrestamos() {
  const r = await api('GET', '/mis-prestamos');
  if (!r.ok) return avisarError(r);
  const activos = r.datos.filter((p) => !p.fecha_devolucion).length;
  const enMora = r.datos.filter((p) => p.estado === 'en mora').length;
  contenido(
    el('h2', {}, 'Mis préstamos'),
    el('p', {}, `Préstamos activos: ${activos} de 3 permitidos. `,
      enMora > 0 ? el('strong', {}, `Tiene ${enMora} préstamo(s) en mora: no puede pedir libros hasta devolverlos.`)
                 : 'No tiene préstamos en mora.'),
    tabla([
      { titulo: 'Libro', valor: (p) => p.titulo },
      { titulo: 'Copia', valor: (p) => p.numero_copia },
      { titulo: 'Prestado', valor: (p) => fecha(p.fecha_prestamo) },
      { titulo: 'Vence', valor: (p) => fecha(p.fecha_vencimiento) },
      { titulo: 'Devuelto', valor: (p) => fecha(p.fecha_devolucion) },
      { titulo: 'Estado', valor: (p) => insignia(p.estado) },
      { titulo: 'Días de mora', valor: (p) => p.dias_mora },
    ], r.datos));
}

// ------------------------------------------------------------ bibliotecario: préstamos

async function vistaPrestamos() {
  const zonaForm = el('div');
  const resultados = el('div');
  const filtro = el('select', {},
    el('option', { value: 'abiertos' }, 'Abiertos'),
    el('option', { value: 'en_mora' }, 'En mora'),
    el('option', { value: 'devueltos' }, 'Devueltos'),
    el('option', { value: '' }, 'Todos'));
  const porDocumento = el('input', { type: 'search', placeholder: 'Documento del lector' });

  async function cargar() {
    const parametros = new URLSearchParams();
    if (filtro.value) parametros.set('estado', filtro.value);
    if (porDocumento.value.trim()) parametros.set('documento', porDocumento.value.trim());
    const r = await api('GET', `/prestamos?${parametros}`);
    if (!r.ok) return avisarError(r);
    resultados.replaceChildren(tabla([
      { titulo: 'N.º', valor: (p) => p.id_prestamo },
      { titulo: 'Lector', valor: (p) => `${p.lector} (${p.documento})` },
      { titulo: 'Libro', valor: (p) => p.titulo },
      { titulo: 'Copia', valor: (p) => p.numero_copia },
      { titulo: 'Prestado', valor: (p) => fecha(p.fecha_prestamo) },
      { titulo: 'Vence', valor: (p) => fecha(p.fecha_vencimiento) },
      { titulo: 'Devuelto', valor: (p) => fecha(p.fecha_devolucion) },
      { titulo: 'Estado', valor: (p) => insignia(p.estado) },
    ], r.datos, (p) => p.fecha_devolucion ? null : el('button', {
      class: 'boton chico', type: 'button',
      onclick: async () => {
        const d = await api('POST', `/prestamos/${p.id_prestamo}/devolucion`);
        if (!d.ok) return avisarError(d);
        avisar('exito', `Devolución registrada: préstamo ${p.id_prestamo}.`, d.datos.mensajes);
        cargar();
      },
    }, 'Registrar devolución')));
  }

  zonaForm.append(formulario({
    titulo: 'Registrar un préstamo',
    campos: [
      { nombre: 'documento', etiqueta: 'Documento del lector', requerido: true, ayuda: '1000000001' },
      { nombre: 'isbn', etiqueta: 'ISBN del libro', requerido: true, ayuda: '9780000000019' },
    ],
    textoBoton: 'Prestar',
    alEnviar: async (v) => {
      const r = await api('POST', '/prestamos', v);
      if (!r.ok) return avisarError(r);
      avisar('exito', `Préstamo ${r.datos.id_prestamo} registrado: devolver a más tardar el ${fecha(r.datos.fecha_vencimiento)}.`, r.datos.mensajes);
      cargar();
    },
  }));
  filtro.addEventListener('change', cargar);
  porDocumento.addEventListener('input', cargar);
  contenido(el('h2', {}, 'Préstamos y devoluciones'), zonaForm,
            el('div', { class: 'herramientas' }, el('label', {}, 'Mostrar', filtro),
              el('label', {}, 'Lector', porDocumento)),
            resultados);
  await cargar();
}

// ------------------------------------------------------------ bibliotecario: carga masiva CSV (Hito 6)

// Tarjeta para cargar un CSV de libros o de lectores. El navegador lee el
// archivo (File.text) y la GUI envía su texto a la API. Toda la validación
// la hace la base, con las mismas reglas de la carga del Hito 2; aquí solo
// se muestra el resultado y, fila por fila, el motivo de cada rechazo.
function tarjetaCargaCsv({ titulo, ruta, encabezado, nota, alCerrar, alCargar }) {
  const entrada = el('input', { type: 'file', accept: '.csv,text/csv' });
  const resultado = el('div');
  const boton = el('button', { class: 'boton', type: 'button' }, 'Cargar');
  boton.addEventListener('click', async () => {
    const archivo = entrada.files[0];
    if (!archivo) return avisar('error', 'Elija primero un archivo .csv');
    if (archivo.size > 1024 * 1024) return avisar('error', 'El archivo es demasiado grande: el máximo es 1 MB');
    boton.disabled = true;
    let r;
    try {
      r = await api('POST', ruta, { archivo: archivo.name, contenido: await archivo.text() });
    } finally {
      boton.disabled = false;
    }
    if (!r.ok) return avisarError(r);
    const d = r.datos;
    avisar('exito', `${d.archivo}: ${d.cargadas} fila(s) cargada(s) y ${d.rechazadas} rechazada(s).`);
    resultado.replaceChildren(
      el('p', {}, el('strong', {}, `${d.cargadas} fila(s) cargada(s)`), ` · ${d.rechazadas} rechazada(s)`),
      d.rechazadas > 0
        ? el('p', {}, 'Estas filas no se cargaron y quedaron en la bitácora de rechazos con su motivo:')
        : null,
      d.rechazadas > 0
        ? tabla([
            { titulo: 'Línea', valor: (f) => f.linea },
            { titulo: 'Motivo', valor: (f) => f.motivo },
            { titulo: 'Contenido de la línea', valor: (f) => f.contenido },
          ], d.rechazos)
        : null);
    alCargar();
  });
  return el('div', { class: 'tarjeta' },
    el('h3', {}, titulo),
    el('p', {}, 'Primera línea del archivo (encabezado): ', el('code', {}, encabezado)),
    el('p', { class: 'vacio' }, nota),
    el('label', {}, 'Archivo CSV', entrada),
    el('div', { class: 'acciones' }, boton,
      el('button', { class: 'boton secundario', type: 'button', onclick: alCerrar }, 'Cerrar')),
    resultado);
}

// ------------------------------------------------------------ bibliotecario: libros

async function vistaLibros() {
  const zonaForm = el('div');
  const resultados = el('div');
  const buscar = el('input', { type: 'search', placeholder: 'Título, autor o categoría' });
  const inactivos = el('input', { type: 'checkbox' });

  const camposLibro = (l = {}) => [
    { nombre: 'titulo', etiqueta: 'Título', requerido: true, valor: l.titulo },
    { nombre: 'anio_publicacion', etiqueta: 'Año de publicación', tipo: 'number', requerido: true,
      min: 1450, max: 2100, valor: l.anio_publicacion },
    { nombre: 'categoria', etiqueta: 'Categoría', requerido: true, valor: l.categoria, ayuda: 'Novela' },
    { nombre: 'autores', etiqueta: 'Autores (separados por coma)', requerido: true, valor: l.autores },
  ];
  const listaAutores = (texto) => texto.split(',').map((a) => a.trim()).filter(Boolean);

  function nuevoLibro() {
    zonaForm.replaceChildren(formulario({
      titulo: 'Nuevo libro',
      campos: [{ nombre: 'isbn', etiqueta: 'ISBN (13 dígitos)', requerido: true, ayuda: '9789999000010' },
               ...camposLibro(),
               { nombre: 'ejemplares', etiqueta: 'Número de copias', tipo: 'number', valor: 1, min: 1, max: 50 }],
      textoBoton: 'Registrar libro',
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const r = await api('POST', '/libros', { ...v, autores: listaAutores(v.autores) });
        if (!r.ok) return avisarError(r);
        avisar('exito', `Libro "${r.datos.titulo}" registrado con ${r.datos.ejemplares} copia(s).`);
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  function editarLibro(l) {
    zonaForm.replaceChildren(formulario({
      titulo: `Editar: ${l.titulo}`,
      campos: camposLibro(l),
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const r = await api('PUT', `/libros/${l.isbn}`, { ...v, autores: listaAutores(v.autores) });
        if (!r.ok) return avisarError(r);
        avisar('exito', 'Libro actualizado.');
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  async function verCopias(l) {
    const r = await api('GET', `/libros/${l.isbn}`);
    if (!r.ok) return avisarError(r);
    const estados = [['activo', 'activo'], ['en_reparacion', 'en reparación'], ['de_baja', 'de baja']];
    zonaForm.replaceChildren(el('div', { class: 'tarjeta' },
      el('h3', {}, `Copias de "${l.titulo}"`),
      tabla([
        { titulo: 'Copia', valor: (c) => c.numero_copia },
        { titulo: 'Estado', valor: (c) => insignia(c.estado) },
        { titulo: 'Prestada', valor: (c) => (c.prestada ? 'sí' : 'no') },
      ], r.datos.copias, (c) => {
        const selector = el('select', {}, estados.map(([valor, texto]) =>
          el('option', { value: valor, selected: valor === c.estado }, texto)));
        return [selector, el('button', {
          class: 'boton chico', type: 'button',
          onclick: async () => {
            const p = await api('PATCH', `/libros/${l.isbn}/copias/${c.numero_copia}`, { estado: selector.value });
            if (!p.ok) return avisarError(p);
            avisar('exito', `Copia ${c.numero_copia}: ${selector.value}.`);
            verCopias(l); cargar();
          },
        }, 'Cambiar')];
      }),
      el('div', { class: 'acciones' },
        el('button', { class: 'boton', type: 'button', onclick: async () => {
          const p = await api('POST', `/libros/${l.isbn}/copias`);
          if (!p.ok) return avisarError(p);
          avisar('exito', `Copia ${p.datos.numero_copia} agregada.`);
          verCopias(l); cargar();
        } }, 'Agregar copia'),
        el('button', { class: 'boton secundario', type: 'button', onclick: () => zonaForm.replaceChildren() }, 'Cerrar'))));
  }

  async function cargar() {
    const r = await api('GET', `/libros?q=${encodeURIComponent(buscar.value.trim())}&incluir_inactivos=${inactivos.checked}`);
    if (!r.ok) return avisarError(r);
    resultados.replaceChildren(tabla([
      { titulo: 'ISBN', valor: (l) => l.isbn },
      { titulo: 'Título', valor: (l) => l.titulo },
      { titulo: 'Autores', valor: (l) => l.autores },
      { titulo: 'Categoría', valor: (l) => l.categoria },
      { titulo: 'Año', valor: (l) => l.anio_publicacion },
      { titulo: 'Disponibles', valor: (l) => `${l.disponibles} de ${l.ejemplares}` },
      { titulo: 'Estado', valor: (l) => insignia(l.activo ? 'activo' : 'inactivo') },
    ], r.datos, (l) => [
      el('button', { class: 'boton chico secundario', type: 'button', onclick: () => verCopias(l) }, 'Copias'),
      el('button', { class: 'boton chico secundario', type: 'button', onclick: () => editarLibro(l) }, 'Editar'),
      l.activo
        ? el('button', { class: 'boton chico peligro', type: 'button', onclick: async () => {
            if (!confirm(`¿Dar de baja "${l.titulo}"? No se borra: queda inactivo.`)) return;
            const p = await api('DELETE', `/libros/${l.isbn}`);
            if (!p.ok) return avisarError(p);
            avisar('exito', 'Libro dado de baja.'); cargar();
          } }, 'Dar de baja')
        : el('button', { class: 'boton chico', type: 'button', onclick: async () => {
            const p = await api('POST', `/libros/${l.isbn}/activar`);
            if (!p.ok) return avisarError(p);
            avisar('exito', 'Libro reactivado.'); cargar();
          } }, 'Reactivar'),
    ]));
  }

  buscar.addEventListener('input', cargar);
  inactivos.addEventListener('change', cargar);
  contenido(el('h2', {}, 'Libros'),
            el('div', { class: 'herramientas' },
              el('label', {}, 'Buscar', buscar),
              el('label', { class: 'casilla' }, inactivos, 'Incluir dados de baja'),
              el('button', { class: 'boton', type: 'button', onclick: nuevoLibro }, 'Nuevo libro'),
              el('button', { class: 'boton secundario', type: 'button', onclick: () => zonaForm.replaceChildren(
                tarjetaCargaCsv({
                  titulo: 'Cargar libros desde un archivo CSV',
                  ruta: '/libros/carga-csv',
                  encabezado: 'isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles',
                  nota: 'Cada fila se valida antes de entrar. Las filas con errores no se cargan: quedan en la bitácora con su motivo. Un ISBN que ya existe se rechaza.',
                  alCerrar: () => zonaForm.replaceChildren(),
                  alCargar: cargar,
                })) }, 'Cargar CSV')),
            zonaForm, resultados);
  await cargar();
}

// ------------------------------------------------------------ bibliotecario: lectores

async function vistaLectores() {
  const zonaForm = el('div');
  const resultados = el('div');
  const buscar = el('input', { type: 'search', placeholder: 'Documento, nombre o correo' });

  const camposLector = (l = {}) => [
    { nombre: 'nombres', etiqueta: 'Nombres', requerido: true, valor: l.nombres },
    { nombre: 'apellidos', etiqueta: 'Apellidos', requerido: true, valor: l.apellidos },
    { nombre: 'correo', etiqueta: 'Correo', tipo: 'email', requerido: true, valor: l.correo },
    { nombre: 'telefono', etiqueta: 'Teléfono', requerido: true, valor: l.telefono },
  ];

  function nuevoLector() {
    zonaForm.replaceChildren(formulario({
      titulo: 'Nuevo lector (contraseña inicial: su documento)',
      campos: [{ nombre: 'documento', etiqueta: 'Documento', requerido: true }, ...camposLector()],
      textoBoton: 'Registrar lector',
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const r = await api('POST', '/lectores', v);
        if (!r.ok) return avisarError(r);
        avisar('exito', `Lector ${r.datos.nombres} ${r.datos.apellidos} registrado.`);
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  function editarLector(l) {
    zonaForm.replaceChildren(formulario({
      titulo: `Editar: ${l.nombres} ${l.apellidos}`,
      campos: camposLector(l),
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const r = await api('PUT', `/lectores/${l.documento}`, v);
        if (!r.ok) return avisarError(r);
        avisar('exito', 'Lector actualizado.');
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  async function verHistorial(l) {
    const r = await api('GET', `/lectores/${l.documento}/prestamos`);
    if (!r.ok) return avisarError(r);
    zonaForm.replaceChildren(el('div', { class: 'tarjeta' },
      el('h3', {}, `Historial de ${l.nombres} ${l.apellidos}`),
      tabla([
        { titulo: 'N.º', valor: (p) => p.id_prestamo },
        { titulo: 'Libro', valor: (p) => p.titulo },
        { titulo: 'Prestado', valor: (p) => fecha(p.fecha_prestamo) },
        { titulo: 'Vence', valor: (p) => fecha(p.fecha_vencimiento) },
        { titulo: 'Devuelto', valor: (p) => fecha(p.fecha_devolucion) },
        { titulo: 'Estado', valor: (p) => insignia(p.estado) },
      ], r.datos),
      el('button', { class: 'boton secundario', type: 'button', onclick: () => zonaForm.replaceChildren() }, 'Cerrar')));
  }

  async function cargar() {
    const r = await api('GET', `/lectores?q=${encodeURIComponent(buscar.value.trim())}`);
    if (!r.ok) return avisarError(r);
    resultados.replaceChildren(tabla([
      { titulo: 'Documento', valor: (l) => l.documento },
      { titulo: 'Nombre', valor: (l) => `${l.nombres} ${l.apellidos}` },
      { titulo: 'Correo', valor: (l) => l.correo },
      { titulo: 'Teléfono', valor: (l) => l.telefono },
      { titulo: 'Activos', valor: (l) => l.prestamos_activos },
      { titulo: 'En mora', valor: (l) => (l.prestamos_en_mora > 0 ? insignia('en mora') : '0') },
      { titulo: 'Cuenta', valor: (l) => insignia(l.activo ? 'activo' : 'inactivo') },
    ], r.datos, (l) => [
      el('button', { class: 'boton chico secundario', type: 'button', onclick: () => verHistorial(l) }, 'Historial'),
      el('button', { class: 'boton chico secundario', type: 'button', onclick: () => editarLector(l) }, 'Editar'),
      l.activo
        ? el('button', { class: 'boton chico peligro', type: 'button', onclick: async () => {
            if (!confirm(`¿Dar de baja a ${l.nombres}? No se borra: queda inactivo.`)) return;
            const p = await api('DELETE', `/lectores/${l.documento}`);
            if (!p.ok) return avisarError(p);
            avisar('exito', 'Lector dado de baja.'); cargar();
          } }, 'Dar de baja')
        : el('button', { class: 'boton chico', type: 'button', onclick: async () => {
            const p = await api('POST', `/lectores/${l.documento}/activar`);
            if (!p.ok) return avisarError(p);
            avisar('exito', 'Lector reactivado.'); cargar();
          } }, 'Reactivar'),
    ]));
  }

  buscar.addEventListener('input', cargar);
  contenido(el('h2', {}, 'Lectores'),
            el('div', { class: 'herramientas' },
              el('label', {}, 'Buscar', buscar),
              el('button', { class: 'boton', type: 'button', onclick: nuevoLector }, 'Nuevo lector'),
              el('button', { class: 'boton secundario', type: 'button', onclick: () => zonaForm.replaceChildren(
                tarjetaCargaCsv({
                  titulo: 'Cargar lectores desde un archivo CSV',
                  ruta: '/lectores/carga-csv',
                  encabezado: 'documento,nombres,apellidos,correo,telefono',
                  nota: 'Cada fila se valida antes de entrar. Las filas con errores no se cargan: quedan en la bitácora con su motivo. Cada lector entra con su documento como contraseña inicial.',
                  alCerrar: () => zonaForm.replaceChildren(),
                  alCargar: cargar,
                })) }, 'Cargar CSV')),
            zonaForm, resultados);
  await cargar();
}

// ------------------------------------------------------------ administrador

async function vistaCuentas() {
  const zonaForm = el('div');
  const resultados = el('div');

  function nuevaCuenta() {
    zonaForm.replaceChildren(formulario({
      titulo: 'Nueva cuenta',
      campos: [
        { nombre: 'perfil', etiqueta: 'Perfil', tipo: 'select', requerido: true,
          opciones: [['bibliotecario', 'Bibliotecario'], ['auditor', 'Auditor']] },
        { nombre: 'documento', etiqueta: 'Documento', requerido: true },
        { nombre: 'nombres', etiqueta: 'Nombres', requerido: true },
        { nombre: 'apellidos', etiqueta: 'Apellidos', requerido: true },
        { nombre: 'correo', etiqueta: 'Correo', tipo: 'email', requerido: true },
        { nombre: 'contrasena', etiqueta: 'Contraseña (mínimo 8)', tipo: 'password', requerido: true },
      ],
      textoBoton: 'Crear cuenta',
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const r = await api('POST', '/cuentas', v);
        if (!r.ok) return avisarError(r);
        avisar('exito', `Cuenta de ${r.datos.perfil} creada para ${r.datos.nombres} ${r.datos.apellidos}.`);
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  function editarCuenta(c) {
    zonaForm.replaceChildren(formulario({
      titulo: `Editar: ${c.nombres} ${c.apellidos}`,
      campos: [
        { nombre: 'nombres', etiqueta: 'Nombres', requerido: true, valor: c.nombres },
        { nombre: 'apellidos', etiqueta: 'Apellidos', requerido: true, valor: c.apellidos },
        { nombre: 'correo', etiqueta: 'Correo', tipo: 'email', requerido: true, valor: c.correo },
        { nombre: 'contrasena', etiqueta: 'Contraseña nueva (opcional, mínimo 8)', tipo: 'password' },
      ],
      alCancelar: () => zonaForm.replaceChildren(),
      alEnviar: async (v) => {
        const cuerpo = { nombres: v.nombres, apellidos: v.apellidos, correo: v.correo };
        if (v.contrasena) cuerpo.contrasena = v.contrasena;
        const r = await api('PATCH', `/cuentas/${c.id_usuario}`, cuerpo);
        if (!r.ok) return avisarError(r);
        avisar('exito', 'Cuenta actualizada.');
        zonaForm.replaceChildren();
        cargar();
      },
    }));
  }

  async function cargar() {
    const r = await api('GET', '/cuentas');
    if (!r.ok) return avisarError(r);
    resultados.replaceChildren(tabla([
      { titulo: 'Documento', valor: (c) => c.documento },
      { titulo: 'Nombre', valor: (c) => `${c.nombres} ${c.apellidos}` },
      { titulo: 'Correo', valor: (c) => c.correo },
      { titulo: 'Perfil', valor: (c) => c.perfil },
      { titulo: 'Estado', valor: (c) => insignia(c.activo ? 'activo' : 'inactivo') },
    ], r.datos, (c) => (c.perfil === 'administrador') ? el('span', { class: 'vacio' }, 'se gestiona aparte') : [
      el('button', { class: 'boton chico secundario', type: 'button', onclick: () => editarCuenta(c) }, 'Editar'),
      el('button', {
        class: `boton chico ${c.activo ? 'peligro' : ''}`, type: 'button',
        onclick: async () => {
          const p = await api('PATCH', `/cuentas/${c.id_usuario}`, { activo: !c.activo });
          if (!p.ok) return avisarError(p);
          avisar('exito', `Cuenta ${p.datos.activo ? 'activada' : 'desactivada'}.`); cargar();
        },
      }, c.activo ? 'Desactivar' : 'Activar'),
    ]));
  }

  contenido(el('h2', {}, 'Cuentas de bibliotecario y auditor'),
            el('div', { class: 'herramientas' },
              el('button', { class: 'boton', type: 'button', onclick: nuevaCuenta }, 'Nueva cuenta')),
            zonaForm, resultados);
  await cargar();
}

// ------------------------------------------------------------ auditor

const titulos = {
  isbn: 'ISBN', titulo: 'Título', prestamos: 'Préstamos', documento: 'Documento',
  nombres: 'Nombres', apellidos: 'Apellidos', devueltos: 'Libros leídos (devueltos)',
  lector: 'Lector', correo: 'Correo', telefono: 'Teléfono', copia: 'Copia',
  fecha_vencimiento: 'Vencía', dias_mora: 'Días de mora',
};

async function vistaReportes() {
  const resultados = el('div');
  const botones = el('div', { class: 'herramientas' });
  const r = await api('GET', '/reportes');
  if (!r.ok) return avisarError(r);

  async function mostrar(reporte, boton) {
    for (const b of botones.children) b.classList.add('secundario');
    boton.classList.remove('secundario');
    const d = await api('GET', `/reportes/${reporte.nombre}`);
    if (!d.ok) return avisarError(d);
    const columnas = Object.keys(d.datos[0] ?? {}).map((clave) => ({
      titulo: titulos[clave] ?? clave,
      valor: (fila) => (clave.startsWith('fecha') ? fecha(fila[clave]) : fila[clave]),
    }));
    // La "notificación de mora" es una lista con un botón que NO envía nada
    // (decisión confirmada del documento del proyecto, sección 3.1).
    const acciones = reporte.nombre === 'prestamos-mora'
      ? (fila) => el('button', {
          class: 'boton chico', type: 'button',
          onclick: () => avisar('exito', `Notificación simulada para ${fila.lector} (${fila.correo}, ${fila.telefono}): el sistema no envía correos ni SMS.`),
        }, 'Enviar notificación')
      : null;
    resultados.replaceChildren(el('h3', {}, reporte.titulo), tabla(columnas, d.datos, acciones));
  }

  for (const reporte of r.datos) {
    const boton = el('button', { class: 'boton secundario', type: 'button' }, reporte.titulo);
    boton.addEventListener('click', () => mostrar(reporte, boton));
    botones.append(boton);
  }
  contenido(el('h2', {}, 'Reportes'), botones, resultados);
  botones.firstElementChild?.click();
}

// ------------------------------------------------------------ arranque

(async function iniciar() {
  if (!sesion.token) return mostrarLogin();
  const r = await api('GET', '/sesion');
  if (r.ok) mostrarApp();
  else mostrarLogin();
})();

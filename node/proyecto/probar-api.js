// probar-api.js · Colección de pruebas de la API (Hito 5), ejecutable.
// 750006C Bases de Datos · Universidad del Valle · Grupo 9
// Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
//
// Hace las mismas peticiones de pruebas.http, compara cada código HTTP con el
// esperado y muestra ✔ o ✘. Para cada perfil hay peticiones que deben pasar
// y peticiones que deben fallar con 400, 401, 403, 404, 409 o 422.
//
// Uso (PowerShell, desde la carpeta del proyecto, con la API corriendo):
//   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/limpiar-pruebas-api.sql
//   docker compose exec node node probar-api.js
//
// Crea un libro, un lector y una cuenta de prueba (identificadores 9789999…
// y 9999…) y les hace préstamos; limpiar-pruebas-api.sql los borra para
// poder repetirla. No modifica los datos de datos-prueba.sql.

const BASE = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

const LIBRO = '9789999000001';
const LECTOR = '9999000001';
const CUENTA = '9999000002';

let pasaron = 0;
let fallaron = 0;

async function llamar(metodo, ruta, { token, cuerpo } = {}) {
  const encabezados = {};
  if (token) encabezados.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) encabezados['Content-Type'] = 'application/json';
  const respuesta = await fetch(BASE + ruta, {
    method: metodo,
    headers: encabezados,
    body: cuerpo === undefined ? undefined : (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)),
  });
  const texto = await respuesta.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { estado: respuesta.status, datos };
}

// Una prueba: hace la petición, compara el código y (si se da) una condición
// sobre el cuerpo. Devuelve el cuerpo para usarlo en las siguientes.
async function prueba(descripcion, esperado, metodo, ruta, opciones = {}, condicion) {
  const { estado, datos } = await llamar(metodo, ruta, opciones);
  let bien = estado === esperado;
  let nota = '';
  if (bien && condicion) {
    const r = condicion(datos);
    if (r !== true) { bien = false; nota = ` · falló la comprobación: ${r}`; }
  }
  let detalle = '';
  if (datos && typeof datos === 'object' && datos.error) detalle = ` · "${datos.error}"`;
  else if (Array.isArray(datos)) detalle = ` · ${datos.length} fila(s)`;
  console.log(`  ${bien ? '✔' : '✘'} ${estado} (esperado ${esperado})  ${metodo} ${ruta}  ${descripcion}${detalle}${nota}`);
  if (bien) pasaron++; else fallaron++;
  return datos;
}

function titulo(texto) {
  console.log(`\n=== ${texto}`);
}

async function login(correo, contrasena) {
  const { estado, datos } = await llamar('POST', '/login', { cuerpo: { correo, contrasena } });
  if (estado !== 200) throw new Error(`No se pudo iniciar sesión como ${correo} (${estado}): ${datos?.error}`);
  return datos;
}

// ---------------------------------------------------------------------
console.log(`Colección de pruebas de la API en ${BASE}`);

titulo('Sesión: login con bcrypt (cuentas de prueba: contraseña = documento)');
await prueba('sin datos', 400, 'POST', '/login', { cuerpo: {} });
await prueba('JSON mal formado', 400, 'POST', '/login', { cuerpo: '{"correo": ' });
await prueba('contraseña equivocada', 401, 'POST', '/login',
  { cuerpo: { correo: 'andrea.castillo@biblioteca-ejemplo.edu.co', contrasena: 'otra' } });
await prueba('correo que no existe (mismo mensaje)', 401, 'POST', '/login',
  { cuerpo: { correo: 'nadie@correo-ejemplo.edu.co', contrasena: '123456' } });
const lector = await prueba('lectora Mariana', 200, 'POST', '/login',
  { cuerpo: { correo: 'mariana.gomez@correo-ejemplo.edu.co', contrasena: '1000000001' } },
  (d) => d.perfil === 'lector' || `perfil ${d.perfil}`);
const biblio = await prueba('bibliotecaria Andrea', 200, 'POST', '/login',
  { cuerpo: { correo: 'andrea.castillo@biblioteca-ejemplo.edu.co', contrasena: '2000000001' } },
  (d) => d.perfil === 'bibliotecario' || `perfil ${d.perfil}`);
const admin = await prueba('administrador Jorge', 200, 'POST', '/login',
  { cuerpo: { correo: 'jorge.ramirez@biblioteca-ejemplo.edu.co', contrasena: '3000000001' } },
  (d) => d.perfil === 'administrador' || `perfil ${d.perfil}`);
const auditor = await prueba('auditora Lucía', 200, 'POST', '/login',
  { cuerpo: { correo: 'lucia.mendoza@biblioteca-ejemplo.edu.co', contrasena: '4000000001' } },
  (d) => d.perfil === 'auditor' || `perfil ${d.perfil}`);
if (!lector?.token || !biblio?.token || !admin?.token || !auditor?.token) {
  console.log('\nFaltan cuentas de prueba: correr datos-prueba.sql y hito5/cuentas-prueba.sql antes.');
  process.exit(1);
}
const L = lector.token, B = biblio.token, A = admin.token, U = auditor.token;
await prueba('sesión sin token', 401, 'GET', '/sesion');
await prueba('sesión de la lectora', 200, 'GET', '/sesion', { token: L },
  (d) => d.documento === '1000000001' || 'documento distinto');

// Los datos de prueba no deben existir de una corrida anterior
const previo = await llamar('GET', `/libros/${LIBRO}`, { token: B });
if (previo.estado === 200) {
  console.log('\nYa existen los datos de una corrida anterior: correr primero hito5/limpiar-pruebas-api.sql');
  process.exit(1);
}

titulo('Reportes (auditor): las 4 vistas, y nadie más');
await prueba('top 20 libros', 200, 'GET', '/reportes/top-libros', { token: U });
await prueba('lectores que más leen', 200, 'GET', '/reportes/lectores-que-mas-leen', { token: U });
await prueba('lectores morosos', 200, 'GET', '/reportes/morosos', { token: U });
await prueba('notificación de mora (con correo y teléfono)', 200, 'GET', '/reportes/prestamos-mora', { token: U },
  (d) => (d.length === 0 || ('correo' in d[0] && 'telefono' in d[0])) || 'sin correo o teléfono');
await prueba('reporte que no existe (lista blanca)', 404, 'GET', '/reportes/libros', { token: U });
await prueba('el bibliotecario no ve reportes', 403, 'GET', '/reportes/morosos', { token: B });
await prueba('el administrador no ve reportes', 403, 'GET', '/reportes/top-libros', { token: A });

titulo('Libros: catálogo (lector, bibliotecario) y gestión (bibliotecario)');
await prueba('catálogo sin sesión', 401, 'GET', '/libros');
await prueba('catálogo de la lectora, buscando "márquez"', 200, 'GET', '/libros?q=m%C3%A1rquez', { token: L },
  (d) => d.length > 0 || 'ningún libro');
await prueba('la auditora no consulta el catálogo', 403, 'GET', '/libros', { token: U });
await prueba('un libro que no existe', 404, 'GET', '/libros/9780000000099', { token: L });
await prueba('Cien años de soledad, con sus 4 copias (bibliotecario)', 200, 'GET', '/libros/9780000000001', { token: B },
  (d) => (Array.isArray(d.copias) && d.copias.length === 4) || 'no trae las 4 copias');
const libroNuevo = {
  isbn: LIBRO, titulo: 'Libro de prueba de la API', anio_publicacion: 2026,
  categoria: 'Novela', autores: ['Autora Prueba API'], ejemplares: 2,
};
await prueba('la lectora no crea libros', 403, 'POST', '/libros', { token: L, cuerpo: libroNuevo });
await prueba('crear el libro de prueba, con 2 copias', 201, 'POST', '/libros', { token: B, cuerpo: libroNuevo },
  (d) => (d.ejemplares === 2 && d.disponibles === 2) || `ejemplares ${d.ejemplares}, disponibles ${d.disponibles}`);
await prueba('el mismo ISBN otra vez', 409, 'POST', '/libros', { token: B, cuerpo: libroNuevo });
await prueba('un libro sin autores (regla: al menos uno)', 422, 'POST', '/libros',
  { token: B, cuerpo: { ...libroNuevo, isbn: '9789999000002', autores: [] } });
await prueba('ISBN de 5 dígitos (CHECK de la tabla)', 400, 'POST', '/libros',
  { token: B, cuerpo: { ...libroNuevo, isbn: '97800' } });
await prueba('faltan datos', 400, 'POST', '/libros', { token: B, cuerpo: { isbn: '9789999000003' } });
await prueba('modificar título y autores', 200, 'PUT', `/libros/${LIBRO}`,
  { token: B, cuerpo: { titulo: 'Libro de prueba de la API (2.ª ed.)', anio_publicacion: 2026,
                        categoria: 'Novela', autores: ['Autora Prueba API', 'Coautor Prueba API'] } },
  (d) => d.autores?.includes('Coautor Prueba API') || 'no cambió los autores');
await prueba('modificar un libro que no existe', 404, 'PUT', '/libros/9789999999999',
  { token: B, cuerpo: { titulo: 'X', anio_publicacion: 2000, categoria: 'Novela' } });
await prueba('agregar una copia (la 3)', 201, 'POST', `/libros/${LIBRO}/copias`, { token: B },
  (d) => d.numero_copia === 3 || `copia ${d.numero_copia}`);
await prueba('mandar la copia 3 a reparación', 200, 'PATCH', `/libros/${LIBRO}/copias/3`,
  { token: B, cuerpo: { estado: 'en_reparacion' } });
await prueba('un estado de copia inválido', 400, 'PATCH', `/libros/${LIBRO}/copias/3`,
  { token: B, cuerpo: { estado: 'perdida' } });
await prueba('dar de baja el libro', 204, 'DELETE', `/libros/${LIBRO}`, { token: B });
await prueba('darlo de baja otra vez', 404, 'DELETE', `/libros/${LIBRO}`, { token: B });
await prueba('la lectora ya no lo ve en el catálogo', 404, 'GET', `/libros/${LIBRO}`, { token: L });
await prueba('reactivarlo', 204, 'POST', `/libros/${LIBRO}/activar`, { token: B });

titulo('Lectores (bibliotecario)');
const lectorNuevo = {
  documento: LECTOR, nombres: 'Lector', apellidos: 'Prueba API',
  correo: 'lector.prueba.api@correo-ejemplo.edu.co', telefono: '3009990001',
};
await prueba('listar lectores', 200, 'GET', '/lectores', { token: B }, (d) => d.length > 0 || 'vacío');
await prueba('la lectora no lista lectores', 403, 'GET', '/lectores', { token: L });
await prueba('registrar el lector de prueba', 201, 'POST', '/lectores', { token: B, cuerpo: lectorNuevo },
  (d) => (d.activo === true && !('contrasena_hash' in d)) || 'no quedó activo o trae el hash');
await prueba('otro lector con el mismo correo', 409, 'POST', '/lectores',
  { token: B, cuerpo: { ...lectorNuevo, documento: '9999000003' } });
await prueba('teléfono con letras (CHECK de la tabla)', 400, 'POST', '/lectores',
  { token: B, cuerpo: { ...lectorNuevo, documento: '9999000003', correo: 'otro.prueba.api@correo-ejemplo.edu.co', telefono: 'abc' } });
await prueba('modificar el lector', 200, 'PUT', `/lectores/${LECTOR}`,
  { token: B, cuerpo: { ...lectorNuevo, nombres: 'Lector Modificado' } },
  (d) => d.nombres === 'Lector Modificado' || 'no cambió');
await prueba('modificar un lector que no existe', 404, 'PUT', '/lectores/9999999999',
  { token: B, cuerpo: lectorNuevo });
await prueba('su historial (vacío)', 200, 'GET', `/lectores/${LECTOR}/prestamos`, { token: B },
  (d) => d.length === 0 || `${d.length} préstamos`);
const lectorPrueba = await prueba('el lector nuevo inicia sesión (contraseña = documento)', 200, 'POST', '/login',
  { cuerpo: { correo: lectorNuevo.correo, contrasena: LECTOR } });

titulo('Préstamos y devoluciones (procedimientos del Hito 4)');
await prueba('la lectora no presta', 403, 'POST', '/prestamos', { token: L, cuerpo: { documento: LECTOR, isbn: LIBRO } });
await prueba('Juan David está en mora (regla 3.2)', 422, 'POST', '/prestamos',
  { token: B, cuerpo: { documento: '1000000004', isbn: LIBRO } });
await prueba('Camila ya tiene 3 préstamos (o está en mora)', 422, 'POST', '/prestamos',
  { token: B, cuerpo: { documento: '1000000005', isbn: LIBRO } });
await prueba('faltan datos', 400, 'POST', '/prestamos', { token: B, cuerpo: { documento: LECTOR } });
const prestamo = await prueba('prestar el libro de prueba al lector nuevo', 201, 'POST', '/prestamos',
  { token: B, cuerpo: { documento: LECTOR, isbn: LIBRO } },
  (d) => (d.estado === 'al día' && d.mensajes?.length > 0) || `estado ${d.estado}`);
await prueba('el lector ve su préstamo en /mis-prestamos', 200, 'GET', '/mis-prestamos', { token: lectorPrueba?.token },
  (d) => (d.length === 1 && d[0].id_prestamo === prestamo?.id_prestamo) || `${d.length} préstamos`);
await prueba('/mis-prestamos es solo para lectores', 403, 'GET', '/mis-prestamos', { token: B });
await prueba('préstamos abiertos', 200, 'GET', '/prestamos?estado=abiertos', { token: B });
await prueba('préstamos en mora', 200, 'GET', '/prestamos?estado=en_mora', { token: B });
await prueba('un filtro que no existe', 400, 'GET', '/prestamos?estado=raros', { token: B });
await prueba('registrar la devolución', 200, 'POST', `/prestamos/${prestamo?.id_prestamo}/devolucion`, { token: B },
  (d) => (d.estado === 'devuelto' && d.mensajes?.some((m) => m.includes('a tiempo'))) || `estado ${d.estado}`);
await prueba('devolverlo otra vez', 422, 'POST', `/prestamos/${prestamo?.id_prestamo}/devolucion`, { token: B });
await prueba('un préstamo que no existe', 404, 'POST', '/prestamos/999999/devolucion', { token: B });
await prueba('un id que no es número', 400, 'POST', '/prestamos/abc/devolucion', { token: B });
await prueba('dar de baja al lector nuevo', 204, 'DELETE', `/lectores/${LECTOR}`, { token: B });
await prueba('un lector inactivo no recibe préstamos', 422, 'POST', '/prestamos',
  { token: B, cuerpo: { documento: LECTOR, isbn: LIBRO } });
await prueba('ni puede iniciar sesión', 401, 'POST', '/login',
  { cuerpo: { correo: lectorNuevo.correo, contrasena: LECTOR } });
await prueba('reactivarlo', 204, 'POST', `/lectores/${LECTOR}/activar`, { token: B });

titulo('Cuentas de bibliotecario y auditor (administrador)');
const cuentaNueva = {
  documento: CUENTA, nombres: 'Bibliotecario', apellidos: 'Prueba API',
  correo: 'bibliotecario.prueba.api@biblioteca-ejemplo.edu.co', perfil: 'bibliotecario',
  contrasena: 'clave-segura-1',
};
await prueba('listar cuentas (sin hashes)', 200, 'GET', '/cuentas', { token: A },
  (d) => d.every((c) => !('contrasena_hash' in c) && c.perfil !== 'lector') || 'trae hashes o lectores');
await prueba('el bibliotecario no ve cuentas', 403, 'GET', '/cuentas', { token: B });
await prueba('contraseña de menos de 8 caracteres', 400, 'POST', '/cuentas',
  { token: A, cuerpo: { ...cuentaNueva, contrasena: 'corta' } });
await prueba('crear un administrador (no se permite)', 422, 'POST', '/cuentas',
  { token: A, cuerpo: { ...cuentaNueva, perfil: 'administrador' } });
const cuenta = await prueba('crear la cuenta de bibliotecario de prueba', 201, 'POST', '/cuentas',
  { token: A, cuerpo: cuentaNueva }, (d) => !('contrasena_hash' in d) || 'trae el hash');
await prueba('el mismo documento otra vez', 409, 'POST', '/cuentas', { token: A, cuerpo: cuentaNueva });
await prueba('la cuenta nueva inicia sesión', 200, 'POST', '/login',
  { cuerpo: { correo: cuentaNueva.correo, contrasena: cuentaNueva.contrasena } },
  (d) => d.perfil === 'bibliotecario' || `perfil ${d.perfil}`);
await prueba('desactivarla', 200, 'PATCH', `/cuentas/${cuenta?.id_usuario}`, { token: A, cuerpo: { activo: false } },
  (d) => d.activo === false || 'sigue activa');
await prueba('la cuenta desactivada no entra', 401, 'POST', '/login',
  { cuerpo: { correo: cuentaNueva.correo, contrasena: cuentaNueva.contrasena } });
await prueba('la cuenta de una lectora no es del administrador', 404, 'PATCH', `/cuentas/${lector.id_usuario}`,
  { token: A, cuerpo: { activo: false } });
await prueba('sin datos para cambiar', 400, 'PATCH', `/cuentas/${cuenta?.id_usuario}`, { token: A, cuerpo: {} });

titulo('Otros');
await prueba('una ruta que no existe', 404, 'GET', '/no-existe', { token: B });
await prueba('cerrar sesión', 204, 'POST', '/logout', { token: L });
await prueba('el token ya no sirve', 401, 'GET', '/sesion', { token: L });

console.log(`\n${pasaron} de ${pasaron + fallaron} pruebas dieron el código esperado.`);
process.exit(fallaron === 0 ? 0 : 1);

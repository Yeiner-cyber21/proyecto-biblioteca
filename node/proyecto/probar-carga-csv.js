// probar-carga-csv.js · Pruebas de la carga masiva desde CSV por la API (Hito 6)
// 750006C Bases de Datos · Universidad del Valle · Grupo 9
// Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
//
// Prueba POST /libros/carga-csv y POST /lectores/carga-csv: quién puede
// cargar, qué revisa la API antes de ir a la base y qué devuelve la base
// (filas cargadas, rechazadas y el motivo de cada rechazo). Compara cada
// código HTTP con el esperado y muestra ✔ o ✘, como probar-api.js.
//
// Uso (PowerShell, desde la carpeta del proyecto, con la API corriendo):
//   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/limpiar-pruebas-api.sql
//   docker compose exec node node probar-carga-csv.js
//
// Carga libros 97899990003… y lectores 99990003…; limpiar-pruebas-api.sql
// los borra para poder repetirla. No toca los datos del proyecto.

const BASE = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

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
  else if (datos && typeof datos === 'object' && 'cargadas' in datos) {
    detalle = ` · ${datos.cargadas} cargada(s), ${datos.rechazadas} rechazada(s)`;
  }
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
  return datos.token;
}

// Los motivos de los rechazos, en orden de línea, para compararlos
const motivos = (d) => d.rechazos.map((f) => `${f.linea}: ${f.motivo}`).join(' | ');

// Archivos de prueba. El de libros usa finales de línea CRLF, como los guarda Windows.
const LIBROS = [
  'isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles',
  '9789999000301,Libro de prueba API uno,Autora Prueba API CSV,Prueba API CSV,2020,2',
  '9789999000302,Libro de prueba API dos,Autora Prueba API CSV,Prueba API CSV,2021,1',
  '9789999000303,Libro de prueba API tres,Coautor Prueba API CSV,Prueba API CSV,2019,1',
  '978999900030,ISBN de doce dígitos,Autora Prueba API CSV,Prueba API CSV,2020,1',
  '9789999000301,ISBN repetido en el archivo,Autora Prueba API CSV,Prueba API CSV,2020,1',
].join('\r\n') + '\r\n';

const LECTORES = [
  'documento,nombres,apellidos,correo,telefono',
  '9999000301,Lectora,Prueba API CSV,lectora.api.csv@correo-ejemplo.edu.co,3009990101',
  '9999000302,Lector,Prueba API CSV,lector.api.csv@correo-ejemplo.edu.co,(300) 999-0102',
  '9999000301,Repetida,Prueba API CSV,repetida.api.csv@correo-ejemplo.edu.co,3009990103',
].join('\n') + '\n';

// ---------------------------------------------------------------------
console.log(`Pruebas de la carga CSV en ${BASE}`);

const B = await login('andrea.castillo@biblioteca-ejemplo.edu.co', '2000000001');
const L = await login('mariana.gomez@correo-ejemplo.edu.co', '1000000001');
const U = await login('lucia.mendoza@biblioteca-ejemplo.edu.co', '4000000001');
const A = await login('jorge.ramirez@biblioteca-ejemplo.edu.co', '3000000001');

const previo = await llamar('GET', '/libros/9789999000301', { token: B });
if (previo.estado === 200) {
  console.log('\nYa existen los datos de prueba de una corrida anterior. Antes de repetir, correr:');
  console.log('  docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/limpiar-pruebas-api.sql');
  process.exit(1);
}

titulo('Quién puede cargar: solo el bibliotecario');
const archivoLibros = { archivo: 'prueba-api-libros.csv', contenido: LIBROS };
await prueba('sin sesión', 401, 'POST', '/libros/carga-csv', { cuerpo: archivoLibros });
await prueba('la lectora no puede', 403, 'POST', '/libros/carga-csv', { token: L, cuerpo: archivoLibros });
await prueba('la auditora no puede', 403, 'POST', '/lectores/carga-csv',
  { token: U, cuerpo: { archivo: 'prueba-api-lectores.csv', contenido: LECTORES } });
await prueba('el administrador no puede', 403, 'POST', '/libros/carga-csv', { token: A, cuerpo: archivoLibros });

titulo('Lo que la API revisa antes de ir a la base');
await prueba('sin contenido', 400, 'POST', '/libros/carga-csv', { token: B, cuerpo: { archivo: 'prueba-api-x.csv' } });
await prueba('archivo en blanco', 400, 'POST', '/libros/carga-csv',
  { token: B, cuerpo: { archivo: 'prueba-api-x.csv', contenido: '  \n ' } });
await prueba('JSON mal formado', 400, 'POST', '/libros/carga-csv', { token: B, cuerpo: '{"archivo": ' });
await prueba('más de 1 MB', 413, 'POST', '/libros/carga-csv',
  { token: B, cuerpo: { archivo: 'prueba-api-grande.csv', contenido: 'x'.repeat(1100 * 1024) } });

titulo('Libros: la base valida cada fila (mismas reglas del Hito 2)');
await prueba('3 válidas y 2 con error (finales CRLF)', 200, 'POST', '/libros/carga-csv', { token: B, cuerpo: archivoLibros },
  (d) => (d.cargadas === 3 && d.rechazadas === 2
          && motivos(d) === '5: isbn no tiene 13 dígitos | 6: isbn repetido en el archivo (primera aparición: línea 2)')
         || motivos(d));
await prueba('el libro cargado está en el catálogo con sus copias', 200, 'GET', '/libros/9789999000301', { token: B },
  (d) => (d.ejemplares === 2 && d.autores === 'Autora Prueba API CSV' && d.categoria === 'Prueba Api Csv')
         || JSON.stringify(d));
await prueba('el mismo archivo otra vez: no duplica', 200, 'POST', '/libros/carga-csv', { token: B, cuerpo: archivoLibros },
  (d) => (d.cargadas === 0 && d.rechazadas === 5
          && d.rechazos.filter((f) => f.motivo === 'isbn ya existe en el catálogo').length === 4)
         || motivos(d));
await prueba('encabezado equivocado', 200, 'POST', '/libros/carga-csv',
  { token: B, cuerpo: { archivo: 'prueba-api-encabezado.csv', contenido: 'codigo,nombre\n9789999000399,Otro\n' } },
  (d) => (d.cargadas === 0 && d.rechazos[0]?.motivo.startsWith('encabezado no coincide')) || motivos(d));

titulo('Lectores: cada uno entra con su documento como contraseña inicial');
await prueba('2 válidos y 1 repetido en el archivo', 200, 'POST', '/lectores/carga-csv',
  { token: B, cuerpo: { archivo: 'prueba-api-lectores.csv', contenido: LECTORES } },
  (d) => (d.cargadas === 2 && d.rechazadas === 1
          && motivos(d) === '4: documento repetido en el archivo (primera aparición: línea 2)')
         || motivos(d));
await prueba('el teléfono quedó sin separadores', 200, 'GET', '/lectores/9999000302', { token: B },
  (d) => d.telefono === '3009990102' || d.telefono);
const nuevo = await prueba('el lector cargado inicia sesión con su documento', 200, 'POST', '/login',
  { cuerpo: { correo: 'lectora.api.csv@correo-ejemplo.edu.co', contrasena: '9999000301' } },
  (d) => d.perfil === 'lector' || `perfil ${d.perfil}`);
await prueba('y consulta el catálogo: los 3 libros cargados', 200, 'GET', '/libros?q=prueba%20api%20csv', { token: nuevo?.token },
  (d) => d.length === 3 || `${d.length} libros`);
await prueba('un correo que ya tiene otra cuenta', 200, 'POST', '/lectores/carga-csv',
  { token: B, cuerpo: { archivo: 'prueba-api-correo.csv',
    contenido: 'documento,nombres,apellidos,correo,telefono\n9999000303,Otra,Prueba API CSV,mariana.gomez@correo-ejemplo.edu.co,3009990104\n' } },
  (d) => (d.cargadas === 0 && motivos(d) === '2: correo ya registrado por otro usuario') || motivos(d));

console.log(`\n${pasaron} de ${pasaron + fallaron} pruebas dieron el código esperado.`);
process.exit(fallaron === 0 ? 0 : 1);

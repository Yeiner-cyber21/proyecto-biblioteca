// Recurso /libros: el catálogo (lector y bibliotecario) y su gestión
// (bibliotecario). Documento del proyecto, sección 3.1, punto 1.
//
// Regla de oro: los datos que llegan del cliente NUNCA se pegan dentro del
// texto del SQL. Van como parámetros ($1, $2, ...): el driver los envía
// aparte y PostgreSQL los trata siempre como valores (S24, sección 5.4).
//
// Un libro son varias filas (libro, autores, copias), así que el alta y la
// edición usan los procedimientos registrar_libro y actualizar_libro: son
// atómicos y tienen adentro la regla "todo libro tiene al menos un autor".
import { Router } from 'express';
import { requiere } from '../auth.js';
import { archivoCsv, faltantes } from '../errores.js';

export const rutasLibros = Router();

/**
 * @openapi
 * /libros:
 *   get:
 *     tags: [Libros]
 *     summary: Consultar el catálogo
 *     description: >
 *       Libros con autores, categoría, ejemplares y disponibilidad. El lector
 *       solo ve los libros activos; el bibliotecario puede incluir los dados
 *       de baja con incluir_inactivos=true.
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *         description: Texto a buscar en el título, los autores o la categoría
 *         example: márquez
 *       - in: query
 *         name: incluir_inactivos
 *         schema: { type: boolean }
 *         description: Solo bibliotecario
 *     responses:
 *       200:
 *         description: Lista de libros
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/LibroCatalogo' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasLibros.get('/libros', requiere('lector', 'bibliotecario'), async (req, res) => {
  const q = req.query.q ?? '';
  const conInactivos = req.sesion.perfil === 'bibliotecario' && req.query.incluir_inactivos === 'true';
  const { rows } = await req.db.query(
    `SELECT * FROM catalogo
     WHERE  (activo OR $2)
       AND  (titulo ILIKE '%' || $1 || '%' OR autores ILIKE '%' || $1 || '%'
             OR categoria ILIKE '%' || $1 || '%')
     ORDER BY titulo`,
    [q, conInactivos]);
  res.json(rows);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   get:
 *     tags: [Libros]
 *     summary: Consultar un libro
 *     description: >
 *       El lector recibe el libro del catálogo. El bibliotecario recibe además
 *       sus copias, con el estado de cada una y si está prestada.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *     responses:
 *       200:
 *         description: El libro
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LibroDetalle' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.get('/libros/:isbn', requiere('lector', 'bibliotecario'), async (req, res) => {
  const esBibliotecario = req.sesion.perfil === 'bibliotecario';
  const { rows } = await req.db.query(
    'SELECT * FROM catalogo WHERE isbn = $1 AND (activo OR $2)',
    [req.params.isbn, esBibliotecario]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'No existe un libro con ese ISBN' });
  }
  const libro = rows[0];
  if (esBibliotecario) {
    const { rows: copias } = await req.db.query(
      `SELECT e.numero_copia, e.estado,
              EXISTS (SELECT 1 FROM prestamo p
                      WHERE  p.isbn = e.isbn AND p.numero_copia = e.numero_copia
                        AND  p.fecha_devolucion IS NULL) AS prestada
       FROM   ejemplar e
       WHERE  e.isbn = $1
       ORDER BY e.numero_copia`, [req.params.isbn]);
    libro.copias = copias;
  }
  res.json(libro);
});

/**
 * @openapi
 * /libros:
 *   post:
 *     tags: [Libros]
 *     summary: Registrar un libro
 *     description: >
 *       Llama al procedimiento registrar_libro: crea el libro, sus autores
 *       (los que no existan) y sus copias, todo o nada. Si la categoría no
 *       existe, la crea. Solo bibliotecario.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LibroNuevo' }
 *     responses:
 *       201:
 *         description: Libro creado
 *         headers:
 *           Location: { schema: { type: string }, description: URL del libro creado }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LibroCatalogo' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasLibros.post('/libros', requiere('bibliotecario'), async (req, res) => {
  const cuerpo = req.body ?? {};
  const falta = faltantes(cuerpo, ['isbn', 'titulo', 'anio_publicacion', 'categoria', 'autores']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  if (!Array.isArray(cuerpo.autores)) {
    return res.status(400).json({ error: 'autores debe ser una lista de nombres' });
  }
  const { isbn, titulo, anio_publicacion, categoria, autores, ejemplares = 1 } = cuerpo;
  await req.db.query('CALL registrar_libro($1, $2, $3, $4, $5, $6)',
    [isbn, titulo, anio_publicacion, categoria, autores, ejemplares]);
  const { rows } = await req.db.query('SELECT * FROM catalogo WHERE isbn = $1', [isbn]);
  res.status(201).location(`/libros/${isbn}`).json(rows[0]);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   put:
 *     tags: [Libros]
 *     summary: Modificar un libro
 *     description: >
 *       Reemplaza título, año y categoría. Si se envía "autores", reemplaza
 *       también la lista de autores (al menos uno). Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LibroEdicion' }
 *     responses:
 *       200:
 *         description: Libro modificado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LibroCatalogo' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasLibros.put('/libros/:isbn', requiere('bibliotecario'), async (req, res) => {
  const cuerpo = req.body ?? {};
  const falta = faltantes(cuerpo, ['titulo', 'anio_publicacion', 'categoria']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  if (cuerpo.autores !== undefined && !Array.isArray(cuerpo.autores)) {
    return res.status(400).json({ error: 'autores debe ser una lista de nombres' });
  }
  const { titulo, anio_publicacion, categoria, autores = null } = cuerpo;
  await req.db.query('CALL actualizar_libro($1, $2, $3, $4, $5)',
    [req.params.isbn, titulo, anio_publicacion, categoria, autores]);
  const { rows } = await req.db.query('SELECT * FROM catalogo WHERE isbn = $1', [req.params.isbn]);
  res.json(rows[0]);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   delete:
 *     tags: [Libros]
 *     summary: Dar de baja un libro
 *     description: >
 *       No borra la fila: la marca como inactiva, para conservar el historial
 *       de préstamos. El rol del bibliotecario ni siquiera tiene DELETE: solo
 *       UPDATE sobre la columna activo. Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *     responses:
 *       204: { description: Libro dado de baja }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.delete('/libros/:isbn', requiere('bibliotecario'), async (req, res) => {
  const { rowCount } = await req.db.query(
    'UPDATE libro SET activo = false WHERE isbn = $1 AND activo', [req.params.isbn]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'No existe un libro activo con ese ISBN' });
  }
  res.status(204).end();
});

/**
 * @openapi
 * /libros/{isbn}/activar:
 *   post:
 *     tags: [Libros]
 *     summary: Reactivar un libro dado de baja
 *     description: Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *     responses:
 *       204: { description: Libro activo otra vez }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.post('/libros/:isbn/activar', requiere('bibliotecario'), async (req, res) => {
  const { rowCount } = await req.db.query(
    'UPDATE libro SET activo = true WHERE isbn = $1 AND NOT activo', [req.params.isbn]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'No existe un libro dado de baja con ese ISBN' });
  }
  res.status(204).end();
});

/**
 * @openapi
 * /libros/{isbn}/copias:
 *   post:
 *     tags: [Libros]
 *     summary: Agregar una copia física
 *     description: Crea la siguiente copia (numero_copia = la mayor + 1), en estado activo. Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *     responses:
 *       201:
 *         description: Copia creada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Copia' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.post('/libros/:isbn/copias', requiere('bibliotecario'), async (req, res) => {
  const { rowCount } = await req.db.query('SELECT 1 FROM libro WHERE isbn = $1', [req.params.isbn]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'No existe un libro con ese ISBN' });
  }
  const { rows } = await req.db.query(
    `INSERT INTO ejemplar (isbn, numero_copia)
     SELECT $1::varchar, coalesce(max(numero_copia), 0) + 1 FROM ejemplar WHERE isbn = $1::varchar
     RETURNING numero_copia, estado`, [req.params.isbn]);
  res.status(201).json({ ...rows[0], prestada: false });
});

/**
 * @openapi
 * /libros/{isbn}/copias/{numero}:
 *   patch:
 *     tags: [Libros]
 *     summary: Cambiar el estado de una copia
 *     description: >
 *       activo, en_reparacion o de_baja. Solo se prestan las copias activas
 *       (lo exige el trigger del Hito 4). Permiso por columna: el rol solo
 *       puede cambiar la columna estado. Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *       - { in: path, name: numero, required: true, schema: { type: integer }, example: 1 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [estado]
 *             properties:
 *               estado: { type: string, enum: [activo, en_reparacion, de_baja], example: en_reparacion }
 *     responses:
 *       200:
 *         description: Copia actualizada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Copia' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.patch('/libros/:isbn/copias/:numero', requiere('bibliotecario'), async (req, res) => {
  const { estado } = req.body ?? {};
  if (!estado) {
    return res.status(400).json({ error: 'Falta el dato: estado' });
  }
  const { rows } = await req.db.query(
    `UPDATE ejemplar SET estado = $3
     WHERE  isbn = $1 AND numero_copia = $2
     RETURNING numero_copia, estado`, [req.params.isbn, req.params.numero, estado]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'No existe esa copia del libro' });
  }
  res.json(rows[0]);
});

/**
 * @openapi
 * /libros/carga-csv:
 *   post:
 *     tags: [Libros]
 *     summary: Cargar libros desde un archivo CSV
 *     description: >
 *       Carga masiva (sección 3.1, punto 1; Hito 6). La GUI lee el archivo y
 *       envía su texto; la función cargar_libros_csv aplica la misma
 *       validación que la carga del Hito 2. Las filas válidas entran con su
 *       autor, su categoría y sus copias; las rechazadas quedan en la bitácora
 *       carga.rechazo_carga con su motivo. Un ISBN que ya existe se rechaza:
 *       la carga solo da de alta. Encabezado esperado:
 *       isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles.
 *       Solo bibliotecario.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ArchivoCsv' }
 *           example:
 *             archivo: libros.csv
 *             contenido: "isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles\n9789999000099,Libro de ejemplo,Autora de Ejemplo,Novela,2020,2\n"
 *     responses:
 *       200:
 *         description: Resultado de la carga, también cuando se rechazan todas las filas
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ResultadoCarga' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       413: { $ref: '#/components/responses/MuyGrande' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasLibros.post('/libros/carga-csv', requiere('bibliotecario'), async (req, res) => {
  const { error, archivo, contenido } = archivoCsv(req.body);
  if (error) {
    return res.status(400).json({ error });
  }
  const { rows } = await req.db.query('SELECT cargar_libros_csv($1, $2) AS resultado', [archivo, contenido]);
  res.json(rows[0].resultado);
});

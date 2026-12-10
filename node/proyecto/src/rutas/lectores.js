// Recurso /lectores: gestión de usuarios lectores (bibliotecario).
// Documento del proyecto, sección 3.1, punto 2, y sección 4.
//
// Un lector es una cuenta (tabla usuario, perfil lector, con su login) más
// su fila en lector (teléfono). El rol del bibliotecario no puede escribir
// en usuario: si pudiera, crearía cuentas de cualquier perfil. Por eso el
// alta, la edición y la baja van por procedimientos que solo tocan cuentas
// de lectores (registrar_lector, actualizar_lector, cambiar_estado_lector).
//
// La contraseña inicial es el documento (como en la carga CSV del Hito 2),
// o la que se envíe. Se convierte en hash bcrypt AQUÍ, en la API: a la base
// solo llega el hash (S24, sección 4.1).
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requiere } from '../auth.js';
import { archivoCsv, faltantes } from '../errores.js';

export const rutasLectores = Router();

/**
 * @openapi
 * /lectores:
 *   get:
 *     tags: [Lectores]
 *     summary: Listar lectores, con su situación de préstamos
 *     description: Sin contraseñas. Solo bibliotecario.
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *         description: Texto a buscar en el documento, el nombre o el correo
 *         example: gómez
 *     responses:
 *       200:
 *         description: Lista de lectores
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Lector' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasLectores.get('/lectores', requiere('bibliotecario'), async (req, res) => {
  const q = req.query.q ?? '';
  const { rows } = await req.db.query(
    `SELECT * FROM lectores_detalle
     WHERE  documento ILIKE '%' || $1 || '%'
        OR  (nombres || ' ' || apellidos) ILIKE '%' || $1 || '%'
        OR  correo ILIKE '%' || $1 || '%'
     ORDER BY apellidos, nombres`, [q]);
  res.json(rows);
});

/**
 * @openapi
 * /lectores/{documento}:
 *   get:
 *     tags: [Lectores]
 *     summary: Consultar un lector
 *     parameters:
 *       - $ref: '#/components/parameters/Documento'
 *     responses:
 *       200:
 *         description: El lector
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Lector' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.get('/lectores/:documento', requiere('bibliotecario'), async (req, res) => {
  const { rows } = await req.db.query(
    'SELECT * FROM lectores_detalle WHERE documento = $1', [req.params.documento]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'No existe un lector con ese documento' });
  }
  res.json(rows[0]);
});

/**
 * @openapi
 * /lectores:
 *   post:
 *     tags: [Lectores]
 *     summary: Registrar un lector
 *     description: >
 *       Crea la cuenta del lector (perfil lector) con el procedimiento
 *       registrar_lector. Si no se envía contraseña, la inicial es su
 *       documento, y deberá cambiarla. Solo bibliotecario.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LectorNuevo' }
 *     responses:
 *       201:
 *         description: Lector creado
 *         headers:
 *           Location: { schema: { type: string }, description: URL del lector creado }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Lector' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasLectores.post('/lectores', requiere('bibliotecario'), async (req, res) => {
  const cuerpo = req.body ?? {};
  const falta = faltantes(cuerpo, ['documento', 'nombres', 'apellidos', 'correo', 'telefono']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  const { documento, nombres, apellidos, correo, telefono } = cuerpo;
  const contrasena = cuerpo.contrasena ?? String(documento);
  if (typeof contrasena !== 'string' || contrasena.length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
  }
  const hash = await bcrypt.hash(contrasena, 10);     // 10 = costo; el salt va dentro del hash
  await req.db.query('CALL registrar_lector($1, $2, $3, $4, $5, $6)',
    [documento, nombres, apellidos, correo, telefono, hash]);
  const { rows } = await req.db.query(
    'SELECT * FROM lectores_detalle WHERE documento = $1', [documento]);
  res.status(201).location(`/lectores/${documento}`).json(rows[0]);
});

/**
 * @openapi
 * /lectores/{documento}:
 *   put:
 *     tags: [Lectores]
 *     summary: Modificar los datos de un lector
 *     parameters:
 *       - $ref: '#/components/parameters/Documento'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LectorEdicion' }
 *     responses:
 *       200:
 *         description: Lector modificado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Lector' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasLectores.put('/lectores/:documento', requiere('bibliotecario'), async (req, res) => {
  const cuerpo = req.body ?? {};
  const falta = faltantes(cuerpo, ['nombres', 'apellidos', 'correo', 'telefono']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  const { nombres, apellidos, correo, telefono } = cuerpo;
  await req.db.query('CALL actualizar_lector($1, $2, $3, $4, $5)',
    [req.params.documento, nombres, apellidos, correo, telefono]);
  const { rows } = await req.db.query(
    'SELECT * FROM lectores_detalle WHERE documento = $1', [req.params.documento]);
  res.json(rows[0]);
});

/**
 * @openapi
 * /lectores/{documento}:
 *   delete:
 *     tags: [Lectores]
 *     summary: Dar de baja un lector (inactivar)
 *     description: >
 *       No borra la cuenta: la inactiva, para conservar su historial. Un
 *       lector inactivo no puede iniciar sesión ni recibir préstamos.
 *     parameters:
 *       - $ref: '#/components/parameters/Documento'
 *     responses:
 *       204: { description: Lector dado de baja }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.delete('/lectores/:documento', requiere('bibliotecario'), async (req, res) => {
  await req.db.query('CALL cambiar_estado_lector($1, false)', [req.params.documento]);
  res.status(204).end();
});

/**
 * @openapi
 * /lectores/{documento}/activar:
 *   post:
 *     tags: [Lectores]
 *     summary: Reactivar un lector dado de baja
 *     parameters:
 *       - $ref: '#/components/parameters/Documento'
 *     responses:
 *       204: { description: Lector activo otra vez }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.post('/lectores/:documento/activar', requiere('bibliotecario'), async (req, res) => {
  await req.db.query('CALL cambiar_estado_lector($1, true)', [req.params.documento]);
  res.status(204).end();
});

/**
 * @openapi
 * /lectores/{documento}/prestamos:
 *   get:
 *     tags: [Lectores]
 *     summary: Historial de préstamos de un lector (bibliotecario)
 *     description: >
 *       Solo bibliotecario. Un lector ve SU historial en GET /mis-prestamos:
 *       si pudiera usar esta ruta, le bastaría cambiar el documento de la URL
 *       para ver el de otra persona.
 *     parameters:
 *       - $ref: '#/components/parameters/Documento'
 *     responses:
 *       200:
 *         description: Préstamos del lector, del más reciente al más antiguo
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/PrestamoHistorial' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.get('/lectores/:documento/prestamos', requiere('bibliotecario'), async (req, res) => {
  const { rowCount } = await req.db.query(
    'SELECT 1 FROM lectores_detalle WHERE documento = $1', [req.params.documento]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'No existe un lector con ese documento' });
  }
  const { rows } = await req.db.query('SELECT * FROM historial_lector($1)', [req.params.documento]);
  res.json(rows);
});

/**
 * @openapi
 * /lectores/carga-csv:
 *   post:
 *     tags: [Lectores]
 *     summary: Cargar lectores desde un archivo CSV
 *     description: >
 *       Carga masiva (sección 3.1, punto 2; Hito 6), con la misma validación
 *       que la carga del Hito 2 (función cargar_lectores_csv). Cada lector
 *       válido queda con su documento como contraseña inicial, guardada como
 *       hash bcrypt. Un documento o un correo que ya existe se rechaza. Las
 *       filas rechazadas quedan en carga.rechazo_carga con su motivo.
 *       Encabezado esperado: documento,nombres,apellidos,correo,telefono.
 *       Solo bibliotecario.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ArchivoCsv' }
 *           example:
 *             archivo: lectores.csv
 *             contenido: "documento,nombres,apellidos,correo,telefono\n9999000099,Ana,Ruiz Gómez,ana.ruiz@correo-ejemplo.edu.co,3009990099\n"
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
rutasLectores.post('/lectores/carga-csv', requiere('bibliotecario'), async (req, res) => {
  const { error, archivo, contenido } = archivoCsv(req.body);
  if (error) {
    return res.status(400).json({ error });
  }
  const { rows } = await req.db.query('SELECT cargar_lectores_csv($1, $2) AS resultado', [archivo, contenido]);
  res.json(rows[0].resultado);
});

// Recursos /prestamos y /mis-prestamos: el mostrador (bibliotecario) y el
// historial del lector. Documento del proyecto, sección 3.1, puntos 4 y 5.
//
// El préstamo y la devolución NO se hacen con INSERT ni UPDATE desde aquí:
// se llaman los procedimientos del Hito 4, registrar_prestamo y
// registrar_devolucion, que validan las reglas de la sección 3.2 dentro de
// la base y son la única puerta a la tabla (SECURITY DEFINER). Si una regla
// falla, el procedimiento (o el trigger prestamo_validar) lanza RAISE
// EXCEPTION, y errores.js lo convierte en un 422 con su mensaje.
import { Router } from 'express';
import { requiere } from '../auth.js';
import { enTransaccion } from '../db.js';
import { faltantes } from '../errores.js';

export const rutasPrestamos = Router();

const filtros = {
  abiertos: "fecha_devolucion IS NULL",
  en_mora: "estado = 'en mora'",
  devueltos: "fecha_devolucion IS NOT NULL",
};

/**
 * @openapi
 * /prestamos:
 *   get:
 *     tags: [Préstamos]
 *     summary: Listar préstamos
 *     description: Con el estado calculado (al día, en mora, devuelto). Solo bibliotecario.
 *     parameters:
 *       - in: query
 *         name: estado
 *         schema: { type: string, enum: [abiertos, en_mora, devueltos] }
 *         description: Sin este parámetro, todos
 *       - in: query
 *         name: documento
 *         schema: { type: string }
 *         description: Solo los de un lector
 *     responses:
 *       200:
 *         description: Lista de préstamos
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Prestamo' }
 *       400: { $ref: '#/components/responses/Invalido' }
 */
rutasPrestamos.get('/prestamos', requiere('bibliotecario'), async (req, res) => {
  const { estado, documento } = req.query;
  if (estado !== undefined && !filtros[estado]) {
    return res.status(400).json({ error: 'estado debe ser abiertos, en_mora o devueltos' });
  }
  // El filtro de estado sale de la lista blanca "filtros", nunca del cliente
  const condicion = estado ? filtros[estado] : 'true';
  const { rows } = await req.db.query(
    `SELECT * FROM prestamos_detalle
     WHERE  ${condicion}
       AND  ($1::varchar IS NULL OR documento = $1)
     ORDER BY id_prestamo DESC`, [documento ?? null]);
  res.json(rows);
});

/**
 * @openapi
 * /prestamos/{id}:
 *   get:
 *     tags: [Préstamos]
 *     summary: Consultar un préstamo
 *     parameters:
 *       - $ref: '#/components/parameters/IdPrestamo'
 *     responses:
 *       200:
 *         description: El préstamo
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Prestamo' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasPrestamos.get('/prestamos/:id', requiere('bibliotecario'), async (req, res) => {
  const { rows } = await req.db.query(
    'SELECT * FROM prestamos_detalle WHERE id_prestamo = $1', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'No existe ese préstamo' });
  }
  res.json(rows[0]);
});

/**
 * @openapi
 * /prestamos:
 *   post:
 *     tags: [Préstamos]
 *     summary: Registrar un préstamo
 *     description: >
 *       Llama al procedimiento registrar_prestamo del Hito 4 con el documento
 *       del lector, el ISBN y el documento del bibliotecario de la SESIÓN.
 *       El procedimiento escoge una copia libre y pone el plazo de 14 días.
 *       Responde 422 si se viola una regla: lector en mora, con 3 préstamos
 *       activos o inactivo; libro de baja o sin copias libres. Solo bibliotecario.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [documento, isbn]
 *             properties:
 *               documento: { type: string, example: '1000000001' }
 *               isbn: { type: string, example: '9780000000019' }
 *     responses:
 *       201:
 *         description: Préstamo registrado
 *         headers:
 *           Location: { schema: { type: string }, description: URL del préstamo }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/PrestamoConMensajes' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasPrestamos.post('/prestamos', requiere('bibliotecario'), async (req, res) => {
  const falta = faltantes(req.body, ['documento', 'isbn']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  const { documento, isbn } = req.body;
  // En una sola conexión: el CALL y currval (el número que acaba de crear
  // el procedimiento en ESTA sesión), como una transacción.
  const { resultado, mensajes } = await enTransaccion(req.db, async (cliente) => {
    await cliente.query('CALL registrar_prestamo($1, $2, $3)',
      [documento, isbn, req.sesion.documento]);
    const { rows: [{ id }] } = await cliente.query(
      "SELECT currval('prestamo_id_prestamo_seq')::integer AS id");
    const { rows } = await cliente.query(
      'SELECT * FROM prestamos_detalle WHERE id_prestamo = $1', [id]);
    return rows[0];
  });
  res.status(201).location(`/prestamos/${resultado.id_prestamo}`).json({ ...resultado, mensajes });
});

/**
 * @openapi
 * /prestamos/{id}/devolucion:
 *   post:
 *     tags: [Préstamos]
 *     summary: Registrar la devolución de un préstamo
 *     description: >
 *       Llama al procedimiento registrar_devolucion del Hito 4. La devolución
 *       es una ACCIÓN sobre un préstamo existente (no lo reemplaza ni lo
 *       borra: es historia), por eso es POST sobre una sub-ruta. En
 *       "mensajes" vienen sus efectos: días de retraso, copias libres y si el
 *       lector queda al día. Repetirla da 422. Solo bibliotecario.
 *     parameters:
 *       - $ref: '#/components/parameters/IdPrestamo'
 *     responses:
 *       200:
 *         description: Préstamo devuelto
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/PrestamoConMensajes' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasPrestamos.post('/prestamos/:id/devolucion', requiere('bibliotecario'), async (req, res) => {
  const { rowCount } = await req.db.query(
    'SELECT 1 FROM prestamos_detalle WHERE id_prestamo = $1', [req.params.id]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'No existe ese préstamo' });
  }
  const { resultado, mensajes } = await enTransaccion(req.db, async (cliente) => {
    await cliente.query('CALL registrar_devolucion($1)', [req.params.id]);
    const { rows } = await cliente.query(
      'SELECT * FROM prestamos_detalle WHERE id_prestamo = $1', [req.params.id]);
    return rows[0];
  });
  res.json({ ...resultado, mensajes });
});

/**
 * @openapi
 * /mis-prestamos:
 *   get:
 *     tags: [Préstamos]
 *     summary: Historial del lector que inició sesión
 *     description: >
 *       Sus préstamos con su estado, incluida su mora (sección 4). El
 *       documento sale de la SESIÓN, nunca de la URL: así un lector no puede
 *       ver el historial de otro. Solo lector.
 *     responses:
 *       200:
 *         description: Préstamos del lector, del más reciente al más antiguo
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/PrestamoHistorial' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasPrestamos.get('/mis-prestamos', requiere('lector'), async (req, res) => {
  const { rows } = await req.db.query('SELECT * FROM historial_lector($1)', [req.sesion.documento]);
  res.json(rows);
});

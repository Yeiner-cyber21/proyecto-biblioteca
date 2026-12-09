// Recurso /cuentas: cuentas de bibliotecario y auditor (administrador).
// Documento del proyecto, sección 3.1, punto 3, y sección 4.
//
// El administrador las lee por la vista "cuentas", que no tiene la columna
// del hash, y las crea o modifica con los procedimientos crear_cuenta y
// actualizar_cuenta, que solo aceptan cuentas de bibliotecario o auditor
// (decisión del grupo: los administradores se crean a mano, como curso).
// La contraseña llega en claro por HTTP (en producción iría sobre HTTPS), se
// convierte en hash AQUÍ y a la base solo llega el hash.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requiere } from '../auth.js';
import { faltantes } from '../errores.js';

export const rutasCuentas = Router();

const MINIMO_CLAVE = 8;

/**
 * @openapi
 * /cuentas:
 *   get:
 *     tags: [Cuentas]
 *     summary: Listar las cuentas de bibliotecario, auditor y administrador
 *     description: Sin hashes y sin las cuentas de lectores. Solo administrador.
 *     parameters:
 *       - in: query
 *         name: perfil
 *         schema: { type: string, enum: [bibliotecario, auditor, administrador] }
 *     responses:
 *       200:
 *         description: Lista de cuentas
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Cuenta' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasCuentas.get('/cuentas', requiere('administrador'), async (req, res) => {
  const { rows } = await req.db.query(
    `SELECT * FROM cuentas
     WHERE  $1::varchar IS NULL OR perfil = $1
     ORDER BY perfil, apellidos, nombres`, [req.query.perfil ?? null]);
  res.json(rows);
});

/**
 * @openapi
 * /cuentas:
 *   post:
 *     tags: [Cuentas]
 *     summary: Crear una cuenta de bibliotecario o de auditor
 *     description: >
 *       La contraseña (mínimo 8 caracteres) se guarda como hash bcrypt con su
 *       propio salt: dos cuentas con la misma contraseña tienen hashes
 *       distintos. La respuesta no incluye el hash. Solo administrador.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CuentaNueva' }
 *     responses:
 *       201:
 *         description: Cuenta creada
 *         headers:
 *           Location: { schema: { type: string }, description: URL de la cuenta }
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Cuenta' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasCuentas.post('/cuentas', requiere('administrador'), async (req, res) => {
  const cuerpo = req.body ?? {};
  const falta = faltantes(cuerpo, ['documento', 'nombres', 'apellidos', 'correo', 'perfil', 'contrasena']);
  if (falta.length > 0) {
    return res.status(400).json({ error: `Faltan datos: ${falta.join(', ')}` });
  }
  const { documento, nombres, apellidos, correo, perfil, contrasena } = cuerpo;
  if (typeof contrasena !== 'string' || contrasena.length < MINIMO_CLAVE) {
    return res.status(400).json({ error: `La contraseña debe tener al menos ${MINIMO_CLAVE} caracteres` });
  }
  const hash = await bcrypt.hash(contrasena, 10);     // 10 = costo; el salt va dentro del hash
  const { rows: [{ p_id_usuario: id }] } = await req.db.query(
    'CALL crear_cuenta($1, $2, $3, $4, $5, $6, NULL)',
    [documento, nombres, apellidos, correo, perfil, hash]);
  const { rows } = await req.db.query('SELECT * FROM cuentas WHERE id_usuario = $1', [id]);
  res.status(201).location(`/cuentas/${id}`).json(rows[0]);
});

/**
 * @openapi
 * /cuentas/{id}:
 *   patch:
 *     tags: [Cuentas]
 *     summary: Editar, activar o desactivar una cuenta, o ponerle contraseña nueva
 *     description: >
 *       Solo cuentas de bibliotecario o auditor. Los campos que no se envían
 *       no cambian. Con una contraseña nueva, la cuenta deberá cambiarla en su
 *       próximo ingreso. Una cuenta desactivada no puede iniciar sesión.
 *       Solo administrador.
 *     parameters:
 *       - $ref: '#/components/parameters/IdCuenta'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CuentaEdicion' }
 *     responses:
 *       200:
 *         description: Cuenta actualizada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Cuenta' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasCuentas.patch('/cuentas/:id', requiere('administrador'), async (req, res) => {
  const { nombres = null, apellidos = null, correo = null, activo = null, contrasena = null } = req.body ?? {};
  if (activo !== null && typeof activo !== 'boolean') {
    return res.status(400).json({ error: 'activo debe ser true o false' });
  }
  if ([nombres, apellidos, correo, activo, contrasena].every((v) => v === null)) {
    return res.status(400).json({ error: 'No se envió ningún dato para cambiar' });
  }
  let hash = null;
  if (contrasena !== null) {
    if (typeof contrasena !== 'string' || contrasena.length < MINIMO_CLAVE) {
      return res.status(400).json({ error: `La contraseña debe tener al menos ${MINIMO_CLAVE} caracteres` });
    }
    hash = await bcrypt.hash(contrasena, 10);
  }
  await req.db.query('CALL actualizar_cuenta($1, $2, $3, $4, $5, $6)',
    [req.params.id, nombres, apellidos, correo, activo, hash]);
  const { rows } = await req.db.query('SELECT * FROM cuentas WHERE id_usuario = $1', [req.params.id]);
  res.json(rows[0]);
});

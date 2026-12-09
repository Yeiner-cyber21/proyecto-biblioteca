// Login y control de acceso por perfil (S24, sección 9).
//
// Autenticación: POST /login recibe correo y contraseña. Con el pool del rol
// g9_autenticador (que solo puede ejecutar cuenta_para_login) se trae el
// hash bcrypt de la cuenta, y bcrypt.compare lo compara con la contraseña.
// La contraseña nunca se guarda ni viaja a la base.
//
// Sesión simple (el proyecto no exige JWT ni OAuth, sección 6.3): un token
// al azar guardado en memoria con el perfil. El cliente lo manda en cada
// petición como "Authorization: Bearer <token>". Si el servidor se
// reinicia, las sesiones se pierden y hay que volver a entrar.
//
// Autorización: el middleware requiere(...) deja pasar solo a los perfiles
// indicados y pone en req.db el pool del rol de PostgreSQL de ese perfil.
// Son dos capas: si una ruta se programa mal, la base responde
// "permission denied" (403) en vez de obedecer.
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { pools } from './db.js';

const sesiones = new Map();   // token → { id_usuario, documento, nombre, perfil }

export const rutasAuth = Router();

/**
 * @openapi
 * /login:
 *   post:
 *     tags: [Sesión]
 *     summary: Iniciar sesión
 *     description: >
 *       Verifica correo y contraseña contra el hash bcrypt guardado y devuelve
 *       un token. El mismo mensaje de error si el correo no existe o si la
 *       contraseña no coincide, para no revelar qué cuentas existen.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [correo, contrasena]
 *             properties:
 *               correo: { type: string, example: andrea.castillo@biblioteca-ejemplo.edu.co }
 *               contrasena: { type: string, example: '2000000001' }
 *     responses:
 *       200:
 *         description: Sesión iniciada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sesion' }
 *       400: { $ref: '#/components/responses/Invalido' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
rutasAuth.post('/login', async (req, res) => {
  const { correo, contrasena } = req.body ?? {};
  if (typeof correo !== 'string' || typeof contrasena !== 'string' || !correo || !contrasena) {
    return res.status(400).json({ error: 'Se requieren correo y contrasena' });
  }
  const { rows } = await pools.autenticador.query(
    `SELECT id_usuario, documento, nombres, apellidos, perfil, contrasena_hash,
            debe_cambiar_contrasena
     FROM   cuenta_para_login($1)`, [correo]);

  const cuenta = rows[0];
  if (!cuenta || !(await bcrypt.compare(contrasena, cuenta.contrasena_hash))) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  }

  const token = randomUUID();
  const sesion = {
    id_usuario: cuenta.id_usuario,
    documento: cuenta.documento,
    nombre: `${cuenta.nombres} ${cuenta.apellidos}`,
    perfil: cuenta.perfil,
    debe_cambiar_contrasena: cuenta.debe_cambiar_contrasena,
  };
  sesiones.set(token, sesion);
  res.json({ token, ...sesion });
});

/**
 * @openapi
 * /sesion:
 *   get:
 *     tags: [Sesión]
 *     summary: Datos de la sesión actual
 *     description: Quién está conectado y con qué perfil. Cualquier perfil.
 *     responses:
 *       200:
 *         description: La sesión
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sesion' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
rutasAuth.get('/sesion', requiere('lector', 'bibliotecario', 'administrador', 'auditor'),
  (req, res) => res.json(req.sesion));

/**
 * @openapi
 * /logout:
 *   post:
 *     tags: [Sesión]
 *     summary: Cerrar sesión
 *     responses:
 *       204: { description: Sesión cerrada }
 */
rutasAuth.post('/logout', (req, res) => {
  sesiones.delete(tokenDe(req));
  res.status(204).end();
});

function tokenDe(req) {
  const [tipo, token] = (req.get('Authorization') ?? '').split(' ');
  return tipo === 'Bearer' ? token : undefined;
}

// Middleware de autorización: 401 sin sesión, 403 con otro perfil. Deja en
// req.sesion quién es (el documento de un lector sale de aquí, NUNCA de la
// URL) y en req.db el pool de su rol.
export function requiere(...perfiles) {
  return (req, res, next) => {
    const sesion = sesiones.get(tokenDe(req));
    if (!sesion) {
      return res.status(401).json({ error: 'Debe iniciar sesión' });
    }
    if (!perfiles.includes(sesion.perfil)) {
      return res.status(403).json({ error: `El perfil ${sesion.perfil} no puede hacer esta operación` });
    }
    req.sesion = sesion;
    req.db = pools[sesion.perfil];
    next();
  };
}

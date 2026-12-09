// Recurso /reportes: los cuatro reportes del proyecto (sección 3.1, punto 6),
// en solo lectura, para el auditor (sección 4).
//
// Cada reporte es una VISTA (objetos-api.sql). El rol g9_auditor solo tiene
// SELECT sobre esas cuatro vistas: no puede leer ninguna tabla.
//
// El nombre de una vista NO se puede pasar como parámetro $1 (los
// parámetros son valores, no nombres): se elige de una LISTA BLANCA, y lo
// que manda el cliente solo sirve como llave para buscarlo (S24, sección 5.4).
import { Router } from 'express';
import { requiere } from '../auth.js';

export const rutasReportes = Router();

const reportes = {
  'top-libros': {
    titulo: 'Los 20 libros más prestados (con empates en el puesto 20)',
    sql: 'SELECT * FROM reporte_top_libros ORDER BY prestamos DESC, titulo',
  },
  'lectores-que-mas-leen': {
    titulo: 'El o los lectores que más han leído (préstamos devueltos)',
    sql: 'SELECT * FROM reporte_mas_lectores ORDER BY apellidos, nombres',
  },
  'morosos': {
    titulo: 'Lectores morosos (al menos un préstamo vencido y sin devolver)',
    sql: 'SELECT * FROM reporte_morosos ORDER BY apellidos, nombres',
  },
  'prestamos-mora': {
    titulo: 'Notificación de préstamos en mora (nombre, correo y teléfono)',
    sql: 'SELECT * FROM reporte_prestamos_mora ORDER BY dias_mora DESC, lector',
  },
};

/**
 * @openapi
 * /reportes:
 *   get:
 *     tags: [Reportes]
 *     summary: Listar los reportes disponibles
 *     description: Solo auditor.
 *     responses:
 *       200:
 *         description: Nombre y título de cada reporte
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasReportes.get('/reportes', requiere('auditor'), (req, res) => {
  res.json(Object.entries(reportes).map(([nombre, { titulo }]) => ({ nombre, titulo })));
});

/**
 * @openapi
 * /reportes/{nombre}:
 *   get:
 *     tags: [Reportes]
 *     summary: Consultar un reporte
 *     description: >
 *       prestamos-mora es la lista de la "notificación de mora" (sección 3.1):
 *       la GUI la muestra con un botón "Enviar notificación" que no envía nada
 *       (decisión confirmada del documento del proyecto). Solo auditor.
 *     parameters:
 *       - in: path
 *         name: nombre
 *         required: true
 *         schema:
 *           type: string
 *           enum: [top-libros, lectores-que-mas-leen, morosos, prestamos-mora]
 *     responses:
 *       200: { description: Filas del reporte }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasReportes.get('/reportes/:nombre', requiere('auditor'), async (req, res) => {
  const reporte = reportes[req.params.nombre];
  if (!reporte) {
    return res.status(404).json({ error: `No existe el reporte ${req.params.nombre}` });
  }
  const { rows } = await req.db.query(reporte.sql);
  res.json(rows);
});

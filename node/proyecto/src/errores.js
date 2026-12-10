// Traducción de los errores de PostgreSQL a códigos HTTP (S24, sección 8.4).
//
// La base ya valida (restricciones, procedimientos, trigger, permisos): la
// API no repite esas reglas, solo traduce el error. Al cliente se le da un
// mensaje entendible, sin los detalles internos de la base (nombres de
// tablas, consultas): el detalle completo queda en la consola del servidor.
// Cada error de PostgreSQL trae un código SQLSTATE de cinco caracteres en
// err.code (tabla completa: "Appendix A. PostgreSQL Error Codes").

// Mensajes para las restricciones del esquema (01_esquema.sql), por nombre
const porRestriccion = {
  usuario_documento_key:        'Ya existe una cuenta con ese documento',
  usuario_correo_key:           'Ya existe una cuenta con ese correo',
  libro_pkey:                   'Ya existe un libro con ese ISBN',
  ejemplar_pkey:                'Ya existe esa copia del libro',
  ux_prestamo_ejemplar_abierto: 'Esa copia ya tiene un préstamo abierto',
  ck_usuario_documento:         'El documento debe tener entre 6 y 15 dígitos',
  ck_usuario_correo_formato:    'El correo no tiene un formato válido',
  ck_usuario_nombres:           'Los nombres no pueden estar vacíos',
  ck_usuario_apellidos:         'Los apellidos no pueden estar vacíos',
  ck_usuario_hash_bcrypt:       'La contraseña no se pudo guardar como hash bcrypt',
  ck_lector_telefono:           'El teléfono debe tener entre 7 y 15 dígitos',
  ck_libro_isbn:                'El ISBN debe tener exactamente 13 dígitos',
  ck_libro_titulo:              'El título no puede estar vacío',
  ck_libro_anio:                'El año de publicación debe estar entre 1450 y 2100',
  ck_ejemplar_estado:           'El estado de una copia debe ser activo, en_reparacion o de_baja',
  ck_categoria_nombre:          'La categoría no puede estar vacía',
  ck_autor_nombre:              'El nombre de un autor no puede estar vacío',
};

const porCodigo = {
  '23505': [409, 'Ya existe un registro con ese valor'],              // unique_violation
  '23503': [409, 'El registro se relaciona con otro que no existe o que lo usa'], // foreign_key_violation
  '23514': [400, 'Un valor no cumple una regla de la tabla'],          // check_violation
  '23502': [400, 'Falta un dato obligatorio'],                         // not_null_violation
  '22P02': [400, 'Un valor no tiene el formato esperado'],             // invalid_text_representation
  '22003': [400, 'Un número está fuera del rango permitido'],          // numeric_value_out_of_range
  '22001': [400, 'Un texto es más largo de lo permitido'],             // string_data_right_truncation
  '22007': [400, 'Una fecha no tiene el formato esperado'],            // invalid_datetime_format
  '22008': [400, 'Una fecha está fuera de rango'],                     // datetime_field_overflow
  '42501': [403, 'El perfil no tiene permiso en la base de datos para esta operación'], // insufficient_privilege
};

export function manejarError(err, req, res, _next) {
  // JSON mal formado en el cuerpo de la petición
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo no es un JSON válido' });
  }
  // Cuerpo de más de 1 MB (app.js), por ejemplo un CSV demasiado grande
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El archivo es demasiado grande: el máximo es 1 MB' });
  }
  // RAISE EXCEPTION de un procedimiento o del trigger (P0001): es una regla
  // de negocio, y su mensaje ya está escrito para personas.
  if (err.code === 'P0001') {
    return res.status(422).json({ error: err.message });
  }
  // "No existe": los procedimientos del Hito 5 lo lanzan como no_data_found
  if (err.code === 'P0002') {
    return res.status(404).json({ error: err.message });
  }
  const conocido = porCodigo[err.code];
  if (conocido) {
    const [estado, generico] = conocido;
    let mensaje = porRestriccion[err.constraint] ?? generico;
    if (err.code === '23502' && err.column) mensaje = `Falta el dato obligatorio: ${err.column}`;
    if (estado === 403) console.warn('[403 de la base]', err.message);
    return res.status(estado).json({ error: mensaje });
  }
  // Cualquier otra cosa es un error del servidor: se registra completo en la
  // consola, pero al cliente no se le muestran detalles internos.
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
}

// Datos obligatorios del cuerpo: responde 400 antes de ir a la base
export function faltantes(cuerpo, campos) {
  return campos.filter((c) => cuerpo?.[c] === undefined || cuerpo?.[c] === null || cuerpo?.[c] === '');
}

// Cuerpo de una carga CSV (Hito 6): { archivo, contenido }, donde contenido
// es el texto del archivo que leyó la GUI. Devuelve { error } o los datos.
export function archivoCsv(cuerpo) {
  const falta = faltantes(cuerpo, ['archivo', 'contenido']);
  if (falta.length > 0) return { error: `Faltan datos: ${falta.join(', ')}` };
  const { archivo, contenido } = cuerpo;
  if (typeof archivo !== 'string' || typeof contenido !== 'string') {
    return { error: 'archivo y contenido deben ser texto' };
  }
  const nombre = archivo.trim();
  if (nombre === '' || nombre.length > 200) {
    return { error: 'El nombre del archivo debe tener entre 1 y 200 caracteres' };
  }
  if (contenido.trim() === '') return { error: 'El archivo está vacío' };
  return { archivo: nombre, contenido };
}

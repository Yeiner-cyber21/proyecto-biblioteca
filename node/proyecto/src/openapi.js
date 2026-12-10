// Documentación OpenAPI 3 (S24, sección 10): swagger-jsdoc arma el documento
// a partir de esta definición general y de los comentarios @openapi que
// están encima de cada ruta. Scalar (en app.js) lo muestra como una página
// interactiva en /docs, y el JSON queda en /openapi.json.
import swaggerJSDoc from 'swagger-jsdoc';
import { fileURLToPath } from 'node:url';

const archivos = [
  fileURLToPath(new URL('./auth.js', import.meta.url)),
  fileURLToPath(new URL('./rutas/*.js', import.meta.url)),
];

function respuesta(descripcion) {
  return {
    description: descripcion,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  };
}

const fecha = { type: 'string', format: 'date', example: '2026-12-10' };

export const especificacion = swaggerJSDoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'API de la Biblioteca · Grupo 9',
      version: '1.0.0',
      description: [
        'API REST del proyecto integrador (750006C Bases de Datos, Universidad del Valle).',
        'Grupo 9: Eisin Yeiner Tobar Bravo y Giovanny Mora Segura.',
        '',
        'Es la única vía de acceso a los datos: la GUI solo habla con esta API, y la API se',
        'conecta a PostgreSQL con el rol de cada perfil (g9_lector, g9_bibliotecario,',
        'g9_administrador, g9_auditor; el login usa g9_autenticador). Ninguno es superusuario.',
        '',
        '**Para probar:** `POST /login` con una de estas cuentas (contraseña = documento),',
        'copiar el `token` y ponerlo como Bearer en la autenticación de las demás peticiones.',
        '',
        '| Perfil | Correo | Contraseña |',
        '|---|---|---|',
        '| lector | mariana.gomez@correo-ejemplo.edu.co | 1000000001 |',
        '| bibliotecario | andrea.castillo@biblioteca-ejemplo.edu.co | 2000000001 |',
        '| administrador | jorge.ramirez@biblioteca-ejemplo.edu.co | 3000000001 |',
        '| auditor | lucia.mendoza@biblioteca-ejemplo.edu.co | 4000000001 |',
        '',
        'Códigos de error: 400 datos inválidos · 401 sin sesión o credenciales malas ·',
        '403 el perfil no puede · 404 no existe · 409 choca con datos existentes ·',
        '422 viola una regla de negocio de la base (el mensaje dice cuál).',
      ].join('\n'),
    },
    servers: [{ url: '/' }],
    security: [{ token: [] }],
    tags: [
      { name: 'Sesión', description: 'Login con bcrypt y token de sesión' },
      { name: 'Libros', description: 'Catálogo (lector y bibliotecario) y gestión de libros y copias (bibliotecario)' },
      { name: 'Lectores', description: 'Gestión de usuarios lectores (bibliotecario)' },
      { name: 'Préstamos', description: 'Préstamos y devoluciones con los procedimientos del Hito 4' },
      { name: 'Reportes', description: 'Los cuatro reportes del proyecto (auditor)' },
      { name: 'Cuentas', description: 'Cuentas de bibliotecario y auditor (administrador)' },
    ],
    components: {
      securitySchemes: {
        token: { type: 'http', scheme: 'bearer' },
      },
      parameters: {
        Isbn: {
          in: 'path', name: 'isbn', required: true,
          schema: { type: 'string', pattern: '^[0-9]{13}$' }, example: '9780000000001',
        },
        Documento: {
          in: 'path', name: 'documento', required: true,
          schema: { type: 'string', pattern: '^[0-9]{6,15}$' }, example: '1000000001',
        },
        IdPrestamo: {
          in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1,
        },
        IdCuenta: {
          in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1,
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: { error: { type: 'string', example: 'Mensaje para la persona' } },
        },
        Sesion: {
          type: 'object',
          properties: {
            token: { type: 'string', description: 'Solo en la respuesta de /login' },
            id_usuario: { type: 'integer' },
            documento: { type: 'string' },
            nombre: { type: 'string' },
            perfil: { type: 'string', enum: ['lector', 'bibliotecario', 'administrador', 'auditor'] },
            debe_cambiar_contrasena: { type: 'boolean' },
          },
        },
        LibroCatalogo: {
          type: 'object',
          properties: {
            isbn: { type: 'string', example: '9780000000001' },
            titulo: { type: 'string', example: 'Cien años de soledad' },
            autores: { type: 'string', example: 'Gabriel García Márquez' },
            categoria: { type: 'string', example: 'Novela' },
            anio_publicacion: { type: 'integer', example: 1967 },
            ejemplares: { type: 'integer', example: 4 },
            disponibles: { type: 'integer', example: 3 },
            activo: { type: 'boolean' },
          },
        },
        Copia: {
          type: 'object',
          properties: {
            numero_copia: { type: 'integer', example: 1 },
            estado: { type: 'string', enum: ['activo', 'en_reparacion', 'de_baja'] },
            prestada: { type: 'boolean' },
          },
        },
        LibroDetalle: {
          allOf: [
            { $ref: '#/components/schemas/LibroCatalogo' },
            {
              type: 'object',
              properties: {
                copias: {
                  type: 'array',
                  description: 'Solo para el bibliotecario',
                  items: { $ref: '#/components/schemas/Copia' },
                },
              },
            },
          ],
        },
        LibroNuevo: {
          type: 'object',
          required: ['isbn', 'titulo', 'anio_publicacion', 'categoria', 'autores'],
          properties: {
            isbn: { type: 'string', pattern: '^[0-9]{13}$', example: '9789999000001' },
            titulo: { type: 'string', example: 'La casa de las bellas durmientes' },
            anio_publicacion: { type: 'integer', example: 1961 },
            categoria: { type: 'string', example: 'Novela' },
            autores: { type: 'array', minItems: 1, items: { type: 'string' }, example: ['Yasunari Kawabata'] },
            ejemplares: { type: 'integer', minimum: 1, maximum: 50, default: 1, example: 2 },
          },
        },
        LibroEdicion: {
          type: 'object',
          required: ['titulo', 'anio_publicacion', 'categoria'],
          properties: {
            titulo: { type: 'string', example: 'La casa de las bellas durmientes' },
            anio_publicacion: { type: 'integer', example: 1961 },
            categoria: { type: 'string', example: 'Novela' },
            autores: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'Si se envía, reemplaza la lista' },
          },
        },
        Lector: {
          type: 'object',
          properties: {
            documento: { type: 'string', example: '1000000001' },
            nombres: { type: 'string', example: 'Mariana' },
            apellidos: { type: 'string', example: 'Gómez Rojas' },
            correo: { type: 'string', example: 'mariana.gomez@correo-ejemplo.edu.co' },
            telefono: { type: 'string', example: '3001000001' },
            activo: { type: 'boolean' },
            prestamos_activos: { type: 'integer' },
            prestamos_en_mora: { type: 'integer' },
          },
        },
        LectorNuevo: {
          type: 'object',
          required: ['documento', 'nombres', 'apellidos', 'correo', 'telefono'],
          properties: {
            documento: { type: 'string', example: '1000000021' },
            nombres: { type: 'string', example: 'Laura' },
            apellidos: { type: 'string', example: 'Ríos Castaño' },
            correo: { type: 'string', example: 'laura.rios@correo-ejemplo.edu.co' },
            telefono: { type: 'string', example: '3001000021' },
            contrasena: { type: 'string', description: 'Opcional; si no se envía, la inicial es el documento' },
          },
        },
        LectorEdicion: {
          type: 'object',
          required: ['nombres', 'apellidos', 'correo', 'telefono'],
          properties: {
            nombres: { type: 'string' },
            apellidos: { type: 'string' },
            correo: { type: 'string' },
            telefono: { type: 'string' },
          },
        },
        Prestamo: {
          type: 'object',
          properties: {
            id_prestamo: { type: 'integer', example: 31 },
            documento: { type: 'string', example: '1000000001' },
            lector: { type: 'string', example: 'Mariana Gómez Rojas' },
            isbn: { type: 'string', example: '9780000000019' },
            titulo: { type: 'string', example: 'Alicia en el país de las maravillas' },
            numero_copia: { type: 'integer', example: 1 },
            bibliotecario: { type: 'string', example: 'Andrea Castillo Ruiz' },
            fecha_prestamo: fecha,
            fecha_vencimiento: fecha,
            fecha_devolucion: { ...fecha, nullable: true },
            estado: { type: 'string', enum: ['al día', 'en mora', 'devuelto'] },
            dias_mora: { type: 'integer', example: 0 },
          },
        },
        PrestamoConMensajes: {
          allOf: [
            { $ref: '#/components/schemas/Prestamo' },
            {
              type: 'object',
              properties: {
                mensajes: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Los avisos (NOTICE) del procedimiento: número del préstamo, retraso, copias libres, si el lector queda al día',
                },
              },
            },
          ],
        },
        PrestamoHistorial: {
          type: 'object',
          properties: {
            id_prestamo: { type: 'integer' },
            isbn: { type: 'string' },
            titulo: { type: 'string' },
            numero_copia: { type: 'integer' },
            fecha_prestamo: fecha,
            fecha_vencimiento: fecha,
            fecha_devolucion: { ...fecha, nullable: true },
            estado: { type: 'string', enum: ['al día', 'en mora', 'devuelto'] },
            dias_mora: { type: 'integer' },
          },
        },
        Cuenta: {
          type: 'object',
          properties: {
            id_usuario: { type: 'integer' },
            documento: { type: 'string' },
            nombres: { type: 'string' },
            apellidos: { type: 'string' },
            correo: { type: 'string' },
            perfil: { type: 'string', enum: ['bibliotecario', 'auditor', 'administrador'] },
            activo: { type: 'boolean' },
            debe_cambiar_contrasena: { type: 'boolean' },
            fecha_registro: { type: 'string', format: 'date-time' },
          },
        },
        CuentaNueva: {
          type: 'object',
          required: ['documento', 'nombres', 'apellidos', 'correo', 'perfil', 'contrasena'],
          properties: {
            documento: { type: 'string', example: '2000000002' },
            nombres: { type: 'string', example: 'Pedro' },
            apellidos: { type: 'string', example: 'Salas Mejía' },
            correo: { type: 'string', example: 'pedro.salas@biblioteca-ejemplo.edu.co' },
            perfil: { type: 'string', enum: ['bibliotecario', 'auditor'], example: 'bibliotecario' },
            contrasena: { type: 'string', minLength: 8, example: 'pedro-segura-1' },
          },
        },
        CuentaEdicion: {
          type: 'object',
          properties: {
            nombres: { type: 'string' },
            apellidos: { type: 'string' },
            correo: { type: 'string' },
            activo: { type: 'boolean', example: false },
            contrasena: { type: 'string', minLength: 8 },
          },
        },
        ArchivoCsv: {
          type: 'object',
          required: ['archivo', 'contenido'],
          description: 'Un archivo CSV leído por la GUI: su nombre y su texto completo, con el encabezado en la primera línea.',
          properties: {
            archivo: { type: 'string', maxLength: 200, example: 'libros_demo.csv' },
            contenido: { type: 'string', description: 'El texto del archivo (UTF-8; finales de línea LF o CRLF). Máximo 5000 filas.' },
          },
        },
        ResultadoCarga: {
          type: 'object',
          properties: {
            archivo: { type: 'string', example: 'libros_demo.csv' },
            cargadas: { type: 'integer', example: 4 },
            rechazadas: { type: 'integer', example: 3 },
            rechazos: {
              type: 'array',
              description: 'Cada fila rechazada, con su número de línea en el archivo y el motivo. También quedan en carga.rechazo_carga.',
              items: {
                type: 'object',
                properties: {
                  linea: { type: 'integer', example: 6 },
                  motivo: { type: 'string', example: 'isbn no tiene 13 dígitos' },
                  contenido: { type: 'string', example: '978999900002,Delirio,Laura Restrepo,Novela,2004,1' },
                },
              },
            },
            totales: {
              type: 'object',
              description: 'Libros: libros, ejemplares, autores y categorías. Lectores: lectores. Después de la carga.',
              additionalProperties: { type: 'integer' },
              example: { libros: 41, ejemplares: 110, autores: 37, categorias: 10 },
            },
          },
        },
      },
      responses: {
        MuyGrande: respuesta('El cuerpo supera 1 MB (413)'),
        Invalido: respuesta('Datos inválidos (400)'),
        NoAutenticado: respuesta('Falta iniciar sesión o las credenciales no son válidas (401)'),
        Prohibido: respuesta('El perfil no puede hacer esta operación (403)'),
        NoEncontrado: respuesta('No existe (404)'),
        Conflicto: respuesta('Choca con datos existentes: clave repetida o en uso (409)'),
        ReglaNegocio: respuesta('Viola una regla de negocio de la base de datos (422)'),
      },
    },
  },
  apis: archivos,
});

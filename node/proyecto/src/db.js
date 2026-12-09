// Conexión a PostgreSQL: un pool por perfil, cada uno con su propio rol.
//
// El contenedor "node" del entorno del curso trae PGUSER=curso, que es
// SUPERUSUARIO: sirve para administrar, no para que la aplicación se conecte
// (documento del proyecto, sección 6.2). Por eso cada pool recibe usuario y
// contraseña explícitos, y del entorno solo se toman servidor, puerto y base.
//
// Los roles g9_* los crea postgres/scripts/roles.sql (= init/05_roles.sql).
// Las contraseñas por defecto son las de DESARROLLO de ese archivo; en un
// servidor real vendrían de variables de entorno (DB_CLAVE_<PERFIL>).
import pg from 'pg';

// Las columnas DATE llegan como texto 'AAAA-MM-DD' y no como un Date de
// JavaScript, que al pasar a JSON se corre de día por la zona horaria
// (1082 es el código interno del tipo date).
pg.types.setTypeParser(1082, (valor) => valor);

const comun = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.PGPORT ?? 5432),
  database: process.env.PGDATABASE ?? 'curso',
  max: 5,
  // Todo el proyecto vive en el esquema "biblioteca"
  options: '-c search_path=biblioteca',
};

function pool(perfil, usuario, clave) {
  const p = new pg.Pool({
    ...comun,
    user: process.env[`DB_USUARIO_${perfil}`] ?? usuario,
    password: process.env[`DB_CLAVE_${perfil}`] ?? clave,
  });
  // Un error en una conexión ociosa no debe tumbar el servidor
  p.on('error', (err) => console.error(`[pool ${perfil}]`, err.message));
  return p;
}

export const pools = {
  autenticador:  pool('AUTENTICADOR',  'g9_autenticador',  'G9_Autenticador_Dev_2026'),
  lector:        pool('LECTOR',        'g9_lector',        'G9_Lector_Dev_2026'),
  bibliotecario: pool('BIBLIOTECARIO', 'g9_bibliotecario', 'G9_Bibliotecario_Dev_2026'),
  administrador: pool('ADMINISTRADOR', 'g9_administrador', 'G9_Admin_Dev_2026'),
  auditor:       pool('AUDITOR',       'g9_auditor',       'G9_Auditor_Dev_2026'),
};

// Al arrancar: comprobar que cada rol entra y que NINGUNO es superusuario.
// Si alguno lo es, la API no arranca.
export async function verificarConexiones() {
  for (const [perfil, p] of Object.entries(pools)) {
    const { rows } = await p.query(
      'SELECT current_user AS rol, rolsuper FROM pg_roles WHERE rolname = current_user');
    const { rol, rolsuper } = rows[0];
    if (rolsuper) {
      throw new Error(`El perfil ${perfil} se conecta como ${rol}, que es superusuario`);
    }
    console.log(`  ${perfil.padEnd(13)} → rol ${rol} (superusuario: no)`);
  }
}

// Varias sentencias que deben pasar todas o ninguna (S24, sección 8.3): una
// sola conexión del pool, BEGIN … COMMIT, y ROLLBACK si algo falla. Además
// recoge los NOTICE que manden los procedimientos (por ejemplo, los efectos
// de una devolución) para devolverlos en la respuesta.
export async function enTransaccion(poolDelPerfil, trabajo) {
  const cliente = await poolDelPerfil.connect();
  const mensajes = [];
  const alAviso = (aviso) => mensajes.push(aviso.message);
  cliente.on('notice', alAviso);
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return { resultado, mensajes };
  } catch (err) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    cliente.off('notice', alAviso);
    cliente.release();     // devolver la conexión al pool, siempre
  }
}

-- =====================================================================
-- roles.sql  ·  Hito 5: roles de PostgreSQL y permisos por perfil
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Implementa la matriz de permisos (docs/hito5/hito5-matriz-permisos.md),
-- que sale de la tabla de perfiles del documento del proyecto (sección 4):
--
--   g9_autenticador  solo cuenta_para_login (el login de la API, S24 sección 9)
--   g9_lector        catálogo y su propio historial
--   g9_bibliotecario libros, ejemplares y lectores; préstamos y devoluciones
--                    SOLO con los procedimientos del Hito 4; NO ve reportes
--   g9_administrador cuentas de bibliotecario y auditor; NO ve libros,
--                    préstamos ni reportes
--   g9_auditor       solo las 4 vistas de reportes
--
-- Ningún rol es superusuario ni dueño de las tablas (el dueño es curso).
-- Contraseñas de DESARROLLO (documentadas en el README); en un servidor real
-- serían largas, distintas y no estarían en el repositorio. La API las lee
-- de variables de entorno, con estas como valor por defecto.
--
-- Está en dos lugares, con el MISMO contenido:
--   postgres/init/05_roles.sql   (una base nueva nace con los roles)
--   postgres/scripts/roles.sql   (para correrlo a mano)
-- En una base que ya existe, DESPUÉS de objetos-api.sql:
--   docker compose exec postgres psql -U curso -d curso -f /scripts/roles.sql
--
-- Re-ejecutable, y también en otra base del mismo servidor (por ejemplo
-- prueba_init). Los roles son del SERVIDOR, no de una base: por eso NO se
-- borran (DROP ROLE falla si el rol tiene permisos en otra base). En su
-- lugar se crean si no existen y, con DROP OWNED BY, se les quitan todos los
-- permisos que tengan en ESTA base, para volver a dar exactamente los de la
-- matriz. Así, quitar un permiso de este archivo lo quita de verdad.
-- Sin meta-comandos de psql, para que funcione en pgAdmin y en init/.
--
-- Primera versión: commits 4cbed66 y 40fa36e (4 y 5/12/2026). Esta versión
-- corrige la matriz contra la sección 4 del documento del proyecto (ver
-- docs/hito5/hito5-matriz-permisos.md, "Cambios frente a la primera versión").
-- =====================================================================

BEGIN;

-- =====================================================================
-- 1. Los roles (se crean si no existen) y sus atributos
-- =====================================================================

DO $$
DECLARE
    r  text;
BEGIN
    FOREACH r IN ARRAY ARRAY['g9_autenticador', 'g9_lector', 'g9_bibliotecario',
                             'g9_administrador', 'g9_auditor']
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('CREATE ROLE %I LOGIN', r);
        END IF;
    END LOOP;
END;
$$;

ALTER ROLE g9_autenticador  WITH LOGIN PASSWORD 'G9_Autenticador_Dev_2026'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
ALTER ROLE g9_lector        WITH LOGIN PASSWORD 'G9_Lector_Dev_2026'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
ALTER ROLE g9_bibliotecario WITH LOGIN PASSWORD 'G9_Bibliotecario_Dev_2026'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
ALTER ROLE g9_administrador WITH LOGIN PASSWORD 'G9_Admin_Dev_2026'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
ALTER ROLE g9_auditor       WITH LOGIN PASSWORD 'G9_Auditor_Dev_2026'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;

-- El rol g9_api de la primera versión se reemplazó por g9_autenticador (con
-- menos permisos). Si existe, se le quitan sus permisos en esta base y se
-- intenta borrarlo; si todavía tiene permisos en otra base, solo se avisa.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_api') THEN
        EXECUTE 'DROP OWNED BY g9_api';
        BEGIN
            EXECUTE 'DROP ROLE g9_api';
        EXCEPTION WHEN dependent_objects_still_exist THEN
            RAISE NOTICE 'g9_api ya no tiene permisos en esta base, pero los tiene en otra: se deja';
        END;
    END IF;
END;
$$;

-- Empezar de cero en ESTA base: quita todo permiso que los cinco roles
-- tuvieran sobre objetos de esta base (de una corrida anterior). No borra
-- los roles ni objetos de nadie más: los roles no son dueños de nada.
DROP OWNED BY g9_autenticador, g9_lector, g9_bibliotecario, g9_administrador, g9_auditor;

-- =====================================================================
-- 2. La primera puerta: PUBLIC no tiene nada; los cinco, USAGE
-- =====================================================================

REVOKE ALL ON SCHEMA biblioteca FROM PUBLIC;
REVOKE ALL ON ALL TABLES    IN SCHEMA biblioteca FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA biblioteca FROM PUBLIC;
-- Toda función y procedimiento nace ejecutable por PUBLIC: con uno SECURITY
-- DEFINER sería una puerta abierta para cualquier rol (S24, sección 3.6).
REVOKE EXECUTE ON ALL ROUTINES IN SCHEMA biblioteca FROM PUBLIC;

GRANT USAGE ON SCHEMA biblioteca
      TO g9_autenticador, g9_lector, g9_bibliotecario, g9_administrador, g9_auditor;

-- =====================================================================
-- 3. Los procedimientos del Hito 4, única puerta a la tabla prestamo
--    SECURITY DEFINER: corren con los permisos de su dueño (curso), así que
--    el bibliotecario presta y recibe sin tener INSERT ni UPDATE sobre
--    prestamo. El search_path fijo evita que alguien los engañe con una
--    tabla o función homónima en otro esquema.
--    Ojo: si se vuelve a correr programacion.sql (CREATE OR REPLACE), los
--    procedimientos vuelven a ser SECURITY INVOKER: hay que correr este
--    archivo otra vez.
-- =====================================================================

ALTER PROCEDURE biblioteca.registrar_prestamo(varchar, varchar, varchar)
      SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp;
ALTER PROCEDURE biblioteca.registrar_devolucion(integer)
      SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp;

-- =====================================================================
-- 4. g9_autenticador: verificar el login, y nada más
--    Es el rol con el que la API atiende POST /login, ANTES de saber quién
--    es la persona. Solo puede leer el hash de una cuenta por su correo.
-- =====================================================================

GRANT EXECUTE ON FUNCTION biblioteca.cuenta_para_login(varchar) TO g9_autenticador;

-- =====================================================================
-- 5. g9_lector: el catálogo con disponibilidad y su propio historial
--    (documento del proyecto, sección 4). No lee ninguna tabla.
-- =====================================================================

GRANT SELECT  ON biblioteca.catalogo TO g9_lector;
GRANT EXECUTE ON FUNCTION biblioteca.historial_lector(varchar) TO g9_lector;

-- =====================================================================
-- 6. g9_bibliotecario: el mostrador
--    Gestiona libros, ejemplares y lectores; registra préstamos y
--    devoluciones. Sin DELETE en ninguna tabla: la baja es inactivar.
--    No ve los reportes agregados ni las cuentas de otros perfiles.
-- =====================================================================

-- Consultas: catálogo, préstamos y lectores (sin contraseñas)
GRANT SELECT ON biblioteca.catalogo,
                biblioteca.prestamos_detalle,
                biblioteca.lectores_detalle,
                biblioteca.libro,
                biblioteca.ejemplar,
                biblioteca.categoria,
                biblioteca.autor,
                biblioteca.libro_autor,
                biblioteca.prestamo
      TO g9_bibliotecario;

-- Libros: alta y edición solo con procedimientos (la regla "todo libro tiene
-- al menos un autor" está adentro); la baja es un permiso por COLUMNA.
GRANT EXECUTE ON PROCEDURE
      biblioteca.registrar_libro(varchar, varchar, integer, varchar, varchar[], integer),
      biblioteca.actualizar_libro(varchar, varchar, integer, varchar, varchar[])
      TO g9_bibliotecario;
GRANT UPDATE (activo) ON biblioteca.libro TO g9_bibliotecario;

-- Ejemplares: agregar copias y cambiar su estado (activo, en_reparacion,
-- de_baja). Solo la columna estado: no puede mover una copia a otro libro.
GRANT INSERT ON biblioteca.ejemplar TO g9_bibliotecario;
GRANT UPDATE (estado) ON biblioteca.ejemplar TO g9_bibliotecario;

-- Lectores: alta, edición, baja e historial, solo con procedimientos que
-- únicamente tocan cuentas de perfil lector.
GRANT EXECUTE ON PROCEDURE
      biblioteca.registrar_lector(varchar, varchar, varchar, varchar, varchar, varchar),
      biblioteca.actualizar_lector(varchar, varchar, varchar, varchar, varchar),
      biblioteca.cambiar_estado_lector(varchar, boolean)
      TO g9_bibliotecario;
GRANT EXECUTE ON FUNCTION biblioteca.historial_lector(varchar) TO g9_bibliotecario;

-- Préstamos y devoluciones: SOLO por los procedimientos del Hito 4.
GRANT EXECUTE ON PROCEDURE
      biblioteca.registrar_prestamo(varchar, varchar, varchar),
      biblioteca.registrar_devolucion(integer)
      TO g9_bibliotecario;
-- La API lee con currval() el número del préstamo que acaba de crear el
-- procedimiento, en la misma conexión. SELECT sobre la secuencia permite
-- currval, pero no nextval ni setval.
GRANT SELECT ON SEQUENCE biblioteca.prestamo_id_prestamo_seq TO g9_bibliotecario;

-- Carga masiva de libros y lectores desde CSV (Hito 6): solo con las
-- funciones de carga, que aplican la validación del Hito 2 y dejan los
-- rechazos en la bitácora carga.rechazo_carga.
GRANT EXECUTE ON FUNCTION
      biblioteca.cargar_libros_csv(varchar, text),
      biblioteca.cargar_lectores_csv(varchar, text)
      TO g9_bibliotecario;

-- =====================================================================
-- 7. g9_administrador: las cuentas de bibliotecario y auditor
--    Las lee por una vista que no tiene la columna del hash, y las crea y
--    edita solo con procedimientos (puede escribir un hash nuevo, pero nunca
--    leer uno). No opera libros ni préstamos, y no ve los reportes.
-- =====================================================================

GRANT SELECT ON biblioteca.cuentas TO g9_administrador;
GRANT EXECUTE ON PROCEDURE
      biblioteca.crear_cuenta(varchar, varchar, varchar, varchar, varchar, varchar, integer),
      biblioteca.actualizar_cuenta(integer, varchar, varchar, varchar, boolean, varchar)
      TO g9_administrador;

-- =====================================================================
-- 8. g9_auditor: solo los 4 reportes (sección 3.1), en solo lectura
--    Una vista se consulta con los permisos de su dueño: el auditor lee los
--    reportes sin tener acceso a ninguna tabla.
-- =====================================================================

GRANT SELECT ON biblioteca.reporte_top_libros,
                biblioteca.reporte_mas_lectores,
                biblioteca.reporte_morosos,
                biblioteca.reporte_prestamos_mora
      TO g9_auditor;

COMMIT;

-- Resumen: qué puede hacer cada rol sobre cada tabla o vista del esquema
SELECT grantee AS rol, table_name AS objeto,
       string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
FROM   information_schema.role_table_grants
WHERE  table_schema = 'biblioteca' AND grantee LIKE 'g9\_%'
GROUP BY grantee, table_name
ORDER BY grantee, table_name;

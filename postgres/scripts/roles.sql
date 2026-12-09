
-- =====================================================================
-- roles.sql
-- Hito 5: seguridad, roles y permisos
-- Universidad del Valle - Bases de Datos
-- Grupo 9
--
-- Objetivo:
-- Implementar los permisos definidos en la matriz del Hito 5.
--
-- Roles:
--   g9_administrador
--   g9_bibliotecario
--   g9_lector
--   g9_auditor
--   g9_api
--
-- Este archivo deberá ser re-ejecutable.
-- Ningún rol tendrá privilegios de superusuario.
-- Ningún rol de aplicación será propietario de las tablas.
-- =====================================================================


-- =====================================================================
-- 1. CREACIÓN Y CONFIGURACIÓN DE ROLES
-- =====================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_administrador') THEN
        CREATE ROLE g9_administrador LOGIN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_bibliotecario') THEN
        CREATE ROLE g9_bibliotecario LOGIN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_lector') THEN
        CREATE ROLE g9_lector LOGIN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_auditor') THEN
        CREATE ROLE g9_auditor LOGIN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'g9_api') THEN
        CREATE ROLE g9_api LOGIN;
    END IF;
END
$$;

-- Configuración de seguridad y contraseñas de desarrollo.

ALTER ROLE g9_administrador
    WITH LOGIN PASSWORD 'G9_Admin_Dev_2026'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

ALTER ROLE g9_bibliotecario
    WITH LOGIN PASSWORD 'G9_Bibliotecario_Dev_2026'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

ALTER ROLE g9_lector
    WITH LOGIN PASSWORD 'G9_Lector_Dev_2026'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

ALTER ROLE g9_auditor
    WITH LOGIN PASSWORD 'G9_Auditor_Dev_2026'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

ALTER ROLE g9_api
    WITH LOGIN PASSWORD 'G9_API_Dev_2026'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;


--=======================================================================

-- =====================================================================
-- 2. PERMISOS DEL ESQUEMA BIBLIOTECA
-- =====================================================================

-- Cerramos el acceso general de PUBLIC.
-- Ningún usuario debe heredar permisos innecesarios.

REVOKE ALL PRIVILEGES ON SCHEMA biblioteca FROM PUBLIC;

REVOKE ALL PRIVILEGES
ON ALL TABLES IN SCHEMA biblioteca
FROM PUBLIC;

REVOKE ALL PRIVILEGES
ON ALL SEQUENCES IN SCHEMA biblioteca
FROM PUBLIC;

REVOKE EXECUTE
ON ALL ROUTINES IN SCHEMA biblioteca
FROM PUBLIC;

-- Los cinco roles pueden acceder al esquema,
-- pero todavía no pueden modificar ni consultar sus objetos.

GRANT USAGE ON SCHEMA biblioteca TO
    g9_administrador,
    g9_bibliotecario,
    g9_lector,
    g9_auditor,
    g9_api;



--===================================================================================


-- =====================================================================
-- 3. PERMISOS DE CONSULTA SOBRE LOS REPORTES
-- =====================================================================

-- El bibliotecario puede consultar los cuatro reportes.
GRANT SELECT ON
    biblioteca.reporte_mas_lectores,
    biblioteca.reporte_morosos,
    biblioteca.reporte_prestamos_mora,
    biblioteca.reporte_top_libros
TO g9_bibliotecario;

-- El auditor solamente puede consultar los cuatro reportes.
GRANT SELECT ON
    biblioteca.reporte_mas_lectores,
    biblioteca.reporte_morosos,
    biblioteca.reporte_prestamos_mora,
    biblioteca.reporte_top_libros
TO g9_auditor;






--=====================================================================================
-- =====================================================================
-- 4. PERMISOS DEL CATALOGO PARA EL BIBLIOTECARIO
-- =====================================================================

-- Consulta y administración de libros.
GRANT SELECT, INSERT, UPDATE
ON biblioteca.libro
TO g9_bibliotecario;

-- Consulta y administración de ejemplares.
GRANT SELECT, INSERT, UPDATE
ON biblioteca.ejemplar
TO g9_bibliotecario;

-- Consulta y administración de autores.
GRANT SELECT, INSERT, UPDATE
ON biblioteca.autor
TO g9_bibliotecario;

-- Consulta y administración de categorías.
GRANT SELECT, INSERT, UPDATE
ON biblioteca.categoria
TO g9_bibliotecario;

-- Administración de las relaciones entre libros y autores.
GRANT SELECT, INSERT, UPDATE, DELETE
ON biblioteca.libro_autor
TO g9_bibliotecario;


--======================================================================
-- =====================================================================
-- 5. PERMISOS DE PRESTAMOS PARA EL BIBLIOTECARIO
-- =====================================================================

-- El bibliotecario puede consultar los préstamos.
-- Las operaciones de registro y devolución se realizan
-- mediante los procedimientos del Hito 4.
GRANT SELECT
ON biblioteca.prestamo
TO g9_bibliotecario;

-- Permitir ejecutar los procedimientos de préstamos.
GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_prestamo(varchar, varchar, varchar)
TO g9_bibliotecario;

GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_devolucion(integer)
TO g9_bibliotecario;

--==================================================
-- =====================================================================
-- 6. CONSULTA DE LECTORES Y BIBLIOTECARIOS
-- =====================================================================

-- El bibliotecario puede consultar los datos de los lectores.
GRANT SELECT
ON biblioteca.lector
TO g9_bibliotecario;

-- El bibliotecario puede consultar los datos de los bibliotecarios.
GRANT SELECT
ON biblioteca.bibliotecario
TO g9_bibliotecario;



--=======================================================================================


-- =====================================================================
-- 7. PERMISOS DE CONSULTA DEL CATALOGO PARA EL LECTOR
-- =====================================================================

-- El lector puede consultar los libros.
GRANT SELECT
ON biblioteca.libro
TO g9_lector;

-- El lector puede consultar los ejemplares.
GRANT SELECT
ON biblioteca.ejemplar
TO g9_lector;

-- El lector puede consultar los autores.
GRANT SELECT
ON biblioteca.autor
TO g9_lector;

-- El lector puede consultar las categorías.
GRANT SELECT
ON biblioteca.categoria
TO g9_lector;

-- El lector puede consultar las relaciones entre libros y autores.
GRANT SELECT
ON biblioteca.libro_autor
TO g9_lector;


--=================================================================================

-- =====================================================================
-- 8. PERMISOS DE ADMINISTRACION DE DATOS
-- =====================================================================

-- El administrador puede consultar, insertar, modificar y eliminar
-- registros de las tablas principales.
GRANT SELECT, INSERT, UPDATE, DELETE
ON biblioteca.autor,
   biblioteca.bibliotecario,
   biblioteca.categoria,
   biblioteca.ejemplar,
   biblioteca.lector,
   biblioteca.libro,
   biblioteca.libro_autor
TO g9_administrador;

-- El administrador puede consultar los préstamos.
-- El registro y la devolución se realizan mediante procedimientos.
GRANT SELECT
ON biblioteca.prestamo
TO g9_administrador;

-- El administrador puede ejecutar los procedimientos del Hito 4.
GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_prestamo(varchar, varchar, varchar)
TO g9_administrador;

GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_devolucion(integer)
TO g9_administrador;

-- Puede consultar los cuatro reportes.
GRANT SELECT ON
    biblioteca.reporte_mas_lectores,
    biblioteca.reporte_morosos,
    biblioteca.reporte_prestamos_mora,
    biblioteca.reporte_top_libros
TO g9_administrador;


--======================================================================================
-- =====================================================================
-- 9. PERMISOS LIMITADOS SOBRE LAS CUENTAS DE USUARIO
-- =====================================================================

-- El administrador puede consultar los datos de las cuentas,
-- excepto la columna contrasena_hash.
GRANT SELECT (
    id_usuario,
    documento,
    nombres,
    apellidos,
    correo,
    perfil,
    debe_cambiar_contrasena,
    activo,
    fecha_registro
)
ON biblioteca.usuario
TO g9_administrador;

-- Puede actualizar los datos administrativos de las cuentas,
-- pero no puede modificar directamente las contraseñas.
GRANT UPDATE (
    documento,
    nombres,
    apellidos,
    correo,
    perfil,
    debe_cambiar_contrasena,
    activo
)
ON biblioteca.usuario
TO g9_administrador;

--============================================================================00
-- =====================================================================
-- 10. PERMISOS BASICOS DEL ROL TECNICO DE LA API
-- =====================================================================

-- La API puede consultar el catálogo.
GRANT SELECT ON
    biblioteca.libro,
    biblioteca.ejemplar,
    biblioteca.autor,
    biblioteca.categoria,
    biblioteca.libro_autor
TO g9_api;

-- La API puede consultar los reportes.
GRANT SELECT ON
    biblioteca.reporte_mas_lectores,
    biblioteca.reporte_morosos,
    biblioteca.reporte_prestamos_mora,
    biblioteca.reporte_top_libros
TO g9_api;

-- La API puede ejecutar los procedimientos de préstamos.
GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_prestamo(varchar, varchar, varchar)
TO g9_api;

GRANT EXECUTE
ON PROCEDURE biblioteca.registrar_devolucion(integer)
TO g9_api;



--================================================================================0
-- =====================================================================
-- 11. PROTECCION DE PROCEDIMIENTOS CON SECURITY DEFINER
-- =====================================================================

-- El procedimiento se ejecuta con los permisos de su propietario.
-- Se establece un search_path seguro para evitar sustituciones
-- maliciosas de objetos dentro de la sesión.

ALTER PROCEDURE biblioteca.registrar_prestamo(
    varchar,
    varchar,
    varchar
)
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp;

ALTER PROCEDURE biblioteca.registrar_devolucion(
    integer
)
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp;


--==============================================================00
-- =====================================================================
-- 12. FUNCION SEGURA PARA AUTENTICAR USUARIOS
-- =====================================================================

CREATE OR REPLACE FUNCTION biblioteca.validar_credenciales(
    p_correo varchar,
    p_contrasena text
)
RETURNS TABLE (
    id_usuario integer,
    documento varchar,
    nombres varchar,
    apellidos varchar,
    perfil varchar,
    debe_cambiar_contrasena boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT
        u.id_usuario,
        u.documento,
        u.nombres,
        u.apellidos,
        u.perfil,
        u.debe_cambiar_contrasena
    FROM biblioteca.usuario AS u
    WHERE u.correo = p_correo
      AND u.activo = TRUE
      AND u.contrasena_hash = public.crypt(
          p_contrasena,
          u.contrasena_hash
      );
$$;

-- Quitamos el acceso público a la función.
REVOKE ALL
ON FUNCTION biblioteca.validar_credenciales(varchar, text)
FROM PUBLIC;

-- Solamente la API puede utilizarla.
GRANT EXECUTE
ON FUNCTION biblioteca.validar_credenciales(varchar, text)
TO g9_api;


--=========================================================================00
-- =====================================================================
-- 13. FUNCION SEGURA PARA CREAR CUENTAS
-- =====================================================================

CREATE OR REPLACE FUNCTION biblioteca.crear_usuario(
    p_documento varchar,
    p_nombres varchar,
    p_apellidos varchar,
    p_correo varchar,
    p_contrasena text,
    p_perfil varchar,
    p_telefono varchar DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_id_usuario integer;
BEGIN
    -- Validar que el perfil sea válido.
    IF p_perfil NOT IN (
        'lector',
        'bibliotecario',
        'administrador',
        'auditor'
    ) THEN
        RAISE EXCEPTION 'Perfil no válido: %', p_perfil;
    END IF;

    -- Los lectores necesitan un teléfono.
    IF p_perfil = 'lector' AND p_telefono IS NULL THEN
        RAISE EXCEPTION 'El lector debe tener un teléfono';
    END IF;

    -- Crear la cuenta almacenando únicamente el hash.
    INSERT INTO biblioteca.usuario (
        documento,
        nombres,
        apellidos,
        correo,
        contrasena_hash,
        perfil
    )
    VALUES (
        p_documento,
        p_nombres,
        p_apellidos,
        p_correo,
        public.crypt(p_contrasena, public.gen_salt('bf')),
        p_perfil
    )
    RETURNING id_usuario INTO v_id_usuario;

    -- Crear el registro correspondiente al perfil.
    IF p_perfil = 'lector' THEN
        INSERT INTO biblioteca.lector (id_usuario, telefono)
        VALUES (v_id_usuario, p_telefono);

    ELSIF p_perfil = 'bibliotecario' THEN
        INSERT INTO biblioteca.bibliotecario (id_usuario)
        VALUES (v_id_usuario);
    END IF;

    RETURN v_id_usuario;
END;
$$;

-- Evitar que cualquier usuario pueda ejecutar la función.
REVOKE ALL
ON FUNCTION biblioteca.crear_usuario(
    varchar, varchar, varchar, varchar, text, varchar, varchar
)
FROM PUBLIC;

-- Solamente el administrador puede crear cuentas.
GRANT EXECUTE
ON FUNCTION biblioteca.crear_usuario(
    varchar, varchar, varchar, varchar, text, varchar, varchar
)
TO g9_administrador;


--0=======================================================================0000
-- =====================================================================
-- 14. PERMISOS DE EJECUCION DE FUNCIONES AUXILIARES
-- =====================================================================

-- Consulta de disponibilidad para lectores, bibliotecarios,
-- administrador y API.
GRANT EXECUTE
ON FUNCTION biblioteca.ejemplares_disponibles(varchar)
TO g9_lector, g9_bibliotecario, g9_administrador, g9_api;

-- La API puede consultar las funciones de préstamos y mora.
GRANT EXECUTE
ON FUNCTION biblioteca.prestamos_activos(integer, date)
TO g9_api;

GRANT EXECUTE
ON FUNCTION biblioteca.prestamos_en_mora(integer, date)
TO g9_api;

GRANT EXECUTE
ON FUNCTION biblioteca.en_mora(integer, date)
TO g9_api;


--================================================================================

-- =====================================================================
-- 15. CONSULTA SEGURA DE INFORMACION E HISTORIAL DEL LECTOR
-- =====================================================================

-- Consulta los datos personales de un lector.
CREATE OR REPLACE FUNCTION biblioteca.consultar_datos_lector(
    p_id_usuario integer
)
RETURNS TABLE (
    id_usuario integer,
    documento varchar,
    nombres varchar,
    apellidos varchar,
    correo varchar,
    telefono varchar
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT
        u.id_usuario,
        u.documento,
        u.nombres,
        u.apellidos,
        u.correo,
        l.telefono
    FROM biblioteca.usuario AS u
    INNER JOIN biblioteca.lector AS l
        ON l.id_usuario = u.id_usuario
    WHERE u.id_usuario = p_id_usuario
      AND u.perfil = 'lector'
      AND u.activo = TRUE;
$$;


-- Consulta el historial de prestamos de un lector.
CREATE OR REPLACE FUNCTION biblioteca.consultar_historial_lector(
    p_id_usuario integer
)
RETURNS TABLE (
    id_prestamo integer,
    isbn varchar,
    numero_copia integer,
    fecha_prestamo date,
    fecha_vencimiento date,
    fecha_devolucion date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT
        p.id_prestamo,
        p.isbn,
        p.numero_copia,
        p.fecha_prestamo,
        p.fecha_vencimiento,
        p.fecha_devolucion
    FROM biblioteca.prestamo AS p
    WHERE p.id_lector = p_id_usuario
    ORDER BY p.fecha_prestamo DESC;
$$;


-- Se restringe la ejecucion de las funciones a la API.
REVOKE ALL ON FUNCTION
    biblioteca.consultar_datos_lector(integer)
FROM PUBLIC;

REVOKE ALL ON FUNCTION
    biblioteca.consultar_historial_lector(integer)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    biblioteca.consultar_datos_lector(integer)
TO g9_api;

GRANT EXECUTE ON FUNCTION
    biblioteca.consultar_historial_lector(integer)
TO g9_api;

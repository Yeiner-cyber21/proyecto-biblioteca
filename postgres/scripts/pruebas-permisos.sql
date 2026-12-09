
-- =====================================================================
-- pruebas-permisos.sql
-- HITO 5 - Grupo 9
--
-- Batería de pruebas de los permisos de los roles de biblioteca.
--
-- Roles evaluados:
--   g9_administrador
--   g9_bibliotecario
--   g9_lector
--   g9_auditor
--   g9_api
--
-- IMPORTANTE:
-- Las operaciones de escritura se ejecutan dentro de transacciones
-- que terminan en ROLLBACK para no modificar los datos originales.
--
-- Las operaciones que deben fallar se documentan individualmente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Verificar el usuario de ejecución.
-- El script debe ejecutarse como curso, que administra los roles.
-- ---------------------------------------------------------------------

SELECT
    session_user AS usuario_sesion,
    current_user AS usuario_actual;
--===========================================================0

-- =====================================================================
-- 1. PRUEBAS DEL ROL: g9_administrador
-- =====================================================================

-- Activar el rol administrador.
SET ROLE g9_administrador;

-- PRUEBA 1.1: consultar libros.
-- ESPERADO: debe funcionar.
SELECT isbn, titulo
FROM biblioteca.libro
LIMIT 3;

-- PRUEBA 1.2: consultar datos generales de usuarios.
-- ESPERADO: debe funcionar sin consultar contrasena_hash.
SELECT id_usuario, documento, nombres, apellidos, perfil
FROM biblioteca.usuario
LIMIT 3;

-- PRUEBA 1.3: insertar directamente un préstamo.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        INSERT INTO biblioteca.prestamo (
            id_lector, isbn, numero_copia,
            id_bibliotecario, fecha_prestamo, fecha_vencimiento
        )
        VALUES (
            1, '9780000000014', 1,
            1, CURRENT_DATE, CURRENT_DATE + 14
        );

        RAISE EXCEPTION
            'ERROR: el administrador pudo insertar directamente un préstamo';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el administrador no puede insertar préstamos directamente';
    END;
END;
$$;

-- PRUEBA 1.4: consultar directamente el hash.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT contrasena_hash FROM biblioteca.usuario LIMIT 1';

        RAISE EXCEPTION
            'ERROR: el administrador pudo consultar los hashes';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el administrador no puede consultar los hashes';
    END;
END;
$$;

-- Finalizar el rol administrador.
RESET ROLE;

-- =====================================================================
-- 2. PRUEBAS DEL ROL: g9_bibliotecario
-- =====================================================================

-- Activar el rol bibliotecario.
SET ROLE g9_bibliotecario;

-- PRUEBA 2.1: consultar libros.
-- ESPERADO: debe funcionar.
SELECT isbn, titulo
FROM biblioteca.libro
LIMIT 3;

-- PRUEBA 2.2: consultar los reportes.
-- ESPERADO: debe funcionar.
SELECT *
FROM biblioteca.reporte_top_libros
LIMIT 3;

-- PRUEBA 2.3: eliminar directamente un libro.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        DELETE FROM biblioteca.libro
        WHERE isbn = '9780000000014';

        RAISE EXCEPTION
            'ERROR: el bibliotecario pudo eliminar un libro';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el bibliotecario no puede eliminar libros';
    END;
END;
$$;

-- PRUEBA 2.4: insertar directamente un préstamo.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        INSERT INTO biblioteca.prestamo (
            id_lector, isbn, numero_copia,
            id_bibliotecario, fecha_prestamo, fecha_vencimiento
        )
        VALUES (
            1, '9780000000014', 1,
            1, CURRENT_DATE, CURRENT_DATE + 14
        );

        RAISE EXCEPTION
            'ERROR: el bibliotecario pudo insertar préstamos directamente';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el bibliotecario no puede insertar préstamos directamente';
    END;
END;
$$;

-- PRUEBA 2.5: registrar préstamo mediante el procedimiento autorizado.
-- ESPERADO: debe funcionar y activar el trigger de Hito 4.
-- ROLLBACK evita conservar el préstamo de prueba.
BEGIN;

CALL biblioteca.registrar_prestamo(
    '1000000001',
    '9780000000014',
    '2000000001'
);

ROLLBACK;

-- Finalizar el rol bibliotecario.
RESET ROLE;


-- =====================================================================
-- 3. PRUEBAS DEL ROL: g9_lector
-- =====================================================================

-- Activar el rol lector.
SET ROLE g9_lector;

-- PRUEBA 3.1: consultar libros.
-- ESPERADO: debe funcionar.
SELECT isbn, titulo
FROM biblioteca.libro
LIMIT 3;

-- PRUEBA 3.2: consultar autores.
-- ESPERADO: debe funcionar.
SELECT id_autor, nombre
FROM biblioteca.autor
LIMIT 3;

-- PRUEBA 3.3: consultar directamente los préstamos.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT * FROM biblioteca.prestamo LIMIT 1';

        RAISE EXCEPTION
            'ERROR: el lector pudo consultar todos los préstamos';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el lector no puede consultar directamente los préstamos';
    END;
END;
$$;

-- PRUEBA 3.4: consultar directamente los usuarios.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT * FROM biblioteca.usuario LIMIT 1';

        RAISE EXCEPTION
            'ERROR: el lector pudo consultar directamente los usuarios';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el lector no puede consultar directamente los usuarios';
    END;
END;
$$;

-- Finalizar el rol lector.
RESET ROLE;


-- =====================================================================
-- 4. PRUEBAS DEL ROL: g9_auditor
-- =====================================================================

-- Activar el rol auditor.
SET ROLE g9_auditor;

-- PRUEBA 4.1: consultar el reporte de libros más prestados.
-- ESPERADO: debe funcionar.
SELECT *
FROM biblioteca.reporte_top_libros
LIMIT 3;

-- PRUEBA 4.2: consultar el reporte de lectores morosos.
-- ESPERADO: debe funcionar.
SELECT *
FROM biblioteca.reporte_morosos
LIMIT 3;

-- PRUEBA 4.3: consultar directamente la tabla de libros.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT * FROM biblioteca.libro LIMIT 1';

        RAISE EXCEPTION
            'ERROR: el auditor pudo consultar directamente los libros';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el auditor no puede consultar directamente los libros';
    END;
END;
$$;

-- PRUEBA 4.4: consultar directamente la tabla de préstamos.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT * FROM biblioteca.prestamo LIMIT 1';

        RAISE EXCEPTION
            'ERROR: el auditor pudo consultar directamente los préstamos';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: el auditor no puede consultar directamente los préstamos';
    END;
END;
$$;

-- Finalizar el rol auditor.
RESET ROLE;


-- =====================================================================
-- 5. PRUEBAS DEL ROL: g9_api
-- =====================================================================

-- Activar el rol API.
SET ROLE g9_api;

-- PRUEBA 5.1: consultar libros.
-- ESPERADO: debe funcionar.
SELECT isbn, titulo
FROM biblioteca.libro
LIMIT 3;

-- PRUEBA 5.2: ejecutar la función de autenticación.
-- ESPERADO: debe funcionar y devolver cero filas
-- porque el correo indicado no corresponde a un usuario real.
SELECT *
FROM biblioteca.validar_credenciales(
    'correo_inexistente@prueba.com',
    'clave_de_prueba'
);

-- PRUEBA 5.3: consultar directamente los hashes.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT contrasena_hash FROM biblioteca.usuario LIMIT 1';

        RAISE EXCEPTION
            'ERROR: la API pudo consultar los hashes';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: la API no puede consultar directamente los hashes';
    END;
END;
$$;

-- PRUEBA 5.4: consultar directamente los préstamos.
-- ESPERADO: permission denied.
DO $$
BEGIN
    BEGIN
        EXECUTE
            'SELECT * FROM biblioteca.prestamo LIMIT 1';

        RAISE EXCEPTION
            'ERROR: la API pudo consultar directamente los préstamos';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE
                'CORRECTO: la API no puede consultar directamente los préstamos';
    END;
END;
$$;

-- Finalizar el rol API.
RESET ROLE;

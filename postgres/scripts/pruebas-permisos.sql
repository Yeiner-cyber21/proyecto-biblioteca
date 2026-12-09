-- =====================================================================
-- pruebas-permisos.sql  ·  Hito 5: batería de pruebas de los roles
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Para cada rol, operaciones que DEBEN PASAR y operaciones que DEBEN FALLAR,
-- con el resultado esperado en el ">>" que las anuncia (estilo S22 y S25).
-- Todo "debe fallar" de permisos debe fallar con "permission denied" (no con
-- otro error): es lo que pide la lista de autoverificación del S25.
-- Incluye el trigger del Hito 4 disparado por un rol que no es curso.
-- Se prueba con SET ROLE desde la sesión de curso (S24, sección 3.8).
--
-- Orden, el MISMO día (PowerShell, desde la carpeta del proyecto):
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito2/datos-prueba.sql
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/cuentas-prueba.sql
--   docker compose exec postgres psql -U curso -d curso -f /scripts/pruebas-permisos.sql
--
-- NO deja cambios: todo corre dentro de BEGIN … ROLLBACK. Con
-- ON_ERROR_ROLLBACK, psql deshace solo la sentencia que falla y sigue.
-- Una corrida muestra 21 ERROR, todos en pruebas que deben fallar.
--
-- Primera versión: commit 40fa36e (5/12/2026). Se conservaron sus casos y
-- se ajustaron a la matriz corregida (docs/hito5/hito5-matriz-permisos.md).
-- =====================================================================

\set ON_ERROR_STOP on
\pset pager off

\echo
\echo '=================== 0. Los roles: ninguno es superusuario ==================='
\echo '>> esperado: 5 filas, superusuario = f, puede_entrar = t'
SELECT rolname AS rol, rolsuper AS superusuario, rolcanlogin AS puede_entrar,
       rolcreaterole AS crea_roles, rolcreatedb AS crea_bases
FROM   pg_roles
WHERE  rolname LIKE 'g9\_%'
ORDER BY rolname;

\echo '>> esperado: ningún rol g9_ es dueño de una tabla, vista o rutina (0 filas)'
SELECT c.relname AS objeto, r.rolname AS dueno
FROM   pg_class c JOIN pg_roles r ON r.oid = c.relowner
WHERE  c.relnamespace = 'biblioteca'::regnamespace AND r.rolname LIKE 'g9\_%'
UNION ALL
SELECT p.proname, r.rolname
FROM   pg_proc p JOIN pg_roles r ON r.oid = p.proowner
WHERE  p.pronamespace = 'biblioteca'::regnamespace AND r.rolname LIKE 'g9\_%';

-- Desde aquí, todo se deshace al final
BEGIN;
\set ON_ERROR_STOP off
\set ON_ERROR_ROLLBACK on

-- =====================================================================
-- 1. g9_autenticador: solo verificar el login
-- =====================================================================
\echo
\echo '=================== 1. g9_autenticador ==================='
SET ROLE g9_autenticador;
\echo '>> 1.1 pasa: buscar la cuenta de Andrea para el login (1 fila, perfil bibliotecario, hash $2a$…)'
SELECT id_usuario, perfil, left(contrasena_hash, 7) AS hash
FROM   biblioteca.cuenta_para_login('andrea.castillo@biblioteca-ejemplo.edu.co');
\echo '>> 1.2 pasa: un correo que no existe devuelve 0 filas (la API responde 401)'
SELECT * FROM biblioteca.cuenta_para_login('nadie@correo-ejemplo.edu.co');
\echo '>> 1.3 debe fallar: permission denied for table usuario (no lee los hashes directamente)'
SELECT contrasena_hash FROM biblioteca.usuario LIMIT 1;
\echo '>> 1.4 debe fallar: permission denied for view catalogo (antes del login no ve nada más)'
SELECT * FROM biblioteca.catalogo LIMIT 1;
\echo '>> 1.5 debe fallar: permission denied for procedure registrar_prestamo'
CALL biblioteca.registrar_prestamo('1000000009', '9780000000019', '2000000001');
RESET ROLE;

-- =====================================================================
-- 2. g9_lector: catálogo y su propio historial
-- =====================================================================
\echo
\echo '=================== 2. g9_lector ==================='
SET ROLE g9_lector;
\echo '>> 2.1 pasa: el catálogo con disponibilidad (Cien años de soledad: 4 ejemplares, 3 disponibles)'
SELECT isbn, titulo, autores, ejemplares, disponibles
FROM   biblioteca.catalogo WHERE isbn = '9780000000001';
\echo '>> 2.2 pasa: el historial de Valentina (4 préstamos; uno en mora)'
SELECT id_prestamo, titulo, fecha_vencimiento, estado, dias_mora
FROM   biblioteca.historial_lector('1000000003');
\echo '>> 2.3 debe fallar: permission denied for table prestamo (no ve los préstamos de los demás)'
SELECT * FROM biblioteca.prestamo LIMIT 1;
\echo '>> 2.4 debe fallar: permission denied for table usuario'
SELECT * FROM biblioteca.usuario LIMIT 1;
\echo '>> 2.5 debe fallar: permission denied for table libro (el catálogo se lee por la vista)'
SELECT * FROM biblioteca.libro LIMIT 1;
RESET ROLE;

-- =====================================================================
-- 3. g9_bibliotecario: el mostrador
-- =====================================================================
\echo
\echo '=================== 3. g9_bibliotecario ==================='
SET ROLE g9_bibliotecario;
\echo '>> 3.1 pasa: consultar lectores sin contraseñas (Juan David: 2 activos, 2 en mora)'
SELECT documento, nombres, prestamos_activos, prestamos_en_mora
FROM   biblioteca.lectores_detalle WHERE documento = '1000000004';
\echo '>> 3.2 pasa: registrar un préstamo con el procedimiento del Hito 4 (NOTICE con el número)'
\echo '   El trigger prestamo_validar se dispara por este CALL: corre dentro del procedimiento'
\echo '   SECURITY DEFINER, así que usa los permisos del dueño (curso), no los del bibliotecario.'
CALL biblioteca.registrar_prestamo('1000000009', '9780000000019', '2000000001');
\echo '>> 3.3 pasa: la API lee el número del préstamo con currval, en la misma conexión'
SELECT currval('biblioteca.prestamo_id_prestamo_seq') = max(id_prestamo) AS es_el_nuevo
FROM   biblioteca.prestamo;
\echo '>> 3.4 debe fallar: regla de mora (3.2); la rechaza el procedimiento, no un permiso'
CALL biblioteca.registrar_prestamo('1000000004', '9780000000019', '2000000001');
\echo '>> 3.5 pasa: registrar un libro con su autor y 2 copias (procedimiento)'
CALL biblioteca.registrar_libro('9789999000101', 'Libro de prueba de permisos', 2026,
                                'Novela', ARRAY['Autor de Prueba'], 2);
\echo '>> 3.6 debe fallar: "Todo libro debe tener al menos un autor" (regla pendiente del Hito 4)'
CALL biblioteca.registrar_libro('9789999000102', 'Libro sin autor', 2026,
                                'Novela', ARRAY[]::varchar[], 1);
\echo '>> 3.7 pasa: dar de baja un libro (permiso por columna: UPDATE (activo))'
UPDATE biblioteca.libro SET activo = false WHERE isbn = '9789999000101';
\echo '>> 3.8 debe fallar: permission denied for table libro (no puede cambiar el título directamente)'
UPDATE biblioteca.libro SET titulo = 'Otro título' WHERE isbn = '9780000000001';
\echo '>> 3.9 debe fallar: permission denied for table prestamo (INSERT directo, sin el procedimiento)'
INSERT INTO biblioteca.prestamo (id_lector, isbn, numero_copia, id_bibliotecario,
                                 fecha_prestamo, fecha_vencimiento)
VALUES (1, '9780000000014', 1, 1, CURRENT_DATE, CURRENT_DATE + 14);
\echo '>> 3.10 debe fallar: permission denied for table libro (DELETE: la baja es inactivar)'
DELETE FROM biblioteca.libro WHERE isbn = '9780000000014';
\echo '>> 3.11 debe fallar: permission denied for view reporte_top_libros (no ve reportes, sección 4)'
SELECT * FROM biblioteca.reporte_top_libros LIMIT 1;
\echo '>> 3.12 debe fallar: permission denied for table usuario (no crea cuentas de otros perfiles)'
INSERT INTO biblioteca.usuario (documento, nombres, apellidos, correo, contrasena_hash, perfil)
VALUES ('5000000001', 'X', 'Y', 'x@correo-ejemplo.edu.co',
        '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz12345', 'administrador');
RESET ROLE;

-- =====================================================================
-- 4. g9_administrador: cuentas de bibliotecario y auditor
-- =====================================================================
\echo
\echo '=================== 4. g9_administrador ==================='
SET ROLE g9_administrador;
\echo '>> 4.1 pasa: listar las cuentas que administra (sin lectores y sin la columna del hash)'
SELECT documento, nombres, perfil, activo FROM biblioteca.cuentas ORDER BY documento;
\echo '>> 4.2 pasa: crear una cuenta de bibliotecario (devuelve su id)'
CALL biblioteca.crear_cuenta('5000000002', 'Pedro', 'Salas Mejía', 'pedro.salas@biblioteca-ejemplo.edu.co',
                             'bibliotecario', '$2b$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz12345');
\echo '>> 4.3 debe fallar: el administrador no crea otro administrador (regla del grupo)'
CALL biblioteca.crear_cuenta('5000000003', 'Ana', 'Ruiz', 'ana.ruiz@biblioteca-ejemplo.edu.co',
                             'administrador', '$2b$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz12345');
\echo '>> 4.4 debe fallar: permission denied for table usuario (no lee los hashes)'
SELECT contrasena_hash FROM biblioteca.usuario LIMIT 1;
\echo '>> 4.5 debe fallar: permission denied for table libro (no opera el catálogo)'
SELECT * FROM biblioteca.libro LIMIT 1;
\echo '>> 4.6 debe fallar: permission denied for view reporte_morosos (no ve reportes, sección 4)'
SELECT * FROM biblioteca.reporte_morosos LIMIT 1;
\echo '>> 4.7 debe fallar: permission denied for procedure registrar_prestamo (no presta)'
CALL biblioteca.registrar_prestamo('1000000009', '9780000000002', '2000000001');
RESET ROLE;

-- =====================================================================
-- 5. g9_auditor: solo los reportes
-- =====================================================================
\echo
\echo '=================== 5. g9_auditor ==================='
SET ROLE g9_auditor;
\echo '>> 5.1 pasa: reporte de lectores morosos'
SELECT * FROM biblioteca.reporte_morosos ORDER BY apellidos, nombres;
\echo '>> 5.2 pasa: lista de notificación de mora, con correo y teléfono'
SELECT lector, correo, telefono, titulo, dias_mora
FROM   biblioteca.reporte_prestamos_mora ORDER BY dias_mora DESC, lector;
\echo '>> 5.3 debe fallar: permission denied for table libro'
SELECT * FROM biblioteca.libro LIMIT 1;
\echo '>> 5.4 debe fallar: permission denied for table prestamo'
SELECT * FROM biblioteca.prestamo LIMIT 1;
\echo '>> 5.5 debe fallar: permission denied for view lectores_detalle (los correos de todos, no)'
SELECT * FROM biblioteca.lectores_detalle LIMIT 1;
RESET ROLE;

-- Se deshace todo: la base queda como estaba
\set ON_ERROR_ROLLBACK off
ROLLBACK;
\set ON_ERROR_STOP on

\echo
\echo '=================== Permisos por columna y sobre rutinas ==================='
SELECT grantee AS rol, table_name AS tabla, column_name AS columna, privilege_type AS privilegio
FROM   information_schema.column_privileges
WHERE  table_schema = 'biblioteca' AND grantee LIKE 'g9\_%'
  AND  (grantee, table_name, privilege_type) NOT IN (
           SELECT grantee, table_name, privilege_type
           FROM   information_schema.role_table_grants
           WHERE  table_schema = 'biblioteca')
ORDER BY rol, tabla, columna;

SELECT grantee AS rol, routine_name AS rutina
FROM   information_schema.role_routine_grants
WHERE  routine_schema = 'biblioteca' AND grantee LIKE 'g9\_%'
ORDER BY rol, rutina;

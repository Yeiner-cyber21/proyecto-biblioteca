-- =====================================================================
-- cuentas-prueba.sql  ·  Hito 5: cuentas de prueba de los perfiles que faltan
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Las cargas del Hito 2 crean los lectores y datos-prueba.sql crea a la
-- bibliotecaria Andrea. Para probar la API con los cuatro perfiles faltan un
-- administrador y un auditor. Las cuentas de administrador se crean así, a
-- mano y como curso (decisión del grupo: la API no deja crear
-- administradores; ver docs/hito5/hito5-matriz-permisos.md).
--
-- Contraseña inicial = el documento, igual que en la carga de lectores
-- (S14), guardada con bcrypt (pgcrypto, costo 10): nunca en texto plano.
--
-- Uso (PowerShell, desde la carpeta del proyecto), después de las cargas
-- y de datos-prueba.sql:
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/cuentas-prueba.sql
-- Re-ejecutable: si la cuenta ya existe, le devuelve sus datos y su
-- contraseña de prueba, y la deja activa.
--
-- Cuentas de prueba de los cuatro perfiles (correo / contraseña):
--   lector         mariana.gomez@correo-ejemplo.edu.co        / 1000000001
--   bibliotecario  andrea.castillo@biblioteca-ejemplo.edu.co  / 2000000001
--   administrador  jorge.ramirez@biblioteca-ejemplo.edu.co    / 3000000001
--   auditor        lucia.mendoza@biblioteca-ejemplo.edu.co    / 4000000001
-- =====================================================================

\set ON_ERROR_STOP on
\pset pager off

BEGIN;

INSERT INTO biblioteca.usuario (documento, nombres, apellidos, correo, contrasena_hash, perfil)
VALUES
    ('3000000001', 'Jorge', 'Ramírez Ortiz',  'jorge.ramirez@biblioteca-ejemplo.edu.co',
     public.crypt('3000000001', public.gen_salt('bf', 10)), 'administrador'),
    ('4000000001', 'Lucía', 'Mendoza Arias',  'lucia.mendoza@biblioteca-ejemplo.edu.co',
     public.crypt('4000000001', public.gen_salt('bf', 10)), 'auditor')
ON CONFLICT (documento) DO UPDATE
SET    nombres         = EXCLUDED.nombres,
       apellidos       = EXCLUDED.apellidos,
       correo          = EXCLUDED.correo,
       contrasena_hash = EXCLUDED.contrasena_hash,
       activo          = true;

COMMIT;

\echo
\echo '=== Cuentas de prueba de los 4 perfiles (contraseña inicial = documento)'
SELECT perfil, documento, nombres || ' ' || apellidos AS nombre, correo, activo,
       left(contrasena_hash, 7) AS inicio_del_hash
FROM   biblioteca.usuario
WHERE  documento IN ('1000000001', '2000000001', '3000000001', '4000000001')
ORDER BY CASE perfil WHEN 'lector' THEN 1 WHEN 'bibliotecario' THEN 2
                     WHEN 'administrador' THEN 3 ELSE 4 END;

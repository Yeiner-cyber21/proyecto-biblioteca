-- =====================================================================
-- limpiar-pruebas-api.sql  ·  Hito 5: borra lo que crea la colección de pruebas
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- probar-api.js (node/proyecto/) crea por la API un libro, un lector y una
-- cuenta de bibliotecario de prueba, y les hace préstamos. Por la API no se
-- pueden borrar (ningún rol tiene DELETE: la baja es inactivar), así que
-- este script los borra como curso para poder repetir la colección.
-- Desde el Hito 6 también borra lo que carga probar-carga-csv.js (libros
-- 97899990003…, lectores 99990003… y sus rechazos en la bitácora).
-- No toca nada más: solo filas con los identificadores de prueba.
--
-- Uso (PowerShell, desde la carpeta del proyecto), ANTES de cada corrida:
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/limpiar-pruebas-api.sql
-- =====================================================================

\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- Préstamos del lector de prueba, del libro de prueba o registrados por la
-- cuenta de bibliotecario de prueba
DELETE FROM biblioteca.prestamo
WHERE  isbn IN ('9789999000001', '9789999000002', '9789999000003')
   OR  id_lector IN (SELECT id_usuario FROM biblioteca.usuario WHERE documento = '9999000001')
   OR  id_bibliotecario IN (SELECT id_usuario FROM biblioteca.usuario WHERE documento = '9999000002');

-- Los libros de prueba: sus autores (relación), copias y el libro
DELETE FROM biblioteca.libro_autor WHERE isbn IN ('9789999000001', '9789999000002', '9789999000003');
DELETE FROM biblioteca.ejemplar    WHERE isbn IN ('9789999000001', '9789999000002', '9789999000003');
DELETE FROM biblioteca.libro       WHERE isbn IN ('9789999000001', '9789999000002', '9789999000003');

-- Los autores de prueba, si ya no tienen libros
DELETE FROM biblioteca.autor a
WHERE  a.nombre IN ('Autora Prueba API', 'Coautor Prueba API')
  AND  NOT EXISTS (SELECT 1 FROM biblioteca.libro_autor la WHERE la.id_autor = a.id_autor);

-- El lector y la cuenta de bibliotecario de prueba (ON DELETE CASCADE
-- borra su fila en lector o bibliotecario)
DELETE FROM biblioteca.usuario WHERE documento IN ('9999000001', '9999000002', '9999000003');

-- Hito 6: lo que carga probar-carga-csv.js
DELETE FROM biblioteca.prestamo
WHERE  isbn LIKE '97899990003%'
   OR  id_lector IN (SELECT id_usuario FROM biblioteca.usuario WHERE documento LIKE '99990003%');
DELETE FROM biblioteca.libro_autor WHERE isbn LIKE '97899990003%';
DELETE FROM biblioteca.ejemplar    WHERE isbn LIKE '97899990003%';
DELETE FROM biblioteca.libro       WHERE isbn LIKE '97899990003%';
DELETE FROM biblioteca.autor a
WHERE  a.nombre LIKE '%Prueba API CSV'
  AND  NOT EXISTS (SELECT 1 FROM biblioteca.libro_autor la WHERE la.id_autor = a.id_autor);
DELETE FROM biblioteca.categoria c
WHERE  lower(c.nombre) = 'prueba api csv'
  AND  NOT EXISTS (SELECT 1 FROM biblioteca.libro l WHERE l.id_categoria = c.id_categoria);
DELETE FROM biblioteca.usuario WHERE documento LIKE '99990003%';
DELETE FROM carga.rechazo_carga WHERE archivo LIKE 'prueba-api-%';

COMMIT;

\echo
\echo '=== Datos de prueba de la API borrados (esperado: 0 | 0 | 0)'
SELECT (SELECT count(*) FROM biblioteca.libro   WHERE isbn LIKE '9789999%')       AS libros_prueba,
       (SELECT count(*) FROM biblioteca.usuario WHERE documento LIKE '9999%')     AS cuentas_prueba,
       (SELECT count(*) FROM biblioteca.autor   WHERE nombre LIKE '%Prueba API')  AS autores_prueba;

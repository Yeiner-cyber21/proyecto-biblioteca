-- =====================================================================
-- preparar-demo.sql  ·  Hito 6: deja la base lista para la demo en vivo
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Se corre el MISMO DÍA de la sustentación, poco antes de empezar, y
-- después de cada ensayo de la demo. Es re-ejecutable.
--
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito6/preparar-demo.sql
--
-- Qué hace:
--   1. Borra lo que crea la demo: los libros de prueba (ISBN 9789999…, como
--      "Los ejércitos" y los de libros_demo.csv), los autores y categorías
--      que quedan sin libros, el lector 1000000099, la cuenta de
--      bibliotecario 2000000099, sus préstamos y los rechazos de las cargas
--      CSV hechas desde la aplicación (las del Hito 2 guardan la ruta
--      completa del archivo, /scripts/datos/…, y se conservan). Por la API
--      no se pueden borrar (ningún rol tiene DELETE), por eso lo hace curso.
--   2. Reactiva los libros, copias y lectores que se hayan dado de baja en
--      un ensayo (en los datos del proyecto todos están activos).
--   3. Borra lo que deja probar-api.js (hito5/limpiar-pruebas-api.sql).
--   4. Vuelve a crear los 30 préstamos de prueba con fechas de HOY
--      (hito2/datos-prueba.sql). Así la mora es la esperada: Sebastián 31
--      días, Juan David 13 y 6, Valentina 7 y Andrés Felipe 2. Borra
--      también los préstamos y devoluciones que se hicieron en la demo,
--      porque los registra la bibliotecaria de prueba.
--   5. Restablece la cuenta del administrador y la de la auditora
--      (hito5/cuentas-prueba.sql).
--
-- Ojo con la hora: el contenedor usa UTC. Desde las 7 p. m. de Colombia
-- PostgreSQL ya está en el día siguiente, así que este script se corre
-- en la misma franja (antes o después de las 7 p. m.) en que se hará la demo.
-- =====================================================================

\set ON_ERROR_STOP on
\pset pager off

BEGIN;

-- 1. Lo que crea la demo del guion
DELETE FROM biblioteca.prestamo
WHERE  isbn LIKE '9789999%'
   OR  id_lector        IN (SELECT id_usuario FROM biblioteca.usuario WHERE documento = '1000000099')
   OR  id_bibliotecario IN (SELECT id_usuario FROM biblioteca.usuario WHERE documento = '2000000099');

DELETE FROM biblioteca.libro_autor WHERE isbn LIKE '9789999%';
DELETE FROM biblioteca.ejemplar    WHERE isbn LIKE '9789999%';
DELETE FROM biblioteca.libro       WHERE isbn LIKE '9789999%';

-- Los autores y las categorías que quedaron sin libros (en los datos del
-- proyecto, todos tienen al menos uno)
DELETE FROM biblioteca.autor a
WHERE  NOT EXISTS (SELECT 1 FROM biblioteca.libro_autor la WHERE la.id_autor = a.id_autor);
DELETE FROM biblioteca.categoria c
WHERE  NOT EXISTS (SELECT 1 FROM biblioteca.libro l WHERE l.id_categoria = c.id_categoria);

-- Los rechazos de las cargas CSV hechas desde la aplicación
DELETE FROM carga.rechazo_carga WHERE archivo NOT LIKE '/%';

-- El lector y la cuenta de la demo (ON DELETE CASCADE borra su fila en
-- lector o bibliotecario)
DELETE FROM biblioteca.usuario WHERE documento IN ('1000000099', '2000000099');

-- 2. Lo que se haya dado de baja en un ensayo
UPDATE biblioteca.libro    SET activo = true     WHERE NOT activo;
UPDATE biblioteca.ejemplar SET estado = 'activo' WHERE estado <> 'activo';
UPDATE biblioteca.usuario  SET activo = true     WHERE perfil = 'lector' AND NOT activo;

COMMIT;

-- 3, 4 y 5. Los scripts del proyecto, en este orden
\ir ../hito5/limpiar-pruebas-api.sql
\ir ../hito2/datos-prueba.sql
\ir ../hito5/cuentas-prueba.sql

\echo
\echo '=== Base lista para la demo (esperado: 37 | 104 | 20 | 30 | 10 | 5 | 0)'
SELECT (SELECT count(*) FROM biblioteca.libro)                                AS libros,
       (SELECT count(*) FROM biblioteca.ejemplar)                             AS ejemplares,
       (SELECT count(*) FROM biblioteca.lector)                               AS lectores,
       (SELECT count(*) FROM biblioteca.prestamo)                             AS prestamos,
       (SELECT count(*) FROM biblioteca.prestamo WHERE fecha_devolucion IS NULL) AS abiertos,
       (SELECT count(*) FROM biblioteca.prestamo
        WHERE  fecha_devolucion IS NULL AND fecha_vencimiento < CURRENT_DATE) AS en_mora,
       (SELECT count(*) FROM biblioteca.usuario
        WHERE  documento IN ('1000000099', '2000000099'))                     AS restos_demo;

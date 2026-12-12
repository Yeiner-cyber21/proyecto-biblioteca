-- =====================================================================
-- pruebas-carga-csv.sql  ·  Hito 6: la carga masiva desde CSV por la API
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Prueba las funciones cargar_libros_csv y cargar_lectores_csv
-- (objetos-api.sql, sección 8) directamente en la base, con el rol de cada
-- perfil. Requisito: la base con los datos del proyecto (README, sección 2).
--
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito6/pruebas-carga-csv.sql
--
-- Todo corre dentro de BEGIN … ROLLBACK, con ON_ERROR_ROLLBACK (psql deshace
-- solo la sentencia que falla): al final la base queda como estaba.
--
-- RESULTADO ESPERADO, escrito antes de correrlo:
--   1. Los CSV con errores del curso dan lo mismo que en el Hito 2:
--      libros 0 cargadas y 8 rechazadas; lectores 0 y 6, con los mismos motivos.
--   2. Un archivo nuevo (finales de línea CRLF y marca BOM, como lo guarda
--      Windows): 3 cargadas y 2 rechazadas (ISBN de 12 dígitos e ISBN repetido
--      en el archivo). La categoría escrita de tres formas queda una sola.
--   3. El mismo archivo otra vez: 0 cargadas y 5 rechazadas. No duplica nada.
--   4. Un encabezado equivocado: todas las filas rechazadas con ese motivo.
--   5. Lectores nuevos: 2 cargados y 1 rechazado; cada uno entra con su
--      documento como contraseña, guardada como hash bcrypt.
--   6. Muestra 4 ERROR, todos esperados: el archivo vacío y los tres perfiles
--      que no son bibliotecario (permission denied).
-- =====================================================================

\set ON_ERROR_STOP off
\set ON_ERROR_ROLLBACK on
\pset pager off

-- Los dos CSV con errores del curso, leídos del servidor (solo curso puede)
SELECT pg_read_file('/scripts/datos/libros_semilla_con_errores.csv')   AS libros_errores,
       pg_read_file('/scripts/datos/lectores_semilla_con_errores.csv') AS lectores_errores \gset

-- Un archivo nuevo, escrito aquí: BOM al inicio (\xEF\xBB\xBF) y CRLF al final de cada
-- línea. psql convierte \r, \n y \x dentro de las comillas de \set.
\set libros_nuevos '﻿isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles\r\n9789999000201,Libro de prueba uno,Autora Prueba CSV,Prueba csv,2020,2\r\n9789999000202,Libro de prueba dos,Autora Prueba CSV,prueba CSV,2021,1\r\n9789999000203,Libro de prueba tres,Coautor Prueba CSV,Prueba Csv,2019,1\r\n978999900020,ISBN de doce dígitos,Autora Prueba CSV,Prueba Csv,2020,1\r\n9789999000201,ISBN repetido en el archivo,Autora Prueba CSV,Prueba Csv,2020,1\r\n'
\set lectores_nuevos 'documento,nombres,apellidos,correo,telefono\n9999000201,Lectora,Prueba CSV,lectora.prueba.csv@correo-ejemplo.edu.co,3009990201\n9999000202,Lector,Prueba CSV,LECTOR.PRUEBA.CSV@correo-ejemplo.edu.co,(300) 999-0202\n9999000201,Repetida,Prueba CSV,otra.prueba.csv@correo-ejemplo.edu.co,3009990203\n'

BEGIN;

\echo
\echo '=== 1. Los CSV con errores del curso, como bibliotecario (esperado: 0 y 8; 0 y 6)'
SET ROLE g9_bibliotecario;
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, f->>'linea' AS linea, f->>'motivo' AS motivo
FROM   (SELECT biblioteca.cargar_libros_csv('prueba-libros-errores.csv', :'libros_errores') AS r) x,
       jsonb_array_elements(r->'rechazos') AS f;
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, f->>'linea' AS linea, f->>'motivo' AS motivo
FROM   (SELECT biblioteca.cargar_lectores_csv('prueba-lectores-errores.csv', :'lectores_errores') AS r) x,
       jsonb_array_elements(r->'rechazos') AS f;

\echo
\echo '=== 2. Un archivo nuevo con CRLF y BOM (esperado: 3 cargadas y 2 rechazadas)'
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, r->'rechazos' AS rechazos
FROM   (SELECT biblioteca.cargar_libros_csv('prueba-libros-nuevos.csv', :'libros_nuevos') AS r) x;
RESET ROLE;
\echo '    Lo que quedó (esperado: 3 libros, 4 copias, 1 categoría "Prueba Csv", 2 autores)'
SELECT (SELECT count(*) FROM biblioteca.libro    WHERE isbn LIKE '97899990002%') AS libros,
       (SELECT count(*) FROM biblioteca.ejemplar WHERE isbn LIKE '97899990002%') AS copias,
       (SELECT string_agg(nombre, ', ') FROM biblioteca.categoria WHERE lower(nombre) = 'prueba csv') AS categoria,
       (SELECT count(*) FROM biblioteca.autor    WHERE nombre LIKE '%Prueba CSV') AS autores;

\echo
\echo '=== 3. El mismo archivo otra vez (esperado: 0 cargadas y 5 rechazadas; no duplica)'
SET ROLE g9_bibliotecario;
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, f->>'linea' AS linea, f->>'motivo' AS motivo
FROM   (SELECT biblioteca.cargar_libros_csv('prueba-libros-nuevos.csv', :'libros_nuevos') AS r) x,
       jsonb_array_elements(r->'rechazos') AS f;

\echo
\echo '=== 4. Encabezado equivocado (esperado: 0 cargadas y 1 rechazada por el encabezado)'
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, r->'rechazos'->0->>'motivo' AS motivo
FROM   (SELECT biblioteca.cargar_libros_csv('prueba-encabezado.csv',
               E'codigo,nombre,escritor,tipo,anio,copias\n9789999000299,Otro libro,Otro Autor,Novela,2020,1\n') AS r) x;

\echo
\echo '>> 5. Archivo vacío: debe fallar'
SELECT biblioteca.cargar_libros_csv('prueba-vacio.csv', '   ');

\echo
\echo '=== 6. Lectores nuevos (esperado: 2 cargados y 1 rechazado por documento repetido)'
SELECT r->>'cargadas' AS cargadas, r->>'rechazadas' AS rechazadas, r->'rechazos'->0->>'motivo' AS motivo
FROM   (SELECT biblioteca.cargar_lectores_csv('prueba-lectores-nuevos.csv', :'lectores_nuevos') AS r) x;
RESET ROLE;
\echo '    Cómo quedaron (esperado: correo en minúsculas, teléfono sin separadores y hash que valida el documento)'
SELECT u.documento, u.correo, l.telefono, left(u.contrasena_hash, 7) AS hash,
       public.crypt(u.documento, u.contrasena_hash) = u.contrasena_hash AS clave_inicial_es_el_documento
FROM   biblioteca.usuario u JOIN biblioteca.lector l USING (id_usuario)
WHERE  u.documento LIKE '99990002%' ORDER BY u.documento;

\echo
\echo '=== 7. Los demás perfiles no pueden cargar'
\echo '>> lector: debe fallar (permission denied)'
SET ROLE g9_lector;
SELECT biblioteca.cargar_libros_csv('prueba-lector.csv', :'libros_errores');
RESET ROLE;
\echo '>> auditor: debe fallar (permission denied)'
SET ROLE g9_auditor;
SELECT biblioteca.cargar_lectores_csv('prueba-auditor.csv', :'lectores_errores');
RESET ROLE;
\echo '>> administrador: debe fallar (permission denied)'
SET ROLE g9_administrador;
SELECT biblioteca.cargar_lectores_csv('prueba-administrador.csv', :'lectores_errores');
RESET ROLE;

\echo
\echo '=== 8. La bitácora de esta corrida (esperado: 8, 6, 7, 1 y 1; el archivo nuevo suma sus dos corridas, 2 y 5)'
SELECT archivo, count(*) AS rechazos
FROM   carga.rechazo_carga
WHERE  archivo LIKE 'prueba-%'
  AND  archivo NOT LIKE 'prueba-api-%'   -- los de probar-carga-csv.js no son de esta corrida
GROUP BY archivo ORDER BY min(id);

ROLLBACK;

\echo
\echo '=== Fin: todo se deshizo con ROLLBACK (esperado: 0 | 0)'
SELECT (SELECT count(*) FROM biblioteca.libro   WHERE isbn LIKE '97899990002%')   AS libros_prueba,
       (SELECT count(*) FROM biblioteca.usuario WHERE documento LIKE '99990002%') AS lectores_prueba;

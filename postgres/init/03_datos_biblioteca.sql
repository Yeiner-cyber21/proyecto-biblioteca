-- ============================================================
-- 03_datos_biblioteca.sql
-- Carga automática inicial del catálogo y los lectores.
-- Se ejecuta después de 01_esquema.sql y 02_carga.sql.
-- ============================================================

\set ON_ERROR_STOP on

\echo '=== Cargando libros del curso ==='
\set archivo /scripts/datos/libros_semilla.csv
\i /scripts/hito2/carga-libros.sql

\echo '=== Cargando lectores del curso ==='
\set archivo /scripts/datos/lectores_semilla.csv
\i /scripts/hito2/carga-lectores.sql

\echo '=== Cargando libros propios del grupo ==='
\set archivo /scripts/datos/libros_propios.csv
\i /scripts/hito2/carga-libros.sql

\echo '=== Verificación de datos iniciales ==='

SELECT
    (SELECT COUNT(*) FROM biblioteca.libro) AS libros,
    (SELECT COUNT(*) FROM biblioteca.ejemplar) AS ejemplares,
    (SELECT COUNT(*) FROM biblioteca.autor) AS autores,
    (SELECT COUNT(*) FROM biblioteca.categoria) AS categorias,
    (SELECT COUNT(*) FROM biblioteca.lector) AS lectores,
    (SELECT COUNT(*) FROM biblioteca.usuario WHERE perfil = 'lector') AS usuarios_lector;

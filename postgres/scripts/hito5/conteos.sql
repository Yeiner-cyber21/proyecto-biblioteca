-- =====================================================================
-- conteos.sql  ·  Hito 5: conteo de filas del esquema biblioteca
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- Para comprobar un respaldo (S25, parte B, punto 5): se corre en la base
-- original y en la copia restaurada, y los conteos deben coincidir.
--   docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/conteos.sql
--   docker compose exec postgres psql -U curso -d copia -f /scripts/hito5/conteos.sql
-- También muestra cuántos permisos tienen los roles g9_* en la base: el
-- respaldo los guarda (líneas ACL de pg_restore -l), así que deben coincidir.
-- =====================================================================

\pset pager off

SELECT current_database() AS base,
       (SELECT count(*) FROM biblioteca.usuario)       AS usuarios,
       (SELECT count(*) FROM biblioteca.lector)        AS lectores,
       (SELECT count(*) FROM biblioteca.bibliotecario) AS bibliotecarios,
       (SELECT count(*) FROM biblioteca.categoria)     AS categorias,
       (SELECT count(*) FROM biblioteca.autor)         AS autores,
       (SELECT count(*) FROM biblioteca.libro)         AS libros,
       (SELECT count(*) FROM biblioteca.libro_autor)   AS libro_autor,
       (SELECT count(*) FROM biblioteca.ejemplar)      AS ejemplares,
       (SELECT count(*) FROM biblioteca.prestamo)      AS prestamos;

SELECT current_database() AS base,
       (SELECT count(*) FROM information_schema.role_table_grants
        WHERE  table_schema = 'biblioteca' AND grantee LIKE 'g9\_%')   AS permisos_tablas_y_vistas,
       (SELECT count(*) FROM information_schema.role_routine_grants
        WHERE  routine_schema = 'biblioteca' AND grantee LIKE 'g9\_%') AS permisos_rutinas;

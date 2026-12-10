-- =====================================================================
-- objetos-api.sql  ·  Hito 5: vistas y rutinas que usa la API REST
--                     (Hito 6: la sección 8, carga masiva desde CSV por la API)
-- 750006C Bases de Datos · Universidad del Valle · Grupo 9
-- Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura
--
-- La API (node/proyecto/) no toca las tablas directamente salvo en lo
-- mínimo: lee VISTAS y escribe con PROCEDIMIENTOS SECURITY DEFINER, que son
-- "la única puerta" a las tablas con reglas (S24, sección 3.6). Este archivo
-- crea esos objetos; los permisos de cada rol están en roles.sql.
--
-- Está en dos lugares, con el MISMO contenido:
--   postgres/init/04_objetos_api.sql   (una base nueva nace con esto)
--   postgres/scripts/objetos-api.sql   (para correrlo a mano)
-- En una base que ya existe (PowerShell, desde la carpeta del proyecto),
-- en este orden: programación del Hito 4, este archivo y luego los roles:
--   docker compose exec postgres psql -U curso -d curso -f /scripts/programacion.sql
--   docker compose exec postgres psql -U curso -d curso -f /scripts/objetos-api.sql
--   docker compose exec postgres psql -U curso -d curso -f /scripts/roles.sql
--
-- Re-ejecutable: CREATE OR REPLACE (conserva los permisos ya dados). Sin
-- meta-comandos de psql, para que también funcione en pgAdmin.
--
-- Decisiones:
--   - Las vistas NO llaman funciones: una vista lee las tablas con los
--     permisos de su dueño (curso), pero las funciones que llama corren con
--     los permisos de QUIEN CONSULTA. Con una función adentro, el lector
--     necesitaría leer la tabla prestamo. Por eso los cálculos van en línea.
--   - Cada rutina SECURITY DEFINER fija su search_path y nace sin EXECUTE
--     para PUBLIC (se le quita en la misma transacción en que se crea).
--   - "No existe" se lanza con el SQLSTATE no_data_found (P0002): la API lo
--     traduce a 404. Una regla de negocio se lanza con RAISE EXCEPTION
--     normal (P0001): la API la traduce a 422.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 0. Funciones de la primera versión de roles.sql (commits 4cbed66 y
--    40fa36e) que este archivo reemplaza. Se borran para que no queden
--    rutinas SECURITY DEFINER sin uso en la base:
--      validar_credenciales  -> cuenta_para_login + bcrypt.compare en la API
--      crear_usuario         -> crear_cuenta (administrador) y
--                               registrar_lector (bibliotecario)
--      consultar_*_lector    -> historial_lector y la vista lectores_detalle
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS biblioteca.validar_credenciales(varchar, text);
DROP FUNCTION IF EXISTS biblioteca.crear_usuario(varchar, varchar, varchar, varchar, text, varchar, varchar);
DROP FUNCTION IF EXISTS biblioteca.consultar_datos_lector(integer);
DROP FUNCTION IF EXISTS biblioteca.consultar_historial_lector(integer);

-- ---------------------------------------------------------------------
-- 1. Los 4 reportes del proyecto (sección 3.1), como vistas
--    Son las mismas de postgres/scripts/hito2/reportes.sql (Hito 2), copiadas
--    aquí para que una base nueva creada con init/ ya las tenga: los permisos
--    del auditor (roles.sql) se dan sobre ellas.
-- ---------------------------------------------------------------------

-- Reporte 1: los 20 libros más prestados (con empates en el puesto 20)
CREATE OR REPLACE VIEW biblioteca.reporte_top_libros AS
SELECT isbn, titulo, prestamos
FROM (
    SELECT   l.isbn, l.titulo, count(p.id_prestamo) AS prestamos
    FROM     biblioteca.libro l
    LEFT JOIN biblioteca.prestamo p ON p.isbn = l.isbn
    GROUP BY l.isbn, l.titulo
    ORDER BY prestamos DESC
    FETCH FIRST 20 ROWS WITH TIES
) AS top;

-- Reporte 2: el o los lectores que más han leído (préstamos devueltos)
CREATE OR REPLACE VIEW biblioteca.reporte_mas_lectores AS
WITH leidos AS (
    SELECT   p.id_lector, count(*) AS devueltos
    FROM     biblioteca.prestamo p
    WHERE    p.fecha_devolucion IS NOT NULL          -- solo préstamos completados
    GROUP BY p.id_lector
)
SELECT u.documento, u.nombres, u.apellidos, x.devueltos
FROM   leidos x
JOIN   biblioteca.usuario u ON u.id_usuario = x.id_lector
WHERE  x.devueltos = (SELECT max(devueltos) FROM leidos);

-- Reporte 3: lectores morosos (una fila por lector)
CREATE OR REPLACE VIEW biblioteca.reporte_morosos AS
SELECT u.documento, u.nombres, u.apellidos
FROM   biblioteca.lector le
JOIN   biblioteca.usuario u ON u.id_usuario = le.id_usuario
WHERE  EXISTS (SELECT 1
               FROM   biblioteca.prestamo p
               WHERE  p.id_lector = le.id_usuario            -- préstamos de ESTE lector
                 AND  p.fecha_devolucion IS NULL             -- que no ha devuelto
                 AND  p.fecha_vencimiento < CURRENT_DATE);   -- y que ya vencieron

-- Reporte 4: préstamos en mora, la lista de "Enviar notificación"
CREATE OR REPLACE VIEW biblioteca.reporte_prestamos_mora AS
SELECT u.nombres || ' ' || u.apellidos      AS lector,
       u.correo,
       le.telefono,
       l.titulo,
       p.numero_copia                       AS copia,
       p.fecha_vencimiento,
       CURRENT_DATE - p.fecha_vencimiento   AS dias_mora
FROM   biblioteca.prestamo p
JOIN   biblioteca.lector   le ON le.id_usuario = p.id_lector
JOIN   biblioteca.usuario  u  ON u.id_usuario  = le.id_usuario
JOIN   biblioteca.libro    l  ON l.isbn        = p.isbn
WHERE  p.fecha_devolucion IS NULL                 -- no devuelto
  AND  p.fecha_vencimiento < CURRENT_DATE;        -- y ya vencido

-- ---------------------------------------------------------------------
-- 2. Vistas de la API
-- ---------------------------------------------------------------------

-- Catálogo con disponibilidad (sección 3.1 y perfil lector, sección 4).
-- "disponibles" es la misma regla de la función ejemplares_disponibles del
-- Hito 4 (copias activas de un libro activo sin préstamo abierto), escrita
-- en línea por la razón de arriba. El lector solo ve los activos (la API
-- filtra); el bibliotecario también ve los dados de baja.
CREATE OR REPLACE VIEW biblioteca.catalogo AS
SELECT l.isbn,
       l.titulo,
       aut.autores,
       c.nombre                         AS categoria,
       l.anio_publicacion,
       coalesce(ej.total, 0)::integer       AS ejemplares,
       coalesce(ej.disponibles, 0)::integer AS disponibles,
       l.activo
FROM   biblioteca.libro     l
JOIN   biblioteca.categoria c ON c.id_categoria = l.id_categoria
LEFT JOIN LATERAL (
       SELECT string_agg(a.nombre, ', ' ORDER BY a.nombre) AS autores
       FROM   biblioteca.libro_autor la
       JOIN   biblioteca.autor       a ON a.id_autor = la.id_autor
       WHERE  la.isbn = l.isbn) aut ON true
LEFT JOIN LATERAL (
       SELECT count(*) AS total,
              count(*) FILTER (
                  WHERE e.estado = 'activo'
                    AND l.activo
                    AND NOT EXISTS (SELECT 1
                                    FROM   biblioteca.prestamo p
                                    WHERE  p.isbn = e.isbn
                                      AND  p.numero_copia = e.numero_copia
                                      AND  p.fecha_devolucion IS NULL)) AS disponibles
       FROM   biblioteca.ejemplar e
       WHERE  e.isbn = l.isbn) ej ON true;

-- Los lectores con su situación (para el bibliotecario). Sin contraseñas.
CREATE OR REPLACE VIEW biblioteca.lectores_detalle AS
SELECT u.documento,
       u.nombres,
       u.apellidos,
       u.correo,
       le.telefono,
       u.activo,
       (SELECT count(*) FROM biblioteca.prestamo p
        WHERE  p.id_lector = u.id_usuario
          AND  p.fecha_devolucion IS NULL)::integer                 AS prestamos_activos,
       (SELECT count(*) FROM biblioteca.prestamo p
        WHERE  p.id_lector = u.id_usuario
          AND  p.fecha_devolucion IS NULL
          AND  p.fecha_vencimiento < CURRENT_DATE)::integer         AS prestamos_en_mora
FROM   biblioteca.usuario u
JOIN   biblioteca.lector  le ON le.id_usuario = u.id_usuario;

-- Los préstamos con nombres y estado calculado (la mora no se guarda).
CREATE OR REPLACE VIEW biblioteca.prestamos_detalle AS
SELECT p.id_prestamo,
       u.documento,
       u.nombres || ' ' || u.apellidos     AS lector,
       p.isbn,
       l.titulo,
       p.numero_copia,
       ub.nombres || ' ' || ub.apellidos   AS bibliotecario,
       p.fecha_prestamo,
       p.fecha_vencimiento,
       p.fecha_devolucion,
       CASE WHEN p.fecha_devolucion IS NOT NULL         THEN 'devuelto'
            WHEN p.fecha_vencimiento < CURRENT_DATE     THEN 'en mora'
            ELSE 'al día' END                          AS estado,
       CASE WHEN p.fecha_devolucion IS NULL
             AND p.fecha_vencimiento < CURRENT_DATE
            THEN CURRENT_DATE - p.fecha_vencimiento
            ELSE 0 END                                 AS dias_mora
FROM   biblioteca.prestamo p
JOIN   biblioteca.usuario  u  ON u.id_usuario  = p.id_lector
JOIN   biblioteca.libro    l  ON l.isbn        = p.isbn
JOIN   biblioteca.usuario  ub ON ub.id_usuario = p.id_bibliotecario;

-- Las cuentas que administra el administrador (sección 4): bibliotecarios,
-- auditores y administradores. Sin la columna del hash, y sin los lectores
-- (sus cuentas las gestiona el bibliotecario).
CREATE OR REPLACE VIEW biblioteca.cuentas AS
SELECT id_usuario, documento, nombres, apellidos, correo, perfil,
       activo, debe_cambiar_contrasena, fecha_registro
FROM   biblioteca.usuario
WHERE  perfil IN ('bibliotecario', 'auditor', 'administrador');

-- ---------------------------------------------------------------------
-- 3. Login: lo único que puede hacer el rol autenticador
--    Devuelve el hash bcrypt de UNA cuenta activa, buscada por correo (el
--    login del proyecto). La API lo compara con bcrypt.compare; ningún perfil
--    puede leer la columna contrasena_hash (S24, secciones 4.1 y 9).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION biblioteca.cuenta_para_login(p_correo varchar)
RETURNS TABLE (id_usuario integer, documento varchar, nombres varchar,
               apellidos varchar, perfil varchar, contrasena_hash varchar,
               debe_cambiar_contrasena boolean)
LANGUAGE sql STABLE
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT u.id_usuario, u.documento, u.nombres, u.apellidos, u.perfil,
           u.contrasena_hash, u.debe_cambiar_contrasena
    FROM   biblioteca.usuario u
    WHERE  u.correo = lower(trim(p_correo))
      AND  u.activo;
$$;
REVOKE EXECUTE ON FUNCTION biblioteca.cuenta_para_login(varchar) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 4. Historial de un lector (sección 4: el lector ve su propio historial,
--    incluida su mora). La base no sabe QUÉ lector está conectado (todos
--    comparten el rol g9_lector): la API pasa el documento de la SESIÓN,
--    nunca uno que venga en la URL (S24, sección 9).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION biblioteca.historial_lector(p_documento varchar)
RETURNS TABLE (id_prestamo integer, isbn varchar, titulo varchar,
               numero_copia smallint, fecha_prestamo date, fecha_vencimiento date,
               fecha_devolucion date, estado text, dias_mora integer)
LANGUAGE sql STABLE
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT d.id_prestamo, d.isbn, d.titulo, d.numero_copia, d.fecha_prestamo,
           d.fecha_vencimiento, d.fecha_devolucion, d.estado, d.dias_mora
    FROM   biblioteca.prestamos_detalle d
    WHERE  d.documento = p_documento
    ORDER BY d.fecha_prestamo DESC, d.id_prestamo DESC;
$$;
REVOKE EXECUTE ON FUNCTION biblioteca.historial_lector(varchar) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 5. Libros: alta y edición (sección 3.1, punto 1; perfil bibliotecario)
--    Un libro son varias filas (libro, sus autores y sus copias): se
--    registran en un solo procedimiento, que es atómico (S21, sección 5.3).
--    Implementa la regla que quedó pendiente en el Hito 4: TODO LIBRO TIENE
--    AL MENOS UN AUTOR. Como el bibliotecario no tiene INSERT sobre libro,
--    esta es la única forma de crear uno.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE biblioteca.registrar_libro(p_isbn       varchar,
                                                       p_titulo     varchar,
                                                       p_anio       integer,
                                                       p_categoria  varchar,
                                                       p_autores    varchar[],
                                                       p_ejemplares integer DEFAULT 1)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_categoria  integer;
    v_autor      integer;
    v_nombre     varchar;
    v_autores    varchar[];
BEGIN
    -- Autores sin vacíos ni repetidos (sin distinguir mayúsculas, como el Hito 3)
    SELECT coalesce(array_agg(x.nombre ORDER BY x.pos), '{}')
    INTO   v_autores
    FROM  (SELECT DISTINCT ON (lower(trim(a))) trim(a) AS nombre, pos
           FROM   unnest(p_autores) WITH ORDINALITY AS t(a, pos)
           WHERE  trim(coalesce(a, '')) <> ''
           ORDER BY lower(trim(a)), pos) x;
    IF cardinality(v_autores) = 0 THEN
        RAISE EXCEPTION 'Todo libro debe tener al menos un autor';
    END IF;
    IF trim(coalesce(p_categoria, '')) = '' THEN
        RAISE EXCEPTION 'El libro debe tener una categoría';
    END IF;
    IF p_ejemplares IS NULL OR p_ejemplares NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'El número de ejemplares debe estar entre 1 y 50';
    END IF;

    -- La categoría existente (sin distinguir mayúsculas) o una nueva
    SELECT id_categoria INTO v_categoria
    FROM   biblioteca.categoria
    WHERE  lower(nombre) = lower(trim(p_categoria));
    IF NOT FOUND THEN
        INSERT INTO biblioteca.categoria (nombre) VALUES (trim(p_categoria))
        RETURNING id_categoria INTO v_categoria;
    END IF;

    INSERT INTO biblioteca.libro (isbn, titulo, anio_publicacion, id_categoria)
    VALUES (p_isbn, trim(p_titulo), p_anio, v_categoria);

    FOREACH v_nombre IN ARRAY v_autores LOOP
        SELECT id_autor INTO v_autor
        FROM   biblioteca.autor
        WHERE  lower(trim(nombre)) = lower(v_nombre);
        IF NOT FOUND THEN
            INSERT INTO biblioteca.autor (nombre) VALUES (v_nombre)
            RETURNING id_autor INTO v_autor;
        END IF;
        INSERT INTO biblioteca.libro_autor (isbn, id_autor) VALUES (p_isbn, v_autor);
    END LOOP;

    INSERT INTO biblioteca.ejemplar (isbn, numero_copia)
    SELECT p_isbn, g FROM generate_series(1, p_ejemplares) AS g;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.registrar_libro(varchar, varchar, integer, varchar, varchar[], integer) FROM PUBLIC;

-- Edición: título, año, categoría y (si se envían) los autores, que se
-- reemplazan completos. La regla "al menos un autor" se mantiene.
CREATE OR REPLACE PROCEDURE biblioteca.actualizar_libro(p_isbn      varchar,
                                                        p_titulo    varchar,
                                                        p_anio      integer,
                                                        p_categoria varchar,
                                                        p_autores   varchar[] DEFAULT NULL)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_categoria  integer;
    v_autor      integer;
    v_nombre     varchar;
    v_autores    varchar[];
BEGIN
    IF NOT EXISTS (SELECT 1 FROM biblioteca.libro WHERE isbn = p_isbn) THEN
        RAISE EXCEPTION 'No existe un libro con ISBN %', p_isbn
              USING ERRCODE = 'no_data_found';
    END IF;
    IF trim(coalesce(p_categoria, '')) = '' THEN
        RAISE EXCEPTION 'El libro debe tener una categoría';
    END IF;

    SELECT id_categoria INTO v_categoria
    FROM   biblioteca.categoria
    WHERE  lower(nombre) = lower(trim(p_categoria));
    IF NOT FOUND THEN
        INSERT INTO biblioteca.categoria (nombre) VALUES (trim(p_categoria))
        RETURNING id_categoria INTO v_categoria;
    END IF;

    UPDATE biblioteca.libro
    SET    titulo = trim(p_titulo), anio_publicacion = p_anio, id_categoria = v_categoria
    WHERE  isbn = p_isbn;

    IF p_autores IS NOT NULL THEN
        SELECT coalesce(array_agg(x.nombre ORDER BY x.pos), '{}')
        INTO   v_autores
        FROM  (SELECT DISTINCT ON (lower(trim(a))) trim(a) AS nombre, pos
               FROM   unnest(p_autores) WITH ORDINALITY AS t(a, pos)
               WHERE  trim(coalesce(a, '')) <> ''
               ORDER BY lower(trim(a)), pos) x;
        IF cardinality(v_autores) = 0 THEN
            RAISE EXCEPTION 'Todo libro debe tener al menos un autor';
        END IF;
        DELETE FROM biblioteca.libro_autor WHERE isbn = p_isbn;
        FOREACH v_nombre IN ARRAY v_autores LOOP
            SELECT id_autor INTO v_autor
            FROM   biblioteca.autor
            WHERE  lower(trim(nombre)) = lower(v_nombre);
            IF NOT FOUND THEN
                INSERT INTO biblioteca.autor (nombre) VALUES (v_nombre)
                RETURNING id_autor INTO v_autor;
            END IF;
            INSERT INTO biblioteca.libro_autor (isbn, id_autor) VALUES (p_isbn, v_autor);
        END LOOP;
    END IF;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.actualizar_libro(varchar, varchar, integer, varchar, varchar[]) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 6. Lectores: alta, edición y baja (sección 3.1, punto 2; bibliotecario)
--    Un lector es una fila en usuario (perfil 'lector', con su login) y otra
--    en lector (teléfono). El bibliotecario no tiene INSERT ni UPDATE sobre
--    usuario: con ellos podría crear o cambiar cuentas de cualquier perfil.
--    Estos procedimientos solo tocan cuentas de perfil lector.
--    La contraseña llega YA convertida en hash bcrypt (la calcula la API).
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE biblioteca.registrar_lector(p_documento varchar,
                                                        p_nombres   varchar,
                                                        p_apellidos varchar,
                                                        p_correo    varchar,
                                                        p_telefono  varchar,
                                                        p_hash      varchar)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_id  integer;
BEGIN
    INSERT INTO biblioteca.usuario (documento, nombres, apellidos, correo,
                                    contrasena_hash, perfil)
    VALUES (p_documento, trim(p_nombres), trim(p_apellidos), lower(trim(p_correo)),
            p_hash, 'lector')
    RETURNING id_usuario INTO v_id;

    INSERT INTO biblioteca.lector (id_usuario, telefono) VALUES (v_id, p_telefono);
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.registrar_lector(varchar, varchar, varchar, varchar, varchar, varchar) FROM PUBLIC;

CREATE OR REPLACE PROCEDURE biblioteca.actualizar_lector(p_documento varchar,
                                                         p_nombres   varchar,
                                                         p_apellidos varchar,
                                                         p_correo    varchar,
                                                         p_telefono  varchar)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_id  integer;
BEGIN
    UPDATE biblioteca.usuario
    SET    nombres = trim(p_nombres), apellidos = trim(p_apellidos),
           correo  = lower(trim(p_correo))
    WHERE  documento = p_documento AND perfil = 'lector'
    RETURNING id_usuario INTO v_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe un lector con documento %', p_documento
              USING ERRCODE = 'no_data_found';
    END IF;

    UPDATE biblioteca.lector SET telefono = p_telefono WHERE id_usuario = v_id;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.actualizar_lector(varchar, varchar, varchar, varchar, varchar) FROM PUBLIC;

-- Baja (activo = false) o reactivación. No se borra: se conserva su historial.
CREATE OR REPLACE PROCEDURE biblioteca.cambiar_estado_lector(p_documento varchar,
                                                             p_activo    boolean)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
BEGIN
    UPDATE biblioteca.usuario
    SET    activo = p_activo
    WHERE  documento = p_documento AND perfil = 'lector';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe un lector con documento %', p_documento
              USING ERRCODE = 'no_data_found';
    END IF;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.cambiar_estado_lector(varchar, boolean) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 7. Cuentas de bibliotecario y auditor (sección 3.1, punto 3; administrador)
--    Decisión del grupo: el administrador crea, edita y desactiva cuentas de
--    BIBLIOTECARIO y de AUDITOR. Las de lector las maneja el bibliotecario, y
--    las de administrador se crean a mano (como curso): así ningún
--    administrador puede crear otro administrador ni cambiar un perfil.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE biblioteca.crear_cuenta(p_documento  varchar,
                                                    p_nombres    varchar,
                                                    p_apellidos  varchar,
                                                    p_correo     varchar,
                                                    p_perfil     varchar,
                                                    p_hash       varchar,
                                                    INOUT p_id_usuario integer DEFAULT NULL)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
BEGIN
    IF p_perfil IS NULL OR p_perfil NOT IN ('bibliotecario', 'auditor') THEN
        RAISE EXCEPTION 'El administrador solo crea cuentas de bibliotecario o de auditor (perfil recibido: %)',
                        coalesce(p_perfil, 'ninguno');
    END IF;

    INSERT INTO biblioteca.usuario (documento, nombres, apellidos, correo,
                                    contrasena_hash, perfil)
    VALUES (p_documento, trim(p_nombres), trim(p_apellidos), lower(trim(p_correo)),
            p_hash, p_perfil)
    RETURNING id_usuario INTO p_id_usuario;

    IF p_perfil = 'bibliotecario' THEN
        INSERT INTO biblioteca.bibliotecario (id_usuario) VALUES (p_id_usuario);
    END IF;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.crear_cuenta(varchar, varchar, varchar, varchar, varchar, varchar, integer) FROM PUBLIC;

-- Editar datos, activar/desactivar o poner una contraseña nueva (el hash lo
-- calcula la API). Un parámetro NULL deja el valor como estaba. Con una
-- contraseña nueva, la cuenta debe cambiarla en su próximo ingreso.
CREATE OR REPLACE PROCEDURE biblioteca.actualizar_cuenta(p_id_usuario integer,
                                                         p_nombres    varchar DEFAULT NULL,
                                                         p_apellidos  varchar DEFAULT NULL,
                                                         p_correo     varchar DEFAULT NULL,
                                                         p_activo     boolean DEFAULT NULL,
                                                         p_hash       varchar DEFAULT NULL)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
BEGIN
    UPDATE biblioteca.usuario
    SET    nombres   = coalesce(trim(p_nombres), nombres),
           apellidos = coalesce(trim(p_apellidos), apellidos),
           correo    = coalesce(lower(trim(p_correo)), correo),
           activo    = coalesce(p_activo, activo),
           contrasena_hash = coalesce(p_hash, contrasena_hash),
           debe_cambiar_contrasena = (p_hash IS NOT NULL) OR debe_cambiar_contrasena
    WHERE  id_usuario = p_id_usuario
      AND  perfil IN ('bibliotecario', 'auditor');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe una cuenta de bibliotecario o auditor con id %', p_id_usuario
              USING ERRCODE = 'no_data_found';
    END IF;
END;
$$;
REVOKE EXECUTE ON PROCEDURE biblioteca.actualizar_cuenta(integer, varchar, varchar, varchar, boolean, varchar) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 8. Carga masiva desde CSV por la API (Hito 6; sección 3.1, puntos 1 y 2;
--    sección 4: el bibliotecario carga libros y lectores por CSV)
--    La GUI lee el archivo en el navegador y la API envía su TEXTO a estas
--    funciones. Aplican la MISMA validación que carga-libros.sql y
--    carga-lectores.sql del Hito 2 (mismos motivos, mismo orden de reglas,
--    mismas tablas de paso del esquema carga): las filas válidas entran a
--    las tablas finales y las rechazadas quedan en carga.rechazo_carga.
--    Diferencias con los scripts:
--      - En vez de COPY desde un archivo del servidor, el texto llega como
--        parámetro y se parte en líneas (sirven finales LF y CRLF).
--      - Corren con el rol del bibliotecario (SECURITY DEFINER), no con curso.
--      - Devuelven un resumen en JSON: cargadas, rechazadas, el motivo de
--        cada rechazo y los totales después de la carga.
--    El TRUNCATE de las tablas de paso las bloquea hasta el final de la
--    transacción, así que dos cargas al mismo tiempo se turnan.
--    Si una fila válida chocara con una restricción (la "última línea de
--    defensa" del Hito 2), la función falla completa y no carga nada.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION biblioteca.cargar_libros_csv(p_archivo   varchar,
                                                        p_contenido text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_lineas     integer;
    v_resultado  jsonb;
BEGIN
    IF p_contenido IS NULL OR btrim(p_contenido) = '' THEN
        RAISE EXCEPTION 'El archivo está vacío';
    END IF;

    TRUNCATE carga.stg_linea, carga.stg_libro RESTART IDENTITY;

    -- 1. EXTRAER: una fila por línea, con su número (la 1 es el encabezado)
    INSERT INTO carga.stg_linea (n, linea) OVERRIDING SYSTEM VALUE
    SELECT t.n, t.linea
    FROM   regexp_split_to_table(p_contenido, E'\r\n|\r|\n') WITH ORDINALITY AS t(linea, n);
    GET DIAGNOSTICS v_lineas = ROW_COUNT;
    IF v_lineas > 5001 THEN
        RAISE EXCEPTION 'El archivo tiene % líneas: el máximo por carga es 5000 filas y el encabezado', v_lineas;
    END IF;

    -- 2. TRANSFORMAR: igual que carga-libros.sql
    INSERT INTO carga.stg_libro (linea_csv, contenido, num_campos, isbn, titulo,
                                 autor, categoria, anio_publicacion, ejemplares_disponibles)
    SELECT n,
           linea,
           coalesce(array_length(string_to_array(linea, ','), 1), 0),
           regexp_replace(split_part(linea, ',', 1), '[-\s]', '', 'g'),
           btrim(regexp_replace(split_part(linea, ',', 2), '\s+', ' ', 'g')),
           btrim(regexp_replace(split_part(linea, ',', 3), '\s+', ' ', 'g')),
           initcap(btrim(regexp_replace(split_part(linea, ',', 4), '\s+', ' ', 'g'))),
           btrim(split_part(linea, ',', 5)),
           btrim(split_part(linea, ',', 6))
    FROM   carga.stg_linea
    WHERE  n > 1
      AND  btrim(linea) <> '';

    -- 3. VALIDAR: la primera regla que se cumple da el motivo
    UPDATE carga.stg_libro AS s SET motivo = CASE
        WHEN (SELECT lower(regexp_replace(replace(replace(linea, chr(65279), ''), ';', ','), '\s', '', 'g'))
              FROM carga.stg_linea WHERE n = 1)
             IS DISTINCT FROM 'isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles'
            THEN 'encabezado no coincide con el esperado (isbn,titulo,autor,categoria,anio_publicacion,ejemplares_disponibles)'
        WHEN s.contenido LIKE '%"%'
            THEN 'contiene comillas: no se admiten comas dentro de un campo'
        WHEN s.num_campos = 1 AND s.contenido LIKE '%;%'
            THEN 'separador '';'' en lugar de '','' (¿guardado desde Excel en español?)'
        WHEN s.num_campos <> 6
            THEN 'tiene ' || s.num_campos || ' columnas, se esperaban 6'
        WHEN s.isbn = ''                                 THEN 'isbn vacío'
        WHEN s.isbn !~ '^[0-9]{13}$'                     THEN 'isbn no tiene 13 dígitos'
        WHEN s.titulo = ''                               THEN 'título vacío'
        WHEN char_length(s.titulo) > 200                 THEN 'título supera 200 caracteres'
        WHEN s.autor = ''                                THEN 'autor vacío'
        WHEN char_length(s.autor) > 120                  THEN 'autor supera 120 caracteres'
        WHEN s.categoria = ''                            THEN 'categoría vacía'
        WHEN char_length(s.categoria) > 40               THEN 'categoría supera 40 caracteres'
        WHEN s.anio_publicacion !~ '^[0-9]{1,4}$'        THEN 'año no numérico'
        WHEN s.anio_publicacion::integer NOT BETWEEN 1450 AND 2100
                                                         THEN 'año fuera de rango (1450-2100)'
        WHEN s.anio_publicacion::integer > extract(year FROM current_date)::integer
            THEN 'año en el futuro (posterior a ' || extract(year FROM current_date)::integer || ')'
        WHEN s.ejemplares_disponibles !~ '^-?[0-9]{1,6}$' THEN 'ejemplares no numérico'
        WHEN s.ejemplares_disponibles::integer < 0        THEN 'ejemplares negativo'
        WHEN s.ejemplares_disponibles::integer > 100      THEN 'ejemplares supera el máximo por carga (100)'
        WHEN EXISTS (SELECT 1 FROM biblioteca.libro l WHERE l.isbn = s.isbn)
                                                         THEN 'isbn ya existe en el catálogo'
    END;

    -- 4. Duplicados dentro del mismo archivo: se queda la primera aparición
    UPDATE carga.stg_libro AS s
    SET    motivo = 'isbn repetido en el archivo (primera aparición: línea ' || p.primera || ')'
    FROM   (SELECT isbn, min(linea_csv) AS primera
            FROM   carga.stg_libro
            WHERE  motivo IS NULL
            GROUP BY isbn) AS p
    WHERE  s.motivo IS NULL
      AND  s.isbn = p.isbn
      AND  s.linea_csv > p.primera;

    -- 5. CARGAR en el orden de las FK: categoría, autor, libro, libro_autor, ejemplar
    INSERT INTO biblioteca.categoria (nombre)
    SELECT DISTINCT ON (lower(categoria)) categoria
    FROM   carga.stg_libro WHERE motivo IS NULL
    ORDER BY lower(categoria), linea_csv
    ON CONFLICT ((lower(nombre))) DO NOTHING;

    INSERT INTO biblioteca.autor (nombre)
    SELECT DISTINCT ON (lower(trim(autor))) autor
    FROM   carga.stg_libro WHERE motivo IS NULL
    ORDER BY lower(trim(autor)), linea_csv
    ON CONFLICT ((lower(trim(nombre)))) DO NOTHING;

    INSERT INTO biblioteca.libro (isbn, titulo, anio_publicacion, id_categoria)
    SELECT s.isbn, s.titulo, s.anio_publicacion::smallint, c.id_categoria
    FROM   carga.stg_libro s
    JOIN   biblioteca.categoria c ON lower(c.nombre) = lower(s.categoria)
    WHERE  s.motivo IS NULL;

    INSERT INTO biblioteca.libro_autor (isbn, id_autor)
    SELECT s.isbn, a.id_autor
    FROM   carga.stg_libro s
    JOIN   biblioteca.autor a ON lower(trim(a.nombre)) = lower(trim(s.autor))
    WHERE  s.motivo IS NULL;

    INSERT INTO biblioteca.ejemplar (isbn, numero_copia)
    SELECT s.isbn, g.n
    FROM   carga.stg_libro s
    CROSS JOIN LATERAL generate_series(1, s.ejemplares_disponibles::integer) AS g(n)
    WHERE  s.motivo IS NULL;

    -- 6. Bitácora de rechazos
    INSERT INTO carga.rechazo_carga (archivo, linea, contenido, motivo)
    SELECT p_archivo, linea_csv, contenido, motivo
    FROM   carga.stg_libro
    WHERE  motivo IS NOT NULL;

    -- Resumen para la API
    SELECT jsonb_build_object(
             'archivo',    p_archivo,
             'cargadas',   count(*) FILTER (WHERE motivo IS NULL),
             'rechazadas', count(*) FILTER (WHERE motivo IS NOT NULL),
             'rechazos',   coalesce(jsonb_agg(jsonb_build_object('linea', linea_csv,
                                                                 'motivo', motivo,
                                                                 'contenido', contenido)
                                              ORDER BY linea_csv)
                                    FILTER (WHERE motivo IS NOT NULL), '[]'::jsonb),
             'totales',    jsonb_build_object(
                             'libros',     (SELECT count(*) FROM biblioteca.libro),
                             'ejemplares', (SELECT count(*) FROM biblioteca.ejemplar),
                             'autores',    (SELECT count(*) FROM biblioteca.autor),
                             'categorias', (SELECT count(*) FROM biblioteca.categoria)))
    INTO   v_resultado
    FROM   carga.stg_libro;
    RETURN v_resultado;
END;
$$;
REVOKE EXECUTE ON FUNCTION biblioteca.cargar_libros_csv(varchar, text) FROM PUBLIC;

-- Lectores: igual que carga-lectores.sql. Cada lector se reparte en usuario
-- y lector, con su documento como contraseña inicial, guardada como hash
-- bcrypt (pgcrypto, costo 10), igual que en la carga del Hito 2.
CREATE OR REPLACE FUNCTION biblioteca.cargar_lectores_csv(p_archivo   varchar,
                                                          p_contenido text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_lineas     integer;
    v_resultado  jsonb;
BEGIN
    IF p_contenido IS NULL OR btrim(p_contenido) = '' THEN
        RAISE EXCEPTION 'El archivo está vacío';
    END IF;

    TRUNCATE carga.stg_linea, carga.stg_lector RESTART IDENTITY;

    INSERT INTO carga.stg_linea (n, linea) OVERRIDING SYSTEM VALUE
    SELECT t.n, t.linea
    FROM   regexp_split_to_table(p_contenido, E'\r\n|\r|\n') WITH ORDINALITY AS t(linea, n);
    GET DIAGNOSTICS v_lineas = ROW_COUNT;
    IF v_lineas > 5001 THEN
        RAISE EXCEPTION 'El archivo tiene % líneas: el máximo por carga es 5000 filas y el encabezado', v_lineas;
    END IF;

    INSERT INTO carga.stg_lector (linea_csv, contenido, num_campos,
                                  documento, nombres, apellidos, correo, telefono)
    SELECT n,
           linea,
           coalesce(array_length(string_to_array(linea, ','), 1), 0),
           regexp_replace(split_part(linea, ',', 1), '[.\s]', '', 'g'),
           btrim(regexp_replace(split_part(linea, ',', 2), '\s+', ' ', 'g')),
           btrim(regexp_replace(split_part(linea, ',', 3), '\s+', ' ', 'g')),
           lower(btrim(split_part(linea, ',', 4))),
           regexp_replace(split_part(linea, ',', 5), '[\s().-]', '', 'g')
    FROM   carga.stg_linea
    WHERE  n > 1
      AND  btrim(linea) <> '';

    UPDATE carga.stg_lector AS s SET motivo = CASE
        WHEN (SELECT lower(regexp_replace(replace(replace(linea, chr(65279), ''), ';', ','), '\s', '', 'g'))
              FROM carga.stg_linea WHERE n = 1)
             IS DISTINCT FROM 'documento,nombres,apellidos,correo,telefono'
            THEN 'encabezado no coincide con el esperado (documento,nombres,apellidos,correo,telefono)'
        WHEN s.contenido LIKE '%"%'
            THEN 'contiene comillas: no se admiten comas dentro de un campo'
        WHEN s.num_campos = 1 AND s.contenido LIKE '%;%'
            THEN 'separador '';'' en lugar de '','' (¿guardado desde Excel en español?)'
        WHEN s.num_campos <> 5
            THEN 'tiene ' || s.num_campos || ' columnas, se esperaban 5'
        WHEN s.documento = ''                            THEN 'documento vacío'
        WHEN s.documento !~ '^[0-9]{6,15}$'              THEN 'documento no numérico o de longitud inválida (6-15 dígitos)'
        WHEN s.nombres = ''                              THEN 'nombres vacíos'
        WHEN char_length(s.nombres) > 80                 THEN 'nombres superan 80 caracteres'
        WHEN s.apellidos = ''                            THEN 'apellidos vacíos'
        WHEN char_length(s.apellidos) > 80               THEN 'apellidos superan 80 caracteres'
        WHEN s.correo = ''                               THEN 'correo vacío'
        WHEN s.correo !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$'       THEN 'correo mal formado'
        WHEN char_length(s.correo) > 120                 THEN 'correo supera 120 caracteres'
        WHEN s.telefono = ''                             THEN 'teléfono vacío'
        WHEN s.telefono !~ '^[0-9]{7,15}$'               THEN 'teléfono no numérico o de longitud inválida (7-15 dígitos)'
        WHEN EXISTS (SELECT 1 FROM biblioteca.usuario u WHERE u.documento = s.documento)
            THEN 'documento ya registrado (perfil '
                 || (SELECT u.perfil FROM biblioteca.usuario u WHERE u.documento = s.documento) || ')'
        WHEN EXISTS (SELECT 1 FROM biblioteca.usuario u WHERE u.correo = s.correo)
            THEN 'correo ya registrado por otro usuario'
    END;

    UPDATE carga.stg_lector AS s
    SET    motivo = 'documento repetido en el archivo (primera aparición: línea ' || p.primera || ')'
    FROM   (SELECT documento, min(linea_csv) AS primera
            FROM   carga.stg_lector WHERE motivo IS NULL GROUP BY documento) AS p
    WHERE  s.motivo IS NULL AND s.documento = p.documento AND s.linea_csv > p.primera;

    UPDATE carga.stg_lector AS s
    SET    motivo = 'correo repetido en el archivo (primera aparición: línea ' || p.primera || ')'
    FROM   (SELECT correo, min(linea_csv) AS primera
            FROM   carga.stg_lector WHERE motivo IS NULL GROUP BY correo) AS p
    WHERE  s.motivo IS NULL AND s.correo = p.correo AND s.linea_csv > p.primera;

    INSERT INTO biblioteca.usuario (documento, nombres, apellidos, correo, contrasena_hash, perfil)
    SELECT documento, nombres, apellidos, correo,
           public.crypt(documento, public.gen_salt('bf', 10)),
           'lector'
    FROM   carga.stg_lector
    WHERE  motivo IS NULL;

    INSERT INTO biblioteca.lector (id_usuario, telefono)
    SELECT u.id_usuario, s.telefono
    FROM   carga.stg_lector s
    JOIN   biblioteca.usuario u ON u.documento = s.documento
    WHERE  s.motivo IS NULL;

    INSERT INTO carga.rechazo_carga (archivo, linea, contenido, motivo)
    SELECT p_archivo, linea_csv, contenido, motivo
    FROM   carga.stg_lector
    WHERE  motivo IS NOT NULL;

    SELECT jsonb_build_object(
             'archivo',    p_archivo,
             'cargadas',   count(*) FILTER (WHERE motivo IS NULL),
             'rechazadas', count(*) FILTER (WHERE motivo IS NOT NULL),
             'rechazos',   coalesce(jsonb_agg(jsonb_build_object('linea', linea_csv,
                                                                 'motivo', motivo,
                                                                 'contenido', contenido)
                                              ORDER BY linea_csv)
                                    FILTER (WHERE motivo IS NOT NULL), '[]'::jsonb),
             'totales',    jsonb_build_object(
                             'lectores', (SELECT count(*) FROM biblioteca.lector)))
    INTO   v_resultado
    FROM   carga.stg_lector;
    RETURN v_resultado;
END;
$$;
REVOKE EXECUTE ON FUNCTION biblioteca.cargar_lectores_csv(varchar, text) FROM PUBLIC;

COMMIT;

# Hito 5: evidencias de funcionamiento

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

Todo se corrió el 9/12/2026 en el **Docker del grupo** (PostgreSQL 16 y Node.js 26, Windows con PowerShell 5.1), sobre los datos del proyecto: las cargas CSV del Hito 2 y los préstamos de `datos-prueba.sql`. Lo que se programó y por qué está en el [README principal](../../README.md), sección 16, y en la [matriz de permisos](hito5-matriz-permisos.md).

## Resumen frente a la rúbrica del Hito 5 (documento del proyecto, sección 9)

| Criterio | Evidencia |
|---|---|
| Roles de PostgreSQL por perfil, con privilegios mínimos | Sección 2: 5 roles, ninguno superusuario ni dueño de nada, y 21 operaciones rechazadas por la base |
| Login con contraseñas hasheadas (bcrypt con salt) | Secciones 2 y 3: solo hashes `$2a$10$` en la base; ningún perfil puede leerlos; el login responde 200 con la contraseña correcta y 401 con una equivocada |
| La API cubre el CRUD principal | Sección 3: 78 de 78 pruebas de libros, lectores, préstamos, devoluciones, reportes y cuentas; capturas 3 a 8 |
| Documentación OpenAPI completa y accesible | Captura 1: `http://localhost:3000/docs`, con las cuentas de prueba y todas las rutas |
| Toda comunicación pasa por la API | Capturas 2 a 8: la GUI solo habla con la API (`fetch`), sin credenciales de la base |

## 1. Capturas

### Captura 1. La documentación OpenAPI (`http://localhost:3000/docs`)

La genera la API a partir de los comentarios `@openapi` de cada ruta y la muestra Scalar. Están las rutas agrupadas por recurso (Sesión, Libros, Lectores, Préstamos, Reportes, Cuentas), las cuentas de prueba y el botón "Test Request" para probar cada ruta.

![La documentación OpenAPI de la API](capturas/01-documentacion-openapi.png)

### Captura 2. El inicio de sesión de la GUI (`http://localhost:3000/`)

La misma página para los cuatro perfiles. El correo y la contraseña van a `POST /login`, que compara la contraseña con el hash bcrypt guardado.

![El inicio de sesión](capturas/02-inicio-de-sesion.png)

### Captura 3. Lectora (Mariana): el catálogo con disponibilidad

El lector solo ve el catálogo y sus propios préstamos (sección 4 del documento del proyecto).

![El catálogo del lector](capturas/03-lector-catalogo.png)

### Capturas 4 a 6. Bibliotecaria (Andrea): préstamos, libros y lectores

Registra préstamos y devoluciones con los procedimientos del Hito 4, y gestiona libros y lectores (alta, edición, copias, baja como inactivación). No ve reportes ni cuentas.

![Préstamos y devoluciones](capturas/04-bibliotecario-prestamos.png)

![Gestión de libros](capturas/05-bibliotecario-libros.png)

![Gestión de lectores, con su situación de préstamos y mora](capturas/06-bibliotecario-lectores.png)

### Captura 7. Administrador (Jorge): cuentas de bibliotecario y auditor

Crea, edita, activa y desactiva cuentas de bibliotecario y de auditor. La cuenta "Bibliotecario Prueba API" aparece inactiva porque la desactivó la colección de pruebas (sección 3). Las cuentas de administrador se gestionan aparte.

![Las cuentas del administrador](capturas/07-administrador-cuentas.png)

### Captura 8. Auditora (Lucía): los cuatro reportes

Solo lectura de los 4 reportes; el último es la lista de la "notificación de mora", con el botón "Enviar notificación" que no envía nada (sección 3.1 del documento del proyecto).

![Los reportes del auditor](capturas/08-auditor-reportes.png)

## 2. Roles y permisos

`objetos-api.sql` y `roles.sql` instalados en la base del grupo. El resumen final de `roles.sql` muestra qué puede hacer cada rol sobre cada tabla o vista:

```
       rol        |         objeto         |  privilegios
------------------+------------------------+----------------
 g9_administrador | cuentas                | SELECT
 g9_auditor       | reporte_mas_lectores   | SELECT
 g9_auditor       | reporte_morosos        | SELECT
 g9_auditor       | reporte_prestamos_mora | SELECT
 g9_auditor       | reporte_top_libros     | SELECT
 g9_bibliotecario | autor                  | SELECT
 g9_bibliotecario | catalogo               | SELECT
 g9_bibliotecario | categoria              | SELECT
 g9_bibliotecario | ejemplar               | INSERT, SELECT
 g9_bibliotecario | lectores_detalle       | SELECT
 g9_bibliotecario | libro                  | SELECT
 g9_bibliotecario | libro_autor            | SELECT
 g9_bibliotecario | prestamo               | SELECT
 g9_bibliotecario | prestamos_detalle      | SELECT
 g9_lector        | catalogo               | SELECT
(15 rows)
```

Las cuentas de prueba de los 4 perfiles, con su contraseña guardada como hash bcrypt (`hito5/cuentas-prueba.sql`):

```
    perfil     | documento  |        nombre        |                  correo                   | activo | inicio_del_hash
---------------+------------+----------------------+-------------------------------------------+--------+-----------------
 lector        | 1000000001 | Mariana Gómez Rojas  | mariana.gomez@correo-ejemplo.edu.co       | t      | $2a$10$
 bibliotecario | 2000000001 | Andrea Castillo Ruiz | andrea.castillo@biblioteca-ejemplo.edu.co | t      | $2a$10$
 administrador | 3000000001 | Jorge Ramírez Ortiz  | jorge.ramirez@biblioteca-ejemplo.edu.co   | t      | $2a$10$
 auditor       | 4000000001 | Lucía Mendoza Arias  | lucia.mendoza@biblioteca-ejemplo.edu.co   | t      | $2a$10$
(4 rows)
```

La batería [`pruebas-permisos.sql`](../../postgres/scripts/pruebas-permisos.sql): para cada rol, lo que debe pasar y lo que debe fallar. Salen **21 `ERROR`, todos en pruebas que deben fallar**: 18 por `permission denied` y 3 por reglas de negocio (la mora, "todo libro tiene al menos un autor" y "el administrador no crea administradores"). Todo corre dentro de `BEGIN … ROLLBACK`.

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -f /scripts/pruebas-permisos.sql
Pager usage is off.

=================== 0. Los roles: ninguno es superusuario ===================
>> esperado: 5 filas, superusuario = f, puede_entrar = t
       rol        | superusuario | puede_entrar | crea_roles | crea_bases
------------------+--------------+--------------+------------+------------
 g9_administrador | f            | t            | f          | f
 g9_auditor       | f            | t            | f          | f
 g9_autenticador  | f            | t            | f          | f
 g9_bibliotecario | f            | t            | f          | f
 g9_lector        | f            | t            | f          | f
(5 rows)

>> esperado: ningún rol g9_ es dueño de una tabla, vista o rutina (0 filas)
 objeto | dueno
--------+-------
(0 rows)

BEGIN

=================== 1. g9_autenticador ===================
SET
>> 1.1 pasa: buscar la cuenta de Andrea para el login (1 fila, perfil bibliotecario, hash $2a$…)
 id_usuario |    perfil     |  hash
------------+---------------+---------
         33 | bibliotecario | $2a$10$
(1 row)

>> 1.2 pasa: un correo que no existe devuelve 0 filas (la API responde 401)
 id_usuario | documento | nombres | apellidos | perfil | contrasena_hash | debe_cambiar_contrasena
------------+-----------+---------+-----------+--------+-----------------+-------------------------
(0 rows)

>> 1.3 debe fallar: permission denied for table usuario (no lee los hashes directamente)
psql:/scripts/pruebas-permisos.sql:64: ERROR:  permission denied for table usuario
>> 1.4 debe fallar: permission denied for view catalogo (antes del login no ve nada más)
psql:/scripts/pruebas-permisos.sql:66: ERROR:  permission denied for view catalogo
>> 1.5 debe fallar: permission denied for procedure registrar_prestamo
psql:/scripts/pruebas-permisos.sql:68: ERROR:  permission denied for procedure registrar_prestamo
RESET

=================== 2. g9_lector ===================
SET
>> 2.1 pasa: el catálogo con disponibilidad (Cien años de soledad: 4 ejemplares, 3 disponibles)
     isbn      |        titulo        |        autores         | ejemplares | disponibles
---------------+----------------------+------------------------+------------+-------------
 9780000000001 | Cien años de soledad | Gabriel García Márquez |          4 |           3
(1 row)

>> 2.2 pasa: el historial de Valentina (4 préstamos; uno en mora)
 id_prestamo |               titulo               | fecha_vencimiento |  estado  | dias_mora
-------------+------------------------------------+-------------------+----------+-----------
         390 | Harry Potter y la piedra filosofal | 2026-12-13        | al día   |         0
         389 | La sombra del viento               | 2026-12-02        | en mora  |         7
         388 | El amor en los tiempos del cólera  | 2026-10-24        | devuelto |         0
         387 | Cien años de soledad               | 2026-09-04        | devuelto |         0
(4 rows)

>> 2.3 debe fallar: permission denied for table prestamo (no ve los préstamos de los demás)
psql:/scripts/pruebas-permisos.sql:84: ERROR:  permission denied for table prestamo
>> 2.4 debe fallar: permission denied for table usuario
psql:/scripts/pruebas-permisos.sql:86: ERROR:  permission denied for table usuario
>> 2.5 debe fallar: permission denied for table libro (el catálogo se lee por la vista)
psql:/scripts/pruebas-permisos.sql:88: ERROR:  permission denied for table libro
RESET

=================== 3. g9_bibliotecario ===================
SET
>> 3.1 pasa: consultar lectores sin contraseñas (Juan David: 2 activos, 2 en mora)
 documento  |  nombres   | prestamos_activos | prestamos_en_mora
------------+------------+-------------------+-------------------
 1000000004 | Juan David |                 2 |                 2
(1 row)

>> 3.2 pasa: registrar un préstamo con el procedimiento del Hito 4 (NOTICE con el número)
   El trigger prestamo_validar se dispara por este CALL: corre dentro del procedimiento
   SECURITY DEFINER, así que usa los permisos del dueño (curso), no los del bibliotecario.
psql:/scripts/pruebas-permisos.sql:103: NOTICE:  Préstamo 407 registrado: "Alicia en el país de las maravillas" (copia 1) para Laura Jiménez Salazar (1000000009); lo registró Andrea Castillo Ruiz; devolver a más tardar el 23/12/2026
CALL
>> 3.3 pasa: la API lee el número del préstamo con currval, en la misma conexión
 es_el_nuevo
-------------
 t
(1 row)

>> 3.4 debe fallar: regla de mora (3.2); la rechaza el procedimiento, no un permiso
psql:/scripts/pruebas-permisos.sql:108: ERROR:  Regla de mora (3.2): Juan David Martínez Ruiz (1000000004) tiene 2 préstamo(s) en mora; no puede pedir libros hasta ponerse al día
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 61 at RAISE
>> 3.5 pasa: registrar un libro con su autor y 2 copias (procedimiento)
CALL
>> 3.6 debe fallar: "Todo libro debe tener al menos un autor" (regla pendiente del Hito 4)
psql:/scripts/pruebas-permisos.sql:114: ERROR:  Todo libro debe tener al menos un autor
CONTEXT:  PL/pgSQL function registrar_libro(character varying,character varying,integer,character varying,character varying[],integer) line 16 at RAISE
>> 3.7 pasa: dar de baja un libro (permiso por columna: UPDATE (activo))
UPDATE 1
>> 3.8 debe fallar: permission denied for table libro (no puede cambiar el título directamente)
psql:/scripts/pruebas-permisos.sql:118: ERROR:  permission denied for table libro
>> 3.9 debe fallar: permission denied for table prestamo (INSERT directo, sin el procedimiento)
psql:/scripts/pruebas-permisos.sql:122: ERROR:  permission denied for table prestamo
>> 3.10 debe fallar: permission denied for table libro (DELETE: la baja es inactivar)
psql:/scripts/pruebas-permisos.sql:124: ERROR:  permission denied for table libro
>> 3.11 debe fallar: permission denied for view reporte_top_libros (no ve reportes, sección 4)
psql:/scripts/pruebas-permisos.sql:126: ERROR:  permission denied for view reporte_top_libros
>> 3.12 debe fallar: permission denied for table usuario (no crea cuentas de otros perfiles)
psql:/scripts/pruebas-permisos.sql:130: ERROR:  permission denied for table usuario
RESET

=================== 4. g9_administrador ===================
SET
>> 4.1 pasa: listar las cuentas que administra (sin lectores y sin la columna del hash)
 documento  | nombres |    perfil     | activo
------------+---------+---------------+--------
 2000000001 | Andrea  | bibliotecario | t
 3000000001 | Jorge   | administrador | t
 4000000001 | Lucía   | auditor       | t
(3 rows)

>> 4.2 pasa: crear una cuenta de bibliotecario (devuelve su id)
 p_id_usuario
--------------
           36
(1 row)

>> 4.3 debe fallar: el administrador no crea otro administrador (regla del grupo)
psql:/scripts/pruebas-permisos.sql:146: ERROR:  El administrador solo crea cuentas de bibliotecario o de auditor (perfil recibido: administrador)
CONTEXT:  PL/pgSQL function crear_cuenta(character varying,character varying,character varying,character varying,character varying,character varying,integer) line 4 at RAISE
>> 4.4 debe fallar: permission denied for table usuario (no lee los hashes)
psql:/scripts/pruebas-permisos.sql:148: ERROR:  permission denied for table usuario
>> 4.5 debe fallar: permission denied for table libro (no opera el catálogo)
psql:/scripts/pruebas-permisos.sql:150: ERROR:  permission denied for table libro
>> 4.6 debe fallar: permission denied for view reporte_morosos (no ve reportes, sección 4)
psql:/scripts/pruebas-permisos.sql:152: ERROR:  permission denied for view reporte_morosos
>> 4.7 debe fallar: permission denied for procedure registrar_prestamo (no presta)
psql:/scripts/pruebas-permisos.sql:154: ERROR:  permission denied for procedure registrar_prestamo
RESET

=================== 5. g9_auditor ===================
SET
>> 5.1 pasa: reporte de lectores morosos
 documento  |    nombres    |    apellidos
------------+---------------+------------------
 1000000006 | Sebastián     | González Morales
 1000000003 | Valentina     | López Díaz
 1000000004 | Juan David    | Martínez Ruiz
 1000000008 | Andrés Felipe | Vargas Ortiz
(4 rows)

>> 5.2 pasa: lista de notificación de mora, con correo y teléfono
           lector           |                  correo                  |  telefono  |        titulo        | dias_mora
----------------------------+------------------------------------------+------------+----------------------+-----------
 Sebastián González Morales | sebastian.gonzalez@correo-ejemplo.edu.co | 3001000006 | Crimen y castigo     |        31
 Juan David Martínez Ruiz   | juan.martinez@correo-ejemplo.edu.co      | 3001000004 | Cien años de soledad |        13
 Valentina López Díaz       | valentina.lopez@correo-ejemplo.edu.co    | 3001000003 | La sombra del viento |         7
 Juan David Martínez Ruiz   | juan.martinez@correo-ejemplo.edu.co      | 3001000004 | 1984                 |         6
 Andrés Felipe Vargas Ortiz | andres.vargas@correo-ejemplo.edu.co      | 3001000008 | El nombre del viento |         2
(5 rows)

>> 5.3 debe fallar: permission denied for table libro
psql:/scripts/pruebas-permisos.sql:169: ERROR:  permission denied for table libro
>> 5.4 debe fallar: permission denied for table prestamo
psql:/scripts/pruebas-permisos.sql:171: ERROR:  permission denied for table prestamo
>> 5.5 debe fallar: permission denied for view lectores_detalle (los correos de todos, no)
psql:/scripts/pruebas-permisos.sql:173: ERROR:  permission denied for view lectores_detalle
RESET
ROLLBACK

=================== Permisos por columna y sobre rutinas ===================
       rol        |  tabla   | columna | privilegio
------------------+----------+---------+------------
 g9_bibliotecario | ejemplar | estado  | UPDATE
 g9_bibliotecario | libro    | activo  | UPDATE
(2 rows)

       rol        |        rutina
------------------+-----------------------
 g9_administrador | actualizar_cuenta
 g9_administrador | crear_cuenta
 g9_autenticador  | cuenta_para_login
 g9_bibliotecario | actualizar_lector
 g9_bibliotecario | actualizar_libro
 g9_bibliotecario | cambiar_estado_lector
 g9_bibliotecario | historial_lector
 g9_bibliotecario | registrar_devolucion
 g9_bibliotecario | registrar_lector
 g9_bibliotecario | registrar_libro
 g9_bibliotecario | registrar_prestamo
 g9_lector        | historial_lector
(12 rows)
```

## 3. La colección de pruebas de la API

[`probar-api.js`](../../node/proyecto/probar-api.js) hace las peticiones de [`pruebas.http`](../../node/proyecto/pruebas.http) contra la API que corre en el contenedor `node`, y compara cada código HTTP con el esperado. Para cada perfil hay peticiones que pasan y que fallan con 400, 401, 403, 404, 409 y 422. Resultado: **78 de 78**.

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec node node probar-api.js
Colección de pruebas de la API en http://localhost:3000

=== Sesión: login con bcrypt (cuentas de prueba: contraseña = documento)
  ✔ 400 (esperado 400)  POST /login  sin datos · "Se requieren correo y contrasena"
  ✔ 400 (esperado 400)  POST /login  JSON mal formado · "El cuerpo no es un JSON válido"
  ✔ 401 (esperado 401)  POST /login  contraseña equivocada · "Correo o contraseña incorrectos"
  ✔ 401 (esperado 401)  POST /login  correo que no existe (mismo mensaje) · "Correo o contraseña incorrectos"
  ✔ 200 (esperado 200)  POST /login  lectora Mariana
  ✔ 200 (esperado 200)  POST /login  bibliotecaria Andrea
  ✔ 200 (esperado 200)  POST /login  administrador Jorge
  ✔ 200 (esperado 200)  POST /login  auditora Lucía
  ✔ 401 (esperado 401)  GET /sesion  sesión sin token · "Debe iniciar sesión"
  ✔ 200 (esperado 200)  GET /sesion  sesión de la lectora

=== Reportes (auditor): las 4 vistas, y nadie más
  ✔ 200 (esperado 200)  GET /reportes/top-libros  top 20 libros · 21 fila(s)
  ✔ 200 (esperado 200)  GET /reportes/lectores-que-mas-leen  lectores que más leen · 2 fila(s)
  ✔ 200 (esperado 200)  GET /reportes/morosos  lectores morosos · 4 fila(s)
  ✔ 200 (esperado 200)  GET /reportes/prestamos-mora  notificación de mora (con correo y teléfono) · 5 fila(s)
  ✔ 404 (esperado 404)  GET /reportes/libros  reporte que no existe (lista blanca) · "No existe el reporte libros"
  ✔ 403 (esperado 403)  GET /reportes/morosos  el bibliotecario no ve reportes · "El perfil bibliotecario no puede hacer esta operación"
  ✔ 403 (esperado 403)  GET /reportes/top-libros  el administrador no ve reportes · "El perfil administrador no puede hacer esta operación"

=== Libros: catálogo (lector, bibliotecario) y gestión (bibliotecario)
  ✔ 401 (esperado 401)  GET /libros  catálogo sin sesión · "Debe iniciar sesión"
  ✔ 200 (esperado 200)  GET /libros?q=m%C3%A1rquez  catálogo de la lectora, buscando "márquez" · 4 fila(s)
  ✔ 403 (esperado 403)  GET /libros  la auditora no consulta el catálogo · "El perfil auditor no puede hacer esta operación"
  ✔ 404 (esperado 404)  GET /libros/9780000000099  un libro que no existe · "No existe un libro con ese ISBN"
  ✔ 200 (esperado 200)  GET /libros/9780000000001  Cien años de soledad, con sus 4 copias (bibliotecario)
  ✔ 403 (esperado 403)  POST /libros  la lectora no crea libros · "El perfil lector no puede hacer esta operación"
  ✔ 201 (esperado 201)  POST /libros  crear el libro de prueba, con 2 copias
  ✔ 409 (esperado 409)  POST /libros  el mismo ISBN otra vez · "Ya existe un libro con ese ISBN"
  ✔ 422 (esperado 422)  POST /libros  un libro sin autores (regla: al menos uno) · "Todo libro debe tener al menos un autor"
  ✔ 400 (esperado 400)  POST /libros  ISBN de 5 dígitos (CHECK de la tabla) · "El ISBN debe tener exactamente 13 dígitos"
  ✔ 400 (esperado 400)  POST /libros  faltan datos · "Faltan datos: titulo, anio_publicacion, categoria, autores"
  ✔ 200 (esperado 200)  PUT /libros/9789999000001  modificar título y autores
  ✔ 404 (esperado 404)  PUT /libros/9789999999999  modificar un libro que no existe · "No existe un libro con ISBN 9789999999999"
  ✔ 201 (esperado 201)  POST /libros/9789999000001/copias  agregar una copia (la 3)
  ✔ 200 (esperado 200)  PATCH /libros/9789999000001/copias/3  mandar la copia 3 a reparación
  ✔ 400 (esperado 400)  PATCH /libros/9789999000001/copias/3  un estado de copia inválido · "El estado de una copia debe ser activo, en_reparacion o de_baja"
  ✔ 204 (esperado 204)  DELETE /libros/9789999000001  dar de baja el libro
  ✔ 404 (esperado 404)  DELETE /libros/9789999000001  darlo de baja otra vez · "No existe un libro activo con ese ISBN"
  ✔ 404 (esperado 404)  GET /libros/9789999000001  la lectora ya no lo ve en el catálogo · "No existe un libro con ese ISBN"
  ✔ 204 (esperado 204)  POST /libros/9789999000001/activar  reactivarlo

=== Lectores (bibliotecario)
  ✔ 200 (esperado 200)  GET /lectores  listar lectores · 20 fila(s)
  ✔ 403 (esperado 403)  GET /lectores  la lectora no lista lectores · "El perfil lector no puede hacer esta operación"
  ✔ 201 (esperado 201)  POST /lectores  registrar el lector de prueba
  ✔ 409 (esperado 409)  POST /lectores  otro lector con el mismo correo · "Ya existe una cuenta con ese correo"
  ✔ 400 (esperado 400)  POST /lectores  teléfono con letras (CHECK de la tabla) · "El teléfono debe tener entre 7 y 15 dígitos"
  ✔ 200 (esperado 200)  PUT /lectores/9999000001  modificar el lector
  ✔ 404 (esperado 404)  PUT /lectores/9999999999  modificar un lector que no existe · "No existe un lector con documento 9999999999"
  ✔ 200 (esperado 200)  GET /lectores/9999000001/prestamos  su historial (vacío) · 0 fila(s)
  ✔ 200 (esperado 200)  POST /login  el lector nuevo inicia sesión (contraseña = documento)

=== Préstamos y devoluciones (procedimientos del Hito 4)
  ✔ 403 (esperado 403)  POST /prestamos  la lectora no presta · "El perfil lector no puede hacer esta operación"
  ✔ 422 (esperado 422)  POST /prestamos  Juan David está en mora (regla 3.2) · "Regla de mora (3.2): Juan David Martínez Ruiz (1000000004) tiene 2 préstamo(s) en mora; no puede pedir libros hasta ponerse al día"
  ✔ 422 (esperado 422)  POST /prestamos  Camila ya tiene 3 préstamos (o está en mora) · "Regla de máximo (3.2): Camila Hernández Torres (1000000005) ya tiene 3 préstamos activos; el máximo es 3"
  ✔ 400 (esperado 400)  POST /prestamos  faltan datos · "Faltan datos: isbn"
  ✔ 201 (esperado 201)  POST /prestamos  prestar el libro de prueba al lector nuevo
  ✔ 200 (esperado 200)  GET /mis-prestamos  el lector ve su préstamo en /mis-prestamos · 1 fila(s)
  ✔ 403 (esperado 403)  GET /mis-prestamos  /mis-prestamos es solo para lectores · "El perfil bibliotecario no puede hacer esta operación"
  ✔ 200 (esperado 200)  GET /prestamos?estado=abiertos  préstamos abiertos · 11 fila(s)
  ✔ 200 (esperado 200)  GET /prestamos?estado=en_mora  préstamos en mora · 5 fila(s)
  ✔ 400 (esperado 400)  GET /prestamos?estado=raros  un filtro que no existe · "estado debe ser abiertos, en_mora o devueltos"
  ✔ 200 (esperado 200)  POST /prestamos/408/devolucion  registrar la devolución
  ✔ 422 (esperado 422)  POST /prestamos/408/devolucion  devolverlo otra vez · "El préstamo 408 ya fue devuelto el 09/12/2026"
  ✔ 404 (esperado 404)  POST /prestamos/999999/devolucion  un préstamo que no existe · "No existe ese préstamo"
  ✔ 400 (esperado 400)  POST /prestamos/abc/devolucion  un id que no es número · "Un valor no tiene el formato esperado"
  ✔ 204 (esperado 204)  DELETE /lectores/9999000001  dar de baja al lector nuevo
  ✔ 422 (esperado 422)  POST /prestamos  un lector inactivo no recibe préstamos · "El lector Lector Modificado Prueba API (9999000001) está inactivo: no puede recibir préstamos"
  ✔ 401 (esperado 401)  POST /login  ni puede iniciar sesión · "Correo o contraseña incorrectos"
  ✔ 204 (esperado 204)  POST /lectores/9999000001/activar  reactivarlo

=== Cuentas de bibliotecario y auditor (administrador)
  ✔ 200 (esperado 200)  GET /cuentas  listar cuentas (sin hashes) · 3 fila(s)
  ✔ 403 (esperado 403)  GET /cuentas  el bibliotecario no ve cuentas · "El perfil bibliotecario no puede hacer esta operación"
  ✔ 400 (esperado 400)  POST /cuentas  contraseña de menos de 8 caracteres · "La contraseña debe tener al menos 8 caracteres"
  ✔ 422 (esperado 422)  POST /cuentas  crear un administrador (no se permite) · "El administrador solo crea cuentas de bibliotecario o de auditor (perfil recibido: administrador)"
  ✔ 201 (esperado 201)  POST /cuentas  crear la cuenta de bibliotecario de prueba
  ✔ 409 (esperado 409)  POST /cuentas  el mismo documento otra vez · "Ya existe una cuenta con ese documento"
  ✔ 200 (esperado 200)  POST /login  la cuenta nueva inicia sesión
  ✔ 200 (esperado 200)  PATCH /cuentas/40  desactivarla
  ✔ 401 (esperado 401)  POST /login  la cuenta desactivada no entra · "Correo o contraseña incorrectos"
  ✔ 404 (esperado 404)  PATCH /cuentas/1  la cuenta de una lectora no es del administrador · "No existe una cuenta de bibliotecario o auditor con id 1"
  ✔ 400 (esperado 400)  PATCH /cuentas/40  sin datos para cambiar · "No se envió ningún dato para cambiar"

=== Otros
  ✔ 404 (esperado 404)  GET /no-existe  una ruta que no existe · "No existe GET /no-existe"
  ✔ 204 (esperado 204)  POST /logout  cerrar sesión
  ✔ 401 (esperado 401)  GET /sesion  el token ya no sirve · "Debe iniciar sesión"

78 de 78 pruebas dieron el código esperado.
```

## 4. Respaldo y restauración (S25, parte B, punto 5)

Respaldo del esquema en formato propio, sacado dentro del contenedor y copiado a `postgres/backups/` (el `.dump` no se sube a GitHub). Se restauró en una base aparte, `copia`, y los conteos coinciden con los de `curso`, incluidos los permisos de los roles: el respaldo guarda los `GRANT`.

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres pg_dump -U curso -d curso -n biblioteca -Fc -f /tmp/biblioteca.dump
PS C:\Users\yeine\proyecto-biblioteca> docker compose cp postgres:/tmp/biblioteca.dump postgres/backups/biblioteca.dump
[+] copy 1/1
 ✔ curso_postgres Copied curso_postgres:/tmp/biblioteca.dump to pos...  0.1s
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -c "CREATE DATABASE copia;"
CREATE DATABASE
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres pg_restore -U curso -d copia /tmp/biblioteca.dump
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/conteos.sql
Pager usage is off.
 base  | usuarios | lectores | bibliotecarios | categorias | autores | libros | libro_autor | ejemplares | prestamos
-------+----------+----------+----------------+------------+---------+--------+-------------+------------+-----------
 curso |       25 |       21 |              2 |         10 |      35 |     38 |          39 |        107 |        31
(1 row)

 base  | permisos_tablas_y_vistas | permisos_rutinas
-------+--------------------------+------------------
 curso |                       16 |               12
(1 row)

PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d copia -f /scripts/hito5/conteos.sql
Pager usage is off.
 base  | usuarios | lectores | bibliotecarios | categorias | autores | libros | libro_autor | ejemplares | prestamos
-------+----------+----------+----------------+------------+---------+--------+-------------+------------+-----------
 copia |       25 |       21 |              2 |         10 |      35 |     38 |          39 |        107 |        31
(1 row)

 base  | permisos_tablas_y_vistas | permisos_rutinas
-------+--------------------------+------------------
 copia |                       16 |               12
(1 row)
```

Los conteos incluyen el libro, el lector y la cuenta que acababa de crear la colección de pruebas (por eso hay 25 usuarios y 38 libros); `hito5/limpiar-pruebas-api.sql` los borra.

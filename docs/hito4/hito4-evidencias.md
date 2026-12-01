# Hito 4: evidencias de funcionamiento

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

Todo se corrió en el **Docker del grupo** (PostgreSQL 16, Windows con PowerShell 5.1), con los datos del proyecto: las cargas CSV del Hito 2 y los 30 préstamos de `datos-prueba.sql` del S16. El contenedor usa la hora UTC: por eso las fechas dicen 01/12/2026. Lo que se programó y por qué está en el [README principal](../../README.md), sección 15.

**Nota sobre las rutas:** estas corridas se hicieron con los scripts en `postgres/scripts/hito4/`. Después, `programacion.sql` y `pruebas-programacion.sql` se movieron, sin cambiar su código, a `postgres/scripts/`, las rutas que pide la entrega. Por eso las salidas copiadas abajo dicen `/scripts/hito4/…`.

## 1. La demo: el procedimiento y el trigger en acción

Capturas de [`demo-hito4.sql`](../../postgres/scripts/hito4/demo-hito4.sql). Cada escena tiene **consulta antes, operación y consulta después**. La demo termina en `ROLLBACK`: no deja cambios en la base.

### Escena 1. El procedimiento `registrar_prestamo` (sección 3.1, punto 4)

La bibliotecaria Andrea registra un préstamo de *Cien años de soledad* a Mariana. Antes, Mariana tenía 0 préstamos y el libro 3 copias libres. Después, Mariana tiene 1 préstamo, que vence a los 14 días, y quedan 2 copias.

![Escena 1: el procedimiento registra un préstamo](capturas/escena-1.png)

### Escena 2. El trigger rechaza un `INSERT` directo: lector en mora (sección 3.2)

Juan David tiene 2 préstamos en mora. Un `INSERT` directo en `prestamo`, **sin pasar por el procedimiento**, es rechazado. El `CONTEXT` dice `function validar_prestamo()`: lo rechazó el **trigger**. Después, Juan David sigue con 2 préstamos.

![Escena 2: el trigger rechaza el préstamo a un lector en mora](capturas/escena-2.png)

### Escena 3. El trigger rechaza el 4.º préstamo: máximo 3 activos (sección 3.2)

Camila tiene 3 préstamos activos, al día. El `INSERT` directo de un cuarto préstamo es rechazado por el trigger, y ella sigue con 3.

![Escena 3: el trigger rechaza el cuarto préstamo](capturas/escena-3.png)

### Escena 4. La devolución completa (sección 3.1, punto 5), y el trigger deja pasar

Juan David devuelve sus dos libros. El procedimiento informa los efectos: 13 y 6 días de retraso, las copias que quedan libres, que primero sigue en mora y que después queda al día. Ahora el préstamo **sí pasa**: el trigger lo deja pasar porque ya cumple las reglas.

![Escena 4: la devolución pone al día al lector y el préstamo pasa](capturas/escena-4.png)

## 2. Instalación y datos de prueba con el trigger activo

`programacion.sql` en la base del grupo, y después `datos-prueba.sql`: los 30 préstamos del S16 **pasan por el trigger** sin ningún rechazo, porque las reglas se evalúan en la fecha de cada préstamo.

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -f /scripts/hito4/programacion.sql
BEGIN
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE PROCEDURE
CREATE PROCEDURE
CREATE FUNCTION
psql:/scripts/hito4/programacion.sql:353: NOTICE:  trigger "prestamo_validar" for relation "biblioteca.prestamo" does not exist, skipping
DROP TRIGGER
CREATE TRIGGER
COMMIT
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -f /scripts/hito2/datos-prueba.sql
Pager usage is off.
BEGIN
DELETE 30
DELETE 1
INSERT 0 1
INSERT 0 1
INSERT 0 30
COMMIT

=== Préstamos de prueba (esperado: 30 | 20 | 10 | 5)
 prestamos | devueltos | abiertos | en_mora
-----------+-----------+----------+---------
        30 |        20 |       10 |       5
(1 row)
```

## 3. La batería de pruebas

[`postgres/scripts/pruebas-programacion.sql`](../../postgres/scripts/pruebas-programacion.sql): 23 casos, al menos uno que pasa y uno que falla por regla. Salen **15 `ERROR`, todos en casos que deben fallar**, cada uno anunciado con `>> … debe fallar`. Todo corre dentro de `BEGIN … ROLLBACK`, y al final la base vuelve a 30, 20, 10 y 5.

| Grupo | Pasan | Fallan, como debe ser |
|---|---|---|
| `registrar_prestamo` | P1, P2 (vence hoy, no es mora), P9 (dos copias) | P3 lector inexistente · P4 no es bibliotecario · P5 libro inexistente · P6 y P7 mora · P8 máximo · P9 sin copias · P10 lector inactivo · P11 libro de baja |
| Trigger (`INSERT` directo) | T5 (completa el plazo de 14 días), T6 (préstamo histórico ya devuelto) | T1 mora · T2 máximo · T3 copia en reparación · T4 copia ya prestada (índice único parcial) |
| `registrar_devolucion` | D1, D2 (queda al día), D3 (ya puede pedir), D6 (a tiempo) | D4 ya devuelto · D5 préstamo inexistente |

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -f /scripts/hito4/pruebas-programacion.sql
Pager usage is off.
SET

=================== 0. Estado inicial (lo que dejó datos-prueba.sql) ===================
>> esperado: Mariana 0/f, Valentina 2/t, Juan David 2/t, Camila 3/f, Isabella 1/f, Laura 0/f
 documento  |  nombres   | activos | en_mora_n | en_mora
------------+------------+---------+-----------+---------
 1000000001 | Mariana    |       0 |         0 | f
 1000000003 | Valentina  |       2 |         1 | t
 1000000004 | Juan David |       2 |         2 | t
 1000000005 | Camila     |       3 |         0 | f
 1000000007 | Isabella   |       1 |         0 | f
 1000000009 | Laura      |       0 |         0 | f
(6 rows)

>> las funciones coinciden con los reportes del S16: 4 lectores morosos y 5 préstamos en mora
 lectores_en_mora | prestamos_en_mora
------------------+-------------------
                4 |                 5
(1 row)

>> disponibles: Cien años 3 (de 4), Pedro Páramo 2 (de 2), Rayuela 2 (de 3)
     isbn      |        titulo        | disponibles
---------------+----------------------+-------------
 9780000000001 | Cien años de soledad |           3
 9780000000004 | Rayuela              |           2
 9780000000005 | Pedro Páramo         |           2
(3 rows)

BEGIN

=================== 1. registrar_prestamo ===================
>> P1 pasa: Mariana (sin préstamos abiertos) pide Cien años de soledad. NOTICE con la copia 1, la más baja libre (la 4 la tiene Juan David)
psql:/scripts/hito4/pruebas-programacion.sql:68: NOTICE:  Préstamo 361 registrado: "Cien años de soledad" (copia 1) para Mariana Gómez Rojas (1000000001); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL
>> P1 después: Mariana con 1 activo, Cien años con 2 disponibles, vence en 14 días
 id_prestamo | nombres |     isbn      | numero_copia | fecha_prestamo | fecha_vencimiento | plazo | disponibles_ahora
-------------+---------+---------------+--------------+----------------+-------------------+-------+-------------------
         361 | Mariana | 9780000000001 |            1 | 2026-12-01     | 2026-12-15        |    14 |                 2
(1 row)

>> P2 pasa: Isabella tiene 1 préstamo que vence HOY; con "<" no está en mora
psql:/scripts/hito4/pruebas-programacion.sql:77: NOTICE:  Préstamo 362 registrado: "Alicia en el país de las maravillas" (copia 1) para Isabella Ramírez Castro (1000000007); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL
>> P3 debe fallar: el lector no existe
psql:/scripts/hito4/pruebas-programacion.sql:80: ERROR:  No existe un lector con documento 1000000099
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 23 at RAISE
>> P4 debe fallar: quien registra no es bibliotecario (es la lectora Mariana)
psql:/scripts/hito4/pruebas-programacion.sql:82: ERROR:  No existe un bibliotecario con documento 1000000001: solo un bibliotecario registra préstamos
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 37 at RAISE
>> P5 debe fallar: el libro no existe
psql:/scripts/hito4/pruebas-programacion.sql:84: ERROR:  No existe un libro con ISBN 9789999999999
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 50 at RAISE
>> P6 debe fallar: Regla de mora, Juan David tiene 2 préstamos en mora
psql:/scripts/hito4/pruebas-programacion.sql:86: ERROR:  Regla de mora (3.2): Juan David Martínez Ruiz (1000000004) tiene 2 préstamo(s) en mora; no puede pedir libros hasta ponerse al día
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 61 at RAISE
>> P7 debe fallar: Regla de mora, Valentina tiene 1 en mora (aunque solo tiene 2 abiertos)
psql:/scripts/hito4/pruebas-programacion.sql:88: ERROR:  Regla de mora (3.2): Valentina López Díaz (1000000003) tiene 1 préstamo(s) en mora; no puede pedir libros hasta ponerse al día
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 61 at RAISE
>> P8 debe fallar: Regla de máximo, Camila ya tiene 3 préstamos activos
psql:/scripts/hito4/pruebas-programacion.sql:90: ERROR:  Regla de máximo (3.2): Camila Hernández Torres (1000000005) ya tiene 3 préstamos activos; el máximo es 3
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 66 at RAISE
>> P9 pasan dos y falla el tercero: Pedro Páramo tiene 2 copias. Laura se lleva la 1, Daniel la 2, Sofía ya no encuentra
psql:/scripts/hito4/pruebas-programacion.sql:93: NOTICE:  Préstamo 363 registrado: "Pedro Páramo" (copia 1) para Laura Jiménez Salazar (1000000009); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL
psql:/scripts/hito4/pruebas-programacion.sql:94: NOTICE:  Préstamo 364 registrado: "Pedro Páramo" (copia 2) para Daniel Moreno Castaño (1000000010); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL
psql:/scripts/hito4/pruebas-programacion.sql:95: ERROR:  No hay ejemplares disponibles de "Pedro Páramo" (9780000000005): todas las copias están prestadas o fuera de servicio
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 83 at RAISE
>> P10 debe fallar: un lector inactivo no recibe préstamos (se inactiva a Nicolás para la prueba)
UPDATE 1
psql:/scripts/hito4/pruebas-programacion.sql:99: ERROR:  El lector Nicolás Cárdenas Reyes (1000000012) está inactivo: no puede recibir préstamos
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 26 at RAISE
>> P11 debe fallar: un libro dado de baja no se presta (se da de baja Rayuela para la prueba)
UPDATE 1
psql:/scripts/hito4/pruebas-programacion.sql:102: ERROR:  El libro "Rayuela" (9780000000004) está dado de baja: no se presta
CONTEXT:  PL/pgSQL function registrar_prestamo(character varying,character varying,character varying) line 53 at RAISE

=================== 2. Trigger prestamo_validar (INSERT directo) ===================
>> T1 debe fallar: Regla de mora, INSERT directo para Juan David
psql:/scripts/hito4/pruebas-programacion.sql:116: ERROR:  Regla de mora (3.2): Juan David Martínez Ruiz (1000000004) tiene 2 préstamo(s) en mora; no puede recibir préstamos nuevos
CONTEXT:  PL/pgSQL function validar_prestamo() line 40 at RAISE
>> T2 debe fallar: Regla de máximo, INSERT directo del 4.º préstamo de Camila
psql:/scripts/hito4/pruebas-programacion.sql:122: ERROR:  Regla de máximo (3.2): Camila Hernández Torres (1000000005) ya tiene 3 préstamos activos; el máximo es 3
CONTEXT:  PL/pgSQL function validar_prestamo() line 47 at RAISE
>> T3 debe fallar: la copia 2 de Alicia está en reparación
UPDATE 1
psql:/scripts/hito4/pruebas-programacion.sql:129: ERROR:  Ejemplar no prestable: la copia 2 de 9780000000019 está en estado "en_reparacion"
CONTEXT:  PL/pgSQL function validar_prestamo() line 30 at RAISE
>> T4 debe fallar: la misma copia no se presta dos veces (índice único parcial, Hito 2)
psql:/scripts/hito4/pruebas-programacion.sql:136: ERROR:  duplicate key value violates unique constraint "ux_prestamo_ejemplar_abierto"
DETAIL:  Key (isbn, numero_copia)=(9780000000031, 1) already exists.
>> T5 pasa: INSERT directo correcto SIN fecha de vencimiento; el trigger pone hoy + 14
 id_prestamo |     isbn      | numero_copia | fecha_prestamo | fecha_vencimiento | plazo
-------------+---------------+--------------+----------------+-------------------+-------
         369 | 9780000000019 |            3 | 2026-12-01     | 2026-12-15        |    14
(1 row)

INSERT 0 1
>> T6 pasa: un préstamo que se registra YA DEVUELTO es historia, no un préstamo nuevo (aunque Juan David esté en mora hoy)
INSERT 0 1

=================== 3. registrar_devolucion ===================
>> D1 pasa: Juan David devuelve Cien años, 13 días tarde; sigue en mora por el otro
psql:/scripts/hito4/pruebas-programacion.sql:170: NOTICE:  Préstamo 345 devuelto: "Cien años de soledad" por Juan David Martínez Ruiz (1000000004), con 13 día(s) de retraso
psql:/scripts/hito4/pruebas-programacion.sql:170: NOTICE:  "Cien años de soledad" queda con 3 ejemplar(es) disponible(s)
psql:/scripts/hito4/pruebas-programacion.sql:170: NOTICE:  Juan David Martínez Ruiz sigue en mora con 1 préstamo(s): todavía no puede pedir libros
CALL
>> D2 pasa: devuelve 1984, 6 días tarde; queda al día
psql:/scripts/hito4/pruebas-programacion.sql:172: NOTICE:  Préstamo 346 devuelto: "1984" por Juan David Martínez Ruiz (1000000004), con 6 día(s) de retraso
psql:/scripts/hito4/pruebas-programacion.sql:172: NOTICE:  "1984" queda con 6 ejemplar(es) disponible(s)
psql:/scripts/hito4/pruebas-programacion.sql:172: NOTICE:  Juan David Martínez Ruiz queda al día: ya puede pedir libros otra vez
CALL
>> D3 pasa: ahora el procedimiento SÍ le presta La sombra del viento (y el trigger lo deja pasar)
psql:/scripts/hito4/pruebas-programacion.sql:174: NOTICE:  Préstamo 371 registrado: "La sombra del viento" (copia 2) para Juan David Martínez Ruiz (1000000004); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL
>> D4 debe fallar: el préstamo de Cien años ya fue devuelto
psql:/scripts/hito4/pruebas-programacion.sql:176: ERROR:  El préstamo 345 ya fue devuelto el 01/12/2026
CONTEXT:  PL/pgSQL function registrar_devolucion(integer) line 24 at RAISE
>> D5 debe fallar: el préstamo no existe
psql:/scripts/hito4/pruebas-programacion.sql:178: ERROR:  No existe el préstamo 999999
CONTEXT:  PL/pgSQL function registrar_devolucion(integer) line 21 at RAISE
>> D6 pasa: Camila devuelve Harry Potter a tiempo; baja de 3 a 2 activos y puede pedir otro
psql:/scripts/hito4/pruebas-programacion.sql:180: NOTICE:  Préstamo 350 devuelto a tiempo: "Harry Potter y la piedra filosofal" por Camila Hernández Torres (1000000005)
psql:/scripts/hito4/pruebas-programacion.sql:180: NOTICE:  "Harry Potter y la piedra filosofal" queda con 5 ejemplar(es) disponible(s)
CALL
psql:/scripts/hito4/pruebas-programacion.sql:181: NOTICE:  Préstamo 372 registrado: "Crimen y castigo" (copia 2) para Camila Hernández Torres (1000000005); lo registró Andrea Castillo Ruiz; devolver a más tardar el 15/12/2026
CALL

=================== Resumen dentro de la transacción ===================
>> esperado: Juan David 1 activo y sin mora; Camila 3 activos; Mariana 1
 documento  |  nombres   | activos | en_mora
------------+------------+---------+---------
 1000000001 | Mariana    |       1 | f
 1000000004 | Juan David |       1 | f
 1000000005 | Camila     |       3 | f
(3 rows)

ROLLBACK

=================== Después del ROLLBACK (esperado: 30 | 20 | 10 | 5) ===================
 prestamos | devueltos | abiertos | en_mora
-----------+-----------+----------+---------
        30 |        20 |       10 |       5
(1 row)
```

## 4. `init/` probado en una base vacía

Paso 4 de la guía del S22, sin tocar la base del grupo: una base aparte (`prueba_init`) creada con los tres archivos de `postgres/init/`, en orden. Los tres terminan en `COMMIT`, sin errores.

```
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -c "CREATE DATABASE prueba_init;"
CREATE DATABASE
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d prueba_init -f /docker-entrypoint-initdb.d/01_esquema.sql
BEGIN
CREATE EXTENSION
psql:/docker-entrypoint-initdb.d/01_esquema.sql:31: NOTICE:  schema "biblioteca" does not exist, skipping
DROP SCHEMA
CREATE SCHEMA
SET
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
CREATE TABLE
CREATE INDEX
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
COMMIT
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d prueba_init -f /docker-entrypoint-initdb.d/02_carga.sql
BEGIN
psql:/docker-entrypoint-initdb.d/02_carga.sql:17: NOTICE:  schema "carga" does not exist, skipping
DROP SCHEMA
CREATE SCHEMA
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
COMMIT
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d prueba_init -f /docker-entrypoint-initdb.d/03_programacion.sql
BEGIN
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE PROCEDURE
CREATE PROCEDURE
CREATE FUNCTION
psql:/docker-entrypoint-initdb.d/03_programacion.sql:353: NOTICE:  trigger "prestamo_validar" for relation "biblioteca.prestamo" does not exist, skipping
DROP TRIGGER
CREATE TRIGGER
COMMIT
PS C:\Users\yeine\proyecto-biblioteca> docker compose exec postgres psql -U curso -d curso -c "DROP DATABASE prueba_init;"
DROP DATABASE
```

## Resumen frente a la rúbrica del Hito 4 (documento del proyecto, sección 9)

| Criterio | Evidencia |
|---|---|
| Procedimiento almacenado funcional | Escenas 1 y 4; casos P1 a P11 y D1 a D6 de la batería, con mensajes claros en cada caso inválido |
| Trigger con propósito real de negocio | Escenas 2, 3 y 4: aplica las reglas de la sección 3.2 aunque se haga un `INSERT` directo; casos T1 a T6 |
| Evidencia de funcionamiento | Las 4 capturas de la sección 1, con datos del proyecto y consulta antes y después |

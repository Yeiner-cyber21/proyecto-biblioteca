# `postgres/init/`

Scripts SQL que PostgreSQL ejecuta automáticamente, una sola vez y en orden alfabético, cuando inicializa un directorio de datos vacío (`postgres/data/pgdata`).

## Orden de ejecución

    01_esquema.sql          -- Crea el esquema biblioteca, sus tablas y restricciones.
    02_carga.sql            -- Crea el esquema carga y las tablas de staging y rechazos.
    03_datos_biblioteca.sql -- Carga automáticamente los libros y lectores iniciales.
    04_programacion.sql     -- Funciones, procedimientos y trigger del Hito 4.
    05_objetos_api.sql      -- Vistas, reportes, funciones y rutinas de la API (Hitos 5 y 6).
    06_roles.sql            -- Roles g9_* y permisos por perfil.

## Carga automática inicial

`03_datos_biblioteca.sql` reutiliza los scripts de carga CSV ubicados en `postgres/scripts/hito2/` y los archivos de datos ubicados en `postgres/scripts/datos/`.

El proceso carga, en este orden:

1. Los 32 libros del archivo `libros_semilla.csv`.
2. Los 20 lectores del archivo `lectores_semilla.csv`, junto con sus usuarios.
3. Los 5 libros válidos del archivo `libros_propios.csv`.

Los registros inválidos de `libros_propios.csv` se registran en `carga.rechazo_carga`.

Al terminar, los totales esperados son:

| Tabla | Registros |
|---|---:|
| libro | 37 |
| ejemplar | 104 |
| autor | 33 |
| categoria | 10 |
| lector | 20 |
| usuario (perfil lector) | 20 |

Los CSV con errores del curso (`libros_semilla_con_errores.csv` y `lectores_semilla_con_errores.csv`) no se ejecutan automáticamente. Se reservan para las pruebas manuales de validación.

Tampoco se crean préstamos automáticamente: `datos-prueba.sql` debe ejecutarse manualmente el día de la sustentación para que las fechas correspondan al día de la demostración.

## Consideraciones

- Los prefijos numéricos garantizan el orden de ejecución. Cada archivo utiliza objetos creados por los anteriores.
- `03_datos_biblioteca.sql` utiliza meta-comandos de `psql` (`\i`, `\set` y `\echo`), por lo que debe ejecutarse mediante `psql`, no pegándolo directamente en el Query Tool de pgAdmin.
- Los scripts de programación, objetos de API y roles conservan sus versiones correspondientes en `postgres/scripts/`.
- La extensión `pgcrypto` se instala desde `01_esquema.sql`.
- Los roles de la aplicación no son superusuarios ni dueños de las tablas. Sus credenciales de desarrollo están documentadas en el README principal (sección 16).
- Los roles son del servidor, no de una base de datos. `06_roles.sql` crea los roles si no existen y administra sus permisos en la base donde se ejecuta.
- Estos scripts no vuelven a ejecutarse cuando el directorio de datos ya contiene una base inicializada.

## Cómo aplicar cambios a una base que ya existe

Los cambios en los scripts de inicialización no se aplican automáticamente a bases existentes. Para actualizar los objetos de programación, API y roles, se ejecutan manualmente las copias de `postgres/scripts/`:

    docker compose exec postgres psql -U curso -d curso -f /scripts/programacion.sql
    docker compose exec postgres psql -U curso -d curso -f /scripts/objetos-api.sql
    docker compose exec postgres psql -U curso -d curso -f /scripts/roles.sql

**Importante:** no borres `postgres/data/pgdata` para aplicar cambios a una base existente. Perderías los datos almacenados.

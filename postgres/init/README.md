# `postgres/init/`

Scripts SQL que PostgreSQL ejecuta automáticamente **una sola vez**, en orden alfabético, cuando se inicializa un volumen de datos vacío (la carpeta `postgres/data/pgdata` no existe).

## Orden de ejecución

```text
01_esquema.sql       -- Esquema "biblioteca": tablas y restricciones (Hito 2, revisado en el Hito 3).
02_carga.sql         -- Esquema "carga": bitácora de rechazos y tablas de paso de la carga CSV (S14).
                     -- No carga datos: los datos se cargan después, a mano (README, sección 2).
03_programacion.sql  -- Funciones, procedimientos y trigger del Hito 4 (igual a scripts/programacion.sql).
04_objetos_api.sql   -- Hito 5: vistas de los 4 reportes y de la API, y rutinas SECURITY DEFINER
                     --   (Hito 6: también las funciones de la carga CSV por la API)
                     -- que usa la API (igual a scripts/objetos-api.sql).
05_roles.sql         -- Hito 5: roles g9_* y permisos por perfil (igual a scripts/roles.sql).
```

## Consideraciones

- Los prefijos numéricos garantizan el orden: cada archivo usa objetos de los anteriores. `05_roles.sql` da permisos sobre las vistas y rutinas de `04_objetos_api.sql`, así que tiene que ir después.
- Ninguno usa meta-comandos de `psql`, así que también se pueden pegar en el Query Tool de pgAdmin.
- La extensión `pgcrypto` se instala desde `01_esquema.sql`.
- Los roles de la aplicación no son superusuarios ni dueños de las tablas, y tienen contraseñas de desarrollo documentadas en el README principal (sección 16).
- Los roles son del **servidor**, no de una base: `05_roles.sql` no los borra, los crea si no existen y les quita con `DROP OWNED BY` los permisos que tuvieran en la base donde corre. Por eso se puede correr en una base aparte (`prueba_init`) aunque los roles ya tengan permisos en `curso`.
- Estos scripts no se ejecutan otra vez cuando el volumen ya contiene datos.

## Cómo aplicar cambios a una base que ya existe

Se corren a mano las copias de `postgres/scripts/`, en el mismo orden (desde la carpeta del proyecto, en PowerShell):

```powershell
docker compose exec postgres psql -U curso -d curso -f /scripts/programacion.sql
docker compose exec postgres psql -U curso -d curso -f /scripts/objetos-api.sql
docker compose exec postgres psql -U curso -d curso -f /scripts/roles.sql
```

**Importante:** no borres `postgres/data/pgdata` solo para aplicar cambios de roles: perderías los datos cargados.

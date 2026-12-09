# `postgres/init/`

Scripts SQL que PostgreSQL ejecuta automáticamente **una sola vez**, en orden alfabético, cuando se inicializa un volumen de datos vacío.

## Orden de ejecución

```text
01_esquema.sql       -- Creación del esquema, tablas y restricciones.
02_carga.sql         -- Carga de datos iniciales.
03_programacion.sql  -- Funciones, procedimientos y triggers.
04_roles.sql         -- Creación de roles, seguridad y permisos.
```

## Consideraciones

- Los archivos utilizan prefijos numéricos para garantizar el orden de ejecución.
- `04_roles.sql` debe ejecutarse después de crear las tablas, cargar los datos y definir las funciones y procedimientos.
- La extensión `pgcrypto` se instala desde `01_esquema.sql`.
- Los roles de aplicación se crean con privilegios limitados y contraseñas de desarrollo.
- Estos scripts no se ejecutan nuevamente cuando el volumen ya contiene datos.

## Cómo agregar cambios a una base de datos existente

Si necesitas aplicar modificaciones sobre una base de datos que ya está funcionando, ejecuta el script correspondiente manualmente.

Por ejemplo, para actualizar los roles:

```bash
docker exec -i curso_postgres psql -U curso -d curso -v ON_ERROR_STOP=1 < postgres/scripts/roles.sql
```

**Importante:** no elimines el volumen de PostgreSQL para aplicar cambios de roles, porque podrías perder los datos existentes.

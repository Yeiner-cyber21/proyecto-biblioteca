# Hito 5: roles, permisos y API REST (S24 a S26)

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

La explicación completa está en el [README principal](../../README.md), sección 16.

## Documentos de esta carpeta

| Archivo | Qué es |
|---|---|
| [`hito5-matriz-permisos.md`](hito5-matriz-permisos.md) | **La matriz de permisos**: una fila por objeto y una columna por rol, las decisiones que pide el S25 y los cambios frente a la primera versión |
| [`hito5-evidencias.md`](hito5-evidencias.md) | **Evidencias del Hito 5**: capturas de la documentación y de la GUI con cada perfil, batería de permisos, colección de la API (78 de 78) y respaldo |
| `capturas/` | Las 8 capturas del Docker del grupo |

## Dónde está el resto del Hito 5

| Pieza | Archivo |
|---|---|
| Roles y permisos | [`postgres/scripts/roles.sql`](../../postgres/scripts/roles.sql) (= `postgres/init/05_roles.sql`) |
| Vistas y rutinas de la API | [`postgres/scripts/objetos-api.sql`](../../postgres/scripts/objetos-api.sql) (= `postgres/init/04_objetos_api.sql`) |
| Batería de permisos | [`postgres/scripts/pruebas-permisos.sql`](../../postgres/scripts/pruebas-permisos.sql) |
| Cuentas de prueba, limpieza y conteos | [`postgres/scripts/hito5/`](../../postgres/scripts/hito5/) |
| API REST, GUI y colección de pruebas | [`node/proyecto/`](../../node/proyecto/) (su [README](../../node/proyecto/README.md) tiene los endpoints) |

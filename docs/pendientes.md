# Pendientes del proyecto Biblioteca

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

Lista de trabajo que **todavía no se ha hecho**. Lo ya entregado (S14, los 4 reportes y el taller de S16) está documentado en el [README](../README.md).

## Para cerrar la entrega del Hito 2 (S16)

El código, la documentación y las evidencias del taller S16 están completos (README, secciones 8.4 y 9). Falta solo la entrega:

- [x] Correr en Docker, seguidos y el mismo día: `datos-prueba.sql`, `reportes.sql` y `verificacion-parte-b.sql`. La verificación dio `sí` en las 9 filas.
- [x] Correr la Parte A en Docker: 11 de 11.
- [x] Capturas de S16 en `docs/hito2/capturas/paso8-*.png`.
- [x] Hacer `git push` a la rama `main`.
- [x] El repositorio es público desde el Hito 3: el profesor lo ve sin invitación.
- [x] Los `.txt` con el enlace del repositorio se suben al campus en cada entrega.

## Opcional (no suma a la rúbrica)

| Qué | Detalle |
|---|---|
| Retos R1 a R3 del taller S16 | R1: el ejercicio 11 con `GROUP BY` + `HAVING count(…) = …` (y por qué `count(*)` no da lo mismo que `count(DISTINCT …)`); R2: las dos versiones del 11 con una categoría sin productos; R3: comparar lo que gastó cada cliente referido con lo que gastó quien lo refirió. |

## Siguientes hitos

| Cuándo | Qué falta |
|---|---|
| **Hito 3** | **Entregado el 24/11/2026** con el commit «Entrega hito 3» en `main` y el link del repositorio en el campus. Contenido: `docs/hito3/hito3-documento-normalizacion.md`, `postgres/init/` actualizado, `postgres/scripts/hito3/normalizacion.sql` y los reportes del S16 sobre el esquema nuevo (`docs/hito3/hito3-evidencias.md`). |
| **Hito 4** | **Entregado el 30/11/2026.** `postgres/scripts/programacion.sql`, `postgres/scripts/pruebas-programacion.sql` y `postgres/init/03_programacion.sql`; demo y talleres en `postgres/scripts/hito4/`; sección 15 del README ("Lógica en la base de datos"); evidencia con las 4 capturas en `docs/hito4/hito4-evidencias.md`. Fuera de alcance, documentado: "todo libro con al menos un autor" (lo garantiza la carga). |
| **Hito 5** | **Entregado** (fecha límite 10/12/2026). Roles y permisos (`roles.sql`, `pruebas-permisos.sql`, `objetos-api.sql`, `init/04_` y `05_`), matriz en `docs/hito5/hito5-matriz-permisos.md`, API REST en `node/proyecto/` con login bcrypt, OpenAPI en `/docs`, `pruebas.http` y `probar-api.js` (78 de 78), GUI de los 4 perfiles y respaldo probado. Evidencias en `docs/hito5/hito5-evidencias.md`. |
| **Hito 6** | Integración y sustentación (S28 y S29). **Repositorio entregado el 15/12/2026**, junto con el Hito 5, con el commit «Entrega hitos 5 y 6». Hecho: la GUI de los 4 perfiles (README, sección 16.3), con la carga CSV del bibliotecario (sección 17); el README como guía de instalación desde cero (sección 2) y `postgres/scripts/hito6/preparar-demo.sql` para dejar la base lista antes de la demo (sección 2, paso 9). Falta: ensayar la demo de punta a punta y que los dos integrantes puedan explicar cualquier parte (la nota tiene un componente individual). |

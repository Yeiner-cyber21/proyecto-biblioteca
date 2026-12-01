# Hito 4: procedimiento y trigger (S21 y S22)

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

La explicación completa está en el [README principal](../../README.md), secciones 14 y 15. La tabla "Lógica en la base de datos" está en la sección 15.

**Entrega del Hito 4:** [`postgres/scripts/programacion.sql`](../../postgres/scripts/programacion.sql), [`postgres/scripts/pruebas-programacion.sql`](../../postgres/scripts/pruebas-programacion.sql) y [`postgres/init/03_programacion.sql`](../../postgres/init/03_programacion.sql), y la evidencia en [`hito4-evidencias.md`](hito4-evidencias.md).

## Documentos de esta carpeta

| Archivo | Qué es |
|---|---|
| [`S22-taller-procedimientos-triggers.md`](S22-taller-procedimientos-triggers.md) | Taller S22, Parte A: resultados de las baterías y respuestas de A1 (b) y (d), A4 (b) y (d), A5, A6 (b) y el reto |
| [`hito4-evidencias.md`](hito4-evidencias.md) | **Evidencia del Hito 4**: las 4 capturas de la demo, la salida de las pruebas y la prueba del `init/` |
| `capturas/` | `escena-1.png` a `escena-4.png`: las escenas de `demo-hito4.sql` en el Docker del grupo |

## Scripts del Hito 4

`programacion.sql` y `pruebas-programacion.sql` están en [`postgres/scripts/`](../../postgres/scripts/), las rutas que pide la entrega. Los demás, en [`postgres/scripts/hito4/`](../../postgres/scripts/hito4/):

| Script | Qué hace |
|---|---|
| `programacion.sql` | Las 4 funciones, los 2 procedimientos y el trigger (igual a `postgres/init/03_programacion.sql`) |
| `pruebas-programacion.sql` | 23 casos, al menos uno que pasa y uno que falla por regla, sobre `datos-prueba.sql`; no deja cambios |
| `demo-hito4.sql` | Las 4 escenas de la evidencia, con pausa para la captura; no deja cambios |
| `S21/S21-recorrido.sql` | Todos los ejemplos de la clase S21 (esquema `programable`) |
| `taller-S22/S22-grupo.sql` | Taller S22, Parte A (esquema `reservas`) |

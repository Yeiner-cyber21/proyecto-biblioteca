# Hito 5: matriz de permisos de los roles

**750006C Bases de Datos · Universidad del Valle · Grupo 9**

Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

La matriz traduce la tabla de perfiles del documento del proyecto (sección 4) a privilegios de PostgreSQL, siguiendo el **mínimo privilegio** (S24, sección 3.4). Se implementa en [`postgres/scripts/roles.sql`](../../postgres/scripts/roles.sql) y se prueba en [`postgres/scripts/pruebas-permisos.sql`](../../postgres/scripts/pruebas-permisos.sql). Las vistas y rutinas que aparecen aquí las crea [`postgres/scripts/objetos-api.sql`](../../postgres/scripts/objetos-api.sql).

## 1. Los roles

| Rol | Perfil (sección 4) | Quién lo usa |
|---|---|---|
| `g9_autenticador` | (ninguno: el login) | La API, en `POST /login`, antes de saber quién es la persona |
| `g9_lector` | Lector | La API, con la sesión de un lector |
| `g9_bibliotecario` | Bibliotecario | La API, con la sesión de un bibliotecario |
| `g9_administrador` | Administrador | La API, con la sesión de un administrador |
| `g9_auditor` | Auditor | La API, con la sesión de un auditor |

Los cinco tienen `LOGIN` y `USAGE` sobre el esquema `biblioteca`. Ninguno es superusuario, ni crea roles o bases, ni es dueño de ninguna tabla, vista o rutina: el dueño de todo es `curso`. `PUBLIC` no tiene ningún permiso sobre el esquema ni `EXECUTE` sobre sus rutinas.

## 2. La matriz

Cada fila es un objeto del esquema y cada columna un rol (la tabla está transpuesta para que quepa). Una celda con **—** es una decisión: ese rol no tiene ningún permiso sobre ese objeto.

| Objeto | autenticador | lector | bibliotecario | administrador | auditor |
|---|---|---|---|---|---|
| **Tablas** | | | | | |
| `usuario` (con `contrasena_hash`) | — | — | — | — | — |
| `lector`, `bibliotecario` | — | — | — | — | — |
| `libro` | — | — | `SELECT`, `UPDATE (activo)` | — | — |
| `ejemplar` | — | — | `SELECT`, `INSERT`, `UPDATE (estado)` | — | — |
| `categoria`, `autor`, `libro_autor` | — | — | `SELECT` | — | — |
| `prestamo` | — | — | `SELECT` | — | — |
| secuencia `prestamo_id_prestamo_seq` | — | — | `SELECT` (solo `currval`) | — | — |
| **Vistas** | | | | | |
| `catalogo` | — | `SELECT` | `SELECT` | — | — |
| `lectores_detalle` (sin contraseñas) | — | — | `SELECT` | — | — |
| `prestamos_detalle` | — | — | `SELECT` | — | — |
| `cuentas` (sin hash y sin lectores) | — | — | — | `SELECT` | — |
| `reporte_top_libros`, `reporte_mas_lectores`, `reporte_morosos`, `reporte_prestamos_mora` | — | — | — | — | `SELECT` |
| **Funciones** (`SECURITY DEFINER`) | | | | | |
| `cuenta_para_login` (devuelve el hash) | `EXECUTE` | — | — | — | — |
| `historial_lector` | — | `EXECUTE` | `EXECUTE` | — | — |
| `cargar_libros_csv`, `cargar_lectores_csv` (Hito 6: la carga CSV desde la GUI) | — | — | `EXECUTE` | — | — |
| **Procedimientos** (`SECURITY DEFINER`) | | | | | |
| `registrar_prestamo`, `registrar_devolucion` (Hito 4) | — | — | `EXECUTE` | — | — |
| `registrar_libro`, `actualizar_libro` | — | — | `EXECUTE` | — | — |
| `registrar_lector`, `actualizar_lector`, `cambiar_estado_lector` | — | — | `EXECUTE` | — | — |
| `crear_cuenta`, `actualizar_cuenta` | — | — | — | `EXECUTE` | — |
| Funciones del Hito 4 (`en_mora`, `prestamos_activos`, …) | — | — | — | — | — |

Las funciones del Hito 4 no se dan a nadie: las usan por dentro los procedimientos y el trigger, que corren con los permisos de su dueño.

## 3. Las decisiones (las preguntas de la Parte B del S25)

**¿Qué tablas escribe el bibliotecario directamente y cuáles solo por un procedimiento?**
- **Directo, solo por columna:**
  - la baja y reactivación de un libro, con `UPDATE (activo)`;
  - una copia nueva, con `INSERT`;
  - el estado de una copia, con `UPDATE (estado)`.

  Son cambios de una sola fila y una sola columna, sin reglas entre tablas.
- **Solo por procedimiento:** todo lo demás.
  - **Préstamos y devoluciones:** con los procedimientos del Hito 4, porque tienen las reglas de la sección 3.2. Si tuviera `INSERT` sobre `prestamo`, el trigger lo frenaría, pero el procedimiento ya es la única puerta.
  - **Alta y edición de libros:** son varias filas (libro, autores, copias) y adentro está la regla "todo libro tiene al menos un autor", que había quedado pendiente en el Hito 4.
  - **Alta, edición y baja de lectores:** un lector es una fila en `usuario` con su login. Con `INSERT` o `UPDATE` sobre `usuario`, el bibliotecario podría crear un administrador o cambiarle el perfil a alguien. Los procedimientos solo tocan cuentas de perfil `lector`.

**¿Los cuatro reportes del Hito 2 ya son vistas?** Sí, desde el S16 (`reportes.sql`). Ahora también las crea `objetos-api.sql`, para que una base nueva hecha con `init/` las tenga antes de darle permisos al auditor. Una vista se consulta con los permisos de su dueño, así que el auditor lee los reportes sin poder leer ninguna tabla. En la prueba 5.5, ni siquiera la lista de lectores.

**¿Cómo ve el lector su historial sin ver el de los demás?** Con `historial_lector(documento)`, una función `SECURITY DEFINER`. La base no sabe *qué* lector está conectado, porque todos comparten el rol `g9_lector`. Por eso la API le pasa el documento **de la sesión**, nunca uno de la URL (`GET /mis-prestamos`). El lector no tiene `SELECT` sobre `prestamo`.

**¿Cómo lee la API el hash en el login, sin que ningún perfil pueda leer los hashes?**
- Con el rol `g9_autenticador`, que solo puede ejecutar `cuenta_para_login(correo)`.
- Esa función devuelve el hash bcrypt de **una** cuenta activa, y la API lo compara con `bcrypt.compare`.
- Ningún otro rol tiene permiso sobre `usuario`.
- El administrador ve las cuentas por la vista `cuentas`, que no tiene la columna del hash. Puede **escribir** un hash nuevo con `actualizar_cuenta`, pero nunca **leer** uno.

**¿El administrador crea cuentas de cualquier perfil o solo de bibliotecario?** De **bibliotecario y de auditor**.
- La sección 4 dice que el administrador crea las cuentas de bibliotecario y "administra la configuración general de cuentas". También dice que el bibliotecario *no* gestiona cuentas de auditor, así que alguien tiene que hacerlo.
- No crea **lectores**: esos los registra el bibliotecario.
- No crea **administradores**: un administrador que crea otros es una escalada de privilegios. Esas cuentas se crean a mano, como `curso` (`hito5/cuentas-prueba.sql`).
- Tampoco puede cambiar el perfil de una cuenta: ni `crear_cuenta` ni `actualizar_cuenta` lo permiten.

**Otras decisiones:**
- **Sin `DELETE` para nadie:** la baja es inactivar (S21, sección 3.2) y el historial se conserva.
- **El administrador no ve libros, préstamos ni reportes, y el bibliotecario no ve reportes:** es la columna "No puede" de la sección 4. El documento lo dice explícito ("eso es tarea del auditor").
- **Todo `SECURITY DEFINER` fija su `search_path`:** así nadie lo engaña con una tabla o función homónima en otro esquema. Además, se le quita `EXECUTE` a `PUBLIC` en la misma transacción en que se crea.
- **El trigger del Hito 4 corre con los permisos del dueño:** cuando el bibliotecario presta, el `INSERT` lo hace el procedimiento `SECURITY DEFINER`, así que `prestamo_validar` y las funciones que llama (`prestamos_en_mora`, …) corren como `curso`. Por eso el bibliotecario no necesita `EXECUTE` sobre ellas. Se prueba en la prueba 3.2 de `pruebas-permisos.sql`.
- **Una vista no llama funciones:** las vistas `catalogo`, `lectores_detalle` y `prestamos_detalle` calculan la disponibilidad y la mora en línea. Una función dentro de una vista corre con los permisos de **quien consulta**, así que el lector necesitaría leer `prestamo`.
- **Seguridad por filas (`CREATE POLICY`):** no se usa. Así lo indicó el profesor (S24, sección 3.9): el filtro por lector lo hacen la API y `historial_lector`.

## 4. Cambios frente a la primera versión (commits 4cbed66 y 40fa36e)

La primera versión de `roles.sql` ya tenía los cinco roles sin superusuario, el `REVOKE` a `PUBLIC` y los procedimientos del Hito 4 como `SECURITY DEFINER` con `search_path`. Se corrigió esto:

| Problema | Por qué | Corrección |
|---|---|---|
| `init/04_roles.sql` fallaba en una base vacía | Daba permisos sobre las vistas `reporte_*`, que solo creaba `scripts/hito2/reportes.sql` | Las vistas pasan a `init/04_objetos_api.sql` y los roles a `init/05_roles.sql` |
| El bibliotecario veía los 4 reportes | La sección 4 dice que no los ve | Sin permiso sobre los reportes |
| El bibliotecario no podía crear ni editar lectores | La sección 4 dice que los gestiona | Procedimientos `registrar_lector`, `actualizar_lector` y `cambiar_estado_lector` |
| El administrador tenía `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre libros y lectores, `EXECUTE` sobre los préstamos y `SELECT` sobre los reportes | La sección 4 dice que no opera libros ni préstamos ni ve reportes | Solo la vista `cuentas` y los procedimientos de cuentas |
| El administrador tenía `UPDATE (perfil)` sobre `usuario` | Podía convertir a un auditor en administrador (escalada) | Ya no puede cambiar perfiles |
| `crear_usuario` creaba cuentas de cualquier perfil, con la contraseña en claro hasta la base | Mínimo privilegio, y el hash se calcula en la API (S24, sección 4.1) | `crear_cuenta`: solo bibliotecario o auditor, y recibe el hash |
| El rol `g9_api` podía leer el catálogo y los reportes y registrar préstamos | El rol del login actúa antes de saber quién es la persona | `g9_autenticador`: solo `cuenta_para_login` |
| El login comparaba en la base con `crypt()` | El checkpoint del S26 pide `bcrypt.compare` en la API | `cuenta_para_login` + `bcrypt.compare` |
| Al volver a correr el archivo, no se quitaban los permisos viejos | `CREATE … IF NOT EXISTS` y `GRANT` solo agregan | `DROP OWNED BY` deja los roles sin permisos en la base y se vuelven a dar los de la matriz. No se usa `DROP ROLE`, que falla si el rol tiene permisos en otra base |

## 5. Contraseñas de desarrollo

Están en `roles.sql` y en `node/proyecto/src/db.js` como **contraseñas de desarrollo**. En un servidor real serían largas, distintas, vendrían de variables de entorno (`DB_CLAVE_<PERFIL>`) y no estarían en el repositorio.

| Rol | Contraseña de desarrollo |
|---|---|
| `g9_autenticador` | `G9_Autenticador_Dev_2026` |
| `g9_lector` | `G9_Lector_Dev_2026` |
| `g9_bibliotecario` | `G9_Bibliotecario_Dev_2026` |
| `g9_administrador` | `G9_Admin_Dev_2026` |
| `g9_auditor` | `G9_Auditor_Dev_2026` |

# API REST y GUI de la Biblioteca · Grupo 9

**750006C Bases de Datos · Universidad del Valle** · Integrantes: Eisin Yeiner Tobar Bravo · Giovanny Mora Segura

API REST en Node.js (Express 5.1, `pg` 8.16) sobre el esquema `biblioteca` de PostgreSQL (Hito 5), con la GUI de los cuatro perfiles en `public/`. Parte de la estructura de la API de ejemplo del curso (S26). Esta carpeta es la que el entorno Docker monta en el contenedor `node` (documento del proyecto, sección 6.4).

```
GUI (navegador, public/) ──HTTP + JSON──▶ API (src/) ──SQL, con el rol del perfil──▶ PostgreSQL
```

## Cómo levantarla

Desde la carpeta del proyecto (la que tiene `docker-compose.yml`), con la base ya cargada (README principal, sección 2):

```powershell
docker compose up -d
docker compose restart node
docker compose logs node
```

`restart` hace `npm install` y arranca con `npm run dev`. En el log debe aparecer:

```
Verificando las conexiones a PostgreSQL (un rol por perfil)...
  autenticador  → rol g9_autenticador (superusuario: no)
  lector        → rol g9_lector (superusuario: no)
  bibliotecario → rol g9_bibliotecario (superusuario: no)
  administrador → rol g9_administrador (superusuario: no)
  auditor       → rol g9_auditor (superusuario: no)
API en http://localhost:3000  ·  documentación en http://localhost:3000/docs  ·  GUI en http://localhost:3000/
```

Si aparece `password authentication failed for user "g9_…"`, faltan los roles: correr `objetos-api.sql` y `roles.sql`.

- **GUI:** `http://localhost:3000/`
- **Documentación OpenAPI (Scalar):** `http://localhost:3000/docs`. El JSON está en `/openapi.json`. La página de Scalar carga sus scripts desde internet.
- **Colección de pruebas:** [`pruebas.http`](pruebas.http), para VS Code con la extensión REST Client. Para correrla completa comparando los códigos:

  ```powershell
  docker compose exec postgres psql -U curso -d curso -f /scripts/hito5/limpiar-pruebas-api.sql
  docker compose exec node node probar-api.js
  ```

  Debe terminar en `78 de 78 pruebas dieron el código esperado`.

  La carga CSV (Hito 6) tiene su propia colección, que se corre después del mismo `limpiar-pruebas-api.sql`:

  ```powershell
  docker compose exec node node probar-carga-csv.js
  ```

  Debe terminar en `17 de 17 pruebas dieron el código esperado`.

## Cuentas de prueba

La contraseña inicial es el documento, guardada como hash bcrypt:

| Perfil | Correo | Contraseña |
|---|---|---|
| Lector | `mariana.gomez@correo-ejemplo.edu.co` | `1000000001` |
| Bibliotecario | `andrea.castillo@biblioteca-ejemplo.edu.co` | `2000000001` |
| Administrador | `jorge.ramirez@biblioteca-ejemplo.edu.co` | `3000000001` |
| Auditor | `lucia.mendoza@biblioteca-ejemplo.edu.co` | `4000000001` |

Los lectores vienen de la carga CSV, la bibliotecaria de `datos-prueba.sql`, y el administrador y la auditora de `postgres/scripts/hito5/cuentas-prueba.sql`.

## Endpoints

| Método | Ruta | Perfil | Qué hace en la base |
|---|---|---|---|
| `POST` | `/login` | (cualquiera) | `cuenta_para_login(correo)` con `g9_autenticador` + `bcrypt.compare` |
| `GET` | `/sesion` | todos | (la sesión en memoria) |
| `POST` | `/logout` | todos | (borra la sesión) |
| `GET` | `/libros?q=` | lector, bibliotecario | `SELECT` en la vista `catalogo` (el lector solo ve activos) |
| `GET` | `/libros/{isbn}` | lector, bibliotecario | `catalogo`; al bibliotecario, también sus copias |
| `POST` | `/libros` | bibliotecario | `CALL registrar_libro` (libro, autores y copias; al menos un autor) |
| `PUT` | `/libros/{isbn}` | bibliotecario | `CALL actualizar_libro` |
| `DELETE` | `/libros/{isbn}` | bibliotecario | `UPDATE libro SET activo = false` (baja, permiso por columna) |
| `POST` | `/libros/{isbn}/activar` | bibliotecario | `UPDATE libro SET activo = true` |
| `POST` | `/libros/{isbn}/copias` | bibliotecario | `INSERT INTO ejemplar` (la siguiente copia) |
| `PATCH` | `/libros/{isbn}/copias/{n}` | bibliotecario | `UPDATE ejemplar SET estado` (permiso por columna) |
| `POST` | `/libros/carga-csv` | bibliotecario | `cargar_libros_csv(archivo, contenido)` (Hito 6): la validación de la carga del Hito 2 |
| `GET` | `/lectores?q=` | bibliotecario | `SELECT` en `lectores_detalle` (sin contraseñas) |
| `GET` | `/lectores/{documento}` | bibliotecario | `lectores_detalle` |
| `POST` | `/lectores` | bibliotecario | bcrypt en la API + `CALL registrar_lector` |
| `PUT` | `/lectores/{documento}` | bibliotecario | `CALL actualizar_lector` |
| `DELETE` | `/lectores/{documento}` | bibliotecario | `CALL cambiar_estado_lector(…, false)` (baja) |
| `POST` | `/lectores/{documento}/activar` | bibliotecario | `CALL cambiar_estado_lector(…, true)` |
| `GET` | `/lectores/{documento}/prestamos` | bibliotecario | `historial_lector(documento)` |
| `POST` | `/lectores/carga-csv` | bibliotecario | `cargar_lectores_csv(archivo, contenido)` (Hito 6): contraseña inicial = documento, como hash bcrypt |
| `GET` | `/prestamos?estado=&documento=` | bibliotecario | `SELECT` en `prestamos_detalle` |
| `GET` | `/prestamos/{id}` | bibliotecario | `prestamos_detalle` |
| `POST` | `/prestamos` | bibliotecario | `CALL registrar_prestamo` (Hito 4) + `currval`, en una transacción |
| `POST` | `/prestamos/{id}/devolucion` | bibliotecario | `CALL registrar_devolucion` (Hito 4); sus efectos llegan en `mensajes` |
| `GET` | `/mis-prestamos` | lector | `historial_lector(documento de la SESIÓN)` |
| `GET` | `/reportes` | auditor | (la lista blanca de reportes) |
| `GET` | `/reportes/{nombre}` | auditor | `SELECT` en la vista del reporte, elegida de una lista blanca |
| `GET` | `/cuentas?perfil=` | administrador | `SELECT` en la vista `cuentas` (sin hash, sin lectores) |
| `POST` | `/cuentas` | administrador | bcrypt en la API + `CALL crear_cuenta` (bibliotecario o auditor) |
| `PATCH` | `/cuentas/{id}` | administrador | bcrypt si hay contraseña + `CALL actualizar_cuenta` |

Errores (S24, sección 8.4; `src/errores.js`):
- **400:** datos inválidos o un `CHECK`. El mensaje es entendible, por ejemplo "El ISBN debe tener exactamente 13 dígitos".
- **401:** sin sesión o credenciales malas.
- **403:** el perfil no puede, o la base dijo `permission denied`.
- **404:** no existe.
- **409:** clave repetida.
- **413:** el cuerpo pasa de 1 MB (por ejemplo, un CSV demasiado grande).
- **422:** una regla de negocio de la base (`RAISE EXCEPTION`), con su mensaje.
- **500:** sin detalles para el cliente.

## Estructura

```
package.json         dependencias con versión exacta; "dev" usa nodemon
package-lock.json    versiones exactas de todo (npm install da lo mismo en todos los equipos)
pruebas.http         colección de pruebas (REST Client)
probar-api.js        la misma colección, ejecutable: compara cada código HTTP
probar-carga-csv.js  Hito 6: pruebas de la carga CSV (POST /libros/carga-csv y /lectores/carga-csv)
public/              la GUI: index.html, app.js, estilos.css (solo fetch a la API)
src/
  app.js             arma Express: JSON, GUI, documentación, rutas, 404, errores
  db.js              un pool por perfil, cada uno con su rol g9_*; transacciones
  auth.js            POST /login, GET /sesion, POST /logout y el middleware requiere(...)
  errores.js         errores de PostgreSQL (SQLSTATE y restricción) → códigos HTTP
  openapi.js         definición general de OpenAPI (esquemas, respuestas comunes)
  rutas/             libros.js, lectores.js, prestamos.js, reportes.js, cuentas.js
```

## Variables de entorno

| Variable | Por defecto | Para qué |
|---|---|---|
| `PGHOST`, `PGPORT`, `PGDATABASE` | las del contenedor (`postgres`, `5432`, `curso`) | Servidor y base |
| `DB_USUARIO_<PERFIL>`, `DB_CLAVE_<PERFIL>` | los roles `g9_*` y sus contraseñas de desarrollo | Rol de cada perfil: `AUTENTICADOR`, `LECTOR`, `BIBLIOTECARIO`, `ADMINISTRADOR`, `AUDITOR` |
| `PORT` | `3000` | Puerto de la API |

`PGUSER` y `PGPASSWORD` (que en el contenedor valen `curso`, superusuario) **no se usan** a propósito. Al arrancar, la API se niega a seguir si algún perfil se conecta como superusuario.

## Decisiones de diseño

- **Un pool por perfil.** Cada petición usa el rol de PostgreSQL de quien inició sesión. Si una ruta se programa mal, la base responde `permission denied` (403): hay dos capas de control.
- **Las reglas están en la base.** Préstamos, devoluciones, libros, lectores y cuentas se escriben con procedimientos (`CALL`). La API no repite validaciones de negocio: las traduce.
- **Consultas parametrizadas siempre** (`$1`, `$2`, …). Las únicas partes del SQL que no son parámetros (la vista de un reporte, el filtro de estado de los préstamos) salen de una **lista blanca**, nunca del cliente.
- **Contraseñas con bcrypt y salt.** La API calcula el hash (`bcryptjs`, costo 10) y a la base solo llega el hash. El login compara con `bcrypt.compare` y responde lo mismo si el correo no existe o si la contraseña no coincide.
- **Sesión simple.** Token aleatorio en memoria; se pierde al reiniciar el servidor. El proyecto no pide JWT (sección 6.3).
- **Bajas como inactivación.** Ningún rol tiene `DELETE`: el historial se conserva.
- **El documento del lector sale de la sesión**, nunca de la URL (`/mis-prestamos`).
- **Fechas como texto.** `db.js` hace que las columnas `date` lleguen como `'2026-12-10'` y no se corran por la zona horaria.

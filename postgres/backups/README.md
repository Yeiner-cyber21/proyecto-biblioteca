# `postgres/backups/`

Aquí queda el respaldo del esquema `biblioteca` (Hito 5, S25 parte B, punto 5). Los archivos `.dump` **no se suben a GitHub** (`.gitignore`): lo que se documenta es el comando, en el README principal, sección 16.

El respaldo se saca **dentro** del contenedor y se copia con `docker compose cp`, y no con `pg_dump … > archivo`. En PowerShell 5.1, el `>` convierte la salida en texto y daña un archivo binario como el `.dump` (formato propio, `-Fc`).

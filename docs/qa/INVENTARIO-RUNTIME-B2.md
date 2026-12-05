# Inventario de runtimes B2

Estado: PARTIAL. Inventario estático disponible en el checkout actual; no se verificó provenance, licencias, dependencias transitivas, ni repos hermanos autorizados. No constituye declaración de compatibilidad externa.

## Alcance y evidencia

Inspección acotada del checkout `siu-modernization` por rutas/archivos usando `find`/`rg` (salida del comando guardada parcialmente por el buscador contextual). Incluye `backend`, `backend-node`, `php`, `upstream` y workflows. Se detectaron `backend/Dockerfile`, `backend-node/Dockerfile`, `backend/pom.xml`, `.github/workflows/ci.yml`, y abundante código Java/PHP bajo `backend/src/main/java`, `backend/src/test` y `upstream`. El resultado enumeró rutas y no preservó conteo total confiable, por lo que no se inventan cantidades. Para obtener conteos reproducibles de este árbol: `find . -type f \( -name '*.java' -o -name '*.php' -o -name 'pom.xml' -o -name 'build.gradle' -o -name 'build.gradle.kts' -o -name 'composer.json' -o -name 'Dockerfile*' -o -name 'ENTRYPOINT' -o -name '*.jar' \) -print | sort | wc -l` (total de archivos coincidentes; no equivale a conteo de git-tracked).

## Clasificación

| Grupo | Clasificación | Evidencia/limitación |
|---|---|---|
| Java de `backend/` | FROZEN_ORACLE | Oráculo interno documentado; conservar para contraste, no representa integración oficial. |
| Node/TypeScript de `backend-node/` | OWNED_PORT | Runtime propio señalado como principal por `CLAUDE.md`; este inventario no certifica paridad. |
| PHP/framework bajo `upstream/` | THIRD_PARTY_REQUIRED / LICENSE_BLOCKED | Código upstream y componentes PHP presentes; falta verificar licencias/consumidores antes de redistribuir o retirar. |
| Maven/Composer/builds Docker | OWNED_PORT o FROZEN_ORACLE según consumidor | Archivos detectados, pero no se inspeccionaron grafos/dependencias ni compatibilidad de instalación. |
| Otros repos hermanos | BLOCKED_EXTERNAL | No pudo confirmar su disponibilidad o autorización con evidencia recuperable en esta ejecución. Solicitar acceso autorizado a `siu-toba-modern` y `siu-toba-node`, provenance y licencias. |

## Arranque por defecto

El plan B2 registra que `docker-compose.yml` contiene app Java y `docker-compose.node.yml` es un override aditivo; por tanto Java sigue siendo el runtime del compose base según la evidencia documental, no validado ejecutando servicios. No se confirmó servicio PHP predeterminado. No se ejecutaron compose ni contenedores.

## Pendiente

Repetir conteos exactos sobre archivos versionados con `git grep`/índices autorizados, inspeccionar workflows, comandos, Dockerfiles, JAR ejecutables y dependencias transitivas; localizar repos hermanos y determinar licencia por componente. Verificar grafo default sin arrancar Docker. Mantener estatus PARTIAL/BLOCKED_EXTERNAL hasta evidencia correspondiente.

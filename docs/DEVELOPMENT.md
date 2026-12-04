# Desarrollo: como correr, verificar y no romper el checkout

Entrada unica: `make help` (delega en `scripts/dev.sh`). Este documento describe el flujo; el estado vivo esta en `docs/STATUS.md`.

## Diario

| Paso | Comando | Que hace |
|---|---|---|
| Estado | `make status` / `make status-json` | Rama, SHA, archivos sin commitear, gates por SHA |
| Que cambio | `make changed` (`ARGS='--base master'`) | Archivos agrupados por area |
| Salud | `make doctor` | Herramientas, JDK 25, disco, lock, .env |
| Rapido | `make quick` | Tests DX en bash (~10 s) y estado |
| Gate | `make verify-backend` / `verify-frontend` / `verify-e2e` | Corre el gate con reporte |
| Todo | `make verify` | Los tres gates; exit 1 si alguno no pasa |
| Lote | `make verify-batch [ARGS=--sha SHA]` | Un build por SHA, un owner del lock; reusa PASS del SHA (`--force` repite). Gate de integracion por defecto |

## Flujo ultraligero (vigente)

1. Implementar sin compilar ni testear por cambio. Integrar primero todo lo que este listo (DAG).
2. Correr `make verify-batch` una vez por SHA.
3. Corregir fallas por cluster y repetir el batch final sobre el SHA nuevo.
4. Medir antes y despues de cada optimizacion con `make benchmark` o con un script scoped en `scripts/`: RSS/PSS, pico, CPU, disco, latencia y duracion. Reportar composicion por subsistema, no numeros absolutos sueltos.
5. Sin Docker para unit tests que corran directo. Reutilizar contenedores, imagenes, dependencias y caches. Sin `down`, `volume rm` ni `prune` por test.
6. Sin polling constante ni procesos duplicados. Servicios inactivos se detienen (`make stop-demo`).

## Subagentes y colas

- Sin tope fijo de agentes (ni 3, 5, 10, 20 o 50). Lanzar tantos como tareas independientes existan.
- Si el proveedor limita, usar cola dinamica y no descartar trabajo pendiente.
- Coordinar ownership, DAG, worktrees y contratos. Congelar `contracts/` antes de lanzar.
- Agentes no son compilaciones ni contenedores: la carga pesada sigue en `scripts/dev.sh` con un solo owner.

## Gates y veredictos

Un gate es PASS solo si se cumplen los cuatro puntos: exit 0 del comando, reporte presente, al menos un test, cero fallos y cero errores.

- `FAIL (exit=N)`: el comando fallo.
- `FAIL (sin reporte)`: no se encontro el reporte (Surefire/Failsafe XML, vitest JSON o JUnit de Playwright).
- `FAIL (cero tests)`: el reporte existe pero no tiene tests (o esta corrupto).
- `FAIL (fallos=N errores=M)`.
- Estados en `status`: `PASS`, `FAIL`, `STALE` (el gate corrio en otro SHA), `DIRTY` (corrio con cambios sin commitear), `NONE`, `CORRUPT`.

Cada corrida queda en `.artifacts/runs/<run-id>/` con `<gate>.log`, `<gate>.json` y el reporte. `make logs` muestra las ultimas; `make logs RUN=<id>` el detalle.

## Pesado: reglas

- Todo lo pesado pasa por `scripts/dev.sh` y toma un lock repo-global (flock en `git rev-parse --git-common-dir`/`siu-heavy.lock`, compartido por todos los worktrees). Se toma antes del guard de disco, la limpieza y el compose. Dos runs no corren a la vez; el segundo espera. `verify-batch` toma el lock una vez para todo el lote.
- Guarda de disco: si `/` o el repo tienen menos de `MIN_GB` (12) libres, limpia solo lo propio y, si no alcanza, aborta (exit 75) sin borrar datos ajenos.
- Run-id: cada gate tiene su propio run-id. Sin `RUN_ID`, se genera por UTC y PID (`<ts>-<pid>-<gate>`). Con `RUN_ID=<id>` del entorno, el gate usa `<id>-<gate>` (p. ej. `mi-run-backend`). `make verify` usa una base comun (`RUN_ID` o `<ts>-<pid>`) y deriva `<base>-backend`, `<base>-frontend`, `<base>-e2e`; al final imprime el resumen con veredicto, SHA y conteos por gate. Un id repetido sigue rechazandose (exit 2).
- Puertos y proyecto compose propios del run: `COMPOSE_PROJECT_NAME=siu-dev-<id>`, puertos derivados del id (web 8300-8399, app 9300-9399, db 56100-56199). El stack de `make demo` usa `.env`.
- Logs: se conservan `KEEP_RUNS` (20) corridas; el resto se borra solo dentro de `.artifacts/`.

## Variables

| Variable | Default | Uso |
|---|---|---|
| `RUN_ID` | generado | Identificador del run |
| `T` | vacio | Filtra un test de backend (`T=NombreTest`) |
| `V` | `3.5.2` | Version del baseline Toba (`3.5.2` o `3.4.3`) |
| `TOBA` | `../siu-toba-modern` | Repo hermano del baseline |
| `MIN_GB` | 12 | Espacio libre minimo |
| `KEEP_RUNS` | 20 | Corridas conservadas |
| `JAVA25_HOME` | sdkman 25.0.5.1 | JDK para backend (ignora `JAVA_HOME` ambiente) |
| `DEV_SH_FAKE` | no definido | Solo para tests DX: habilita el gate `fake` |

## Claude Code en este repo

- `.claude/settings.json` (versionado): permisos de solo lectura, denegaciones (`git push`, `docker` destructivo, python) y dos hooks.
- `.claude/hooks/session-start.sh`: al abrir sesion, inyecta rama, SHA y gates. No corre nada pesado.
- `.claude/hooks/guard.sh`: antes de cada comando Bash, bloquea push, reset/clean, docker destructivo, python, sudo y `rm` fuera del proyecto. Canonicaliza rutas con `realpath -m`. Falla cerrado si la entrada no es JSON.
- `.claude/settings.local.json` es personal y esta en `.gitignore`.

## Tests DX

`scripts/dx/run-tests.sh` corre `scripts/dx/tests/test-*.sh`:

- `test-status`: parseo de SHA, dirty, estados PASS/STALE/DIRTY/NONE/CORRUPT.
- `test-reports`: exit real, reporte ausente o corrupto, cero tests, fallos, run-id unico, gate fake protegido.
- `test-concurrency`: dos runs a la vez, dirs distintos, ejecucion serializada por el lock.
- `test-hooks`: JSON sintetico a session-start y guard, settings.json valido, hooks ejecutables, `.gitignore`.
- `test-guard`: 22 comandos peligrosos (deben bloquearse) y 8 seguros (deben pasar). Algunos de los peligrosos llevan un centinela (`touch <ruta>`) que el guard nunca debe crear, porque el guard no ejecuta comandos.

Un test sin asercion, o con alguna asercion fallida, hace fallar la suite.

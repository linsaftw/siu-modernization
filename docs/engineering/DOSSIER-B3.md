# Dossier B3 — entrega local (en construcción, veredicto final pendiente)

Fecha: 2026-12-07. Titular: Juan Cruz Linsalata (LinsaFTW). Ejecutor: OpenCode Go `v2.4.3`, modelo `opencode-go/hy4-flash` (G4 Flash). Git `2.55.0`.

## 1. Ubicación y artefactos
- Raíz SIU: `/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU`.
- Producto: `SIU/modern/siu-modernization` @ punto funcional verificado `6614ae1ad6f1cef3eca5fc65e2052fe58993b66f`; HEAD final = `git rev-parse HEAD` (master, checkout limpio, pusheado a `origin/master` con exit 0).
- Toba Node: `SIU/modern/siu-toba-node` @ `1bfea69d551fd44ec3dae6bca9a1723c2b17b7cd` (commiteado; sin remoto: `Repository not found` en `linsaftw/siu-toba-node`).
- Fork PHP: `SIU/modern/siu-toba-modern` @ `9a6f36260eec67e484d754882b1a2620ccbae077` (pusheado); worktrees: integration `1a3630738…` (pusheado) y v3.4.3 `2ece024d9…` (rama nueva `modernization/v3.4.3-b3`, pusheada); los demás sin cambios. Baseline externo `SDD/work/toba-baseline` intacto.
- Remoto `upstream` de SIU-Toba nunca recibió push; el clon autorizado en `SIU/legacy/upstream/framework` sigue limpio.
- Upstream autorizado: `SIU/legacy/upstream/framework` @ `04dda8aa74f57d06f4069735e36bc8e9a563b595`, 118 tags, licencia SHA256 `104abbaf…352f6`, 0 cambios.
- Mandato: `docs/engineering/SIU_B3_MANDATO.md` (184 líneas, SHA256 `8f92120d3a986ff57d75b46b1b601f6e08ae80428288f67ab240e2215f3c633c`).
- Backup de la mudanza: `/tmp/opencode/siu-backup-20261207` (8.132 archivos; 8.127 hashes verificados; 2 rutas duplicadas del propio backup; 1 artefacto generado ilegible por permisos).
- Manifest: `SIU/workspace-manifest.json` (JSON válido). Backlog append-only: `docs/engineering/BACKLOG.jsonl` (61 entradas, JSON válido).

## 2. Comandos reales (revalidar en el SHA final)
- `make help`, `make status`, `make doctor`, `make quick`.
- Demo: `make bootstrap`, `make demo`, `make stop` (sin `-v`). Instalación configurada: `make setup` (en integración, B3-W05).
- Gates: `make verify-batch RUN_ID=<id> [E2E=1]` con un solo owner de flock; `make verify-backend|verify-frontend|verify-e2e|compat`.
- DB: `scripts/db/upgrade-preflight.sh`, `scripts/db/upgrade-historico-test.sh`, `scripts/db/backup.sh`, `scripts/db/restore.sh`.
- Evidencia: `.artifacts/<RUN_ID>/resumen.json`.

## 3. Evidencia vigente y huecos
| Ítem | Resultado real | Estado |
|---|---|---|
| Último lote verde | `b2-a3f703c` @ `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`: tsc 0, backend 968/968, frontend 225/225, diferencial 202/0, E2E 267/267, exits 0 | STALE en `1baad9f` (sin re-corrida) |
| E2E B/C/D | Antes pasaban sobre una ruta 404; B3-U01 las corrigió y dejó 16 capacidades rojas con mensaje accionable | B01-B06 y C02-C06 con evidencia DOM; D03 real; D01/D02/D04/D05 requieren API (B3-D09) |
| Integridad V601/V602 | Guardia con exit 3 sin cambios parciales, backup+sha256 y confirmación explícita; 6/6 tests | Verificado en focal; corrida PG pendiente |
| Instalación | Migración one-shot antes de app, healthcheck `/ready`, seed con preflight, estado persistente fail-closed | Verificado en focal; compose real pendiente |
| Accesibilidad | Skip-link único, `BASE_APP`, estados vacíos y errores `role=alert`, sin overflow oculto; ~30 tests focales | Verificado en focal; axe con sesión en B/C/D pendiente de E2E |
| Typecheck | `backend-node` y `frontend` `tsc --noEmit` exit 0 | Verificado |
| Seguridad/SBOM/licencias | gitleaks/OSV/SBOM de SHAs anteriores; scanners ausentes en PATH | STALE |

## 4. Bloqueos
Ver `docs/engineering/BLOCKERS.md` (EXT-01…EXT-15). El bloqueo operativo inmediato es EXT-14: `/` con 2,5 GB libres frente a `MIN_GB=12`; `/run/media/linsaftw/SDD` tiene 172 GB. No se lanzan gates pesados ni se borran datos sin autorización del dueño del host. El checkout tiene trabajo local sin commitear: G5 no puede cerrarse sin decisión del titular sobre commits locales (no se publica ni despliega).

## 5. Concurrencia registrada
Pool inicial 5, pico 5 simultáneos, 22 sesiones distintas registradas en el backlog, 61 tickets, sin 429 ni timeouts de proveedor. Regla de escalado y leases en `docs/engineering/ORCHESTRATION.md`. Las tareas encoladas no se contabilizan como agentes activos.

## 6. Veredicto
**NOT_DONE_INTERNAL**. Faltan: integrar B3-D09/W05/R01 y sus correcciones, cerrar los gaps D reales, y correr **un solo** `verify-batch` con E2E sobre el SHA final, con checkout limpio y espacio suficiente. Ninguna cifra de este dossier se presenta como pase de gate sobre `1baad9f`. No se afirma paridad DROP_IN_VALIDATED para ningún perfil.

## 7. Actualización al cierre de la oleada (2026-12-07)
- Backlog: 83 entradas válidas; 38 tickets verificados con comandos y exits reales. Pico simultáneo 5; 29 sesiones distintas; sin 429, OOM ni timeouts de proveedor. Ningún agente queda activo; 20 filas `RUNNING` del journal son duplicados de tareas ya verificadas.
- Revisión independiente R01 marcó CAMBIOS_REQUERIDOS por 4 hallazgos (entrypoint Docker, `/ready` fail-open, backup sin sidecar, locks divergentes). Corregidos por W01C, W02C, LOCK y LOCKB; R02 los está re-revisando.
- B/C/D: B01–B06 y C02–C06 tienen evidencia DOM y tests focales; D03 usa presupuesto real; D01/D02/D05 consumen 6 endpoints nuevos respaldados por artefactos reales; dry-run y cancelación son `501 CAPACIDAD_NO_IMPLEMENTADA` documentados en el contrato (redocly válido, 4 warnings esperados).
- Instalación: `make setup` con secretos ocultos y prueba timeboxed; migración one-shot antes de `/ready`; seed con preflight; estado fail-closed; `make prod` en corrección (W06: perfil real o fallo explícito).
- Typecheck final verificado por el master: backend (`tsconfig.json`) y frontend (`tsconfig.app.json`) `tsc --noEmit` con 0 errores; `git diff --check` limpio; validador OpenAPI exit 0 (4 warnings de 501 esperados). Backlog 85 entradas válidas, 39 tickets verificados, ningún agente activo.
- Revisión R02: **APTO_PARA_LOTE**. Los 4 hallazgos de R01 están corregidos y no hay regresiones ni migraciones/checksums tocados. Queda como P2 no bloqueante el cableado de `APPLYING/READY` con la store de estado.
- Autorización del titular recibida: todo el trabajo local se commiteó y se pusheó sólo a remotos `origin` propios (exit 0 en `master`, `harness-compat`, `integration` y la rama nueva `v3.4.3-b3`). El checkout quedó limpio. Queda pendiente de publicación `siu-toba-node` porque no existe su remoto.
- Sigue sin ejecutarse el lote pesado: `/` con 2,3 GB libres (EXT-14) por debajo de `MIN_GB=12`. G0–G5 permanecen STALE para el SHA final; el veredicto final y la demo se revalidan en `git rev-parse HEAD`. El lote debe correrse con `SIU_HEAVY_LOCK` único y un solo owner pesado.

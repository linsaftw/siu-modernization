# ORCHESTRATION — pool adaptativo y leases (B3)

## Estado inicial medido (2026-12-07)
- OpenCode CLI `v2.4.3`, Git `2.55.0`, modelo `opencode-go/hy4-flash` (G4 Flash, proveedor OpenCode Go).
- RAM: 39.885 MB totales, 12.360 MB disponibles. Disco SDD: 193 GB libres (78% uso). Sin procesos SIU activos.
- Concurrencia inicial: **5** subagentes, uno por deliverable independiente. Sin techo artificial.
- Worktrees manipulados con `git worktree move` + `git worktree repair` por el master, antes de abrir la oleada.

## Regla del scheduler (vigente)
1. capacidad = 5; cada ventana de 60 s sana (sin 429, timeouts repetidos, OOM, falta de disco, saturación persistente), si hay tareas READY independientes → capacidad += 1.
2. Ante 429: pausar lanzamientos, respetar `Retry-After`, reducir a `floor(capacidad*0.7)` (mín 1), backoff exponencial con jitter y cooldown de 60 s sanos antes de volver a subir. Sin rotación de cuentas ni proveedores.
3. RAM/disco/IO insuficiente: reducir capacidad y encolar; priorizar terminar y liberar. Un solo slot pesado (build/DB/Docker/bench) a la vez.
4. Un dueño por archivo/contrato/migración. Cancelar sólo sesiones propias con diff preservado; liberar lease con evidencia.

## Oleada 1 (abierta 2026-12-07)
| ID | Rol | Session ID | Ownership | Estado |
|---|---|---|---|---|
| B3-P01 | Implementer (rutas) | ses_daeeb893fffesz78gFWKmfg9Dp | docs/*.md, docs/*.json, scripts/*.sh | RUNNING |
| B3-D01 | Discoverer (estado) | ses_daeeb893dffe1PXVonCGqQoK5t | solo lectura | RUNNING |
| B3-D02 | Discoverer (fuentes/licencias) | ses_daeeb893bffeTKviHuhLLsPR1l | docs/engineering/INVENTORY.md | RUNNING |
| B3-D03 | Discoverer (wizard) | ses_daeeb8939ffesyivS2UQu3CwwZ | solo lectura | RUNNING |
| B3-D04 | Discoverer (gates/perf) | ses_daeeb8934ffep5VgvP7fTSBtJy | solo lectura | RUNNING |

Cierres parciales registrados (2026-12-07):
- B3-P01 PASS: 30 archivos entre 4 repos, `bash -n` exit 0 en 7 scripts, `git grep` de rutas viejas 0 hits; master revisó `git diff --stat` y conservó el fix de `dev.sh`.
- B3-D03 VERIFIED: 12 gaps y 7 tickets; master integró B3-W03 (sin `docker volume rm` en E2E, `bash -n` exit 0).
- B3-D04 VERIFIED: G0–G5 STALE para `1baad9f`; dirty 10→29 por ediciones concurrentes.
- B3-W02 RUNNING: guard de integridad V601/V602 con dueño único.
- B3-D05 RUNNING: descubrimiento UX/accesibilidad.

Sin 429, timeouts ni presión de proveedor: la capacidad se mantuvo en 5 y se rellenaron los slots liberados con trabajo READY. Sí hay presión de **disco en `/`** (2,5 GB libres, 100% de uso; `MIN_GB=12`), mientras `/run/media/linsaftw/SDD` tiene 172 GB libres: ningún gate pesado se lanza hasta tener autorización para liberar espacio o redirigir `TMPDIR`/artefactos al SDD con el dueño del host (EXT-14 en `BLOCKERS.md`). Cierre de oleada: 29 sesiones distintas, 83 entradas en el backlog, 38 tickets verificados, 1 revisión FAILED (R01) corregida y reaprobada por R02. Pico simultáneo real 5. 20 filas siguen marcadas `RUNNING` en el journal por duplicados de tareas ya verificadas; ningún agente queda activo. Sin 429, OOM ni timeouts de proveedor; la presión de disco en `/` se gestionó como bloqueo de host (EXT-14), no como fallo del pool. Las tareas encoladas no cuentan como agentes activos y todas las corridas pesadas quedan para un solo owner bajo `SIU_HEAVY_LOCK`.

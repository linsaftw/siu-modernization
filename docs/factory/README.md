# Fabrica de ingenieria IA (pilar D)

CLI en TypeScript sin dependencias nuevas, en `scripts/factory/`. Se ejecuta con Node (type stripping, sin compilar):

    scripts/dev.sh factory plan scripts/factory/fixtures/dag-sintetico.json            # dry-run por defecto
    scripts/dev.sh factory plan <dag.json> --write .artifacts/factory/<run>            # escribe plan.json
    scripts/dev.sh factory check-base                                                  # base limpia (git status)
    scripts/dev.sh factory event <ledger.jsonl> <event.json>                           # append-only, valida antes
    scripts/dev.sh factory report <ledger.jsonl> [--budget 1.00] [--fixture]          # metricas y estado
    scripts/dev.sh factory redgreen <spec.json>                                        # baseline rojo -> parche verde
    scripts/dev.sh factory pr-draft <input.json>                                       # PR draft local, sin push

## Modulos

| Archivo | Contenido |
|---|---|
| `types.mts` | Schema v1, estados de run, limites duros (tareas, reintentos, TTL, timeouts) |
| `schema.mts` | Validacion estricta de eventos: claves desconocidas rechazadas, sha/hash/cost con formato |
| `ledger.mts` | JSONL append-only; checks de event_id unico, seq contiguo por run, start/finish pareados, OPEN |
| `runstate.mts` | Transiciones de run: CREATED→PLANNED→RUNNING→INTEGRATING→VERIFYING→REVIEW_READY→APPROVED→CLOSED; FAILED/BLOCKED/CANCELLED terminales |
| `dag.mts` | DAG aciclico (Kahn), whitelist de paths, sin `..`/absolutos/symlinks, owners con prefijos, owners exclusivos sin orden |
| `leases.mts` | Leases con TTL, reintentos acotados (max 5), reap de vencidos, cancelacion |
| `metrics.mts` | Pico de agentes distintos con intervalos semiabiertos [start,end), wall vs suma de agent-seconds, costo unknown/partial/known en micro-unidades BigInt |
| `runner.mts` | `node --test` sin shell sobre archivos de raices permitidas; env allowlist (PATH, LANG, TZ); timeout; secretos redactados; red→green con hash de test igual |
| `review.mts` | Revision independiente (revisor no autor), aprobacion ligada a SHA + hash de artefacto |
| `prdraft.mts` | PR draft markdown con SHA, hashes, veredictos y origen sintetico/real |

Las tareas y los agentes tienen ids distintos (`task_id != agent_id`). Los costos se guardan como decimal string; sin float.

## Evento schema v1

Campos: `schema, run_id, task_id, attempt_id, agent_id, seq, ts (UTC, Z), event_id, type`; opcionales `sha, artifact_hash (sha256:<hex>), outcome, cost (decimal), state` (solo `run_state`). Tipos: `run_state, attempt_started, attempt_finished, artifact_recorded, lease_acquired, lease_released, cancel_requested, retry_scheduled`.

Un intento sin `attempt_finished` queda `OPEN`: no entra en pico, wall ni agent-seconds.

## Idempotencia y aborto (D04, `operations.mts`)

Decision de definicion (2026-12-05): D04 = abortos, reintentos e idempotencia, segun `docs/UNIVERSIDADES_2027_B2_PLAN.md` y la fila D04 de `docs/qa/MATRIZ-BCD-B2.md`. La lectura anterior (entradas no confiables, secretos, runner) pasa a seguridad transversal, cubierta por `d04-seguridad.test.mts` (fila D05 de la matriz). Ambas lecturas tienen tests.

Decision de diseno (la opcion mas simple, sin tabla nueva ni servicio): cada operacion escribe su lote de eventos en el mismo JSONL, con dos campos opcionales en cada evento: `op_key` (clave de idempotencia, mismo formato que ids) y `op_hash` (`sha256:` del payload canonico, claves ordenadas). Ambos van juntos o ninguno.

- `commitOperation(file, {key, payload, events})`:
  - misma clave + mismo payload: devuelve `replayed: true` con los eventos ya escritos; no escribe nada.
  - misma clave + payload distinto: rechazo; no escribe nada.
  - clave nueva: valida cada evento, comprueba el ledger completo (seq, event_id, transiciones) y escribe el lote en una sola llamada `appendFileSync`.
- Aborto a mitad de run: una operacion no comprometida no deja eventos. Si el corte dejo bytes sin salto de linea, `recoverTornTail(file)` los trunca (solo esa cola; las lineas confirmadas no se tocan). Un intento sin cierre queda OPEN, como antes.
- Reanudar = reintentar la misma operacion con la misma clave y el mismo payload.
- Limite conocido: la atomicidad del lote depende del `write` del proceso; un corte de energia que persista un prefijo de lineas dentro de una sola escritura no se detecta. Para cubrirlo habria que agregar un marcador de cierre por lote; no se hizo por simplicidad.

Pruebas: `backend-node/tests/factory/d04-abortos.test.ts` (idempotencia por clave, aborto con cola truncada y reanudacion).

## Cobertura D01–D06 (tests en `scripts/factory/tests/`)

Ejecucion: `node --test --test-reporter=tap scripts/factory/tests/*.test.mts` (78 casos, todos pasan, exit 0 el 2026-12-05).

- D01 DAG, paths, symlinks, owners, base sucia: `d01-dag.test.mts`
- D02 baseline rojo → parche verde, test debilitado, timeout, raices: `d02-runner.test.mts` (fixtures sinteticos en tmp, etiquetados `synthetic`)
- D03 metricas (pico, wall, costo, OPEN), ledger (duplicado, seq faltante, append-only), run_state, leases: `d03-metricas.test.mts`
- D03 allowlist de acciones (solo aprobadas, nombres mal formados rechazados): `d03-allowlist.test.mts` (`allowlist.mts`); conectada a la CLI y a `redGreen`, con integracion real (exit 3 sin efectos) y presupuesto que bloquea `attempt_started` nuevos al excederse (`d03-d05-conexion.test.mts`)
- D04 abortos, reintentos e idempotencia (definicion del plan y de la matriz): `backend-node/tests/factory/d04-abortos.test.ts` (7 casos: leases, clave de idempotencia, op_key/op_hash, aborto con cola truncada y reanudacion) y `scripts/factory/operations.mts`.
- Seguridad transversal (entradas no confiables, redaccion de secretos, runner fuera de raiz): `scripts/factory/tests/d04-seguridad.test.mts`. Corresponde a la fila D05 de la matriz (secretos) y no a D04.
- D05 revision independiente, PR draft sin push: `d05-revision-pr.test.mts`
- D06 panel: origen fixture vs evidencia, informes invalidos: `d06-panel-evidencia.test.mts`
- D01 leases (conflicto, TTL, reintentos, cancelacion) y base sucia exacta: `d01-leases-base.test.mts`
- D05 SBOM y licencias (GPL/AGPL/SSPL, sin licencia, ausente en LICENCIAS.md): `d05-licencias.test.mts` (`licenses.mts`, lee `docs/release/`); LICENCIAS.md se genera desde los SBOM (`scripts/release/licencias.mts`) y `checkLicenciasSync` falla si no coincide (`d03-d05-conexion.test.mts`)
- D06 revision de diff antes de cierre (hash del diff, aserciones eliminadas): `d06-revision-diff.test.mts` (`diffreview.mts`)

## Panel

`frontend/src/features/factory/FactoryPanel.tsx` carga un informe JSON de `factory report`. La logica pura esta en `factoryModel.ts`. El origen se muestra siempre (`FIXTURE SINTETICO` o `EVIDENCIA REAL`). El fixture de ejemplo es `frontend/src/features/factory/informe-sintetico.json`, generado por la CLI desde `scripts/factory/fixtures/ledger-sintetico.jsonl`.

## Limites conocidos

- No hay ruta registrada en `App.tsx` (shell es del coordinador): el panel existe como componente, sin entrada de menu.
- No se compilo ni se paso `tsc` ni `vite build` (prohibido para este unit). El componente TSX no esta verificado en navegador.
- `redgreen` no ejecuta el checkout real del ticket: el caller entrega dos directorios (baseline y parcheado). No hay worktree automatico todavia.
- Sin lease PID ni recuperacion de zombies; solo TTL explicito.
- Sin integracion con backend ni con `/api/demo/v1/factory/...` (fuera de alcance: primero CLI y JSONL).
- Sin migracion: rango 1400-1499 reservado y sin uso.
- `scripts/dev.sh` (owner slot 48) recibio solo dos lineas: case `factory)` y texto de ayuda.

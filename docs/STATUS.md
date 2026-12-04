# Estado (DX y gates)

Actualizado: 2026-12-03. Rama `master`. SHA base de esta pasada: `e427d3d`, con el arbol sucio por otro workflow (backend y frontend en edicion; no tocados aqui).

## DX (este documento y el trabajo de `scripts/`, `.claude/`, `Makefile`)

| Pieza | Estado | Evidencia |
|---|---|---|
| `scripts/dev.sh` (status --json, changed, run-id, reportes, veredicto) | Implementado | `make status-json` OK; tests DX PASS |
| Makefile delegando en dev.sh | Implementado | `make doctor`, `make status`, `make quick`, `make help` ejecutados |
| Hooks `guard.sh` y `session-start.sh` | Implementado | `test-guard` y `test-hooks` PASS |
| `.claude/settings.json` (sin bypass) | Implementado | `test-hooks`: JSON valido, hooks ejecutables, deny con git push |
| `CLAUDE.md`, `.claude/rules`, `agents`, `skills` | Implementado | Rutas de reglas verificadas contra el arbol |
| Tests DX en bash | Implementado | `make quick`: 5 suites PASS |
| ADR 0006 (bash + jq, sin bats) | Aceptada | `docs/adr/0006-dx-bash-jq.md` |

Tiempos medidos en esta pasada (una corrida, segundos): `make doctor` 0.2, `make status` 0.1, `make status-json` 0.1, `make quick` (5 suites) 9.3. Suite mas lenta: `test-concurrency` ~5.7 (espera deliberada de 2 s por run).

## Gates de producto

| Gate | Veredicto en esta pasada | Motivo |
|---|---|---|
| backend (`make verify-backend`) | NOT_RUN | Pesado; el checkout lo edita otro workflow. Sin corrida nueva no hay veredicto. |
| frontend (`make verify-frontend`) | NOT_RUN | No corrido en esta pasada. El reporte vitest JSON (`--outputFile.json`) no esta verificado contra vitest 5. |
| e2e (`make verify-e2e`) | NOT_RUN | Requiere docker y stack propio del run. No corrido. |
| compat (`make compat`) | FAIL esperado | No hay tests `*Compat*`/`*Toba*`: `failIfNoSpecifiedTests=true`. |
| toba (`make baseline`) | FAIL esperado | `baseline.sh` escribe `SUMMARY.txt`, no JUnit. Sin reporte = FAIL. |

## Estado del producto (de `docs/COMPATIBILITY.md`)

- Compatibilidad drop-in con Toba/Guarani: NO IMPLEMENTADA. El fork de Toba y el harness diferencial no existen en el repo.
- Paquete `adaptadores` (REST v1/v2 de compat): no existe en `backend/src/main/java/ar/linsaftw/demo/`.

## Blockers

- Ninguno de DX. Los gates de producto requieren una corrida pesada que no se hizo aqui (NOT_RUN).
- `make doctor` reporto `heavy.lock` ocupado en el momento de la corrida: otro proceso lo tenia.

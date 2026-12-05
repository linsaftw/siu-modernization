# Auditoria semantica filas D01, D02, D03, D05, D06 (matriz B2)

Fecha: 2026-12-05. Alcance: si el test prueba el criterio de la fila o solo coincide por ID. No se edito `MATRIZ-BCD-B2.md`.

Verificacion (2026-12-05):
- `node --test scripts/factory/tests/*.test.mts` → exit 0, 78/78 (antes 43; 71 tras la ronda previa).
- `node scripts/release/licencias.mts --check` → exit 0 (LICENCIAS.md coincide con SBOM).
- `cd backend-node && npx tsc --noEmit` → exit 0.
- `SIU_TEST_DB_ADMIN_URL=... npx vitest run tests/factory` → 6 archivos, 39/39 pasan (exit no capturado con precision; salida sin fallos).

| Fila | Criterio | Test que lo prueba | Veredicto |
|---|---|---|---|
| D01 | DAG, leases/locks, ownership, rutas seguras | `backend-node/tests/factory/d01-dag.test.ts` (DAG, ciclos, whitelist, symlink, owners). Nuevo `scripts/factory/tests/d01-leases-base.test.mts` (8): conflicto de lease, vencido y recuperado, reintentos agotados, renovar/liberar con agente ajeno, cancelacion, base sucia con salida exacta. | CUBRE. Leases y base sucia ya no son debiles. |
| D02 | Baseline rojo → parche verde; falla antes del fix | `backend-node/tests/factory/d02-runner.test.ts`: red fail>0 y green exit 0; baseline verde no es PASS; test debilitado → INVALID; timeout; raices. | CUBRE. Real. |
| D03 | Ejecutar solo acciones aprobadas dentro de presupuesto (MATRIZ-BCD-B2.md) | Allowlist: `allowlist.mts` conectada a la CLI (`cli.mts`, exit 3 sin efectos) y a `runner.mts` (`redGreen`). Integracion real en `tests/d03-d05-conexion.test.mts` (accion no aprobada, nombre inyectado, `event --budget` bloquea el `attempt_started` tras exceder). Presupuesto: `appendEvent(..., budget)` rechaza intentos nuevos cuando `costOf().exceeded`. | CUBRE. Allowlist conectada y presupuesto bloqueante, probados en ejecucion real. |
| D05 | Secretos, SBOM y licencias; inventario verificable | Secretos: `d05-secretos.test.mts` (3) y `d04-seguridad.test.mts`. SBOM/licencias: `scripts/factory/licenses.mts` + `tests/d05-licencias.test.mts` (7) y `d03-d05-conexion.test.mts` (2). `scripts/release/licencias.mts` genera `LICENCIAS.md` desde `sbom-*.json` (sbom.sh lo invoca); `checkLicenciasSync` falla si el archivo no coincide byte a byte. | CUBRE. Generado y verificado contra SBOM reales. |
| D06 | Revisar diff y requerir aprobacion antes de cierre | `scripts/factory/tests/d06-aprobacion.test.mts` (4) y nuevo `d06-revision-diff.test.mts` (8) + `scripts/factory/diffreview.mts`: cierre exige APPROVED, revision del hash del diff exacto, autor no aprueba, diff vacio no cierra, diff que elimina aserciones no cierra. Backend `d06-panel-evidencia.test.mts` solo etiqueta de origen. | CUBRE. Revision de diff y cierre probados. |

## Cambios

- `scripts/factory/runner.mts`: `SECRET_RE` ya no deja en claro el token de `Authorization: Bearer <t>` ni claves `AKIA...` (corregido antes; test `d05-secretos.test.mts`).
- `scripts/factory/review.mts`: `approvalValid` rechaza aprobaciones de un revisor autor (test `d06-aprobacion.test.mts`).
- Nuevo `scripts/factory/allowlist.mts` (D03), conectado en `cli.mts` (gate antes del dispatch, exit 3) y `runner.mts` (`redGreen`).
- `scripts/factory/ledger.mts` + `cli.mts`: `appendEvent(..., budget)` y `event --budget <decimal>` bloquean `attempt_started` cuando el costo conocido supera el limite (D03).
- `scripts/factory/licenses.mts`: `loadSboms`, `renderLicencias`, `checkLicenciasSync`; comando `factory licencias`.
- Nuevo `scripts/release/licencias.mts` (genera `docs/release/LICENCIAS.md`; `--check` verifica). `scripts/release/sbom.sh` ya no escribe el inventario con jq.
- `docs/release/LICENCIAS.md` regenerado desde los SBOM (12 filas, mismas cifras que el inventario manual).
- Nuevo test `scripts/factory/tests/d03-d05-conexion.test.mts` (7 casos).
- Nuevo `scripts/factory/licenses.mts` (D05).
- Nuevo `scripts/factory/diffreview.mts` (D06).
- Nuevos tests: `d03-allowlist`, `d01-leases-base`, `d05-licencias`, `d06-revision-diff`.
- `docs/factory/README.md`: conteo actualizado a 71 casos y cobertura por fila.

## Pendiente

- D03 y D05 cerrados en esta ronda (ver Cambios). Nota: el criterio literal de D03 esta en `docs/qa/MATRIZ-BCD-B2.md` (no en PLAN-BCD.md, que no tiene fila D03).
- Filas E2E PASS (240/240 en aabc7ef) no reverificadas aqui; no acreditan el criterio funcional.

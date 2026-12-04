# Dossier siu-modernization

Estado de referencia: SHA `6cd00c0` (ancestro de la rama de trabajo `e86fa38`). Datos sintéticos únicamente.

## Alcance efectivo

- Demo funcional de preinscripción (G01), inscripción a materias (G02), recuperación de acceso (G04), tablero y notas docente, con API propia en `/api/demo/v1/...`.
- Compatibilidad Guaraní: 83 de 83 operaciones con datos sintéticos y forma conforme al spec público. No es compatibilidad real: no hay baseline Guaraní.
- Verify reportado en 6cd00c0: `make verify` PASS, backend 300, frontend 205, e2e 150.

## Gaps honestos

- Toba: cobertura de símbolos ~0,056 % (dato del brief, no re-medido). Matriz `docs/compatibility/matrix.yml`: no hay baseline Toba ejecutada; filas en PARTIAL o NOT_RUN.
- Guaraní: sin baseline real. Los tests sintéticos no prueban paridad.
- Mocks no cuentan como evidencia de integración.
- `scripts/dev.sh compat` FAIL esperado mientras no existan tests `*Compat*`/`*Toba*` (documentado en `docs/DELIVERY.md`).
- `scripts/dev.sh verify` reutilizaba el RUN_ID entre gates (bug de DX registrado en DELIVERY).

## Cómo verificar

- `make verify`: backend, frontend y e2e con run-id propio por gate.
- `make demo`: levanta la demo. `make demo-urls` lista URLs. `make demo-down` baja sin volúmenes.
- Nota del volumen demo viejo: si existe un volumen de la demo de corridas anteriores, `make reset-demo` lo reemplaza; no se borra nada fuera del proyecto. Verificar con `make status` que el SHA del gate coincida.
- Guarda de disco: `MIN_GB=12` (default en `scripts/dev.sh`). No bajar el umbral.

## Evidencia de runs (`.artifacts/runs`, checkout principal)

- `20261204T154604Z-2468378-backend`
- `20261204T154604Z-2468378-frontend`
- `20261204T154604Z-2468378-e2e` (junit en `e2e-junit.xml`)
- `20261204T155033Z-2510064-compat` (compat PASS 20 tests, según DELIVERY)

Capturas de pantalla de estos runs: `.artifacts/screens/e2e/`.

## Capturas revisadas (`docs/capturas/`)

Copias de las capturas del run e2e, no re-capturadas en esta pasada.

- G01 escritorio 1440 (`G01-escritorio-1440.png`): paso 1 de 5, formulario legible, sin defectos visibles.
- G01 móvil 360 (`G01-movil-360.png`): pasos se apilan en 4 filas; el select "Carrera" trunca el texto ("Licenciatura Demo en Datos Educ"). Defecto menor.
- G02 escritorio 1440 (`G02-escritorio-1440.png`): tabla de comisiones con cupo, requisitos y acción, correcta.
- G02 móvil 360 (`G02-movil-360.png`): la etiqueta "Comisiones disponibles para la carrera elegida" queda comprimida en una columna angosta (6 líneas). Defecto de layout a corregir.
- G04 escritorio 1440 y móvil 360 (`G04-*.png`): formulario de recuperación correcto, sin error visible.
- G06 (notas docente): no hay captura con ese ID en `.artifacts/screens/e2e/`. NOT_RUN.
- W02 (tablero): no hay captura con ese ID; el tablero aparece como `admin-tablero`, sin mapeo confirmado a W02. NOT_RUN.

## SBOM y licencias

- Artefactos existentes en `docs/sbom/`: CycloneDX backend y frontend, trivy (config y SBOM), npm audit del frontend, gitleaks (worktree e historia), árbol Java.
- NOT_RUN: no se regeneraron en esta pasada. Las fechas de los artefactos no corresponden a 6cd00c0 sin verificar.
- Licencias: ver `docs/inventory/licencias-repos.md` y `docs/LICENSES.md`.

## Matriz

- `docs/compatibility/matrix.yml` es la fuente de estados (PASS solo con corrida baseline y candidata comparadas). No se reescribió en esta pasada.

## Benchmarks

- Ver `docs/BENCHMARKS.md`. No se ejecutaron benchmarks nuevos; las cifras de ese archivo son de su propia corrida fechada.

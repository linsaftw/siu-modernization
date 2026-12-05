# b-c-d-matriz
STATUS: DONE

Plan 4 B/C/D. Solo lectura + informe docs/qa/MATRIZ-BCD-B2.md: matriz requisito -> flujo -> test (ruta+nombre exacto) -> resultado conocido (cita .artifacts o docs/EVIDENCE.md) -> owner, para B01-B06, C01-C06, D01-D06/AI01, G01-G07, A01, W01-W03, E01 contra docs/SPEC.md y docs/qa/PLAN-BCD.md. Distingue tests unicos de multiplicacion por viewport. Marca cada fila CUBIERTO / PARCIAL / SIN_TEST y lista los huecos controlables como unidades 'next' (no los implementes).

Archivos cambiados: `docs/qa/MATRIZ-BCD-B2.md` y esta unidad.
Evidencia: `rg`/lectura de `docs/SPEC.md`, `docs/qa/PLAN-BCD.md`, `docs/EVIDENCE.md`; matriz documentada sin afirmar ejecución nueva.
Verificación: `rg -n 'STATUS: DONE|^\\| (B0[1-6]|C0[1-6]|D0[1-6]|AI01|G0[1-7]|A01|W0[1-3]|E01) \\|' docs/swarm/units/b2-b-c-d-matriz.md docs/qa/MATRIZ-BCD-B2.md` — salida: 33 coincidencias, exit 0.
Pendientes `next`: B02, B05, C01/C03/C04/C06, D02/D03/D04/D06 y cierre E2E real indicados en el informe.
Checks no ejecutados: `bash -n` y `node --check` no aplican a los cambios documentales.

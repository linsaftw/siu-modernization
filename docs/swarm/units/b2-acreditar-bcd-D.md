# acreditar-bcd-D
STATUS: DONE

Cluster D de /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/docs/qa/MATRIZ-BCD-B2.md (filas D01-D06). Para cada fila: localiza con rg el test REAL (titulo exacto con el id D0N) en /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/e2e/planning-bcd.spec.ts y en backend-node/tests y frontend/src; busca el resultado en la evidencia del lote final (/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/.artifacts/b2-aabc7ef/ JSON/JUnit y docs/EVIDENCE.md: 'E2E 240/240'). Actualiza solo las filas de tu cluster: columna de test con ruta:linea y titulo exacto verificado con rg, columna de resultado 'PASS (E2E 240/240, SHA aabc7ef)' SOLO si el test aparece en el JSON/JUnit con status passed (cita el nombre); si no aparece, deja 'No acreditado' y agrega una linea '- next: <que falta>' en la seccion de huecos. No inventes. Edita unicamente tu cluster de filas en ese archivo (otros workers editan los demas clusters: re-lee el archivo justo antes de editar y haz cambios minimos con sed/Edit por fila).
REGLAS: trabaja directo, sin git/docker/python/sleep; al terminar STATUS: DONE + 5 lineas.

Resumen:
- Archivos cambiados: `docs/qa/MATRIZ-BCD-B2.md` (filas D01-D06) y esta unidad.
- Evidencia: `rg -n "D0[1-6]:|describe\\('D0[1-6]|describe\\(\\"D0[1-6]" e2e/planning-bcd.spec.ts backend-node/tests/factory` encontró tests backend D01, D02, D05 y D06.
- Evidencia: `.artifacts/b2-aabc7ef/e2e.json` reporta `expected: 240`, `unexpected: 0`, `skipped: 0`; D01-D06 tienen 18/18 resultados de viewport `passed` y sus nombres exactos quedaron citados en cada fila.
- `docs/EVIDENCE.md` consultado; la entrada visible corresponde a otro corte (E2E 231/231), no se usó como soporte para el SHA pedido.
- next: completar evidencia funcional específica D01-D06; E2E/axe no demuestra por sí solo esos requisitos y faltan tests backend D03/D04.

# acreditar-bcd-C
STATUS: DONE

- Archivos cambiados: `docs/qa/MATRIZ-BCD-B2.md`; esta unidad.
- Evidencia: `rg -n 'C0[1-6]' e2e/planning-bcd.spec.ts backend-node/tests frontend/src` encontró títulos/rutas; búsqueda en EVIDENCE y artefacto no encontró resultados específicos acreditables.
- Evidencia: `.artifacts/b2-aabc7ef/resumen.json` no lista títulos/status C01–C06; ningún resultado se marcó PASS.
- Pendientes `next`: recuperar JSON/JUnit con `passed` por test C01–C06; acreditar prueba específica de memoria privada opt-in.
- Verificación: búsquedas de títulos y evidencia mediante `rg`; no se ejecutaron suites pesadas.

Cluster C de /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/docs/qa/MATRIZ-BCD-B2.md (filas C01-C06). Para cada fila: localiza con rg el test REAL (titulo exacto con el id C0N) en /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/e2e/planning-bcd.spec.ts y en backend-node/tests y frontend/src; busca el resultado en la evidencia del lote final (/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization/.artifacts/b2-aabc7ef/ JSON/JUnit y docs/EVIDENCE.md: 'E2E 240/240'). Actualiza solo las filas de tu cluster: columna de test con ruta:linea y titulo exacto verificado con rg, columna de resultado 'PASS (E2E 240/240, SHA aabc7ef)' SOLO si el test aparece en el JSON/JUnit con status passed (cita el nombre); si no aparece, deja 'No acreditado' y agrega una linea '- next: <que falta>' en la seccion de huecos. No inventes. Edita unicamente tu cluster de filas en ese archivo (otros workers editan los demas clusters: re-lee el archivo justo antes de editar y haz cambios minimos con sed/Edit por fila).
REGLAS: trabaja directo, sin git/docker/python/sleep; al terminar STATUS: DONE + 5 lineas.

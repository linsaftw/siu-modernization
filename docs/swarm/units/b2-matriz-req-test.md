# matriz-req-test
STATUS: DONE

Plan seccion 5: crear docs/qa/MATRIZ-REQUISITOS-TESTS.md requisito(G01-G07,A01,W01-W03,E01,AI01)->archivo de test real (rg en backend-node/tests, frontend, e2e). Cada fila con ruta verificada que exista; marca SIN_TEST si no hay. No inventes rutas.

REGLAS: trabaja directo tu mismo sin delegar; repo /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization; sin git/docker/python/sleep; datos sinteticos; no inventes compatibilidad (VERIFIED/PARTIAL/BLOCKED_EXTERNAL); al terminar cambia STATUS a DONE y agrega 5 lineas (archivos, comando+salida real, next).

Resumen:
Archivos cambiados: `docs/qa/MATRIZ-REQUISITOS-TESTS.md`, esta unidad.
Evidencia: `rg --files backend-node/tests frontend/src e2e` → rutas existentes listadas y contrastadas con la matriz.
Verificación: `rg -n 'G01|G02|G03|G04|G05|G06|G07|A01|W01|W02|W03|E01|AI01' docs/qa/MATRIZ-REQUISITOS-TESTS.md` → 13 requisitos encontrados.
Pendientes: ejecutar las suites y registrar SHA/log/resultados; revisar cobertura integral de cada flujo.
next: coordinador ejecuta gates e integra evidencia; compatibilidad no afirmada.

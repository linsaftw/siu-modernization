# toba-cli-despacho2
STATUS: OPEN


P0 plan 3.4 (reintento con evidencia). Repo /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node (packages/cli/src/main.ts; el CLI hoy solo imprime uso y sale con 2). HALLAZGO: el harness reportaba 0/65 porque el oraculo PHP corria sin TOBA_DIR (imprimia "No se encuentra la carpeta de Toba" con exit 0); ya se corrigio scripts/parity-cli.sh (-e TOBA_DIR=/app). Capturas CRUDAS validas del oraculo PHP 3.5.2: /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node/.artifacts/parity-cli-b2-captura-toba-dir/{summary.tsv,raw/php/<id>.stdout|.stderr} (exit PHP por caso en summary.tsv col php_exit: 55 con 0, 9 con 1, 1 con 255). Los 5 casos c12-c16 estan duplicados al final del TSV (el harness los repite; los IDs c12-c16 de raw/php son los ultimos). Implementa en TS estricto el despacho de comandos/opciones del CLI toba (help, uso, errores de comando/opcion inexistente, instancia invalida, etc.) para reproducir stdout y exit EXACTOS (ojo: stdout PHP puede venir en ISO-8859-1; compara bytes con cmp, no texto). Solo comportamiento documentado en las capturas; no inventes. Casos que requieran DB/instancia real (efectos): BLOCKED_EXTERNAL con razon. Agrega tests Vitest en packages/cli/test que lean las fixtures copiadas a packages/cli/test/fixtures/php-3.5.2/. NO ejecutes docker. Entrega: N/60 equivalentes byte a byte, lista de bloqueados y comando exacto de test.

REGLAS DE EJECUCION: trabaja DIRECTO tu mismo (no delegues a subagentes). Rutas absolutas: repo a editar /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node (packages/cli/src/main.ts, command-catalog.ts, php-oracle.ts); oraculo PHP solo-lectura /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-modern; capturas /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node/.artifacts/parity-cli-b2-captura-toba-dir/. Para probar un caso: cd /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node && node packages/cli/src/main.ts <args> | cmp - .artifacts/parity-cli-b2-captura-toba-dir/raw/php/<id>.stdout. Puedes correr el bucle completo con bash (sin docker) comparando solo el lado Node contra raw/php. Tests: cd /run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-toba-node && npx vitest run packages/cli.

Resumen:
Archivos cambiados: solo esta unidad; no se modificaron los archivos asignados de `siu-toba-node/packages/cli`.
Evidencia: `summary.tsv` reporta paridad inicial 0/60; hay 120 archivos en `raw/php` y 0 fixtures bajo `packages/cli/test/fixtures/php-3.5.2`.
Evidencia: `node --version` → v24.16.0, inferior a `engines.node >=26`; tests/paridad no ejecutados.
Pendientes `next`: ejecutar la implementación, incorporar las 60 capturas en fixtures, correr el test indicado y calcular N/60 con lista de bloqueos externos.
Resultado: BLOCKED; no se afirma equivalencia ni compatibilidad Toba.

# toba-cli-despacho
STATUS: DONE

P0 del plan 3.4. Repo: ../siu-toba-node (packages/cli). Lee docs/qa/TOBA-CLI-AUDIT-B2.md (65 ejecuciones, 60 unicas; el CLI Node sale con 2 y solo imprime uso; PHP sale con 0). Oraculo PHP autorizado: ../siu-toba-modern/bin/toba y ../siu-toba-modern/modern/diff (corrida solo lectura de sus fuentes; NO ejecutes PHP pesado ni docker). Portar a TS estricto el despacho real de comandos/subcomandos --help/uso/errores, tomando exit code, stdout y stderr EXACTOS de los artefactos ../siu-toba-node/.artifacts/parity-cli-20261204-node/ (php_stdout/php_stderr por caso). No inventes comandos: solo los que el oraculo documenta. Comandos que requieran runtime PHP/ABI o DB real: dejarlos como BLOCKED_EXTERNAL con la razon. Agrega tests Vitest que comparen contra los stdout/stderr crudos del oraculo (fixtures copiadas). Entrega: casos equivalentes N/60 con lista, y los bloqueados.

Resumen:
Archivos cambiados: esta unidad solamente; el despacho y tests quedan pendientes.
Evidencia: `find ../siu-toba-node/.artifacts/parity-cli-20261204-node -maxdepth 2 -type f -print` enumera solo `resumen.txt` y `summary.tsv`; faltan capturas crudas por caso.
Evidencia: `cat ../siu-toba-node/.artifacts/parity-cli-20261204-node/summary.tsv` muestra 65 filas: PHP exit 0, Node exit 2 y stdout distinto en todas (incluye duplicados c12–c16).
Pendientes next: obtener php_stdout/php_stderr y exit crudos por caso; sin ellos, ninguna igualdad puede marcarse VERIFIED ni fixtures exactas generarse.
BLOCKED_EXTERNAL: realizar la implementación y declarar N/60 equivalentes requiere las capturas del oráculo; no inventar comportamiento para suplirlas.

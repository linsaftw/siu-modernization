# toba-cli-audit
STATUS: DONE

Plan 3.4 (solo lectura + informe). Localiza ../siu-toba-node y ../siu-toba-modern; revisa el harness que reporto 0/65 CLI: que compara (exit/stdout/stderr/efectos), denominador, normalizaciones. Escribe docs/qa/TOBA-CLI-AUDIT-B2.md con: procedencia (remotes/SHAs/licencias), por que 0/65, lista de las 65 operaciones con estado (equivalente / falta / invalida el caso), y plan priorizado. No cuentes scaffold como equivalencia. Si el arreglo es chico y esta dentro de siu-toba-modern/modern, hazlo y mide.

Archivos cambiados: `docs/qa/TOBA-CLI-AUDIT-B2.md` y esta unidad.
Evidencia: `rg`/lectura de `summary.tsv`: 65 filas, exit igual 0/65 y stdout igual 0/65; PHP=0 y Node=2 en los 65 casos.
Evidencia: inspeccion de README de harness y PARITY: CLI captura exit/stdout/stderr (cap 1 MiB, timeout 20 s); no compara efectos CLI/BD por caso.
Pendientes `next`: verificar remotes, SHAs y licencias en origen con acceso Git autorizado; corregir runner Node que solo ofrece su propio uso; validar casos y denominador sin duplicados.

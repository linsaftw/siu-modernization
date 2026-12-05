# Runbook operativo

Este runbook describe únicamente comandos presentes en el checkout. La demo usa datos sintéticos; no apuntar a producción ni cargar datos personales reales.

## Estado e instalación

- `make doctor`: diagnóstico de CPU, RAM, disco, Docker y lock global.
- `make install-demo`: prepara la demo; requiere la configuración local indicada por `make env`.
- `make start`: inicia la demo por `scripts/dev.sh demo`.
- `make stop`: detiene la demo; no elimina volúmenes.
- `make test`: ejecuta el flujo de pruebas definido en `scripts/dev.sh`.
- `make verify-batch`: verifica TypeScript, Vitest y diferencial bajo un lock global; `E2E=1` agrega E2E. Requiere espacio libre y entorno compatible. Sin credenciales diferenciales, no declarar ese paso verificado.

## Operación con datos sintéticos

- `make backup-demo`: ejecuta `scripts/db/backup.sh`.
- `make restore-demo`: ejecuta `scripts/db/restore.sh`; revisar sus requisitos y confirmaciones antes de invocarlo. Restaurar solo snapshots sintéticos autorizados.
- `make clean`: limpieza administrada por `scripts/dev.sh`; revisar `make help` y conservar evidencia protegida.
- `make evidence`: genera evidencia con `scripts/evidence.sh`.
- `make bench`: ejecuta benchmark; requiere el lock pesado. No inferir mejoras sin resultados medidos.

## Seguridad de recursos

Hay un único owner para tareas Docker pesadas y un lock global. No ejecutar `up`/`down` como parte de cada prueba; no usar prune ni borrar volúmenes globalmente. `scripts/lib/seguro.sh` contiene `matar_pid_propio` y `soltar_db_propia` para limpieza de recursos propios; no usar para terminar procesos o bases ajenos.

Si una capacidad no está implementada o sus precondiciones no están satisfechas, marcarla PENDIENTE y aportar evidencia; no inventar resultados ni compatibilidad.

## Guarda de disco y limpieza

- `make doctor` falla (exit 2) si hay menos de 12 GB libres en el volumen del repo (`MIN_GB=12` en `scripts/dev.sh`). Con la guarda en MISS no se lanzan `verify-batch`, `bench` ni Docker pesado.
- Candidatos de limpieza propia, a revisar antes de borrar: `.artifacts/` (evidencia; conservar lo citado en `docs/EVIDENCE.md`) y `node_modules/` (regenerables con `make bootstrap`). Nada fuera del repo se borra sin listarlo primero.
- Los SBOM de `docs/release/` se regeneran con `npx @cyclonedx/cyclonedx-npm` desde `backend-node/` y `frontend/`; las licencias se resumen en `docs/release/LICENCIAS.md`.

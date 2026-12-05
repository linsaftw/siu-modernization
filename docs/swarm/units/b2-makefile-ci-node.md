# makefile-ci-node
STATUS: DONE

Plan 3.2 y 5. Archivos: Makefile, .github/workflows/ci.yml, scripts/dev.sh (solo lo necesario). Quita JAVA_HOME/SDKMan hardcodeado y Maven/JDK del flujo normal; CI sin setup-java en jobs normales (job separado 'oraculo' manual/opcional). Asegura targets doctor, install-demo, start/demo, prod, status, stop, test, verify-batch, verify, bench, backup-demo, restore-demo, upgrade-preflight, clean (dry-run por defecto), clean-temp, evidence con la tabla de la seccion 5; los que dependan de otras unidades (backup/restore/evidence scripts) llaman a scripts/ con nombres: scripts/db/backup.sh, scripts/db/restore.sh, scripts/evidence.sh, scripts/doctor.sh (crea doctor.sh y evidence.sh tu mismo). Valida con make -n y bash -n.

STATUS: DONE
Cambios: Makefile, .github/workflows/ci.yml, scripts/dev.sh, scripts/doctor.sh, scripts/evidence.sh.
Evidencia: `bash -n scripts/dev.sh scripts/doctor.sh scripts/evidence.sh && node --check scripts/db/upgrade-qa-v601.mjs && make -n ...` → exit 0.
Pendiente: backup/restore llaman scripts/db/backup.sh y scripts/db/restore.sh, aún externos a esta unidad.
Pendiente: pruebas pesadas/build, ejecución funcional de CI y despliegue prod no realizados.

Archivos cambiados: Makefile, docs/swarm/units/b2-makefile-ci-node.md.
Evidencia: `bash -n scripts/dev.sh scripts/doctor.sh scripts/evidence.sh` → exit 0.
Evidencia: `node --check scripts/db/upgrade-qa-v601.mjs` → exit 0; `make -n doctor install-demo start prod status stop test verify-batch verify bench backup-demo restore-demo upgrade-preflight clean clean-temp evidence` → targets expandidos.
Pendientes `next`: backup/restore dependen de scripts/db/backup.sh y scripts/db/restore.sh externos a esta unidad.
Pendientes `next`: builds/tests pesados, ejecución funcional de CI y despliegue prod no realizados.

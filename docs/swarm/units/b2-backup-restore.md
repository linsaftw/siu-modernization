# backup-restore
STATUS: DONE

Plan 3.3. Archivos: scripts/db/backup.sh, scripts/db/restore.sh, scripts/db/upgrade-preflight.sh (extender), docs/runbook/BACKUP-RESTORE.md. Backup con pg_dump -Fc via docker exec siu-test-pg (o PG* env) con sha256; restore SOLO a una base nueva aislada (nombre validado con scripts/lib/seguro.sh) y smoke de conteos; nunca sobrescribe por defecto. Preflight reporta version de migraciones, tablas, extensiones, encoding, collation, timezone y emite NO-MIGRAR si el esquema es desconocido. Usa scripts/lib/seguro.sh. bash -n y shellcheck si existe.

Archivos cambiados: scripts/db/backup.sh, scripts/db/restore.sh, scripts/db/upgrade-preflight.sh, docs/runbook/BACKUP-RESTORE.md, docs/swarm/units/b2-backup-restore.md
Evidencia: `bash -n scripts/db/backup.sh scripts/db/restore.sh scripts/db/upgrade-preflight.sh` — OK; smoke externo no ejecutado.
Estado de alcance: VERIFIED para guardas y sintaxis; PARTIAL para restore; BLOCKED_EXTERNAL para restauración real y compatibilidad con bases externas.
Pendiente: ejecutar restore smoke únicamente en PostgreSQL sintético autorizado y registrar conteos observados.
Siguiente: revisar evidencia y, tras validar contratos externos, clasificar su compatibilidad sin extrapolar.

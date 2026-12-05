# migrador-canonico
STATUS: DONE

Plan 3.3. Archivos: backend-node/src/platform/db/migrador/**, backend-node/db/migrations/ (copia byte a byte de backend/src/main/resources/db/migration V*.sql a backend-node/db/canonico/ con manifest SHA-256), scripts/db/migrar.mjs, tests en backend-node/tests/migrador/. Runner Node pequeno: orden, tabla de historia compatible con flyway_schema_history (checksums CRC32 de Flyway: investiga y valida con las migraciones reales; no inventes), advisory lock, error ante huecos o checksum distinto, sin reparacion destructiva, downgrade bloqueado. Escribe tests Vitest (sin ejecutarlos pesados; deja el comando exacto en el resumen).

Resumen:
Archivos cambiados: migrador TS, loader/manifest, 24 SQL en `backend-node/db/canonico`, script, tests y esta unidad; Java y migraciones origen sin cambios.
Evidencia: `node --check scripts/db/migrar.mjs && node --check backend-node/src/platform/db/migrador/manifest.mjs` — exit 0; copia byte a byte verificada con `cmp` — exit 0.
Pendiente `next`: validar CRC32 e historial contra fixture Flyway autorizada o metadata real; compatibilidad no verificada.
Vitest no ejecutado: `cd backend-node && npm test -- --run tests/migrador/migrador.test.ts`; no se ejecutaron TypeScript, PostgreSQL ni gates pesados.

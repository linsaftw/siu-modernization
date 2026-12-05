# g03-sobreventa-node
STATUS: DONE

Plan 4/A: G03, 100 solicitudes concurrentes al ultimo cupo, exito exactamente uno, cero sobreventa. Archivo: backend-node/tests/inscripcion/g03-ultimo-cupo.db.test.ts (verifica si ya existe y extiendelo; no dupliques). Valida reintentos con la misma clave idempotente, lista de espera y consistencia DB (cupos_ocupados == inscripciones activas). Usa la base aislada de tests/soporte/dbAislada.ts. No lo ejecutes pesado: deja el comando exacto 'cd backend-node && npx vitest run tests/inscripcion/g03-ultimo-cupo.db.test.ts' en el resumen.

Archivos cambiados: backend-node/tests/inscripcion/g03-ultimo-cupo.db.test.ts; esta unidad.
Evidencia: rg -n 'prepararDbAislada|PETICIONES = 100|CONFIRMADA|EN_ESPERA|g03-clave-unica' backend-node/tests/inscripcion/g03-ultimo-cupo.db.test.ts (coincidencias en aislamiento, 100 solicitudes, estados y reintento idempotente).
Evidencia: rg -n 'STATUS: DONE|vitest run tests/inscripcion/g03-ultimo-cupo.db.test.ts' docs/swarm/units/b2-g03-sobreventa-node.md (STATUS DONE y comando de suite).
Pendiente next: ejecutar `cd backend-node && npx vitest run tests/inscripcion/g03-ultimo-cupo.db.test.ts` en el batch coordinado.
Sin tests pesados ejecutados; sin evidencia de corrida PostgreSQL, por tanto resultado de comportamiento aún no verificado.

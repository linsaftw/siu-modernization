# upgrade-historico

STATUS: DONE

Archivos: scripts/db/fixtures/v601-historico-sintetico.sql; scripts/db/upgrade-historico-test.sh.
Evidencia: bash -n scripts/db/upgrade-historico-test.sh -> exit 0; rg -n 'STATUS:|Archivos:|Evidencia:|Ejecucion:|Compatibilidad:|Next:' docs/swarm/units/b2-upgrade-historico.md -> exit 0.
Ejecucion: `bash -n scripts/db/upgrade-historico-test.sh` -> exit 0; `scripts/db/upgrade-historico-test.sh` no ejecutado.
Compatibilidad: PARTIAL; fixture representa esquema sintetico minimo, no datos arbitrarios.
Next: ejecutar `scripts/db/upgrade-historico-test.sh` con Docker y siu-test-pg; verificar rollback real forzado.

Plan 3.3: crear fixture historico (dump SQL sintetico de esquema V601 con datos) y script bash scripts/db/upgrade-historico-test.sh que: crea base upg_<n> via scripts/lib/seguro.sh, carga fixture, corre scripts/db/migrar.mjs al canonico, verifica conteos, y prueba rollback real (falla forzada en una migracion temporal dentro de transaccion y comprueba que no queda estado parcial). Lee scripts/db/upgrade-v1500-test.sh como modelo. Solo cheap checks (bash -n); documenta el comando exacto para que el lider lo ejecute.

REGLAS: trabaja directo tu mismo sin delegar; repo /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization; sin git/docker/python/sleep; datos sinteticos; no inventes compatibilidad (VERIFIED/PARTIAL/BLOCKED_EXTERNAL); al terminar cambia STATUS a DONE y agrega 5 lineas (archivos, comando+salida real, next).

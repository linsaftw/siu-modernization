# dossier-release
STATUS: DONE

Plan seccion 5: escribir docs/release/DOSSIER-B2.md consolidando docs/EVIDENCE.md, docs/qa/*, runbook y COMPATIBILITY: que esta VERIFIED, PARTIAL y BLOCKED_EXTERNAL (compatibilidad institucional Toba/Guarani real). Solo hechos que figuren en esos documentos; cita archivo para cada afirmacion. Actualiza docs/STATUS.md y docs/PROJECT_STATE.md coherentes.

REGLAS: trabaja directo tu mismo sin delegar; repo /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization; sin git/docker/python/sleep; datos sinteticos; no inventes compatibilidad (VERIFIED/PARTIAL/BLOCKED_EXTERNAL); al terminar cambia STATUS a DONE y agrega 5 lineas (archivos, comando+salida real, next).

Archivos: `docs/release/DOSSIER-B2.md`, `docs/STATUS.md`, `docs/PROJECT_STATE.md`.
Evidencia: `rg -n "STATUS: DONE|Archivos:|Evidencia:|Pendiente:|VERIFIED|PARTIAL|BLOCKED_EXTERNAL" docs/swarm/units/b2-dossier-release.md docs/release/DOSSIER-B2.md docs/STATUS.md docs/PROJECT_STATE.md` — exit 0; encontró estados, archivos y resumen.
Evidencia: `bash -n scripts/dev.sh` — exit 0; sintaxis válida.
Evidencia: `node --check backend-node/scripts/dev.mjs` — exit 1; archivo no encontrado (no aplica a Markdown).
Pendiente: cerrar evidencia de gates internos en un SHA y conseguir validación/autorización institucional externa.

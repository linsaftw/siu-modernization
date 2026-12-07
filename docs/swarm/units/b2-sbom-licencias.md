# sbom-licencias
STATUS: DONE

Plan seccion 5: generar SBOM CycloneDX (npx @cyclonedx/cyclonedx-npm o npm ls --json si no hay red) para backend-node y frontend en docs/release/sbom-*.json, e inventario de licencias en docs/release/LICENCIAS.md marcando copyleft/desconocidas. Script reutilizable bash en scripts/release/sbom.sh. Ejecutalo y reporta conteos reales.

REGLAS: trabaja directo tu mismo sin delegar; repo /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-modernization; sin git/docker/python/sleep; datos sinteticos; no inventes compatibilidad (VERIFIED/PARTIAL/BLOCKED_EXTERNAL); al terminar cambia STATUS a DONE y agrega 5 lineas (archivos, comando+salida real, next).

Archivos cambiados: `scripts/release/sbom.sh`, `docs/release/sbom-backend-node.json`, `docs/release/sbom-frontend.json`, `docs/release/LICENCIAS.md`, esta unidad.
Evidencia: `bash -n scripts/release/sbom.sh` → exit 0.
Evidencia: `bash scripts/release/sbom.sh` → backend-node 129 componentes; frontend 161 componentes; inventario de 12 filas.
Evidencia: `rg -n 'STATUS: DONE|Archivos cambiados|Pendientes' docs/swarm/units/b2-sbom-licencias.md` → encuentra estado y resumen.
Pendientes `next`: revisión legal de condiciones de licencia antes de redistribuir; no se declara compatibilidad externa.

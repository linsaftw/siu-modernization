# doc-toba-cli-parcial
STATUS: DONE

Actualiza los tres documentos nombrados con el resultado parcial y no declares compatibilidad. Solo esos tres documentos, ademas del estado y resumen de esta unidad.
REGLAS: trabaja directo, sin git/docker/python/sleep; al terminar STATUS: DONE + 5 lineas.
Archivos cambiados: `docs/qa/TOBA-CLI-AUDIT-B2.md`, `docs/COMPATIBILITY.md`, `docs/release/DOSSIER-B2.md`.
Evidencia: `rg -n '39/60|21/60|PARTIAL|BLOCKED_EXTERNAL' docs/qa/TOBA-CLI-AUDIT-B2.md docs/COMPATIBILITY.md docs/release/DOSSIER-B2.md` — coincidencias encontradas en los tres documentos.
Pendiente `next`: instalar Toba 3.5.2 real o recapturar c36-c45 con buffer superior a 1 MiB.
Solicitud externa exacta: instalación autorizada Toba 3.5.2 con `TOBA_DIR=/app`, config y fixtures válidos de instancia/proyecto, recurso wiki, phpDocumentor, extensión wsf y árbol de checkout; alternativamente, recapturas autorizadas de c36,c38-c45 con buffer mayor a 1 MiB.
Luego reclasificar los 21 casos `BLOCKED_EXTERNAL` según nueva evidencia; no afirmar compatibilidad hasta verificarla.

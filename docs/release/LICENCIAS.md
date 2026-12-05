# Inventario de licencias

Generado desde los SBOM CycloneDX en `docs/release/`; incluye dependencias declaradas en los lockfiles, incluidas las de desarrollo. No constituye dictamen legal.

| Proyecto | Licencia | Componentes | Clasificacion |
|---|---|---:|---|
| backend-node | Apache-2.0 | 3 | declarada; validar obligaciones |
| backend-node | BSD-3-Clause | 7 | declarada; validar obligaciones |
| backend-node | ISC | 5 | declarada; validar obligaciones |
| backend-node | MIT | 102 | declarada; validar obligaciones |
| backend-node | MPL-2.0 | 12 | copyleft; revisar condiciones |
| frontend | Apache-2.0 | 28 | declarada; validar obligaciones |
| frontend | BSD-2-Clause | 2 | declarada; validar obligaciones |
| frontend | BSD-3-Clause | 2 | declarada; validar obligaciones |
| frontend | BlueOak-1.0.0 | 1 | declarada; validar obligaciones |
| frontend | ISC | 2 | declarada; validar obligaciones |
| frontend | MIT | 112 | declarada; validar obligaciones |
| frontend | MPL-2.0 | 14 | copyleft; revisar condiciones |

## Nota MPL-2.0

MPL-2.0 es copyleft debil y por archivo: obliga a publicar el codigo fuente de los archivos cubiertos por la licencia que se modifiquen, no al resto del proyecto. Este proyecto usa los paquetes MPL-2.0 (lightningcss, axe-core, playwright y similares) sin modificarlos; las dependencias de build y test no entran en el bundle de produccion. Ver docs/qa/AUDITORIA-SEGURIDAD-PARIDAD.md (B4). No constituye dictamen legal.

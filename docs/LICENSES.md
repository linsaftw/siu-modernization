# Licencias de dependencias (backend-node y frontend)

Generado por `scripts/security/scan.sh licenses` a partir de `docs/sbom/*.cdx.json`. Datos sinteticos; sin valores secretos.

## Resumen por licencia

| Paquete | Licencia | Componentes | Alerta |
|---|---|---|---|
| backend-node | Apache-2.0 | 2 | - |
| backend-node | BSD-3-Clause | 7 | - |
| backend-node | ISC | 6 | - |
| backend-node | MIT | 153 | - |
| frontend | Apache-2.0 | 28 | - |
| frontend | BlueOak-1.0.0 | 1 | - |
| frontend | BSD-2-Clause | 2 | - |
| frontend | BSD-3-Clause | 2 | - |
| frontend | ISC | 2 | - |
| frontend | MIT | 112 | - |
| frontend | MPL-2.0 | 14 | copyleft debil |

## Componentes con licencia copyleft o sin licencia

- frontend: @axe-core/playwright@4.14.1 (optional) -> MPL-2.0
- frontend: axe-core@4.14.1 (optional) -> MPL-2.0
- frontend: lightningcss@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-android-arm64@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-darwin-arm64@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-darwin-x64@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-freebsd-x64@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-linux-arm-gnueabihf@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-linux-arm64-gnu@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-linux-arm64-musl@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-linux-x64-gnu@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-linux-x64-musl@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-win32-arm64-msvc@1.33.0 (optional) -> MPL-2.0
- frontend: lightningcss-win32-x64-msvc@1.33.0 (optional) -> MPL-2.0

## Lectura

- backend-node: sin copyleft fuerte (GPL/AGPL) ni licencias desconocidas.
- frontend: MPL-2.0 (weak copyleft, file-level) solo en dependencias opcionales de build o prueba (axe-core, lightningcss). No se distribuyen en `dist/` salvo verificacion.
- Ninguna licencia de la lista exige publicar el codigo propio.

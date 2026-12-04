# ADR 0011: Supresión de grupos pequeños (k-anonimato) en el tablero

- **Estado:** aceptada para W02 (tablero y export CSV). No aplica a otros módulos todavía.
- **Fecha:** 2026-12-04

## Contexto

W02 (SPEC §5) publica agregados por institución y período: oferta, retención, cobertura y dedicaciones. Con grupos chicos, una celda puede identificar a una persona (por ejemplo, un solo ingresante en una cohorte). La regla de la demo es no publicar métricas de grupos con población menor que k.

## Decisión

- Umbral fijo `k = 5` en `TableroProperties.K_MINIMO_NORMATIVO` (`backend/src/main/java/ar/linsaftw/demo/tablero/TableroProperties.java`). Es una constante de código, no una propiedad de configuración.
- La población de supresión depende del indicador: `inscriptos` (oferta), `ingresantes` (retención), `docentes_requeridos` (cobertura) y `cargos` (dedicaciones), definidos en `TableroDiccionario`.
- Un grupo con población menor que k no publica métricas. El diccionario (`GET /api/demo/v1/tablero/diccionario`) declara la regla y el k activo, y el CSV la incluye.
- Los filtros se limitan a la institución de la sesión. La prueba `institucionesNoSeCruzan` compara contra grupos publicables.

## Consecuencias

- Positivo: la regla vive en código y en el diccionario, y tiene pruebas unitarias y de integración.
- Negativo: el valor k=5 es una decisión de la demo. El nombre "NORMATIVO" sugiere una norma que no fue verificada contra ninguna fuente pública ni institucional. Queda como GAP hasta que el titular o la institución lo confirmen.
- Negativo: la supresión es por celda. No hay supresión complementaria: un total de dos celdas suprimidas podría permitir deducir la tercera. No está verificado ni probado.
- Pendiente: W02 se compara con Wichi solo como referencia de capacidades (SPEC §5). No hay comparación medida.

## Evidencia

- `TableroUnitTest` (5 casos, supresión).
- `TableroIntegracionTest` (10 `@Test`, incluye `institucionesNoSeCruzan`) y `TableroAgregadosIntegracionTest` (9 `@Test`), con PostgreSQL 17 por Testcontainers.
- E2E `tablero.spec.ts`: el caso "grupo bajo k=5 aparece suprimido, sin poblacion ni retencion" pasa sin skip en los tres viewports (360, 768, 1440) en el run `20261204T044133Z-107298-e2e` (sha `e7ec001`, ver `docs/EVIDENCE.md`, sección W02).
- Commits: `59d0a99` (agregados con supresión k=5), `eb739ee` (PostgreSQL 17 y unitarias de supresión), `63e3917` (`institucionesNoSeCruzan`).

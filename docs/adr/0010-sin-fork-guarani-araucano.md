# ADR 0010: Sin fork de Guaraní ni de Araucano

Estado: aceptada (2026-12-03).

## Contexto

Guaraní 3.x y Araucano son productos de SIU con licencia no verificada (`docs/sources.yml`, clase C: "no public source verified"). La API Guaraní v1/v2 está documentada, pero no hay código público verificado para bifurcar. `docs/SPEC.md` pide preservar interoperabilidad sin inventar endpoints.

## Decisión

- No se hace fork, copia ni vendorización de código de Guaraní ni de Araucano.
- La interoperabilidad se implementa como **adaptadores independientes** sobre contratos documentados públicamente (puertos en `adaptadores` e `interop`).
- La exportación de Araucano produce **contenido sintético de demo**. Los archivos oficiales 0, 1, 2, 3 y 13 no se reproducen porque su layout no es público (`docs/inventory/contratos-api.md` §7).
- Las fuentes Guaraní, Araucano, Mapuche, Pilagá y Kolla de `interop` son fixtures sintéticos (`FuenteSinteticaAdapter`).

## Consecuencias

- Sin acceso a sistemas reales, la compatibilidad se verifica contra contratos documentados y fixtures, no contra producción.
- Cualquier cambio de postura (por ejemplo, un acuerdo con SIU) exige un ADR nuevo y revisión de licencia.

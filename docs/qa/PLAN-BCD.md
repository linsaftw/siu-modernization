# Plan QA independiente B/C/D (slot 47)

Escrito desde el contrato del plan (UNIVERSIDADES_2027_B1_V1_PLAN_COMPLETO), no desde la implementacion.
Estado: baseline. No se compiló, no se ejecutó, no hay PASS declarado.

## Ownership

Docs/OWNERSHIP.yml asigna slot 47 a `tests/planning/`, `tests/knowledge/`, `tests/factory/`.
Esta unidad escribió en `backend-node/tests/qa/` y `e2e/planning-bcd.spec.ts` según el pedido.
Pendiente: el coordinador decide si mover o reconciliar las rutas con OWNERSHIP.yml.

## Cobertura escrita

| Archivo | Tipo | Estado esperado |
|---|---|---|
| backend-node/tests/qa/csv-injection.test.ts | unit contra `planning/csv/*` existente | verde si el módulo cumple el contrato |
| backend-node/tests/qa/k-supresion.test.ts | unit contra `planning/informes/supresion.ts` | verde si cumple k<5 complementaria |
| backend-node/tests/qa/contrato-seguridad.test.ts | contrato para módulos NO implementados | rojo: "modulo no implementado" |
| e2e/planning-bcd.spec.ts | B01-06, C01-06, D01-06 con axe WCAG 2.2 AA, 360/768/1440 | rojo: rutas provisionales sin UI |

## Mapa tests a requisitos

- CSV injection (export e import): `csv-injection.test.ts`.
- k<5 y complementaria, export y filtros: `k-supresion.test.ts` y el caso de filtros en `contrato-seguridad.test.ts`.
- XSS, ACL cross-tenant antes de retrieval, prompt injection, SSRF allowlist, secretos, author!=reviewer: `contrato-seguridad.test.ts`.
- Fixtures sintéticas únicamente.

## Riesgos y no verificado

- No se ejecutó vitest ni Playwright. Sin compilación por restricción de la unidad.
- Tests de `contrato-seguridad.test.ts` dependen de paths y nombres de export propuestos (`planning/review/servicio.js`, `knowledge/fuentes/cliente.js`, `platform/redaccion.js`, etc.). Son supuestos del QA y deben alinearse con cada dueño de slot.
- Rutas de e2e (`/planificacion/...`, `/conocimiento/...`, `/pipeline/...`) son provisionales hasta slot 37.
- Pendiente de otros gates: D02 baseline rojo→verde, D05 SBOM/licencias, D06 evidencia real.

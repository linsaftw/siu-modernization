---
paths:
  - "docs/COMPATIBILITY.md"
  - "docs/adr/0005-toba-compat-first.md"
  - "docs/inventory/**"
  - "contracts/**"
  - "scripts/dev.sh"
---
# Compatibilidad Toba y Guarani (drop-in)

- Compat primero (ADR 0005): la demo no reemplaza Toba. Toba y Guarani son la fuente de verdad del comportamiento legacy.
- Los endpoints `/rest/v1` y `/rest/v2` solo existen como adaptadores de compat. La API propia va en `/api/demo/v1`.
- Estado real: fork Toba y harness diferencial existen en `../siu-toba-modern` (paridad medida en `modern/PARITY.md`, hoy menor al 1%). Adaptador Guarani solo en status/info; el resto responde 501. Ver `docs/COMPATIBILITY.md`.
- Un release compatible = un baseline Toba (`make baseline V=3.5.2` o `V=3.4.3`) mas una corrida de `make compat` en verde, con SHA registrado en `docs/STATUS.md`.
- El gate `compat` corre `*Compat*,*Toba*` (hoy 14 tests, PASS). Si no hay tests que coincidan, falla (`failIfNoSpecifiedTests=true`).
- Licencia: SIU-TOBA tiene licencia de uso propia. No copiar su marca, assets o CSS; ver `docs/inventory/licencias-repos.md`.
- El paquete `adaptadores` existe (`ControladorGuaraniCompat`, ADR 0014): status/info reales, catch-all `/guarani/rest/**` con 501 `COMPAT_NO_IMPLEMENTADO`.
- Repo hermano del baseline: `../siu-toba-modern` (variable `TOBA` para cambiarlo).

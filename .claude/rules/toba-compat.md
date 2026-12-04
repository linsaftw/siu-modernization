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
- Estado real: el fork de Toba y el harness diferencial estan NO IMPLEMENTADOS (`docs/COMPATIBILITY.md`). No afirmar compatibilidad sin un release probado.
- Un release compatible = un baseline Toba (`make baseline V=3.5.2` o `V=3.4.3`) mas una corrida de `make compat` en verde, con SHA registrado en `docs/STATUS.md`.
- El gate `compat` corre `*Compat*,*Toba*`. Si no hay tests que coincidan, falla (`failIfNoSpecifiedTests=true`). Eso es correcto hasta que existan.
- Licencia: SIU-TOBA tiene licencia de uso propia. No copiar su marca, assets o CSS; ver `docs/inventory/licencias-repos.md`.
- El paquete `adaptadores` (puertos y REST v1/v2) figura en `docs/CONTRACTS.md` pero aun no existe en `backend/src/main/java/ar/linsaftw/demo/`. Crearlo es trabajo pendiente (ver ROADMAP).
- Repo hermano del baseline: `../siu-toba-modern` (variable `TOBA` para cambiarlo).

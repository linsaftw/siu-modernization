---
paths:
  - "docs/COMPATIBILITY.md"
  - "docs/adr/0005-toba-compat-first.md"
  - "docs/inventory/**"
  - "contracts/**"
  - "scripts/dev.sh"
---
# Compatibilidad Toba y Guarani (drop-in)
- No declarar compatibilidad real por analogía o por forma del API: identificar producto/versión y exigir contrato/prueba autorizados; si faltan, registrar BLOCKED_EXTERNAL con la evidencia faltante.
- No inventar endpoints ni contratos; mantener separado el namespace propio `/api/demo/v1` del adaptador de compatibilidad.

- Compat primero (ADR 0005): la demo no reemplaza Toba. Toba y Guarani son la fuente de verdad del comportamiento legacy.
- Los endpoints `/rest/v1` y `/rest/v2` solo existen como adaptadores de compat. La API propia va en `/api/demo/v1`.
- Estado real: fork Toba y harness diferencial existen en `../siu-toba-modern` (paridad medida en `modern/PARITY.md`, hoy menor al 1%). Adaptador Guarani: 83 de 83 operaciones con datos sinteticos y forma conforme al spec publico (no es compatibilidad real; HTTP Basic sintetico, ADR 0015). Ver `docs/COMPATIBILITY.md`.
- Un release compatible = un baseline Toba (`make baseline V=3.5.2` o `V=3.4.3`) mas una corrida de `make compat` en verde, con SHA registrado en `docs/STATUS.md`.
- El gate `compat` corre `*Compat*,*Toba*` (hoy 20 tests, PASS). Si no hay tests que coincidan, falla (`failIfNoSpecifiedTests=true`).
- Licencia: SIU-TOBA tiene licencia de uso propia. No copiar su marca, assets o CSS; ver `docs/inventory/licencias-repos.md`.
- El paquete `adaptadores` existe (`ControladorGuaraniCompat`, ADR 0014): 83 operaciones sinteticas conformes al spec; catch-all 404/405 para el resto.
- Repo hermano del baseline: `../siu-toba-modern` (variable `TOBA` para cambiarlo).

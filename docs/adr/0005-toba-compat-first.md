# ADR 0005: Compatibilidad primero con Guaraní y Toba (no reemplazo directo)

- **Estado:** aceptada como directriz (SPEC §4.1). **Sin implementación en el repo.**
- **Fecha:** 2026-12-03

## Contexto

Guaraní Gestión depende del runtime PHP y de metadatos de Toba. SPEC §4.1 dice: "No sustituir Toba entero por Java sin preservar interoperabilidad". El inventario de licencias (`docs/inventory/licencias-repos.md`) indica que el framework SIU-TOBA tiene licencia propia "LICENCIA DE USO", no OSI. Debe redistribuirse bajo las mismas condiciones y con la leyenda "desarrollado con SIU-TOBA" en la ayuda del sistema derivado.

## Decisión

- La demo Java **no reemplaza** Toba. Toba y Guaraní siguen siendo la fuente de verdad de comportamiento y contratos legacy.
- Los contratos legacy se tratan como referencia (`docs/inventory/contratos-api.md`). El namespace `/rest/v1` y `/rest/v2` no recibe endpoints nuevos (CONTRACTS.md).
- Cualquier fork de Toba debe mantener `licencia.txt` y registrar cambios. No se relicencia bajo MIT.
- Un fork PHP, un harness diferencial y la paridad por símbolo son trabajo futuro. Requieren el checkout de `upstream/` y un baseline reproducible.

## Estado actual (2026-12-03)

- Fork PHP: **no existe** en el repo. No hay archivos `*.php` fuera de `upstream/`.
- `upstream/` tiene clones de referencia (framework, rest, jwt-session, jwt-util, docker-php, js-app-launcher, template-proyecto-toba). Están excluidos por `.gitignore` y no versionados.
- Adaptadores REST v1 y v2: no existen. Ver `docs/COMPATIBILITY.md` §2.
- Baseline PHP 8.1 o 8.3: no verificado. `docs/inventory/toba-baseline.md` lo describe.

## Consecuencias

- Positivo: la demo no compromete compatibilidad que no se verificó.
- Negativo: cualquier afirmación de "compatible con Guaraní" es falsa hoy. Ningún documento del repo debe decirla.
- Pendiente: decidir si el fork PHP se hace en este repo o en otro, y con qué PHP (8.1 para Guaraní 3.23, o 8.3 para la rama develop de Toba, según SPEC §4.1).

## Evidencia

- `docs/SPEC.md` §4.1.
- `docs/inventory/licencias-repos.md` §2 (texto de licencia resumido).
- Búsqueda de `*.php` en el repo, sin resultados fuera de `upstream/`.

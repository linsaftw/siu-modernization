# ADR 0008: Piso de PHP (D1)

Estado: aceptada como piso provisional (2026-12-03). Pendiente de verificación contra Guaraní 3.23.

## Contexto

- `docs/sources.yml` registra el framework Toba con `php: ">=8.3"` (rama de referencia).
- `docs/SPEC.md` §4 indica que Guaraní 3.23 usa Toba 3.4.x con PHP 8.1, y que hay que verificar la documentación exacta por release.
- El repo no contiene código PHP propio. El fork de Toba aún no existe (README, "Estado de verificación").

## Decisión

- **Piso D1 = PHP 8.3** para cualquier imagen o runner de la capa compat que se construya desde `../../legacy/upstream/framework`.
- La capa de compatibilidad de release (Guaraní 3.23) se prueba además con su baseline declarado. Si el baseline requiere 8.1, se agrega una imagen 8.1 separada; no se baja el piso global.
- `upstream/docker-php` (imágenes 8.2 a 8.5 alpine) es referencia; no se publica como imagen propia sin revisar su licencia (sin archivo LICENSE, ver `docs/sources.yml`).

## Consecuencias

- Hasta tener el fork, el piso es una restricción de diseño, no una garantía verificada.
- `scripts/dev.sh toba` usa `modern/scripts/baseline.sh` con `V=3.5.2` por defecto; el baseline 3.4.3 se corre con `V=3.4.3`. No hay resultado registrado para ninguno (ver `docs/BENCHMARKS.md`).

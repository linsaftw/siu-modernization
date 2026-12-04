# ADR 0006: Herramientas de DX en bash y jq (sin python, sin bats)

- **Estado:** aceptada.
- **Fecha:** 2026-12-03

## Contexto

El addendum de DX pide hooks de Claude Code (session-start, guard), un `status --json` con SHA y gates, y tests de esas piezas. La regla del usuario prohibe scripts ad-hoc en python y pide usar rg, fd, sed, jq y bash en `./scripts/`.

## Decision

- Hooks (`.claude/hooks/session-start.sh`, `.claude/hooks/guard.sh`), `scripts/dev.sh` y los tests (`scripts/dx/`) son bash + jq. No hay python en el flujo.
- Los tests DX usan bash puro (`scripts/dx/lib.sh`, `scripts/dx/run-tests.sh`), no bats. Cada test crea su repo descartable en `.artifacts/dx-tests/`.
- El guard analiza el comando como texto; nunca lo ejecuta. Los casos de prueba llevan un centinela que se verifica ausente.

## Desviacion del addendum

- Desviacion registrada: el addendum no fija el lenguaje de hooks y helpers en este texto; se fija bash + jq por la regla del usuario. Los tests se escriben en bash puro en lugar de bats (bats no esta instalado y no es necesario).

## Consecuencias

- Sin dependencias nuevas: `jq`, `flock`, `rg`, `shellcheck` (opcional) ya estan en la maquina de desarrollo. `make doctor` lo verifica.
- El parseo de XML es por atributos (`tests`, `failures`, `errors`, `skipped`) del elemento raiz. No es un parser XML completo; un reporte malformado cuenta como cero tests y el gate falla.
- Limpieza: `dev.sh` no ejecuta `docker prune`. La limpieza de docker es solo del proyecto propio (`make demo-down`, sin `-v`).

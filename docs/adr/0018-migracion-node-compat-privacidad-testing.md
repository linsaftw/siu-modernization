# ADR 0018: Migracion a Node, compatibilidad, privacidad y testing

Estado: Propuesta. Fecha: 2026-12-04.

## Contexto

El backend Java es el oraculo de comportamiento. El backend Node (Fastify + TypeScript estricto) reemplaza gradualmente los modulos, preservando rutas, status, errores, autenticacion y SQL del Java. La compatibilidad con Toba/Guarani aun no esta implementada.

## Decision

1. **Migracion**: por modulo, en `backend-node/src/modules/<modulo>/`. Cada modulo tiene su test map (`docs/node/test-map-<modulo>.md`). No se toca `main.ts`, `package.json` ni lockfiles sin pedido en `docs/swarm/deps-requests.md`.
2. **Compatibilidad**: el contrato se verifica contra el Java con la misma base sintetica (tag `baseline-java-b1v1`). Ninguna ruta externa cambia. El Java no se elimina hasta demostrar equivalencia.
3. **Privacidad**: datos sinteticos unicamente. Supresion k<5 en agregados. No se exponen celdas bajo k.
4. **Testing**: Vitest por modulo para Node; Testcontainers PostgreSQL 17 para Java. Sin H2 ni mocks de base para pruebas de SQL. Las pruebas pesadas corren solo por `scripts/dev.sh`.
5. **Scripts**: bash y jq; sin Python ad-hoc (ADR 0006).

## Consecuencias

- Cada modulo migrado requiere evidencia en `docs/EVIDENCE.md` antes de declararse equivalente.
- Hasta que los gates corran, el estado de cada modulo Node es `NOT_RUN`.
- Pendiente: harness diferencial Java/Node y pruebas Toba.

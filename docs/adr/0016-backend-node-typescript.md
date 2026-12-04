# ADR 0016: backend Node.js + TypeScript como monolito modular

Estado: propuesta (2026-12-04). Pendiente de aceptacion tras gates de paridad. Java (`backend/`) queda como oraculo hasta cumplirlos.

## Contexto

El backend actual es Java 25 + Spring Boot 4.0.10 en `backend/`. El mandato B1 V1 pide un runtime TypeScript estricto para el codigo propio nuevo, conservando contratos HTTP, URLs, esquema SQL y el frontend React/TS/Vite existente. El backend Java no se elimina hasta demostrar equivalencia por gates.

Version fijada: Node.js 26.14.0 LTS. Imagen Docker fijada por digest: `node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c` (registrado 2026-12-04; no se re-verifico con `docker buildx imagetools inspect` en esa pasada). Host: Node.js v24.16.0, solo para checks estaticos.

## Decision

1. Runtime: Node.js 26 LTS dentro de imagen Docker fijada por digest (valor pendiente de verificar). Hasta entonces, Node 24.16 del host solo para checks estaticos. Engines en `package.json`: `>=26` cuando el digest este verificado.
2. Lenguaje: TypeScript estricto (`strict`, `noUncheckedIndexedAccess`), ESM, compilado a JS. Un solo workspace npm con lockfile reproducible.
3. Framework: Fastify v5 (versiones exactas fijadas en lockfile tras verificar compatibilidad con Node 26 contra la documentacion vigente).
4. Persistencia: `pg` con SQL explicito y parametros. Sin ORM. Transacciones con el mismo client, `release` en `finally`, locks y constraints explicitos.
5. Validacion: JSON Schema con Ajv, compartido con el frontend cuando el contrato lo requiera.
6. Tests: Vitest para unit/contract/property; PostgreSQL 17 real para integracion (sin H2 ni mocks de DB para decisiones de concurrencia).
7. Estructura: monolito modular en `backend-node/`:
   - `src/modules/{acceso,catalogo,preinscripcion,inscripcion,notas,araucano,interop,tablero,simulador,pagos,tickets,compat,planning,knowledge}`
   - `src/platform/{db,http,auth,config,observability,tenant,boot}`
   - Sin microservicios. Sin Redis salvo necesidad demostrada. Sin framework ni criptografia propios.
   - Dependencias entre modulos solo por interfaces pequenas en `src/platform` o por contratos JSON Schema; sin imports circulares.
8. Migraciones: SQL unico, numeracion por rango de modulo, sin editar migraciones ya aplicadas. Rangos reservados para el trabajo nuevo (ver `docs/CONTRACTS.md`): planning 1200-1299, knowledge 1300-1399, factory sin DB o 1400-1499, forward-fixes de upgrade 1500-1599.
9. Dinero y notas: `DECIMAL` en PostgreSQL. En Node, no `float`; cadenas en API cuando el contrato lo exija, `decimal.js` o enteros en escala fija.
10. Fechas: ISO 8601 UTC en API; zona de negocio `America/Argentina/Buenos_Aires`.
11. Errores y compatibilidad: no cambiar status, cuerpo de error, headers, cookies ni encoding respecto del baseline Java sin ADR y test de consumidor.

## Consecuencias

- Java sigue como oraculo: `backend/` no se borra hasta que los gates de paridad, upgrade y concurrencia pasen por SHA final.
- Dos backends conviven en el repo durante la transicion. La seleccion por defecto cambia solo al completar gates.
- El digest de imagen y las versiones exactas quedan como tareas abiertas; mientras tanto, cualquier afirmacion de "Node 26" es objetivo, no hecho.
- No se afirma paridad universal con Toba ni con Guarani. Lo no verificado se marca BLOCKED_EXTERNAL o PARTIAL.

## Alternativas descartadas

- Mantener Java: no cumple el objetivo de plataforma TypeScript propia.
- Microservicios por modulo: sobrecosto operativo sin necesidad demostrada.
- ORM: oculta transacciones y locks que el dominio (cupos, notas) necesita controlar.
- Reescritura del frontend: no se justifica; React/TS/Vite se conserva.

## Verificacion pendiente

- Digest de imagen Node 26 LTS (no verificado).
- Versiones exactas de Fastify v5, pg, Ajv y Vitest compatibles con Node 26 (no verificadas; fijar en lockfile).
- Gate de paridad contra Java (ROUTES.md como inventario base).

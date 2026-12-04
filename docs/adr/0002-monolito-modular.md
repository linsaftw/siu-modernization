# ADR 0002: Monolito modular, un paquete por dominio

- **Estado:** aceptada (SPEC §4.2: "monolito modular con límites de dominio", "no microservicios prematuros").
- **Fecha:** 2026-12-03

## Contexto

La demo cubre once dominios que comparten PostgreSQL y el mismo despliegue. Varios agentes de desarrollo trabajan en paralelo, y cada uno necesita un dueño claro por archivo (CONTRACTS.md).

## Decisión

- Un paquete por módulo bajo `ar.linsaftw.demo`: `acceso`, `preinscripcion`, `inscripcion`, `catalogo`, `notas`, `araucano`, `interop`, `tablero`, `simulador`, `pagos`, `tickets`, y `comun` (compartido, sólo coordinador).
- Migraciones Flyway con rangos por módulo: comun 1 a 99, acceso 100 a 199, catalogo 200 a 299, preinscripcion 300 a 399, inscripcion 400 a 499, notas 500 a 599, araucano 600 a 699, interop 700 a 799, tablero 800 a 899, simulador 900 a 999, pagos 1000 a 1099, tickets 1100 a 1199.
- Un solo `Clock` compartido en `comun/RelojConfig` (commit `cb3517d`).
- Frontend con la misma idea: `frontend/src/features/<modulo>`.

## Consecuencias

- Positivo: los límites se leen en la estructura de carpetas y en los rangos de migración.
- Negativo: **no hay prueba automática que haga cumplir los límites.** No hay ArchUnit ni Spring Modulith en `pom.xml`. Un módulo puede importar clases de otro sin que falle el build.
- Negativo: `adaptadores` (puertos y REST v1/v2 de CONTRACTS.md) no existe como paquete. Lo único parecido es `interop/adaptadores/`.
- Pendiente: decidir si se agrega una prueba de arquitectura.

## Evidencia

- Árbol `backend/src/main/java/ar/linsaftw/demo/` (un directorio por módulo).
- `backend/src/main/resources/db/migration/` con los rangos.
- `pom.xml` sin dependencias de arquitectura (búsqueda de `archunit` y `modulith` sin resultados).

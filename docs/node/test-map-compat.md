# Mapa de pruebas compat Guarani: Java → Vitest (slot 22)

Estado: mapeo de nombres y alcance. Ninguna prueba Vitest de esta lista fue ejecutada (sin npm install ni compilacion por regla del slot).

| Java (backend/src/test/java/ar/linsaftw/demo/adaptadores) | Vitest previsto | Estado |
|---|---|---|
| GuaraniStatusInfoCompatIntegracionTest | backend-node/tests/compat/rutas.test.ts (publicas status/info) | parcial: solo rutas publicas, sin schema de respuesta |
| GuaraniSeguridadCompatIntegracionTest | backend-node/tests/compat/rutas.test.ts (HTTP Basic) | parcial: verificarBasic sin HTTP real |
| GuaraniRestoCompatIntegracionTest | rutas.test.ts (404/405) | parcial: resolver, sin respuesta problem+json |
| GuaraniContratoCompatIntegracionTest | pendiente (83 operaciones contra spec) | no escrito |
| GuaraniCursosContratoIntegracionTest | pendiente: tests/compat/cursosStore.db.test.ts | no escrito; requiere PostgreSQL real |
| GuaraniPropuestasContratoIntegracionTest | pendiente: tests/compat/propuestasStore.db.test.ts | no escrito |
| GuaraniPersonasContratoIntegracionTest (personas) | pendiente | no escrito (slot 20/21) |
| GuaraniAlumnosContratoIntegracionTest | pendiente | no escrito (slot 20/21) |
| GuaraniCertificadosContratoIntegracionTest | pendiente: debe afirmar 501 COMPAT_NO_IMPLEMENTADO (GAP) | no escrito |
| GuaraniConvocatoriasContratoIntegracionTest | pendiente (slot 20/21) | no escrito |
| inscripciones/GuaraniInscripcionesContratoIntegracionTest | pendiente (slot 20/21) | no escrito |

Notas:
- Los tests Java `*CompatIntegracionTest` son el oraculo. Cada caso debe mantener sus aserciones (status, headers, cuerpo); el numero de casos no prueba equivalencia.
- Los stores reemplazan AlmacenCursosGuarani y AlmacenPropuestasGuarani: las pruebas de restart y concurrencia por tenant necesitan PostgreSQL real (no H2, no mocks de pg).
- Los 501 del Java no deben traducirse en "pass": el test Vitest debe afirmar el codigo de gap.

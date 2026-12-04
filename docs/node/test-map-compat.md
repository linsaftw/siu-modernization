# Mapa de pruebas compat Guarani: Java → Vitest

Estado: pruebas Vitest de compat escritas y ejecutadas con `npx vitest run tests/compat` (78 casos, verde).
Lo no ejecutado contra PostgreSQL real queda marcado. Sin npm install.

| Java (backend/src/test/java/ar/linsaftw/demo/adaptadores) | Vitest | Estado |
|---|---|---|
| GuaraniStatusInfoCompatIntegracionTest | tests/compat/rutas.test.ts (publicas status/info) y handlers-v2.test.ts (status/info v2) | parcial: sin verificacion de schema de respuesta v1 |
| GuaraniSeguridadCompatIntegracionTest | tests/compat/rutas.test.ts (HTTP Basic sin HTTP real) | parcial: verificarBasic sin inject de Fastify |
| GuaraniRestoCompatIntegracionTest | rutas.test.ts (404/405) y handlers-v1.test.ts | parcial: resolver y respuesta problem+json |
| GuaraniContratoCompatIntegracionTest | pendiente (83 operaciones contra spec) | no escrito |
| GuaraniCursosContratoIntegracionTest | pendiente: tests/compat/cursosStore.db.test.ts | no escrito; requiere PostgreSQL real |
| GuaraniPropuestasContratoIntegracionTest | pendiente: tests/compat/propuestasStore.db.test.ts | no escrito |
| GuaraniPersonasContratoIntegracionTest (personas) | handlers-v1.test.ts (lectura v1) y certificados-y-v2-lectura.test.ts (docente 404 via v2) | parcial: sin paridad de historial v2 (CLAVES_HISTORIA_V2) |
| GuaraniAlumnosContratoIntegracionTest | certificados-y-v2-lectura.test.ts (alumnos-pasivos 400, desde>hasta, plan_cobrable, cambios/no-regulares) | parcial: validacion de parametros; datos sinteticos no comparados campo a campo |
| GuaraniCertificadosContratoIntegracionTest | certificados-y-v2-lectura.test.ts y handlers-v1.test.ts (v1 y v2, par/impar, ids invalidos 404) | real segun oraculo sintetico; la regla NO es la de Guarani |
| GuaraniConvocatoriasContratoIntegracionTest | pendiente (lecturas v2 reusan v1; sin test propio) | no escrito |
| inscripciones/GuaraniInscripcionesContratoIntegracionTest | pendiente (lecturas v2 reusan v1; sin test propio) | no escrito |

Notas:
- Los tests Java `*CompatIntegracionTest` son el oraculo. Cada caso debe mantener sus aserciones (status, headers, cuerpo); el numero de casos no prueba equivalencia.
- Los stores reemplazan AlmacenCursosGuarani y AlmacenPropuestasGuarani: las pruebas de restart y concurrencia por tenant necesitan PostgreSQL real (no H2, no mocks de pg).
- Certificados: el 200 y el 404 son el contrato del oraculo, pero la regla par=cumple es sintetica. No es paridad funcional con Guarani.
- Operaciones v2 de lectura: `real` solo para status; el resto `parcial` (mismo controlador y datos que v1 en Java, forma v2 no validada campo a campo).
- Escrituras v2 (POST/PUT/DELETE) son GAP 501 COMPAT_NO_IMPLEMENTADO: se afirma el codigo de gap, nunca un pass.
- Los 501 del Java no deben traducirse en "pass": el test Vitest debe afirmar el codigo de gap.

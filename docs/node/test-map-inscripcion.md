# Mapa de pruebas: inscripcion (Java -> Vitest)

Oraculo: `backend/src/test/java/ar/linsaftw/demo/inscripcion/` (baseline tag `baseline-java-b1v1`).
Destino: `backend-node/tests/inscripcion/`.

Estado: PARCIAL. Se portaron las pruebas de idempotencia y concurrencia G03 con sus asserts.
Las demas pruebas Java del modulo quedan pendientes (ver tabla). Nada de esto se ejecuto:
no hubo `npm install`, compilacion ni PostgreSQL en esta sesion.

## Pruebas Java (40 metodos de @Test)

| Java (clase.metodo) | Vitest | Estado |
|---|---|---|
| InscripcionIdempotenciaTest.mismaClaveYMismoCuerpoDevuelveElMismoResultadoSinDuplicar | idempotencia.db.test.ts: `mismaClaveYMismoCuerpoDevuelveElMismoResultadoSinDuplicar` | portado (DB) |
| InscripcionIdempotenciaTest.mismaClaveConOtroCuerpoRespondeCon422SinEscribir | idempotencia.db.test.ts: `mismaClaveConOtroCuerpoRespondeCon422SinEscribir` | portado (DB) |
| InscripcionIdempotenciaTest.laMismaClaveEnOtroAlumnoEsUnaPeticionIndependiente | idempotencia.db.test.ts: `laMismaClaveEnOtroAlumnoEsUnaPeticionIndependiente` | portado (DB) |
| InscripcionIdempotenciaTest.unaInscripcionActivaNoSeDuplicaConOtraClave | idempotencia.db.test.ts: `unaInscripcionActivaNoSeDuplicaConOtraClave` | portado (DB) |
| InscripcionIdempotenciaTest.unaOfertaDeOtraInstitucionNoSeAlcanza | idempotencia.db.test.ts: `unaOfertaDeOtraInstitucionNoSeAlcanza` | portado (DB) |
| InscripcionConcurrenciaTest.cienPeticionesSobreUltimoCupoNuncaSobrevenden | concurrencia.db.test.ts: `cienPeticionesSobreUltimoCupoNuncaSobrevenden` (G03) | portado (DB) |
| InscripcionConcurrenciaTest.cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud | concurrencia.db.test.ts: `cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud` | portado (DB) |
| InscripcionConcurrenciaTest.liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador | concurrencia.db.test.ts: `liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador` | portado (DB) |
| InscripcionApiTest (7 metodos: inscribir 201 y replay, sin Idempotency-Key 400, campo de negocio ignorado, 202 espera, clave con otro cuerpo 422, pagina sin tope 400, lista de espera por HTTP) | pendiente. Parcial en reglas.test.ts (400 idempotency_key_invalida, 400 pagina, 401, 400 DELETE id) | pendiente |
| InscripcionCancelacionTest (9 metodos) | pendiente | pendiente |
| InscripcionNumeroReciboTest (4 metodos) | pendiente (recibo.ts tiene formato y contenido, sin prueba de secuencia concurrente) | pendiente |
| InscripcionAuditoriaTest (2 metodos: auditoria inmutable, cupo_ocupado con CHECK) | pendiente | pendiente |
| InscripcionContratoTest (5 metodos: contrato OpenAPI) | pendiente (requiere validar contra contracts/demo-v1.yaml) | pendiente |
| InscripcionLoginRealIntegracionTest (5 metodos: login real, 401/403) | pendiente: depende de plataforma auth/acceso (slots 08/09) | pendiente |

Resumen: 8 de 40 metodos Java portados con sus asserts. 32 pendientes.

## Pruebas nuevas (sin equivalente Java directo)

`tests/inscripcion/reglas.test.ts` (sin DB): SHA-256 conocido, formato REC-AAAA-NNNNNN, ISO_INSTANT,
contenido del recibo, plazo de baja (estricto en bajaHasta), deteccion de SQLSTATE de bloqueo,
forma ProblemDetail, validaciones previas a la base (400/401) mediante `app.inject`.

## Requisitos de ejecucion (no ejecutado)

- `npm test` en backend-node: las pruebas `*.db.test.ts` se omiten sin `DATABASE_URL`.
- Con `DATABASE_URL`: PostgreSQL 17 con migraciones V300-V402 de backend/src/main/resources/db/migration
  aplicadas (no se duplica el esquema).

# Guion de demo, 10 minutos

Uso interno. Todo el contenido es sintético: instituciones `INST-SINT-A` y `INST-SINT-B`, usuarios ficticios y clave de demo declarada en configuración. No hay datos reales, ni correos reales, ni pagos reales.

Antes de empezar, confirmar en la mesa del presentador lo que sigue. Lo que no se haya corrido en ese momento se presenta como NOT_RUN, no como resultado.

## Credenciales sintéticas

Creadas por `backend/src/main/java/ar/linsaftw/demo/acceso/SemillaAccesoDemo.java` (usuario = nombre de cuenta):

| Usuario | Rol | Institución |
|---|---|---|
| `alumno.a` | ALUMNO | INST-SINT-A |
| `docente.a` | DOCENTE | INST-SINT-A |
| `admin.a` | ADMIN | INST-SINT-A |
| `analista.a` | ANALISTA | INST-SINT-A |
| `alumno.b` | ALUMNO | INST-SINT-B |
| `admin.b` | ADMIN | INST-SINT-B |

Clave: `Clave-Sintetica-2027!` por defecto. Se puede cambiar con `demo.acceso.semilla.clave` en el entorno. No es una credencial real ni se reutiliza fuera de la demo.

## Minuto 0 a 1: el encuadre

- Qué es: "Campus Abierto Demo", un monolito modular Java 25 con Spring Boot 4 y React. No es un producto del SIU ni tiene afiliación. Ver `NOTICE`.
- Qué no es: no se conecta a Guaraní ni a Araucano reales, y no reemplaza Toba (`docs/COMPATIBILITY.md`).
- Mostrar el estado de los gates del repo:

```sh
make status
```

Salida esperada: un renglón por gate (`backend`, `compat`, `e2e`, `frontend`) con `PASS`, `FAIL` o `STALE` y el SHA. `STALE` significa que el gate corrió en otro commit. Decir eso en voz alta es parte de la demo.

## Minuto 1 a 3: levantar la demo

```sh
make env          # .env sintético desde .env.example, sin sobrescribir
make demo         # db + backend + web con compose y seed idempotente
```

Web: `http://localhost:8088`. API: `http://localhost:8080`.

Comprobar que el backend está listo:

```sh
curl -s http://localhost:8080/actuator/health/readiness
```

Estado: **NOT_RUN en la pasada de esta documentación**. Antes de presentar, ejecutar `make demo` y pegar aquí el resultado real.

## Minuto 3 a 5: identidad y sesión (alumno)

Login con sesión y CSRF. El nombre de la cabecera viene del servidor, no se hardcodea:

```sh
JAR=$(mktemp)
CSRF=$(curl -s -c "$JAR" http://localhost:8080/api/demo/v1/acceso/csrf)
H=$(echo "$CSRF" | jq -r .nombreCabecera)
T=$(echo "$CSRF" | jq -r .token)
curl -s -b "$JAR" -c "$JAR" -H "Content-Type: application/json" -H "$H: $T" \
  -d '{"usuario":"alumno.a","clave":"Clave-Sintetica-2027!"}' \
  http://localhost:8080/api/demo/v1/acceso/sesiones
```

Qué mostrar: la respuesta `SesionDto` (`usuario`, `rol`, `institucionId`). Una sesión vencida responde 401, no 200 (commit `d70d7e5`, cubierto por `AccesoIntegracionTest`).

Nota: el token CSRF del paso anterior tiene que viajar en la cabecera y en la cookie de sesión. Un POST sin token es rechazado (test `mutacionSinTokenCsrfEsRechazada`, commit `caccd38`).

## Minuto 5 a 7: tablero con supresión k=5 (analista)

Esta pantalla es la prueba más fuerte de privacidad de la demo. Con un grupo menor que 5, la celda no muestra cifras.

```sh
# Mismo esquema de login con analista.a (repetir el bloque anterior con ese usuario y guardar en otro JAR)
curl -s -b "$JAR2" http://localhost:8080/api/demo/v1/tablero/diccionario | jq '.k // .'
curl -s -b "$JAR2" http://localhost:8080/api/demo/v1/tablero/oferta | head -c 800
curl -s -b "$JAR2" -o /dev/null -w "%{http_code}\n" http://localhost:8080/api/demo/v1/tablero/oferta/export.csv
```

Qué decir: el diccionario declara `k` y la regla de supresión. El CSV incluye el diccionario. Los filtros no cruzan instituciones (`institucionesNoSeCruzan`, commit `63e3917`). Decisión y riesgos en `docs/adr/0011-k-anonimato-tablero.md`: el valor k=5 todavía no está verificado contra una norma.

Estado de las pruebas: `TableroUnitTest` (5), `TableroIntegracionTest` (10), `TableroAgregadosIntegracionTest` (9), y el caso E2E "grupo bajo k=5 aparece suprimido" (ejecutado en los 3 viewports en el run `20261204T044617Z-148172-e2e`, ver `docs/EVIDENCE.md`).

## Minuto 7 a 8: un gate real, con números

Mostrar la ejecución que genera la evidencia. Corre por `scripts/dev.sh`, con lock único y guarda de disco. Tarda varios minutos: en la demo se muestra el resumen, no se espera el log completo.

```sh
make verify
```

Números medidos en HEAD `93d5b96` (run `20261204T044617Z-148172-*`; el gate backend tiene dirty=0, frontend y e2e quedaron con dirty=1 o más por cambios de documentación en el árbol durante la corrida):

- backend: `tests=223`, 0 fallos, 0 errores, 0 skip. Sólo cuenta `*Test` (surefire). Los `*IT` no corren.
- frontend: `tests=188`, 14 archivos de test, vitest.
- e2e: `tests=129`, 123 pasan, 0 fallos, 6 skip. Los skip son por diseño: los casos G01 wizard y G02 se ejecutan sólo en escritorio-1440 (una corrida por base de datos, `test.skip` en `e2e/preinscripcion.g01.spec.ts` y `e2e/inscripcion.g02.spec.ts`).
- compat: **FAIL**, 0 tests coinciden con `*Compat*, *Toba*`. Decirlo en la demo.

Si el resumen no coincide con esos números en el momento de la presentación, mostrar el resumen real.

## Minuto 8 a 9: un flujo de inscripción con idempotencia

Demo recomendada: explicar el contrato, no ejecutar un POST sin el cuerpo verificado.

- Cabecera `Idempotency-Key` obligatoria en `POST /api/demo/v1/inscripcion/solicitudes`, de 1 a 128 caracteres (`docs/adr/0003-idempotencia.md`).
- Misma clave y mismo cuerpo devuelve el mismo resultado sin duplicar: `InscripcionIdempotenciaTest`.
- Cupo con bloqueo de fila (`SELECT ... FOR UPDATE`): `InscripcionConcurrenciaTest` (3 casos).
- **Sobreventa medida con k6 contra un stack levantado: NOT_RUN.** No hay resultados versionados de G03 (`docs/EVIDENCE.md`, G03).

## Minuto 9: lo que no está hecho

Decirlo antes de que se pregunte:

- Sin conexión a sistemas reales. Las fuentes son sintéticas (`FuenteSinteticaAdapter`).
- Araucano exporta contenido de demo, no los archivos oficiales 0, 1, 2, 3 y 13 (el layout no es público).
- SSO OIDC/SAML no está implementado.
- `contracts/` (OpenAPI de `/api/demo/v1`) está vacío.
- Fork de Toba PHP: no existe en este repo.
- Licencia del código propio: Apache License 2.0 (texto en `LICENSE`, decisión registrada en `README.md`). Pendiente: confirmar titular y copyright en `LICENSE`/`NOTICE`, que hoy no nombran titular (ver `docs/legal/PROVENANCE.md`).
- `NotasFlujoIT` y `TicketPipelineIT` no corren en `mvn verify` (NOT_RUN).
- Benchmarks (`docs/BENCHMARKS.md`): sin números válidos.

## Minuto 10: cierre

Próximos pasos, en orden: (1) confirmar titular y copyright de la licencia Apache-2.0 ya aplicada; (2) failsafe para `*IT`; (3) un gate de compat que corra de verdad (hoy FAIL); (4) medición G03 con k6 en un stack propio; (5) contrato OpenAPI en `contracts/`.

Apagar el stack propio al final:

```sh
make demo-down    # baja los contenedores propios sin borrar volúmenes
```

No usar `make reset-demo` en la demo: borra el volumen de la base. Requiere `CONFIRM=yes` y es destructivo.

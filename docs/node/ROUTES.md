# Inventario de rutas del backend Java (baseline para Node)

Estado: inventario estatico generado desde `backend/src/main/java` en el commit base `cf52c29`. No se compilo ni se ejecuto nada: es lectura de anotaciones, firmas, reglas de `SecurityFilterChain` y codigos HTTP en el codigo. Las columnas marcadas como "verificar" no fueron confirmadas por prueba.

Archivo maquina: `docs/node/routes.tsv` (181 filas de datos, 182 lineas con cabecera).

## Cantidades

| Verbo | Rutas |
|---|---:|
| GET | 116 |
| POST | 46 |
| PUT | 11 |
| DELETE | 7 |
| Subtotal endpoints | 180 |
| ANY (fallback Guarani `/guarani/rest/**`) | 1 |
| Total filas | 181 |

Por familia: Guarani compat 83 endpoints (coinciden 1:1 con `RutasGuarani.TODAS`, 83 entradas: 39 v1 + 44 v2) mas el fallback; API propia `/api/demo/v1/*` 97.

Metodo de extraccion: anotaciones de un valor (`@GetMapping("/x")`) y de array (`@GetMapping({"/v1/x", "/v2/x"})`, 7 controladores Guarani). Las anotaciones de array se detectaron en una segunda pasada; una extraccion solo de literales omite las rutas v2 de esos controladores.

## Auth, roles e idempotencia: reglas generales

Fuentes: `acceso/ConfiguracionAcceso.java`, `adaptadores/ConfiguracionAdaptadores.java`, `pagos/PagosSecurityConfig.java`, `notas/NotasActor.java`, `tablero/TableroController.java`, `araucano/AraucanoSesion.java`, `tickets/TicketPipelineController.java`.

- Cadena `acceso` (`securityMatcher` `/api/demo/v1/acceso/**` y `/api/demo/v1/inscripcion/**`): CSRF activo. Publicos: GET `acceso/csrf`, POST `acceso/sesiones`, POST `acceso/recuperaciones`, POST `acceso/recuperaciones/confirmaciones`. `sesion` y `sesiones` (DELETE) autenticadas. `usuarios/**` solo ADMIN. `analisis/**` ANALISTA o ADMIN. Resto de `acceso` denegado (`denyAll`). Sesion expirada responde 401. 403 sin `sendError` (ver ADR de seguridad y commit d70d7e5).
- Cadena `inscripcion/**`: autenticada; el rol ALUMNO se exige en el controlador (403 `rol_no_alumno`).
- Cadena `pagos/webhooks/**`: `permitAll`, CSRF desactivado; la autenticidad es la firma HMAC del sandbox (401 `FIRMA_INVALIDA`).
- Cadena general (`resto`): `anyRequest().authenticated()`. Aplica a notas, catalogo, simulador, tablero, araucano, tickets, interop, preinscripcion, pagos (no webhook), certificados.
- Cadena `adaptadores` (`/guarani/rest/**`): CSRF desactivado; `permitAll` solo para `/guarani/rest/v1/status`, `/info`, `/v2/status`, `/v2/info`; todo lo demas exige Basic con `WWW-Authenticate` (ADR 0015). Fixture de credenciales solo demo.
- Roles usados en codigo: `ROLE_ADMIN`, `ROLE_ANALISTA`, `ROLE_DOCENTE`, `ROLE_ALUMNO`, `ROLE_MAINTAINER`. Tenant como autoridad `INSTITUCION_<id>`.
- Notas (`NotasService`): `crearEscala`, `reabrirActa`, `corregirNota` solo ADMIN; el resto DOCENTE o ADMIN; `actaDeComision` exige docente asignado a la comision (403 `COMISION_NO_ASIGNADA`).
- Idempotencia declarada en codigo: pagos `POST /ordenes` (cabecera `Idempotency-Key` obligatoria, 422 `IDEMPOTENCY_KEY_REUSED`); inscripcion `POST /solicitudes` (cabecera obligatoria, `Idempotent-Replayed: true` en reintento, 409 `idempotencia_en_curso`, 422 cuerpo distinto); interop ingesta (idempotencia por contenido del lote); araucano exportacion (reutiliza por periodo, archivo, layout y codificacion); preinscripcion `enviar` (reenvio devuelve la misma confirmacion); pagos webhook (idempotente por `event_id`); Guarani convocatorias y propuestas (escrituras idempotentes segun comentarios de clase).
- Todo lo demas: idempotencia no declarada. No inferir de un 200.

## Cobertura Guarani: registro contra handlers

Comparacion hecha por verbo + ruta normalizada (variables `{}`): las 83 entradas de `RutasGuarani.TODAS` (39 v1, 44 v2) tienen handler dedicado en codigo, incluidas las v2 que aparecen en anotaciones de array. No hay operacion registrada sin handler. El fallback `resto` solo responde 501 si una ruta registrada no tiene handler; hoy no hay ninguna.

Esto NO prueba compatibilidad:
- Handler presente no equivale a respuesta igual a Java. Falta el oraculo (golden differential) y el contrato de errores/headers.
- El fallback devuelve 404/405/501 con `ProblemDetail` y codigos `COMPAT_*`; Node debe reproducirlos exactos.
- Las rutas `ANY` y `status/info` publicas son la unica excepcion a la regla de Basic.
- Hay codigos 501 solo en el fallback. Si un handler devuelve 501 en el futuro, contarlo como GAP (no PASS).

## Advertencias para el portado

- `ANY /guarani/rest/**` es el fallback; no es una operacion del spec. Debe reproducir status, `ProblemDetail` y codigos `COMPAT_*` exactos.
- Las rutas de API propia (`/api/demo/v1/...`) no cambian. Las de compat no se renombran.
- `GET .../certificados/verificacion` (catalogo) y `GET /guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}`: auth de verificacion publica no confirmada; verificar antes de portar.
- Rutas con rol "por metodo" (tickets, araucano, pagos) requieren leer cada metodo de servicio; esta columna esta marcada como "verificar por metodo" donde no se confirmo.
- Errores: se listan los codigos HTTP que aparecen en el codigo del modulo (`HttpStatus.*`, `ResponseEntity.status`). No es una matriz por ruta; la matriz exacta debe salir de tests de contrato contra Java.
- DTO: se toma el tipo de `@RequestBody` y el tipo de retorno de la firma. Donde la firma ocupa varias lineas, `dto_entrada` puede quedar en `-` aunque exista parametro de path o query.

## Como regenerar

Fuentes de verdad: `rg -n "@(Get|Post|Put|Delete|Patch|Request)Mapping" backend/src/main/java`, las reglas de `SecurityFilterChain` y `RutasGuarani.TODAS`. Cualquier cambio de ruta debe reflejarse en `docs/node/routes.tsv` y en `contracts/demo-v1.yaml` antes de portar.

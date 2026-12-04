# ADR 0021: formato de error de la API

Estado: aceptada (2026-12-04). Describe la decision vigente implementada en `backend-node/src/platform/http/errors.ts`, alineada al oraculo Java `backend/`.

## Contexto

El oraculo Java (Spring Boot 4) no usa un formato de error unico. Hay dos formas en uso:

- Modulos con `ProblemDetail` (RFC 9457): `notas`, `catalogo`, `simulador`, `inscripcion`, `preinscripcion`, `compat`. Responden `application/problem+json`.
- Resto de modulos (`acceso`, `interop`, `tablero`, `tickets`, `pagos`, `araucano`, ...): cuerpo propio `{codigo, mensaje}`.
- Sin sesion (401): cuerpo vacio y sin `Content-Type`, porque Spring Security no escribe cuerpo.

Unificar a un solo formato cambiaria status, cuerpo y headers que consumen clientes existentes (frontend y compat Toba), por lo que la regla de ADR 0016 (punto 11) prohibe el cambio sin ADR y test de consumidor.

## Decision

1. La plataforma Node reproduce el formato por modulo del oraculo; no hay formato global nuevo.
2. Modulos con ProblemDetail: `application/problem+json` con `status`, `title`, `detail`, `instance` (ruta sin query) y `codigo` cuando aplica. `type` se omite cuando vale `about:blank`, como Spring.
3. Resto de modulos: `{ "codigo": "<estable>", "mensaje": "<texto sin detalles internos>" }`.
4. Sin sesion (401): cuerpo vacio y sin `Content-Type`. Sesion expirada responde 401, nunca 200 (leccion `d70d7e5`).
5. Mapa de codigos de estado comunes (400, 401, 403, 404, 405, 409, 413, 415, 429, 500) en `errors.ts`, con mensajes genericos. Ningun stack trace, valor de entrada ni detalle interno en la respuesta.
6. `Retry-After` cuando el status lo requiere (429).

## Consecuencias

- Cualquier cambio de formato por modulo requiere nuevo ADR y test de consumidor (frontend y compat).
- Los tests de contrato deben verificar `Content-Type` y cuerpo del 401 sin sesion.
- Un modulo nuevo elige su formato segun el modulo homologo del oraculo, no por preferencia.

## Verificacion

- Lectura del codigo: `backend-node/src/platform/http/errors.ts` y `cabeceras.ts` (cabecera `Content-Type` por status 401).
- Pendiente: test de contrato que compare cuerpo y headers contra el oraculo Java en el gate diferencial (no re-ejecutado en esta tarea).

## Alternativas descartadas

- Un unico `ProblemDetail` global: rompe clientes de modulos `{codigo, mensaje}`.
- Un unico `{codigo, mensaje}` global: rompe modulos que el oraculo expone como `ProblemDetail`.

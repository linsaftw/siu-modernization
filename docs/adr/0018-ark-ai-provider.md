# ADR 0018: proveedor IA ARK AI en backend-node

Estado: aceptada (2026-12-04). Nota: el numero 0018 ya lo usa `0018-migracion-node-compat-privacidad-testing.md`; este ADR conserva el numero pedido en la tarea y debe renumerarse el coordinador.

## Contexto

La app necesita inferencia de un proveedor externo sin modelos locales. La fuente real es ARK AI (`https://ai.arkflame.com`), repo `ArkFlame/ARK/ark-ai`. Se leyeron el ingreso `src/app/v1/chat/completions/route.ts`, `src/modules/inference/openai-chat-compat.ts`, `src/modules/api/api-key-service.ts`, `src/app/v1/chat/completions/request-shape.ts`, `src/modules/inference/openai-agentic-stream.ts`, `src/app/v1/{search,embeddings}/route.ts` y `docs/json-answer-contract.md`. Los modelos de `config/inference/model-registry.json` son identificadores de proveedor (p. ej. `gemini/gemini-2.5-flash`); no son los nombres publicos que acepta el ingreso.

## Decision

Cliente HTTP propio sobre `fetch` nativo, detras de la interfaz `AiProvider` (`complete`, `stream`) en `backend-node/src/platform/ai/`:

- `ArkAiProvider`: timeout por peticion (en streams, de inactividad: se rearma con cada chunk), cancelacion por `AbortSignal`, backoff exponencial con full jitter, `Retry-After` respetado (si supera el tope de espera, no se reintenta), semaforo FIFO de concurrencia (`cola.ts`).
- Reintentos: solo en 429, 5xx, timeout y error de red. Nunca en 400, 401, 402, 403, 413 ni tras emitir texto en un stream.
- `OfflineAiProvider`: determinista por hash de modelo, mensajes y `jsonMode`. Por defecto en `ARK_AI_PROVIDER=offline`.
- Configuracion por entorno (`configArkDesdeEntorno`, `crearAiProviderDesdeEntorno`). La clave nunca se loguea; los errores nombran la variable, no su valor, y los mensajes de HTTP se sanitizan y se pasan por `redactar`.
- `knowledge/provider/proveedor.ts` conserva `ProveedorIA`, `proveedorOffline` y `ProveedorNoConfigurado`. `KNOWLEDGE_PROVIDER=ark` delega en `ArkAiProvider` mediante `proveedorDesdeAiProvider`.

## Confirmado en el codigo de ARK

- Endpoint: `POST {base}/v1/chat/completions`. `ARK_HOSTED_BASE_URL` de su `.env.example` usa `https://ai.arkflame.com/v1`.
- Auth: header `Authorization: Bearer ark_...`. El prefijo `bearer ` se compara sin distinguir mayusculas. Sin bearer valido, 401.
- Modelos publicos aceptados: `lite`, `flash`, `pro`. Tambien `ark-` como prefijo y sufijos `-latest`, `-m1`. Cualquier otro valor se mapea en silencio a `flash`; el cliente valida antes de enviar.
- Campos aceptados: `model`, `messages`, `tools`, `tool_choice`, `parallel_tool_calls`, `temperature`, `top_p`, `max_tokens`, `max_completion_tokens`, `stop`, `seed`, `frequency_penalty`, `presence_penalty`, `response_format`, `stream`, `stream_options`, `reasoning`, `reasoning_effort`.
- Campos ignorados en silencio: `store`, `user`, `metadata`, `service_tier`, `safety_identifier`, `prompt_cache_key`, `logprobs`, `modalities`, y los internos `use_memory`, `use_web`, `use_tools`, `reasoning_level`, `ark_client`, `ark_mode`, `ark_tools`.
- Rechazados con 400 `ark_unsupported_parameter` que nombra el campo: cualquier otro campo desconocido, `store: true`, `n > 1`, `functions`/`function_call` no vacios, `tool_choice` distinto de `none|auto|required|{type:"function",function:{name}}`, `stop` con mas de 4 secuencias.
- `response_format` se reenvia tal cual. ARK no sube `json_schema` a un proveedor que no lo soporte; el contrato JSON se valida despues de generar.
- Respuesta no streaming: `{id, object:"chat.completion", model, choices:[{index, message:{role, content}, finish_reason}], ark_events, ark_completion}`.
- Streaming: `Content-Type: text/event-stream`, frames `data: {object:"chat.completion.chunk", choices:[{delta:{content}, finish_reason}]}`, terminal `data: [DONE]`. Error dentro del stream: `data: {"error":{"code","message"}}`.
- Errores JSON `{error:{code,message}}`: 400 `invalid_request_error`, 401 `unauthorized`, 402 con uso o cuota, 413 si el body supera el limite, 503 `model_provider_unavailable`, 500 `internal_error`.
- Limite de body del endpoint: `MAX_V1_CHAT_BODY_BYTES`, calculado a partir de `MAX_DATA_URL_CHARS = 36_000_000` por adjunto (maximo 8). Valor final no resuelto en este analisis.
- 429 con `Retry-After: 1` existe en `/v1/search` y `/v1/embeddings` (concurrencia por clave). Lo que confirma el codigo es solo ese caso.

## No confirmado (marcado, no asumido)

- Rate limits del endpoint de chat: el handler de `/v1/chat/completions` no emite 429 ni `Retry-After` en el codigo leido. El cliente reintenta 429 igual por si el proveedor aguas abajo lo devuelve; no hay cifras de cuota.
- Forma exacta del evento de error dentro del stream en el caso real: se toma de `openAiAgenticErrorFrame`. No se confirmo si ARK emite `[DONE]` tras el error; el cliente lanza el error en ese caso.
- Si el endpoint acepta `Accept: text/event-stream` sin excepcion; se envia por ser lo habitual.
- Tope exacto de tokens de salida por modelo para el ingreso publico (depende del `ArkModelProfile` del servidor).
- Comportamiento de `tool_calls` en streaming: el cliente solo extrae `delta.content`; las llamadas a herramientas no se soportan todavia.
- Oraculo Java (`backend/src/main/java`): no contiene cliente de IA; no hubo paridad que verificar.
- Pruebas contra el servicio real: no realizadas. Sin clave real y con datos sinteticos, todo se valida contra un servidor HTTP local falso (`tests/platform/ai/`).

## Consecuencias

- Ningun modulo de negocio depende del proveedor concreto; cambiar a otro proveedor implica una clase nueva que cumpla `AiProvider`.
- Sin dependencias nuevas: `fetch`, `AbortSignal.any` y `node:crypto` son nativos.
- La concurrencia es por proceso. Con varias replicas el limite efectivo se multiplica; si hace falta un limite global, debe medirse antes de introducir un almacen compartido.
- En streams el slot del semaforo se mantiene durante toda la respuesta, incluido el backoff.

## Variables de entorno

Ver `.env.example`: `ARK_AI_PROVIDER` (offline|ark), `ARK_AI_BASE_URL`, `ARK_AI_API_KEY`, `ARK_AI_MODEL` (lite|flash|pro), `ARK_AI_TIMEOUT_MS`, `ARK_AI_MAX_CONCURRENCY`, `ARK_AI_MAX_RETRIES`. `KNOWLEDGE_PROVIDER=ark` requiere las mismas variables.

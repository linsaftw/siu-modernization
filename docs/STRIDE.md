# STRIDE: amenaza -> control -> test

Alcance: API propia `/api/demo/v1/...` y backend Node en `backend-node/src/modules/`. Datos sinteticos unicamente.

Estado de los tests: todo lo marcado `NOT_RUN` no se ejecuto en esta pasada.

| ID | Categoria | Amenaza | Control | Test asociado | Estado |
|---|---|---|---|---|---|
| S-01 | Spoofing | Acceso a rutas protegidas sin sesion | Filtro de seguridad en `acceso` (Java); autenticacion en plugins Node | Tests de `acceso` (Java); pruebas de auth en `backend-node/src/modules/inscripcion` | NOT_RUN |
| S-02 | Spoofing | Sesion expirada aceptada como valida | Respuesta 401 ante sesion expirada (commit `d70d7e5`) | Revisar en `acceso` al cambiar seguridad | NOT_RUN |
| T-01 | Tampering | POST sin token CSRF | Token CSRF y cookie de sesion obligatorios en POST | Tests de inscripcion con token (commit `caccd38`) | NOT_RUN |
| T-02 | Tampering | Migraciones irreversibles | Cada migracion Flyway tiene `U` en `db/rollback/` | Revision de rangos y pares U/V | NOT_RUN |
| R-01 | Repudiation | Operaciones de inscripcion o pago sin trazabilidad | Clave idempotente (ADR 0003) | Pruebas de idempotencia de inscripcion y pagos | NOT_RUN |
| I-01 | Information disclosure | Celdas de tablero con grupos menores a k=5 | Supresion k-anonimato en tablero W02 (commit `59d0a99`, ADR 0011) | Tests de supresion del tablero | NOT_RUN |
| I-02 | Information disclosure | Datos reales en fixtures o logs | Solo datos sinteticos (`CLAUDE.md`, `.env` no versionado) | Revision de fixtures en `fixtures/` | NOT_RUN |
| D-01 | Denial of service | Carrera sobre cupos y sobrecupo | Bloqueo de fila en PostgreSQL en la reserva (commit `7853a9f`) | Prueba de concurrencia de cupos | NOT_RUN |
| D-02 | Denial of service | Reintentos duplicados saturan la operacion | Idempotencia por clave | Pruebas de reintento | NOT_RUN |
| E-01 | Elevation of privilege | Catch-all de seguridad en modulo ajeno que anula `acceso` | Prohibido por regla de cadena de filtros (commit `fdfd673`, ADR 0013) | Revision de cadena de filtros | NOT_RUN |
| E-02 | Elevation of privilege | Bypass de permisos por modificacion de hooks | Hook `guard.sh` bloquea comandos peligrosos; sin bypass en `.claude/settings.json` | `scripts/test-guard.sh` | PASS re-ejecutado 2026-12-04: `scripts/test-guard.sh` 18/18 (12 bloqueos exit 2, 5 permitidos, entrada no JSON bloquea) |

## Modulos knowledge, ARK AI y compat Basic (backend-node, revision de codigo 2026-12-04)

Revision estatica del codigo (lectura de `backend-node/src/`). No se ejecutaron tests en esta pasada. Estados: `CODIGO_OK` = control presente y leido; `PARCIAL` = control presente con hueco; `SIN_CONTROL` = no hay control efectivo en el camino de ejecucion.

| ID | Categoria | Amenaza | Control (archivo) | Test asociado | Estado |
|---|---|---|---|---|---|
| S-03 | Spoofing | Acceso con credenciales Basic adivinadas o filtradas en `/guarani/rest` | `compat/auth/basic.ts`: fail closed sin `COMPAT_BASIC_USUARIO/CLAVE`; comparacion con `timingSafeEqual` sobre digests SHA-256 | Pendiente: prueba de 401 sin config y con credencial incorrecta | PARCIAL: no vi limitador de intentos en `compat/index.ts` (solo 401 con `WWW-Authenticate`); Basic viaja en claro salvo TLS delante |
| S-04 | Spoofing | Credencial Basic por defecto en despliegue | Sin valor por defecto (`credencialesDesdeEntorno` devuelve `undefined`) | Pendiente | CODIGO_OK |
| T-03 | Tampering | Inyeccion SQL en consultas de knowledge y compat | SQL nativo con `$n` (regla `backend-node.md`) | Revision de consultas `knowledge/repositorio.ts` y `compat/store/*` | PARCIAL: no revisado linea a linea en esta pasada |
| T-04 | Tampering | Instrucciones maliciosas en fuentes recuperadas por el RAG (prompt injection) | `knowledge/recuperacion.ts` instruye al modelo a tratar el contenido de fuentes como datos | Pendiente: caso de ataque con fuente hostil | PARCIAL: solo mitigacion por instruccion de prompt, sin filtro ni separacion estructural verificada |
| I-03 | Information disclosure | Fuga de la API key de ARK AI en errores o logs | `platform/ai/arkProvider.ts`: la clave va solo en `Authorization: Bearer`; `sanitizarMensaje` reemplaza la clave por `[REDACTED]` en mensajes de error | Pendiente: test que fuerza error HTTP con clave conocida | CODIGO_OK (verificado en lectura) |
| I-04 | Information disclosure | Datos personales de aportes publicados en memoria colectiva | Bloqueo previo `PII_BLOQUEADA` con dos detectores: `knowledge/pii.ts` (usado en `knowledge/index.ts:249`) y `knowledge/memoria/aportes.ts` (usado en `aportes.ts:66`) | Pendiente | PARCIAL: dos heuristicas distintas (los patrones no son iguales); el de `pii.ts` no tiene validacion de DNI ni de CUIT con digito verificador |
| I-05 | Information disclosure | Celdas de memoria o busqueda que revelan terceros por debajo de k | No hay regla de k en knowledge (solo en tablero W02) | - | SIN_CONTROL (no aplica hoy; revisar si la busqueda agrega por grupo) |
| S-05 | Spoofing / SSRF | Ingesta de URLs internas (metadata cloud, localhost, IP privada) | `knowledge/ingesta/ssrf.ts`: allowlist de 3 hosts, https, sin credenciales, puerto 443 | `tests/qa/contrato-seguridad.test.ts` (no ejecutado) | PARCIAL: `validarUrlSaliente` no tiene llamadores en `modules/knowledge` fuera de su re-export en `fuentes/cliente.ts`; no hay `fetch` saliente en el modulo. El control existe pero aun no esta en el camino de ejecucion. No valida IP resuelta (DNS rebinding) |
| D-03 | Denial of service | Costo y saturacion de ARK AI por abuso | `arkProvider.ts`: timeout (`Plazo`), `AbortSignal`, backoff con jitter, `Semaforo` de concurrencia; `knowledge/index.ts:148` cuota diaria por tenant (429) | Pendiente: prueba de cuota y de timeout con `fetchImpl` inyectado | CODIGO_OK (cuota y concurrencia leidas); sin medicion |
| D-04 | Denial of service | Consumo de cuota por tenant ajeno | Cuota diaria por `tenantId` en `repositorio.consumirCuotaDiaria` | Pendiente | PARCIAL: la cuota es por tenant, no por usuario |
| E-03 | Elevation of privilege | Fuga de contenido entre scopes de knowledge | `knowledge/acl/alcance.ts` y `repositorio.ts` filtran por scope | Pendiente: prueba cruzada de scopes | PARCIAL: no verificado en esta pasada |
| E-04 | Elevation of privilege | Acceso a `/guarani/rest` por otro modulo que monte rutas sin Basic | `compat/index.ts` protege el namespace con `verificarBasic` (401 sin credencial) | Pendiente | CODIGO_OK en el namespace; depende de que ningun modulo ajeno monte bajo `/guarani/rest` |
| R-02 | Repudiation | Sin trazabilidad de consultas a ARK AI | Sin auditoria de llamadas (solo cuota en `kn_usage`) | - | SIN_CONTROL |

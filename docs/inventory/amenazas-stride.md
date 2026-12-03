# Modelo de amenazas STRIDE y checklist OWASP ASVS - demo de arquitectura (SPEC 4.2)

Estado: borrador de diseño. No hay código de aplicación en el repo a la fecha: en la raíz sólo aparecen `docs/`, `specs/`, `upstream/` y `.artifacts/`. Por eso cada control figura como **requerido** y cada prueba como **pendiente**. Ningún ítem se marca como cumplido.

Datos: todo el modelo usa datos ficticios y sandbox. No se procesan datos personales reales, no hay scraping detrás de autenticación y no se conecta a sistemas institucionales reales.

Referencias de gate: los nombres salen de la tabla de SPEC sección 7 (la tabla no tiene IDs numéricos). Los IDs de journey (G01-G07, A01, W01-W03, E01, AI01) son los de SPEC sección 5.

---

## 1. Alcance y componentes

Arquitectura según SPEC 4.2: monolito modular Java 25 LTS + Spring Boot, SPA React + TypeScript + Vite (BFF), PostgreSQL con Flyway, multi-institución (tenancy), API propia bajo `/api/demo/v1`, autenticación local con roles alumno, docente, administrador y analista, y sandbox de pagos.

| Código | Componente | Límite de confianza |
|---|---|---|
| SPA | SPA React/Vite + BFF (cookie de sesión HTTP-only) | Navegador no confiable |
| API | Spring Boot, `/api/demo/v1`, validación de DTO y autorización en servidor | Frontera de confianza principal |
| AUTH | Autenticación local demo; SSO OIDC/SAML futuro, deshabilitado por defecto | Credenciales y tokens |
| REC | Recuperación de clave (G04) | Canal de correo simulado |
| INS | Inscripción idempotente y cupos (G02, G03) | Concurrencia sobre DB |
| PAY | Sandbox de pago extranjero con fixture (E01) | Webhook entrante no confiable |
| IO | Importación/exportación: Araucano (A01), agregados (W01, W02) | Archivos y CSV no confiables |
| DB | PostgreSQL, datos de varias instituciones sintéticas | Aislamiento por `institution_id` |
| OPS | Docker Compose, CI, secretos, logs, métricas | Operación y cadena de suministro |
| ADP | Adaptadores legacy (Guaraní, Araucano, Mapuche, Pilagá, Kolla, SUDOCU, SQ) | Desactivados por defecto; sin conexión real |

Supuestos: la "institución" es el tenant. El `institution_id` sale de la sesión o de la membresía del usuario, nunca de una elección libre del cliente. Los adaptadores legacy están apagados y no hay tráfico con sistemas reales.

---

## 2. Matriz STRIDE

Convención de IDs: `S` spoofing, `T` tampering, `R` repudiation, `I` information disclosure, `D` denial of service, `E` elevation of privilege. Cada amenaza tiene un test (ID `TST-…`) que debe existir antes de dar el gate por cerrado.

### 2.1 Spoofing (suplantación)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| S-01 | AUTH | Credential stuffing o fuerza bruta contra el login demo | Límite por cuenta e IP, bloqueo temporal, mensaje de error genérico, hash de contraseña con función aprobada (Argon2id o bcrypt, parámetros fijados) | TST-S01: 50 intentos fallidos sobre una cuenta ficticia → bloqueo o 429; respuesta idéntica para usuario existente e inexistente | API/integración; Seguridad |
| S-02 | AUTH | SSO futuro acepta un ID token o SAML assertion sin validar firma, `iss`, `aud`, `exp` o nonce | Lista blanca de issuers por institución; validación completa; SSO desactivado sin autorización explícita | TST-S02: token con firma inválida, `aud` ajena o `exp` vencido → rechazo sin crear sesión (IdP de prueba local) | Seguridad |
| S-03 | REC | Host header injection: el enlace de recuperación apunta a un dominio controlado por el atacante | La URL base sale de configuración, nunca del request | TST-S03: request con `Host: evil.example` → el enlace generado usa la base configurada | API/integración; E2E/UI G04 |
| S-04 | PAY | Webhook de pago falso que acredita una orden | Firma HMAC del sandbox, ventana de timestamp, secreto en env o secret store | TST-S04: firma inválida o ausente → 401 y cero filas escritas en pagos/conciliación | API/integración; Seguridad |
| S-05 | AUTH | Session fixation: el ID de sesión previo al login queda activo | Regenerar ID de sesión en login y en cambio de privilegios | TST-S05: el ID de cookie cambia tras login; el ID viejo no autentica | Seguridad; E2E/UI |

### 2.2 Tampering (alteración)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| T-01 | API, DB | IDOR cruzado entre instituciones: el alumno de A modifica un registro de B cambiando `institution_id` o el ID del recurso | Tenant derivado de la sesión; filtro de tenant obligatorio en repositorios; respuesta 404 para recursos ajenos | TST-T01: usuario de institución A hace PATCH/DELETE sobre recurso de B → 404 y verificación en DB de que nada cambió | Seguridad; API/integración |
| T-02 | INS | El cliente envía precio, cupo o estado de inscripción | Reglas sólo en servidor; importes en `BigDecimal`; campos de negocio no bindeables desde el cliente | TST-T02: payload con `price=0` o `seatsLeft=999` → ignorado o 400; cálculo del servidor verificado | Unit/property; API/integración |
| T-03 | IO | CSV de importación con valores fuera de esquema, duplicados o celdas maliciosas | Validación por esquema con allowlist, cuarentena (W01), límites de tamaño y filas, transacción por lote | TST-T03: fixture con 20 filas inválidas → quarantine, cero escrituras parciales, errores accionables | Datos; API/integración; W01 |
| T-04 | PAY | Replay de evento de pago o monto del webhook distinto del de la orden | Idempotencia por `event_id` único; comparar monto y moneda con la orden; rechazar diferencias | TST-T04: mismo evento 5 veces → una sola conciliación; monto alterado → rechazo y alerta | API/integración; Datos (conciliación) |
| T-05 | REC | Reuso o predicción del token de recuperación | Token aleatorio de al menos 256 bits; se guarda sólo su hash; un solo uso; expiración corta parametrizable (propuesta: 15 min) | TST-T05: reuso → 4xx; token vencido → rechazo; token adivinado (secuencia) → rechazo | API/integración; E2E/UI G04 |
| T-06 | IO | Inyección de fórmulas en CSV de exportación (`=`, `+`, `-`, `@`, tab, CR) | Escapar celdas que empiezan con esos caracteres (prefijo de apóstrofe o rechazo) | TST-T06: export de `=HYPERLINK(...)` → celda escapada; el archivo abre como texto en pruebas con parser CSV | Seguridad; Datos; W02 |
| T-07 | SPA, API | CSRF: POST de inscripción desde otro origen con la cookie de sesión | Cookie `SameSite=Lax` o `Strict`, token CSRF en métodos que cambian estado, verificación de `Origin` | TST-T07: POST cross-origin con cookie válida → 403; POST con token correcto → 2xx | Seguridad; API/integración; E2E/UI |
| T-08 | SPA, API | CORS con origen reflejado y credenciales habilitadas | Allowlist explícita de orígenes; sin comodín con credenciales | TST-T08: `Origin: https://evil.example` → sin `Access-Control-Allow-Origin` | Seguridad |
| T-09 | OPS | Dependencia comprometida o versión flotante (`latest`) | Locks fijados (Maven Wrapper, npm ci, lock), SBOM CycloneDX, auditoría de dependencias y licencias | TST-T09: build reproducible en equipo limpio; auditoría sin críticas o altas sin mitigación documentada | Compilación/reproducibilidad; Seguridad |
| T-10 | OPS | Secretos en repo, imagen o log | Secretos en env o secret store; secret scan en CI; imágenes fijadas | TST-T10: secret scan sin hallazgos; `docker history` sin secretos | Seguridad |
| T-11 | INS | Reintento del cliente tras timeout con la misma idempotency key pero distinto cuerpo | Hash del cuerpo guardado con la key; mismo cuerpo → mismo resultado; distinto cuerpo → 422 | TST-T11: misma key y cuerpo → un solo registro y misma respuesta; cuerpo distinto → 422 | API/integración; G02 |

### 2.3 Repudiation (repudio)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| R-01 | INS, OPS | No hay trazabilidad de correcciones de notas o inscripciones | Audit trail append-only con actor, tenant, antes y después, motivo y timestamp; el rol de aplicación no tiene UPDATE ni DELETE sobre la tabla | TST-R01: corrección de nota genera fila de auditoría; UPDATE/DELETE desde el rol de app falla | Datos; G06 |
| R-02 | PAY | Pago sin recibo verificable | Recibo con identificador estable y hash del contenido; conciliación contable | TST-R02: el recibo se regenera idéntico desde la orden; hash coincide | E2E/UI E01; Datos |
| R-03 | AUTH, OPS | Acciones de administrador sin registro | Log estructurado con actor, tenant y request ID, sin PII ni tokens | TST-R03: acción admin produce evento; búsqueda en logs no encuentra DNI, correo ni token de prueba | Seguridad; Regresión operacional |

### 2.4 Information disclosure (divulgación)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| I-01 | DB, API | Datos cruzados entre instituciones en listados, búsquedas, agregados o caché | Filtro de tenant en toda consulta; claves de caché con tenant; pruebas de arquitectura que fallan ante consultas sin tenant | TST-I01: listados, búsqueda y W02 con dos instituciones sintéticas → cero filas cruzadas | Seguridad; API/integración |
| I-02 | REC, AUTH | Enumeración de usuarios por mensaje, código de estado o tiempo de respuesta | Respuesta uniforme; tiempos parejos (hash en ambos caminos) | TST-I02: cuenta existente vs inexistente → mismo status y body; diferencia de latencia p95 dentro del umbral fijado | Seguridad; E2E/UI G04 |
| I-03 | IO, W02 | Agregados con grupos pequeños que identifican a una persona | Supresión de grupos menores a k (propuesta k=5, parametrizable) | TST-I03: grupo de 1 a 4 personas → suprimido en API y CSV | Datos; E2E/UI W02 |
| I-04 | API, OPS | Stack traces, versiones de servidor o PII en errores y logs | ProblemDetail sin stack; header `Server` removido; logs sin PII | TST-I04: forzar 500 → cuerpo genérico; scan de logs sin PII | Seguridad |
| I-05 | IO, OPS | Fixtures con datos que parecen reales | Fixtures marcados (prefijo SYN, dominios reservados); escaneo que falla ante campos no marcados | TST-I05: escaneo de fixtures sin hallazgos; fixture sin marca → build rojo | Seguridad; Datos |
| I-06 | DB | Backups o restauraciones sin cifrar o con retención indefinida | Backup cifrado, retención definida, restauración probada | TST-I06: restore de fixture con verificación de cifrado y de política de retención | Regresión operacional; Datos |
| I-07 | SPA | Datos sensibles en almacenamiento del navegador o en caché HTTP | Sin tokens en `localStorage`; `Cache-Control: no-store` en respuestas personales | TST-I07: inspección de storage tras login y logout; header de respuestas personales | Seguridad; E2E/UI |

### 2.5 Denial of service (denegación)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| D-01 | INS | Ráfaga de inscripciones sobre el último cupo: bloqueos largos o deadlocks | Orden fijo de bloqueo, `lock_timeout` y statement timeout, reintento acotado, rate limit | TST-D01: 100 peticiones concurrentes sobre el último cupo; 0 sobreventa; sin deadlock; p50/p95/p99 registrados | Rendimiento (G03); API/integración |
| D-02 | IO | Archivo que descomprime a un tamaño enorme (zip bomb) o CSV gigante | Límite de tamaño comprimido y descomprimido, ratio máximo, streaming | TST-D02: archivo con ratio excesivo → rechazo temprano, memoria acotada | Seguridad; Rendimiento |
| D-03 | API | Paginación sin tope (`size=100000`) | Tamaño de página máximo (propuesta 100) | TST-D03: `size=100000` → 400 con mensaje claro | API/integración |
| D-04 | DB, W02 | Consulta de tablero sin índice que degrada toda la base | Índices revisados con plan de ejecución; límite de rango temporal | TST-D04: plan de ejecución sin scan secuencial sobre tablas grandes del dataset | Rendimiento |
| D-05 | AUTH | Abuso de recuperación para saturar el correo simulado | Rate limit por cuenta y por IP en REC | TST-D05: 20 solicitudes seguidas → límite aplicado; sin envío extra | API/integración; G04 |

### 2.6 Elevation of privilege (escalada de privilegios)

| ID | Comp. | Escenario | Control requerido | Test | Gate |
|---|---|---|---|---|---|
| E-01 | API | Alumno llama endpoints de docente o administrador (escalada vertical) | Autorización en servidor por rol y por recurso; denegar por defecto | TST-E01: matriz rol × endpoint generada desde OpenAPI; sólo las combinaciones permitidas responden 2xx | Seguridad; API/integración |
| E-02 | AUTH, API | Mass assignment: el cliente envía `role=admin` en perfil o registro | DTOs sin campos de rol; sin binding directo a entidades | TST-E02: PATCH con `role=admin` → campo ignorado o 403; rol sin cambios en DB | API/integración |
| E-03 | IO | Path traversal con nombre de archivo importado o descargado | Nombre de archivo generado por el servidor; el nombre del cliente nunca forma rutas | TST-E03: nombre `../../x` → rechazo; ruta resuelta dentro del directorio permitido | Seguridad |
| E-04 | SPA | XSS almacenado en apellido, comentario o motivo de corrección | Escape de React; prohibido `dangerouslySetInnerHTML` con datos de usuario; CSP sin `unsafe-inline` | TST-E04: payload XSS en campos → sin ejecución (sin diálogo, sin request a dominio externo) y CSP sin violaciones | E2E/UI; Seguridad |
| E-05 | DB | La aplicación corre con usuario superuser o puede alterar esquema en runtime | Usuario de aplicación sin privilegios de DDL; migraciones con usuario separado (Flyway) | TST-E05: el rol de aplicación falla al crear tabla o alterar esquema | Seguridad; Regresión operacional |
| E-06 | PAY | Un estudiante acredita pago o cambia estado de orden por API | Endpoints de conciliación sólo para rol de sistema; firma del webhook (ver S-04) | TST-E06: alumno con token válido → 403 en conciliación | API/integración; Seguridad |

---

## 3. Checklist OWASP ASVS

Numeración de referencia: ASVS 4.0.3 (capítulos V1-V14). Las cifras se dan a nivel de capítulo o requisito, y deben verificarse contra el texto oficial de la versión que se fije antes de cerrar el gate (ver gaps). Columna "Nivel": propuesta de nivel L1 para toda la demo, L2 para autenticación, sesiones y control de acceso.

| Capítulo | Requisito (resumen) | Aplicación en la demo | Test | Gate | Estado |
|---|---|---|---|---|---|
| V1 Arquitectura | Control de acceso aplicado en la capa de servicio confiable (1.4.1) | Autorización en la API, no sólo en la SPA | TST-E01 | Seguridad | pendiente |
| V1 Arquitectura | SDLC seguro y modelado de amenazas documentado (1.1.x) | Este documento, mantenido por release | Revisión de documento | Seguridad | pendiente |
| V2 Autenticación | Contraseñas de al menos 12 caracteres (2.1.1) | Credenciales ficticias con política de longitud | Test unitario de política | Unit/property | pendiente |
| V2 Autenticación | Contraseñas comunes rechazadas (2.1.7) | Lista local de contraseñas comunes; sin consultas a servicios externos | Test unitario | Unit/property | pendiente |
| V2 Autenticación | Protección contra automatización (2.2.1) | Rate limit y bloqueo | TST-S01, TST-D05 | API/integración | pendiente |
| V2 Autenticación | Almacenamiento con función de hash aprobada (2.4.1) | Argon2id o bcrypt con parámetros fijados y documentados | Test de configuración | Seguridad | pendiente |
| V2 Autenticación | Recuperación de credenciales sin revelar existencia de cuenta ni secretos (V2.5) | Token de un uso, expiración, respuesta uniforme | TST-S03, TST-T05, TST-I02 | API/integración; E2E/UI G04 | pendiente |
| V3 Gestión de sesión | Nuevo ID de sesión tras login (3.2.1) | Regeneración en login y cambio de privilegio | TST-S05 | Seguridad | pendiente |
| V3 Gestión de sesión | Cierre y expiración invalidan la sesión en servidor (3.3.x) | Logout invalida; reset de clave invalida sesiones previas | Test de integración | API/integración | pendiente |
| V3 Gestión de sesión | Cookie con `Secure`, `HttpOnly` y `SameSite` (3.4.x) | Cookie de sesión del BFF con los tres atributos | Test de headers | Seguridad | pendiente |
| V4 Control de acceso | Denegar por defecto y verificar en servidor (4.1.x) | Matriz rol × recurso | TST-E01 | Seguridad | pendiente |
| V4 Control de acceso | Usuario no modifica sus atributos de autorización (4.1.2) | Rol y tenant no son campos editables | TST-E02 | API/integración | pendiente |
| V4 Control de acceso | Protección contra IDOR (4.2.1) | Tenant y propiedad del recurso en cada operación | TST-T01 | Seguridad | pendiente |
| V4 Control de acceso | Protección CSRF en operaciones que cambian estado (4.2.2) | Token CSRF y verificación de `Origin` | TST-T07 | Seguridad | pendiente |
| V5 Validación | Validación positiva por esquema (5.1.3) | DTOs con allowlist; importaciones con esquema | TST-T03 | API/integración; Datos | pendiente |
| V5 Validación | Consultas parametrizadas (5.3.x) | JDBC/JPA sin concatenación; revisión por SAST | Test de SAST y de inyección | Seguridad | pendiente |
| V5 Validación | Codificación de salida y CSV seguro (5.3.x) | Escape de React; escape de fórmulas CSV | TST-E04, TST-T06 | E2E/UI; Seguridad | pendiente |
| V6 Criptografía | Algoritmos aprobados y gestión de claves fuera del código (6.2.x, 6.4.x) | Secretos en env o secret store; sin claves en repo | TST-T10 | Seguridad | pendiente |
| V7 Logging | Sin datos sensibles en logs (7.1.x) | Logs sin PII, sin tokens, sin cuerpos completos | TST-R03, TST-I04 | Seguridad | pendiente |
| V7 Logging | Eventos de seguridad registrados (7.2.x) | Login fallido, bloqueo, acción admin, webhook inválido | TST-R03 | Seguridad; Regresión operacional | pendiente |
| V8 Protección de datos | Datos sensibles en caché y almacenamiento del cliente (8.2.x, 8.3.x) | `no-store`; sin tokens en storage | TST-I07 | Seguridad; E2E/UI | pendiente |
| V9 Comunicación | TLS para todo el tráfico fuera de local (9.1.x) | Demo local sin TLS documentado; prod exige TLS en el proxy | Revisión de configuración | Regresión operacional | pendiente |
| V10 Código y dependencias | Integridad de dependencias y de build (10.3.x) | Locks, SBOM, auditoría | TST-T09 | Compilación/reproducibilidad; Seguridad | pendiente |
| V11 Lógica de negocio | Límites y concurrencia en flujos de negocio (11.1.x) | Cupos sin sobreventa; idempotencia | TST-D01, TST-T11 | Rendimiento (G03); API/integración | pendiente |
| V12 Archivos | Límites de tamaño, validación de contenido y nombres (12.1.x, 12.2.x, 12.3.x) | Importación con límites; nombre generado | TST-D02, TST-E03 | Seguridad | pendiente |
| V13 API | Autenticación y autorización de la API en cada endpoint (13.1.x, 13.2.x) | API bajo `/api/demo/v1` con autorización por endpoint | TST-E01 | API/integración | pendiente |
| V13 API | Validación del contrato OpenAPI (13.x) | OpenAPI validator en CI | Validación de contrato | Diferencial; API/integración | pendiente |
| V14 Configuración | Build reproducible y dependencias sin versiones flotantes (14.1.x, 14.2.x) | Versiones fijadas; `make verify` en equipo limpio | Build limpio | Compilación/reproducibilidad | pendiente |
| V14 Configuración | Información mínima en errores y headers (14.3.x) | ProblemDetail; sin `Server` | TST-I04 | Seguridad | pendiente |
| V14 Configuración | Headers HTTP de seguridad (14.4.x): CSP, `X-Content-Type-Options`, `frame-ancestors`, HSTS en prod | Configurados en el BFF y el proxy | Test de headers | Seguridad; E2E/UI | pendiente |
| V14 Configuración | Validación de `Origin` y CORS (14.5.x) | Allowlist | TST-T08 | Seguridad | pendiente |

---

## 4. Cobertura por gate (SPEC sección 7)

| Gate | Amenazas o controles que cubre | Estado |
|---|---|---|
| Compilación/reproducibilidad | T-09, V10, V14 (build) | pendiente |
| Unit/property | T-02, V2 (política de contraseñas) | pendiente |
| Diferencial | Contratos OpenAPI v1/v2 frente a baseline (sin amenaza propia; evita regresión de autorización en adaptadores) | pendiente |
| API/integración | S-01, S-02, S-03, S-04, T-01, T-03, T-04, T-05, T-07, T-11, D-03, D-05, E-02, E-06, V2, V3, V4, V11, V13 | pendiente |
| E2E/UI | S-05, I-07, E-04, T-07, R-02, I-03, V5, V14 headers, G04 | pendiente |
| Seguridad | S-01, S-02, S-05, S-04, T-01, T-06, T-08, T-10, I-01, I-02, I-04, I-05, D-02, E-01, E-03, E-04, E-05, R-03 y todo V1, V3, V4, V5, V6, V7, V8, V12, V14 | pendiente |
| Datos | T-03, T-04, R-01, R-02, I-03, I-05, I-06 | pendiente |
| Rendimiento | D-01, D-02, D-04 | pendiente |
| Regresión operacional | I-06, E-05, R-03, V9 | pendiente |

Gate de seguridad de SPEC: cero vulnerabilidades críticas o altas sin mitigación documentada o revisión. Este modelo no da ninguna mitigación aceptada todavía.

---

## 5. Gaps abiertos

1. Sin código ni infraestructura en el repo: los tests son especificación pendiente, no evidencia. El estado "pendiente" debe convertirse en ejecución real antes de cualquier reporte de cumplimiento.
2. Versión de ASVS sin fijar (4.0.3 o 5.0). La numeración del capítulo 3 debe verificarse contra el texto oficial; no se verificó en este run.
3. Gates sin ID numérico en SPEC sección 7: aquí se usan nombres de fila. Conviene que SPEC asigne IDs estables.
4. Decisiones de valor pendientes de aprobación: algoritmo y parámetros de hash, expiración del token de recuperación (propuesta 15 min), umbral k de supresión (propuesta 5), tamaño máximo de página (propuesta 100), límites de rate limit.
5. Proveedor de pagos sandbox no definido: el formato de firma del webhook (S-04, T-04) es hipotético hasta elegirlo.
6. SSO OIDC/SAML: sin acceso autorizado, sólo se modela con IdP de prueba local (S-02).
7. SAST/CodeQL: disponibilidad para el lenguaje y el stack no confirmada.
8. Adaptadores legacy: si alguno reutiliza código de repos clase B de `docs/sources.yml` (sin licencia explícita), el modelo de amenazas no cubre el riesgo de licencia; sólo se usan como referencia de lectura.
9. Sin diagrama de flujo de datos formal: los límites de confianza de la sección 1 son una descripción textual. Conviene un DFD con los flujos SPA→BFF→API→DB y webhook→API.
10. Pruebas dinámicas: sólo en entorno local, con datos sintéticos (SPEC sección 7). No hay entorno de pruebas definido todavía.

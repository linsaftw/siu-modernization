# Gate de seguridad 2026-12-04

SHA: 5a7de3341656e310873f8f5e2d8078d4adef1e08 (árbol con cambios sin commit ajenos en compat/handlers/v2 y dist-h2v2; no tocados)

## 1. Comandos y exits

| Comando | Exit | Resultado |
|---|---|---|
| `scripts/security/scan.sh all` | 0 | SBOM backend-node 168 componentes, frontend 161; licencias 329 filas; secretos por conteo |
| `npm audit --omit=dev` (backend-node) | 0 | 0 vulnerabilidades (info/low/moderate/high/critical = 0) |
| `npm audit` (frontend) | 0 | 0 vulnerabilidades |
| `flock heavy.lock npx vitest run tests/seguridad/amenazas-stride.test.ts` (primera pasada) | 2 | 18 pasan, 1 falla (gap TAB/CR en tablero, ver hallazgo H-1) |
| Segunda pasada con `it.fails` para H-1 | NO VERIFICADO | El proceso quedo esperando `heavy.lock` (lo sostiene otra ola); se sembro en background y no termino en la sesion |

Herramientas (pasada 2026-12-04, binarios oficiales de GitHub Releases en `/run/media/linsaftw/SDD/work/tools/seguridad-bin/`, fuera del repo):

| Herramienta | Version | Comando | Exit | Resultado |
|---|---|---|---|---|
| gitleaks | 8.30.1 | `gitleaks detect --no-git --source . --exit-code 0` | 0 | 14 hallazgos, todos `generic-api-key`/`curl-auth-user` en codigo y `upstream/` (ver seccion 4; sin valores) |
| osv-scanner | 2.7.1 | `osv-scanner scan source -L backend-node/package-lock.json` | 1 (vulns) | 3 paquetes, 4 IDs (ver seccion 2) |
| osv-scanner | 2.7.1 | `osv-scanner scan source -L frontend/package-lock.json` | 0 | 0 vulnerabilidades |
| syft | 1.57.2 | `syft scan dir:backend-node -o cyclonedx-json=docs/sbom/backend-node.syft.cdx.json` | 0 | SBOM CycloneDX 1.x generado, 245 componentes |
| syft | 1.57.2 | `syft scan dir:frontend -o cyclonedx-json=docs/sbom/frontend.syft.cdx.json` | 0 | SBOM CycloneDX generado |

Las herramientas `trufflehog` y `cyclonedx` siguen sin instalar (NO VERIFICADO). El escaneo de secretos de `scripts/security/scan.sh` usa `rg` con patrones propios; gitleaks es la segunda fuente.

## 1b. Pasada 2026-12-04 (STRIDE H-2, H-4, licencias)

- gitleaks escaneo el arbol con `--no-git` excluyendo `.artifacts` y `node_modules` (el filtro de dist-* no se aplico a `dist-h2v2/`, que aparece con `generic-api-key` en un test compilado). Ningun hallazgo nuevo fuera de los ya clasificados en la seccion 4.
- Ver seccion 2 para OSV y seccion 3 para licencias UNKNOWN resueltas.

## 2. Vulnerabilidades

- Backend-node (prod): 0 critical, 0 high, 0 moderate, 0 low.
- Frontend (incluye dev): 0 en todas las severidades.
- Limite: `npm audit` depende del registro; no se cruzo con OSV ni con Maven (backend Java: NO VERIFICADO, sin `mvn` en esta pasada).
- OSV sobre `backend-node/package-lock.json` (exit 1 = hay vulnerabilidades, no error de ejecucion). Solo dev-deps de Vitest, no runtime de produccion:
  - `vitest@3.2.7`: GHSA-82fw-gwwq-j7x9
  - `@vitest/mocker@3.2.7`: GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8
  - `tinypool@1.1.1`: GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr
  - Accion: subir vitest a la version parcheada. Dependencia en `package.json`: lo edita solo el coordinador (`docs/swarm/deps-requests.md`). NO VERIFICADO que `npm audit` lo reporte (la pasada previa dio 0): discrepancia entre `npm audit` y OSV a revisar.
- OSV sobre `frontend/package-lock.json`: 0.

## 3. Licencias

- `docs/LICENSES.md` regenerado. Sin GPL/AGPL/SSPL en backend-node.
- Frontend: MPL-2.0 (axe-core, lightningcss) solo en dependencias de build o prueba; el script lo marca como copyleft debil. No es incompatible con un producto cerrado si no se modifica el archivo MPL.
- Componentes con licencia `UNKNOWN`: `docs/LICENSES.md` no contiene ninguna fila UNKNOWN (tabla vacia) y los SBOM CycloneDX existentes (`backend-node.cdx.json`, `frontend.cdx.json`, `*-bom.cdx.json`) tampoco. Revision directa de `node_modules/*/package.json` (profundidad 3):
  - Sin licencia declarada, resueltos leyendo su paquete raiz: `secure-json-parse@4.1.1` BSD-3-Clause (LICENSE), `safe-stable-stringify@2.5.0` MIT, `bcryptjs@3.0.3` BSD-3-Clause, `vite@7.3.8` MIT (LICENSE.md), `nanoid@3.3.20` MIT.
  - Los demas `package.json` sin licencia son marcadores de tipo anidados (`esm/`, `umd/`, `types/`, `async/`, `url-alphabet/`, `non-secure/`) dentro de paquetes ya listados; no son paquetes distintos.
  - Resultado: 0 licencias UNKNOWN reales. Ninguna incompatible con el producto cerrado.

## 4. Secretos (conteos, sin valores)

- aws-access-key, private-key, github-token, slack-token, jwt: 0 archivos.
- db-url-con-clave: 6 archivos. Revisados con valor enmascarado: `docs/SECURITY.md:180` (ejemplo `usuario:***`), `scripts/bench/runtime-bench.mjs:23` (`bench`), `tests/helpers/config.ts:12` y `tests/platform/config.test.ts:4` (`demo`), y dos copias en `dist-h2v2/` (artefacto de build, no versionar). Todas son credenciales sinteticas de desarrollo.
- generic-asignacion: 17 archivos, falsos positivos por nombres de variable (lo indica el propio script).
- Ningun secreto real encontrado. `.env` (ignorado por git) no se leyo.

## 5. STRIDE: pruebas nuevas

Archivo: `backend-node/tests/seguridad/amenazas-stride.test.ts` (19 casos).

| Amenaza | Cobertura |
|---|---|
| S-03 / S-04 Basic fail closed | sin config => `sin_configurar`; credencial mala rechazada; sin config por defecto |
| T-01 CSRF | POST sin token o token distinto => 403; GET exento |
| R-01 / I-01 webhook HMAC | firma valida; cuerpo alterado; secreto vacio fail closed; replay fuera de 300 s; firma mal formada |
| S-05 SSRF | host allowlist; metadata 169.254.169.254, localhost, IP privada; http, credenciales, puerto != 443 |
| I-03 redaccion ARK | Bearer, api_key y sk- censurados |
| I-04 PII | correo, CUIL, DNI detectados; texto limpio no marcado |
| T/E CSV | planning neutraliza = + - @ TAB CR; tablero neutraliza = + - @ |

Pruebas ya existentes que no se duplicaron: `tests/qa/csv-injection.test.ts`, `tests/qa/k-supresion.test.ts`, `tests/qa/contrato-seguridad.test.ts`.

Resultado primera pasada: 18 de 19 pasan. El caso fallido era el de TAB/CR en tablero (H-1); se convirtio en `it.fails` para documentarlo. Esa version NO VERIFICADO (ver tabla).

## 6. Hallazgos

- H-1 (media, T/E CSV): `backend-node/src/modules/tablero/csv.ts` `celdaTexto` solo neutraliza `= + - @`. No neutraliza TAB ni CR al inicio, que OWASP incluye. Modulo tablero: ownership ajeno, no corregido aqui. Accion: añadir `\t` y `\r` a `PELIGROSOS` y quitar el `it.fails`.
- H-2 (STRIDE S-03, MITIGADO EN CODIGO): `compat/index.ts` cuenta fallos Basic por IP con `LimitadorTasa` (acceso, persistido en PostgreSQL). Al exceder `COMPAT_BASIC_MAX_FALLOS` (default 10) en `COMPAT_BASIC_VENTANA_S` (default 900 s) responde 429 `COMPAT_DEMASIADOS_INTENTOS` con `Retry-After`. Codigo: `backend-node/src/modules/compat/auth/limite-basic.ts`. Pruebas: `backend-node/tests/seguridad/h2-h4-limite-ssrf.test.ts` (4 casos de limite, sin base de datos). NO VERIFICADO: la respuesta 429 end-to-end contra PostgreSQL (requiere corrida de `compat` con Testcontainers/base compartida). Nota: credenciales validas no se cuentan ni se bloquean; `request.ip` depende de la configuracion de proxy de Fastify.
- H-3 (STRIDE T-04, PARCIAL): mitigacion de prompt injection solo por instruccion; sin prueba.
- H-4 (STRIDE S-05, PARCIAL): `validarUrlSaliente` sin llamadores en el camino de ejecucion y sin chequeo de IP resuelta (DNS rebinding). Avance: `verificarDestinoResuelto` en `backend-node/src/modules/knowledge/ingesta/ssrf.ts` resuelve el host y rechaza si cualquier IP es privada, loopback, link-local, CGNAT o reservada (IPv6 y mapeadas a IPv4 incluidas; fail closed). Probado con resolver inyectado en `tests/seguridad/h2-h4-limite-ssrf.test.ts`. PENDIENTE: llamarla desde el camino de salida de ARK (`backend-node/src/platform/ai/arkProvider.ts`, `endpointChatArk` / fetch). Ese archivo esta fuera de los paths asignados a esta pasada (platform/ai), y ARK tiene su propia validacion de endpoint (permite http solo en loopback), por lo que no se cableo aqui. Accion: cablear en platform/ai con el dueno de ese modulo; NO VERIFICADO en ruta real.
- H-5 (STRIDE I-04, PARCIAL): dos detectores de PII distintos; `pii.ts` sin validacion de digito verificador.
- H-6 (STRIDE I-05, R-02): sin regla k en knowledge y sin auditoria de llamadas a ARK. Sin control.
- H-7: `docs/STRIDE.md` marca E-02 como PASS de pasada previa; no se re-ejecuto.

## 6b. Lo que sigue sin verificar

- Pruebas de idempotencia, concurrencia de cupos (D-01), cuota y timeout ARK (D-03), cruce de scopes (E-03): sin prueba nueva en esta pasada.
- `vitest` de los casos nuevos sin el `it.fails` (segunda pasada): NO VERIFICADO, bloqueado por `heavy.lock` ocupado por otra ola.

## 7. Como reproducir

```
scripts/security/scan.sh all
cd backend-node && npx vitest run tests/seguridad/amenazas-stride.test.ts
```

## 8. Cierre OSV vs npm audit (2026-12-04, tarde)

- La discrepancia era de alcance: la pasada previa uso `npm audit --omit=dev` (0). Con dev incluido, `npm audit` reportaba 3 (vitest critico, tinypool critico, @vitest/mocker moderado), las mismas que OSV (GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr). Solo afectan al ejecutor de tests (dev), no al runtime.
- Correccion: `vitest` subido de ^3 (3.2.7) a 5.1.2 en `backend-node/package.json` y lockfile (editado por el coordinador). Verificado en un checkout limpio y en el repo: `tsc` 0 errores, Vitest 726/726, `npm audit` = 0 vulnerabilidades.
- `osv-scanner scan source -L backend-node/package-lock.json` sobre el lockfile nuevo: "No issues found".

## 9. Estado de los hallazgos H-3 a H-6 (2026-12-04, noche)

- H-3 prompt injection: CERRADO con pruebas (`tests/seguridad/h3-prompt-injection.test.ts`, 4 casos): el texto de la fuente no entra en el mensaje de sistema, no puede cerrar la etiqueta `<fuente>`, un id malicioso se escapa, y el adaptador envia las fuentes solo como JSON en `user`. Limite: es defensa estructural; no prueba el comportamiento de un modelo real ante una inyeccion.
- H-4 DNS rebinding: CERRADO. `ArkAiProvider` llama a `verificarDestinoResuelto` antes de cada fetch real (se omite en loopback y con fetchImpl inyectado) y rechaza si CUALQUIER IP resuelta es privada (`tests/seguridad/h4-ark-dns.test.ts`, 4 casos). Limite: entre la verificacion y el connect de fetch sigue existiendo una ventana TOCTOU; no se fija la IP en la conexion.
- H-5 PII: CERRADO en la parte de divergencia. `knowledge/pii.ts` es la fuente unica; `aportes.ts` delega. Un CUIL sin guiones ahora tambien se bloquea en el endpoint de conocimiento (`tests/seguridad/h5-pii-unificado.test.ts`, 9 casos). Sigue sin validar digito verificador (la heuristica prefiere bloquear de mas).
- H-6 auditoria ARK: CERRADO la parte de auditoria. Cada `complete` y `stream` emite un evento (metodo, modelo, ok/error, codigo, duracion, caracteres del prompt; sin contenido ni clave); en el provider de conocimiento se escribe como linea JSON a stderr (`tests/seguridad/h6-auditoria-ark.test.ts`, 3 casos). Regla k en knowledge: busqueda en `src/modules/knowledge` de count, group by, sum y avg sin coincidencias; el modulo no calcula ni expone agregados por grupo, por lo que la supresion k<5 no aplica hoy. Si se agregan metricas por grupo, hay que reutilizar la supresion del tablero (W02).
- H-7 (E-02): CERRADO. Re-ejecutado con `scripts/test-guard.sh` (18/18, VEREDICTO=PASS). Los scripts `test-guard`/`test-hooks` citados no existian; se creo este.

- H-8 (nuevo, hallado al cerrar el mapeo A): el reseteo de clave NO cerraba las sesiones previas del usuario (`cerrarSesiones` era una funcion vacia en `platform/http/server.ts`). Una sesion robada seguia viva tras cambiar la clave. CERRADO: `AlmacenSesiones.cerrarDeUsuario(usuarioId, institucionId)` y cableo en el plugin de recuperacion; test `tests/acceso/reseteo-sesiones.db.test.ts` (falla sin el cableo, verificado por mutacion). Limite conocido: el almacen de sesiones es en memoria de un proceso; con varias instancias hace falta un almacen compartido.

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

Herramientas: `gitleaks`, `trufflehog`, `osv-scanner` y `cyclonedx` no estan instaladas. No se instalaron en `work/tools/` en esta pasada: NO VERIFICADO. El escaneo de secretos usa `rg` del script (patrones propios). Las vulnerabilidades salen de `npm audit`, no de OSV.

## 2. Vulnerabilidades

- Backend-node (prod): 0 critical, 0 high, 0 moderate, 0 low.
- Frontend (incluye dev): 0 en todas las severidades.
- Limite: `npm audit` depende del registro; no se cruzo con OSV ni con Maven (backend Java: NO VERIFICADO, sin `mvn` en esta pasada).

## 3. Licencias

- `docs/LICENSES.md` regenerado. Sin GPL/AGPL/SSPL en backend-node.
- Frontend: MPL-2.0 (axe-core, lightningcss) solo en dependencias de build o prueba; el script lo marca como copyleft debil. No es incompatible con un producto cerrado si no se modifica el archivo MPL.
- Componentes con licencia `UNKNOWN`: el script los marca REVISAR; no se revisaron uno a uno (NO VERIFICADO).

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
- H-2 (STRIDE S-03, PARCIAL): `compat/index.ts` no tiene limitador de intentos para Basic. Pendiente.
- H-3 (STRIDE T-04, PARCIAL): mitigacion de prompt injection solo por instruccion; sin prueba.
- H-4 (STRIDE S-05, PARCIAL): `validarUrlSaliente` sin llamadores en el camino de ejecucion y sin chequeo de IP resuelta (DNS rebinding).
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

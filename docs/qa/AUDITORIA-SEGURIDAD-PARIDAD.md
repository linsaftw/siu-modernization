# Auditoria de seguridad y paridad (solo lectura)

Fecha: 2026-12-05. Alcance: `backend-node/src`, `scripts/`, `e2e/`, `fixtures/`, `docs/release/sbom-*.json`, marca SIU.
Metodo: busqueda estatica con rg sobre el checkout actual. No se edito codigo ni tests; no se corrio docker, vitest ni git push.
Limites: no hay acceso a red, asi que las CVE no se consultaron contra una base viva. Los proxies y el despliegue (`deploy/`) no se revisaron a fondo.

## Resumen por severidad

| Severidad | Conteo |
|---|---|
| Alta | 0 |
| Media | 1 |
| Baja | 4 |
| Info | 3 |

## Hallazgos

### M1 (Media) Cabeceras de seguridad no visibles en el backend
- Evidencia: `rg helmet|Content-Security|x-frame|strict-transport|nosniff|cors backend-node/src` solo devuelve 2 lineas, en `backend-node/src/platform/http/cabeceras.ts`, y esas son cabeceras de compat Basic (WWW-Authenticate, Content-Type de 401). No hay CSP, `X-Content-Type-Options`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy` ni HSTS.
- Riesgo: clickjacking sobre el tablero y la sesion; sniffing de tipos en respuestas estaticas.
- Arreglo propuesto: agregar un hook `onSend` en `backend-node/src/platform/http/server.ts` (cerca de la linea 103) con `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy: same-origin`, y HSTS cuando `cookie-segura` este activo. Verificar tambien si el proxy de `deploy/` ya las agrega; si lo hace, documentarlo en `docs/SECURITY.md`.
- Prueba de regresion: test que pida `/api/demo/v1/...` y `/` y compruebe las cabeceras.

### B1 (Baja) Contrasena sintetica por defecto en el helper e2e
- Evidencia: `e2e/support.ts:9`: `CLAVE_DEMO = process.env.E2E_CLAVE ?? 'Clave-Sintetica-2027!'`.
- Riesgo: es un valor sintetico, pero queda versionado y es una credencial por defecto. Si alguien lo reutiliza contra una instancia real, es un problema.
- Arreglo propuesto: exigir `E2E_CLAVE` y fallar si falta, o dejar el default solo cuando `NODE_ENV`/`SIU_DEMO_ENTORNO` sea `demo`. Alternativa minima: dejar el valor pero documentar en `fixtures/` que es solo para semilla 2027.

### B2 (Baja) Correo con dominio real posible en e2e
- Evidencia: `e2e/preinscripcion.g01.spec.ts:59` completa `maria.gomez@` con un dominio de ejemplo; en el mismo archivo aparece `maria.gomez@ejemplo.com.ar` (dominio con TLD real).
- Riesgo: bajo, pero contradice la regla de datos sinteticos (CLAUDE.md, "correo real").
- Arreglo propuesto: usar siempre `@example.invalid` (ya es el patron de `compat/handlers/v1/datos.ts`).

### B3 (Baja) Inconsistencia de versiones en el SBOM frontend
- Evidencia: `docs/release/sbom-frontend.json` lista `react` 16.3.3 y `react` 19.3.1 / 19.3.3. Un runtime con dos mayores de React es sospechoso (dependencia transitiva vieja o SBOM mal generado).
- Arreglo propuesto: correr `npm ls react` en `frontend/` (solo lectura) y regenerar el SBOM con el lockfile vigente; si la 16 es solo de un paquete de dev, marcarla en `docs/release/LICENCIAS.md`.

### B4 (Baja) Licencias MPL-2.0 sin nota de copyleft debil
- Evidencia: `sbom-backend-node.json`: 2 componentes MPL-2.0; `sbom-frontend.json`: 4 MPL-2.0 (`lightningcss`, `lightningcss-linux-x64-gnu`, `axe-core`, `playwright` segun el listado de paquetes). Resto: MIT (162 en total), Apache-2.0, BSD, ISC, BlueOak-1.0.0. Sin licencias GPL/AGPL/SSPL.
- Arreglo propuesto: documentar en `docs/release/LICENCIAS.md` que MPL-2.0 se usa sin modificar y que solo aplica a archivos modificados. Confirmar que `lightningcss` y `playwright` son de build/test y no entran en el bundle de produccion.

### I1 (Info) CVE no verificadas
- Evidencia: los SBOM no tienen campo `vulnerabilities` (0 entradas en ambos). No hay escaneo en esta auditoria. `scripts/security/scan.sh` existe pero no se ejecuto.
- Arreglo propuesto: correr `scripts/security/scan.sh` en el siguiente lote (sin docker) y pegar el resultado en `docs/qa/SEGURIDAD-2026-12-04.md`. Versiones relevantes del SBOM: fastify 5.12.8, pg 8.23.1, vite 8.4.1, undici 8.14.0.

### I2 (Info) SQL con interpolacion: todas las encontradas son constantes
- Evidencia: `rg '(SELECT|INSERT|UPDATE|DELETE|WHERE|FROM) [^`]*\$\{'` encuentra `${COLUMNAS_*}` en `backend-node/src/modules/catalogo/curricula-repositorio.ts:98,108,145,153,192,203,237`, `backend-node/src/modules/catalogo/repositorio.ts:80`, y las constantes `COLUMNAS_*` (curricula-repositorio.ts:51-63, pagos/repositorio.ts:67, catalogo/repositorio.ts:37,165). Son listas de columnas fijas, no datos de usuario. Valores siempre con `$n` (ej. `backend-node/src/modules/tablero/repositorio.ts:21,33,42,58-62`).
- Riesgo: ninguno hoy; el patron es fragil si alguien pasa un parametro a esas constantes.
- Arreglo propuesto: agregar un test que falle si una funcion `sql(...)` recibe un argumento que no sea literal, o un comentario de regla en esos archivos.

### I3 (Info) Tablero: k=5 aplicado en memoria, verificar exportes
- Evidencia: `backend-node/src/modules/tablero/supresion.ts:23,41-42` fija `K_MINIMO_NORMATIVO = 5` y lanza si k < 5. `backend-node/src/modules/tablero/agregacion.ts:158-164` suprime grupos con `poblacion < k`. `backend-node/src/modules/tablero/index.ts:74` usa `opciones.kAnonimato ?? 5`.
- Estado: k=5 correcto. `csv.ts` no aplica k por si mismo; depende de que reciba filas ya suprimidas. Confirmar en test que el CSV no exporta celdas con poblacion < 5.
- Nota: `repositorio.ts:5` lee el universo completo en memoria; es un riesgo de volumen, no de seguridad.

## Puntos verificados sin hallazgo

- Secretos: no hay credenciales reales en `backend-node/src`, `scripts/`, `e2e/`, `fixtures/` (sin patrones AKIA, claves privadas ni URLs postgres con clave). Solo B1.
- Webhook de pagos: `backend-node/src/platform/http/server.ts:292` usa `PAGOS_WEBHOOK_SECRETO ?? ''`, y `pagos/firma.ts` rechaza secreto vacio: falla cerrado.
- CSRF: `backend-node/src/platform/auth/csrf.ts` valida POST/PUT/PATCH/DELETE con `timingSafeEqual`. El orden (401 sin sesion antes que 403 CSRF) esta documentado en `server.ts:103`, es intencional y cumple la regla de expiracion 401.
- Sesion: cookie `JSESSIONID` con `HttpOnly`, `SameSite=Strict`, `Secure` configurable (`platform/auth/sesion.ts:124-137`); por defecto `cookie-segura: true` (`modules/acceso/propiedades.ts:24`). Vigencia 30 min.
- Redaccion de logs: `platform/redaccion.ts` cubre authorization, tokens y jsessionid; `observability/logger.ts:12` redacta `set-cookie`.
- Marca: `frontend/src/ui/marca.ts:28-29` usa "Campus Abierto Demo"; `frontend/src/ui/README.md:13` declara "sin logos, assets ni CSS de SIU". No se hallaron logos ni nombres SIU como afiliacion en `frontend/src`, `frontend/public` ni `e2e`.
- Dominios de datos sinteticos en compat usan `example.invalid` / `example.test`.
- Dependencias: 100 componentes en el SBOM backend, sin licencias copyleft fuertes.

## Nota de honestidad

Algunas salidas de Bash fueron truncadas por el filtro del entorno. Esos chequeos se repitieron con rg acotado o con la herramienta Read. Ningun hallazgo depende de una salida truncada.

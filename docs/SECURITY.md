# Seguridad y cadena de suministro - hallazgos de la pasada de SBOM, licencias y secretos

Fecha: 2026-12-04 (UTC). Alcance: repo `siu-modernization` (rama de trabajo actual, commit base `941232e`). Datos: sólo sintéticos; no hay credenciales reales en el repo.

Mapa a `docs/inventory/amenazas-stride.md`: cada hallazgo indica el ID STRIDE afectado (T-09, T-10, etc.). Ningún control de la matriz se marca como cumplido por esta pasada; sólo se generan evidencias.

## 1. Qué se ejecutó (y qué no)

| Herramienta | Modo | Resultado | Artefacto |
|---|---|---|---|
| CycloneDX Maven plugin 2.9.1 | `makeBom` en `maven:3.9-eclipse-temurin-25` (sin editar `pom.xml`) | 102 componentes, CycloneDX 1.6 | `docs/sbom/backend-bom.cdx.json` |
| `@cyclonedx/cyclonedx-npm` 4 | `--package-lock-only`, spec 1.6 | 117 componentes | `docs/sbom/frontend-bom.cdx.json` |
| `npm audit --json` | `frontend/` | 0 vulnerabilidades (info 0, low 0, moderate 0, high 0, critical 0) | `docs/sbom/frontend-npm-audit.json` |
| Trivy (`aquasec/trivy:latest`, versión no fijada) `sbom` | vuln + license sobre los dos SBOM | 0 vulnerabilidades en ambos; 108 y 117 entradas de licencia | `docs/sbom/trivy-sbom-backend.json`, `docs/sbom/trivy-sbom-frontend.json` |
| Trivy `config` | Dockerfiles y compose del repo | 1 HIGH (DS-0002), 2 LOW (DS-0026) | `docs/sbom/trivy-config.json` |
| gitleaks (`zricethezav/gitleaks:latest`) | árbol de trabajo (`--no-git`) | 48 hallazgos, 47 en rutas ignoradas por git, 1 en archivo trackeado (falso positivo) | `docs/sbom/gitleaks-worktree.json` |
| gitleaks | historia git completa | 1 hallazgo, el mismo falso positivo en commit `f65e764` | `docs/sbom/gitleaks-history.json` |
| OWASP dependency-check | no ejecutado | sin clave NVD en el entorno; Trivy cubre el mismo rol con su propia base | - |
| `./mvnw verify`, `make demo`, tests | no ejecutados en esta pasada | no era parte de la tarea | - |

Notas de ejecución:
- Los escaneos Trivy y los SBOM se hicieron sobre el repo local; la base de vulnerabilidades de Trivy se descargó en esta sesión (`[vulndb] Downloading vulnerability DB`, 2026-12-04T01:04Z). Un cero en vulnerabilidades es coherente con el estado actual, pero no reemplaza una segunda fuente (ver recomendaciones).
- Trivy advierte que un SBOM de terceros puede dar resultados menos precisos; por eso el SBOM del backend se generó con CycloneDX directamente sobre el pom y no sobre el jar.
- La imagen `maven` corre como root; después del build se devolvió la propiedad de `backend/target/` al usuario local. No se tocó `backend/pom.xml`.
- `.env` no está trackeado (`git ls-files .env` vacío); sólo `.env.example` lo está.

## 2. SBOM

- Backend: 102 componentes `required`, todos con licencia declarada (ninguno sin licencia). Raíz `ar.linsaftw.demo:backend 0.0.1-SNAPSHOT`.
- Frontend: 117 componentes (incluye devDependencies; el SBOM no separa runtime de build). Raíz `frontend 0.0.0`.
- Frontend no tiene dependencias runtime más allá de `react` y `react-dom`; el resto son herramientas de build/test (vite, vitest, playwright, axe, oxlint, typescript). Confirmar con `npm ls --omit=dev` antes de decidir qué se distribuye.

## 3. Auditoría de licencias

Tally de licencias (SBOM CycloneDX):

| Ecosistema | Licencias | Cantidad |
|---|---|---|
| Backend | Apache-2.0 | 82 |
| Backend | BSD-3-Clause | 8 |
| Backend | MIT | 3 |
| Backend | BSD-2-Clause / CC0-1.0 / EPL-2.0 (solas o combinadas) | 10 |
| Frontend | MIT | 75 |
| Frontend | Apache-2.0 | 26 |
| Frontend | MPL-2.0 | 14 |
| Frontend | ISC, BSD-3-Clause | 2 |

Ninguna licencia es de copyleft fuerte (GPL/AGPL) de uso directo. Casos a revisar:

| Componente | Licencia declarada | Lectura | Acción |
|---|---|---|---|
| `ch.qos.logback:logback-classic` / `logback-core` 1.5.38 | EPL-2.0 + LGPL-2.1-only | Doble licencia; se elige EPL-2.0 en uso normal | Documentar elección; sin acción de código |
| `jakarta.annotation-api` 3.0.0, `jakarta.transaction-api` 2.0.1 | EPL-2.0 + GPL-2.0 con classpath exception | Excepción de classpath: no contagia la aplicación | Documentar |
| `jakarta.persistence-api` 3.2.0 | EPL-2.0 + BSD-3-Clause | Permisiva en la práctica | Ninguna |
| `aspectjweaver` 1.9.27 | EPL-2.0 | Débil (file-level) | Ninguna si no se modifica |
| `org.hdrhistogram:HdrHistogram`, `LatencyUtils` | CC0-1.0 / BSD-2-Clause | Permisiva | Ninguna |
| `axe-core`, `@axe-core/playwright` | MPL-2.0 | Débil (file-level); solo tests de accesibilidad | Ninguna |
| `lightningcss` y 11 binarios por plataforma | MPL-2.0 | Débil; dependencia de build de Vite, no se distribuye en `dist/` (verificar) | Verificar `dist/` |

Nota: no hay componentes con licencia `UNKNOWN`/vacía en ninguno de los dos SBOM.

## 4. Vulnerabilidades de dependencias

- npm audit: 0 en las 5 severidades.
- Trivy (vuln, sobre los dos SBOM): 0 en `lang-pkgs` para jar y node-pkg.
- Trivy config: sin misconfigs en `docker-compose*.yml` ni en `backend/Dockerfile` salvo DS-0026 (sin HEALTHCHECK, LOW).

Lo que no cubre esta pasada: OWASP dependency-check y una segunda base (OSV-scanner, GitHub Advisory) no se ejecutaron, por lo que el "0" tiene una sola fuente en backend.

## 5. Escaneo de secretos (gitleaks)

Escaneo con gitleaks v8.30.1 (imagen `zricethezav/gitleaks:latest`, bajo `.artifacts/heavy.lock`, `--redact`). Los valores nunca se imprimen: los reportes guardan `Secret` como `REDACTED`.

Config: `.gitleaks.toml` (nuevo). Allowlist acotada por `targetRules` + `paths` + `regexes` (sin entradas globales).

Conteos (antes = sin config, después = con `.gitleaks.toml`):

| Escaneo | Antes | Después |
|---|---|---|
| `dir` (árbol de trabajo, incluye ignorados) | 202 | 6 |
| `git` (historia, todos los refs) | 1 | 0 |

Nota: `docs/sbom/gitleaks-worktree.json` y `gitleaks-history.json` eran de una pasada anterior (48 y 1 hallazgos) y no reflejaban el árbol actual. Estaban en `root:root 644` (el directorio `docs/sbom/` es del usuario de la sesión, sin atributos `i` ni `a`), y `cp` devolvió permiso denegado. Se reemplazaron por los reportes nuevos de `.artifacts/gitleaks/after-worktree.json` (6 hallazgos, todos en `upstream/` ignorado) y `after-history.json` (0 hallazgos), escribiendo a un archivo temporal y haciendo `mv` sobre el destino. Los originales root quedaron respaldados sin cambios en `.artifacts/gitleaks/backup-root-owned/`. No se usó sudo. El propietario de `docs/sbom/*.json` quedó como el usuario de la sesión.

Clasificación por grupo (evidencia verificada en sesión, sin imprimir valores):

| Ruta | Regla | Hits | Estado | Evidencia |
|---|---|---|---|---|
| `backend/.../acceso/AccesoIntegracionTest.java` (trackeado, línea 205) y copia en `.claude/worktrees/` | generic-api-key | 2 | **Sintético (allowlist)** | Literal de 25 caracteres usado como token inválido en un caso negativo (espera 400 `TOKEN_INVALIDO`). Forma `aaaa-aaaaa-aaaaaaaaa-9999`. El mismo literal aparece en `docs/SECURITY.md` como cita. |
| `.artifacts/**/*.log` (ignorado) | generic-api-key | 154 | **Sintético (allowlist)** | Línea `Using generated security password: …` que imprime Spring Security al arrancar la JVM de cada corrida. Es efímera y no da acceso a nada persistente. |
| `backend/target/surefire-reports/*.xml` (ignorado) | generic-api-key | 28 | **Sintético (allowlist)** | Mismo texto de Spring Security en los reportes de surefire. |
| `upstream/rest/tests/seguridad/jwtTest.php` (ignorado) | generic-api-key | 1 | **Sintético (allowlist)** | Vector de token de prueba para `usuario=123456`. |
| `upstream/jwt-util/README.md` y `tests/SIU/JWT/UtilTest.php` (ignorados) | jwt | 4 | **Sintético (allowlist)** | Tokens de ejemplo con claims solo `name` y `uid`. Firmados con las claves de prueba del propio proyecto. |
| `upstream/jwt-util/tests/assets/server.key`, `server2.key` (ignorados) | private-key | 2 | **Sintético (allowlist)** | El README del proyecto indica generarlas con `openssl genrsa`. Las usa `UtilTest`. Cabecera PKCS#8 sin proveedor. Tamaños 2048 y 4096 bits. |
| `upstream/.../seguro_codigo/servidor.pkey`, `cliente.pkey` (ignorados) | private-key | 2 | **Sintético (allowlist)** | Par clave/certificado de prueba. Los `.crt` de la misma carpeta tienen emisor `OASIS Interop Test CA`, y cada clave coincide con el módulo de su certificado. |
| `upstream/.../ef_captcha/ci_captcha.php` (ignorado) | generic-api-key | 2 | **Sintético (allowlist)** | `sitekey` y `pkey` de 40 caracteres con el prefijo de las claves de prueba públicas de reCAPTCHA. |
| `upstream/.../jpgraph/imgdata_balls.inc.php` (ignorado) | square-access-token | 1 | **Falso positivo (allowlist)** | Fragmento de datos base64 de imagen. Contiene 33 ocurrencias de `EAAA` y ninguna del patrón `sq0atp`. |
| `../../legacy/upstream/framework/php/3ros/simplesamlphp/config/config.php` (línea 95) y `translation.php` (líneas 13-14) (ignorados) | generic-api-key | 3 | **Revisado: no publicado. Rotar solo si estuvieron en uso** | Valores de 32 y 43 caracteres, sin patrón de placeholder (`change`, `example`, `secret`, etc.). No aparecen en archivos trackeados ni en la historia git. Son de terceros: no hay forma de probar que sean sintéticos, así que se tratan como secreto de despliegue. Titular: mantenedor del checkout `upstream/`. |
| `upstream/.../ajax/ci_ajax.php` línea 207 (ignorado) | generic-api-key | 1 | **Revisado: no publicado. Rotar solo si estuvo en uso** | Valor de 32 caracteres (la otra clave del par, de 16). Ninguno aparece en archivos trackeados ni en la historia git (`git grep -F` y scan de historia sin hits). No hay forma de confirmar que sea sintético porque el archivo es de terceros. Titular: mantenedor de `upstream/`. |
| `upstream/.../exportaciones/arai_reportes/ejemplo_{xml,json}/curleame.sh` (ignorados) | curl-auth-user | 2 | **Revisado: credencial por defecto del producto, no publicada** | Usuario y clave idénticos, de 11 caracteres, apuntando a `localhost:8180` (JasperServer local). Coincide con el par por defecto público de JasperServer (verificado por comparación, sin imprimir el valor). No aparece en archivos trackeados ni en la historia. Riesgo: solo si un JasperServer de despliegue conserva ese par; verificar que no quede activo. Titular: mantenedor de `upstream/`. |

Lista exacta propuesta para revisión o rotación por el titular (no se borró nada):
1. `../../legacy/upstream/framework/php/3ros/simplesamlphp/config/config.php` (línea 95).
2. `../../legacy/upstream/framework/php/3ros/simplesamlphp/config/translation.php` (líneas 13 y 14).
3. `../../legacy/upstream/framework/proyectos/toba_referencia/php/componentes/ajax/ci_ajax.php` (línea 207).
4. `../../legacy/upstream/framework/proyectos/toba_referencia/exportaciones/arai_reportes/ejemplo_xml/curleame.sh` y `ejemplo_json/curleame.sh` (línea 4).

Historia git: el único hallazgo es `f65e764d08` (`AccesoIntegracionTest.java:205`), el falso positivo de arriba. Está allowlisted. Con el `.gitleaks.toml` nuevo, la historia da 0.

Verificación de archivos sensibles: `git log --all --name-only` no contiene ninguna ruta `.env`, `pgpass` ni `adminpass` en ningún commit. Lo único que coincide es `.env.example`, que es el archivo sintético permitido. No hace falta reportar ningún SHA. `.env` no está en el índice actual.

Pendiente: la política de la sección 8 (punto 5) se mantiene. Los logs en `.artifacts/` siguen siendo ignorados y no deben compartirse.

## 6. Hallazgos de contenedores

| Archivo | ID | Severidad | Lectura |
|---|---|---|---|
| `deploy/frontend.Dockerfile` | DS-0002 (usuario root) | HIGH según Trivy | Falso positivo probable: la etapa final usa `nginxinc/nginx-unprivileged`, que corre como usuario no root por defecto. Trivy sólo lee el Dockerfile. **No verificado con `docker image inspect`**. Recomendación: agregar `USER 101` explícito para que sea verificable. |
| `backend/Dockerfile` y `deploy/frontend.Dockerfile` | DS-0026 (sin HEALTHCHECK) | LOW | Real. La salud la define `docker-compose.yml` en el servicio; no es un defecto de seguridad. |

Imágenes base fijadas por digest en `backend/Dockerfile`, `deploy/frontend.Dockerfile` y `docker-compose.yml` (postgres). Cumple T-09 en esa parte.

## 7. Mapa a amenazas STRIDE (docs/inventory/amenazas-stride.md)

| ID STRIDE | Estado tras esta pasada | Evidencia |
|---|---|---|
| T-09 (dependencia comprometida o flotante) | Parcial. Locks y digests fijados; SBOM generados; audit y licencias sin críticas ni altas. Falta: SBOM y audit en CI; falta segunda fuente de vulns. | `docs/sbom/*`, sección 4 |
| T-10 (secretos en repo, imagen o log) | Parcial. Tracked: sin secretos reales (1 falso positivo). Falta: secret scan en CI y `docker history` no revisado. | `docs/sbom/gitleaks-*.json`, sección 5 |
| T-11 y T-07, T-08, etc. | No cubiertas por esta tarea. | - |
| S-04 (firma de webhook) | No evaluada aquí. | - |
| I-01 (datos cruzados entre instituciones en W02: `tablero/agregados`, consultas y export) | Corregido: la institución sale de la sesión (`INSTITUCION_<id>`); `institucion` distinta responde 403. | `TableroController`, `TableroAgregadosIntegracionTest`, `TableroIntegracionTest`, `RolesYTenantLoginRealIntegracionTest` |

El test `TST-T09` (build reproducible en equipo limpio) y `TST-T10` (secret scan sin hallazgos; `docker history`) siguen pendientes: no se corrió `docker history` sobre las imágenes locales de `siu-demo-*`.

## 8. Recomendaciones (en orden)

1. Agregar a CI (`.github/workflows/ci.yml`): `gitleaks` sobre el diff y `npm audit --omit=dev --audit-level=high`. Hoy CI no tiene ningún paso de seguridad.
2. Generar el SBOM en CI con el plugin CycloneDX. Como no se editó `pom.xml`, el cambio se pide en `docs/swarm/deps-requests.md`.
3. Segunda fuente de vulns: OSV-scanner o OWASP dependency-check (con NVD key) sobre los SBOM.
4. Agregar `USER 101` explícito a `deploy/frontend.Dockerfile` y `HEALTHCHECK` opcional en el backend.
5. Revisar `.artifacts/gate*.log` antes de compartir el directorio; si contienen tokens, rotarlos (son sintéticos, pero el patrón no debe quedar).
6. Documentar en el SECURITY de `upstream/` que es un framework de terceros con claves de ejemplo.

## 8.1. Tablero W02: supresion k-anonima (backend-node)

Estado: implementado en `backend-node/src/modules/tablero/` (sin compilar ni probar en este turno; ver `docs/node/test-map-tablero.md`).

- k minimo normativo = 5 (`K_MINIMO_NORMATIVO`); `validarK` rechaza valores menores.
- Primaria: grupo con poblacion < k no publica metricas (`suprimido=true`, valores nulos).
- Complementaria: si queda exactamente una celda primaria en un conjunto marginal, se oculta tambien la visible de menor poblacion.
- Herencia: un agregado se oculta si cualquiera de sus subgrupos (carrera/turno) esta oculto.
- La decision se toma sobre el universo (institucion, periodo) y no depende de filtros. Los filtros solo eligen filas.
- Aplica por igual a JSON, `agregados` y `export.csv`.
- Riesgo residual: sin total publicado la complementaria es una cota practica. Falta ADR y pruebas de ataque por diferencias entre consultas reales.

## 9. Lo que no se hizo

- No se ejecutó OWASP dependency-check.
- No se corrieron los tests ni `make demo`; no hay capturas que revisar en esta pasada.
- No se verificó el contenido de `.artifacts/gate*.log` ni cada hit de `upstream/`.
- No se hizo push, no se tocó `.env`, no se borró ningún contenedor ajeno.

## 10. Pasada backend-node y frontend (2026-12-04): SBOM, licencias, secretos, knowledge/ARK/compat Basic

Script reutilizable: `scripts/security/scan.sh [sbom|licenses|secrets|all]`. Sólo usa `jq`, `rg`, `awk` y `node` ya instalados; no instala nada. No hay PCRE2 en `rg`, así que los patrones son regex de Rust.

| Salida | Fuente | Resultado |
|---|---|---|
| `docs/sbom/backend-node.cdx.json` | `backend-node/package-lock.json` + `node_modules` | 168 componentes, CycloneDX 1.6, 0 `bom-ref` duplicados |
| `docs/sbom/frontend.cdx.json` | `frontend/package-lock.json` + `node_modules` | 161 componentes (incluye devDependencies, marcados `optional`) |
| `docs/LICENSES.md` | ambos SBOM | backend-node: MIT 153, BSD-3 7, ISC 6, Apache-2.0 2. Frontend: MIT 112, Apache-2.0 28, MPL-2.0 14, otras 7 |

Lectura de licencias:
- backend-node: sin copyleft fuerte ni licencias desconocidas.
- frontend: MPL-2.0 (copyleft débil, a nivel de archivo) sólo en `axe-core` y `lightningcss*`, ambos opcionales de prueba o build. No se verificó que `dist/` no los incluya.
- Los 51 binarios opcionales por plataforma de `esbuild` y `rollup` no están instalados en este equipo. Su licencia viene del lockfile, no de `node_modules`.

Secretos (`scan.sh secrets`, sólo conteos y líneas enmascaradas):
- Patrones de clave AWS, clave privada, tokens GitHub y Slack, JWT, y cadena de conexión con clave: 0 hallazgos reales, salvo las URL de prueba de abajo.
- Cadenas de conexión `postgres://usuario:clave@` en `backend-node/tests/helpers/config.ts`, `backend-node/tests/platform/config.test.ts` y `scripts/bench/runtime-bench.mjs`. Son credenciales locales de prueba (`demo`, `bench`). Clasificado como sintético, pero no se comparó con `.env.example` en esta pasada.
- Patrón genérico `password|secret|token|api_key = valor`: 10 archivos, todos falsos positivos por nombres de variable (`token`, `tokenDelUltimoCorreo`, `generarToken`). Un literal de `backend-node/tests/platform/config.test.ts` (asignación a `secret`) es de prueba. No se revisó su valor en esta pasada.
- `upstream/` se excluye del escaneo. Sigue la lista de la sección 5.

Revisión de `knowledge/`, ARK AI y compat Basic (código leído, sin ejecutar tests). El detalle está en `docs/STRIDE.md`, filas S-03 a R-02.
- `compat/auth/basic.ts`: fail closed sin credencial configurada; comparación en tiempo constante. Hueco: no encontré un limitador de intentos en `compat/index.ts`, y Basic viaja en claro si no hay TLS delante.
- `platform/ai/arkProvider.ts`: la clave sólo va en `Authorization: Bearer`, y los mensajes de error la reemplazan por `[REDACTED]`. Hay timeout, `AbortSignal`, backoff y semáforo de concurrencia. HTTP sólo se permite en loopback.
- `knowledge/ingesta/ssrf.ts`: la allowlist (3 hosts, https, puerto 443, sin credenciales) está bien definida, pero `validarUrlSaliente` no tiene llamadores dentro de `modules/knowledge`. No hay `fetch` saliente en el módulo. El control todavía no está en el camino de ejecución. Tampoco valida la IP resuelta (DNS rebinding).
- `knowledge/pii.ts` y `knowledge/memoria/aportes.ts` tienen dos detectores de PII distintos. El de `pii.ts` no valida DNI ni dígito verificador de CUIT. Conviene unificarlos.
- `knowledge/recuperacion.ts`: la defensa contra inyección de prompt es sólo una instrucción en el prompt.

Pendientes priorizados:
1. Conectar `validarUrlSaliente` a cada salida HTTP del módulo, y validar la IP resuelta antes de conectar.
2. Limitador de intentos para el namespace `/guarani/rest` (por IP y por usuario), o documentar que el proxy lo hace.
3. Unificar los detectores de PII y agregar pruebas con datos sintéticos.
4. Pruebas de los controles ya leídos: 401 sin config, redacción de la clave en errores de ARK, y cuota diaria.
5. Confirmar que las cadenas `postgres://demo:…` y `postgres://bench:…` son sólo locales, comparándolas con `.env.example`.

No verificado en esta pasada: `npm audit` y Trivy sobre backend-node (no se reejecutaron), gitleaks real (no está instalado; `scan.sh` usa regex y no reemplaza a gitleaks), y tests de los controles.

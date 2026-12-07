# B3-D02 — Inventario autorizado de fuentes, licencias, tags/SHAs y contratos

**ID:** B3-D02 · **Fecha:** 07/12/2026 · **Mandato:** `docs/engineering/SIU_B3_MANDATO.md` §6 (paridad por contrato).
**Dueño de escritura:** este archivo. Todo lo demás se leyó sin modificar.

## 0. Método y alcance

- Lectura de `docs/inventory/*`, `docs/sources.yml`, `docs/LICENSES.md`, `docs/legal/PROVENANCE.md`, `docs/legal/EXPORT-RULES.md`, `docs/compatibility/*`, `licencia.txt`, `composer.json`, `package.json`, `pom.xml` y manifiestos de los repositorios.
- Inspección de estado de git en modo solo lectura (`rev-parse`, `describe --tags`, `remote -v`, `worktree list`, `status --porcelain`) y cálculo de hashes con `sha256sum`. No se hicieron clones, checkout, fetch, push, borrados ni cambios en `.git`.
- No se ejecutaron suites, builds ni contenedores. Las cifras de gates se citan de la documentación con su SHA de origen; no se revalidaron en esta pasada.
- **Regla aplicada:** un repositorio público no equivale a una licencia. El permiso de redistribución se afirma solo cuando hay texto de licencia verificable en el árbol o declaración manifiesta con evidencia.

## 1. Repositorios y worktrees: rama, HEAD, remotos, tag y licencia

Leyenda de clase (SPEC §2 / `docs/inventory/licencias-repos.md`): **A** = fuente pública con licencia habilitante; **B** = código público sin licencia verificable; **C** = sin código o sin licencia verificada.

| Repositorio / worktree | Rama | HEAD | Remotos | Tag más cercano | Licencia verificada | Clase | Redistribución |
|---|---|---|---|---|---|---|---|
| `legacy/upstream/framework` | `develop` | `04dda8aa74f57d06f4069735e36bc8e9a563b595` | `origin` → `https://github.com/SIU-Toba/framework.git` | `v3.5.2-11-g04dda8aa7`; 118 tags | `licencia.txt`, SHA256 `104abbaf…352f6` | A | Sí, con las condiciones de la licencia propia SIU-TOBA; árbol limpio (0 cambios). |
| `modern/siu-toba-modern` (common dir) | `modernization/harness-compat` | `7216f341e5f0c1136a91ebc5390df5cd1185c553` | `origin` → `https://github.com/linsaftw/siu-toba-modern.git`; `upstream` → `https://github.com/SIU-Toba/framework.git`; `local-upstream-clone` → ruta local de `legacy/upstream/framework` | `v3.5.2-12-g7216f341e` | `licencia.txt`, mismo SHA256 `104abbaf…352f6` | A (fork real) | Sí, como fork SIU-TOBA conservando licencia, titularidad, constancia de cambios y leyenda "desarrollado con SIU-TOBA". 4 archivos modificados sin confirmar. |
| `modern/.worktrees/cli` | `modernization/cli` | `1351840ca54ea33e202b82578806b981f2e0e9b7` | hereda los tres del common dir | `v3.5.2-1-g1351840ca` | `licencia.txt`, mismo SHA256 | A | Igual que el fork; es un worktree, no un producto. |
| `modern/.worktrees/integration` | `modernization/integration` | `fb343f56217134639e9cccbdf38b445e3d8cdd67` | hereda | `v3.5.2-32-gfb343f562` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/nucleo` | `modernization/nucleo` | `5d9e78bba8e5ef67c12115f53b7e65e9770848cf` | hereda | `v3.5.2-3-g5d9e78bba` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/persistencia` | `modernization/persistencia` | `f677d3b7c3c979ee0d10b0c62187458248906bae` | hereda | `v3.5.2-3-gf677d3b7c` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/rest` | `modernization/rest` | `0c1cce28c5fffe55a75a3abdd56580b00cb23481` | hereda | `v3.5.2-2-g0c1cce28c` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/seguridad` | `modernization/seguridad` | `585dcacca6eb2d1750ec2e6811c5017642b33058` | hereda | `v3.5.2-3-g585dcacca` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/ui` | `modernization/ui` | `0c465ecadb0f1f695402887f1fc99bf98635d025` | hereda | `v3.5.2-2-g0c465ecad` | `licencia.txt`, mismo SHA256 | A | Igual que el fork. |
| `modern/.worktrees/v3.4.3` | — (HEAD desasociado) | `e7efa797e776ae82ae7f5acdadb6ed1a220110ca` | hereda | `v3.4.3` exacto | `licencia.txt`, mismo SHA256 | A | Solo oráculo histórico; `VERSION` desfasado (3.4.1). |
| `/run/media/linsaftw/SDD/work/toba-baseline` (fuera de la raíz) | — (HEAD desasociado) | `acb20a86516c55df7e968641479d4cf0bbe06229` | hereda el common dir | `v3.5.2` exacto | `licencia.txt`, mismo SHA256 | A | Baseline fijado; solo referencia. |
| `modern/siu-toba-node` | `master` | `2f730027a5363d4ea791fdac55418151da708259` | ninguno | sin tags (`2f73002`) | Código propio `UNLICENSED` en `package.json`; partes portadas bajo `LICENSES/SIU-TOBA-licencia-de-uso.txt` (mismo SHA256 `104abbaf…352f6`) | A para las partes portadas; propio sin permiso | **No redistribuir** el código TypeScript propio sin autorización del titular; las partes portadas conservan la licencia SIU-TOBA. 16 cambios sin confirmar. |
| `modern/siu-modernization` | `master` | `1baad9f94387b55a7608ab073c652ffacac5ebaf` | `origin` → `https://github.com/linsaftw/siu-modernization.git` | `baseline-java-b1v1-136-g1baad9f` (1 tag) | `LICENSE` Apache-2.0, SHA256 `76e4794cd35099fc323441303f2af3e4318d6be0268f24b820bab012fe7a1c95`; `NOTICE` presente | Propio | Sí, código propio Apache-2.0; titular del copyright aún no nombrado en `LICENSE`/`NOTICE` (GAP). 28 cambios sin confirmar. |

Repositorios de referencia local bajo `modern/siu-modernization/upstream/` (todos en la raíz del producto, categoría B "solo local", ninguno con archivo de licencia en el árbol):

| Repo | Rama | HEAD | Remoto `origin` | Tag | Licencia | Permiso |
|---|---|---|---|---|---|---|
| `rest` | `develop` | `a4649aee7f22dc824fcfc670d20d8c3ed12c8658` | `https://github.com/SIU-Toba/rest.git` | `v4.1.0` | ninguna | No redistribuir; dependencia `siu-toba/rest` del lock del framework. |
| `template-proyecto-toba` | `master` | `8a78e30ecbf49279fc54d7c1d218c8c465530c51` | `https://github.com/SIU-Toba/template-proyecto-toba.git` | `v0.10` | ninguna | Referencia; no copiar. |
| `jwt-session` | `master` | `aee82f9952d0953c778eea8832858835776fe9a8` | `https://github.com/SIU-Toba/jwt-session.git` | `v2.0.0` | ninguna | No redistribuir. |
| `jwt-util` | `master` | `f321b5a68a4ed97d4ad0df2128de97af575c8699` | `https://github.com/SIU-Toba/jwt-util.git` | `v2.1.0` | ninguna | No redistribuir; está en el lock del framework. |
| `docker-php` | `master` | `5f065617dc590ed1ccc8c60254ae2136f9cdc7c1` | `https://github.com/SIU-Toba/docker-php.git` | `v1.6.0` | ninguna | Referencia de imagen; no redistribuir código. |
| `js-app-launcher` | `master` | `4234a0ac39abefc9d4a798678df0aa51be89997b` | `https://github.com/SIU-Toba/js-app-launcher.git` | `v1.0.7` | sin `LICENSE`; `package.json` y `bower.json` declaran MIT | Declaración A-manifiestos, sin archivo: no publicar código hasta confirmar `LICENSE`. |

Cobertura de la organización `SIU-Toba` según `docs/inventory/licencias-repos.md`: 44 repositorios públicos, 16 de clase A y 28 de clase B. De los 16 de clase A, 15 son forks de terceros con licencias propias (entre ellos `anti-csrf` AGPL-3.0, `docker-openldap-arai` GPL-3.0, `simplesamlphp` LGPL-2.1, `structures_graph` LGPL-3.0): **licencia de tercero no implica permiso sobre código SIU**. Fuentes C sin código público verificado: Guaraní 3.x, Araucano, Mapuche, Wichi, Pilagá, Kolla, Araí, SUDOCU.

## 2. Contrato de licencia del framework y permiso de redistribución

| Campo | Valor |
|---|---|
| Texto | "LICENCIA DE USO" propia del Ministerio de Educación, Ciencia y Tecnología; no OSI; `license: null` en GitHub; `package.json` declara `SEE LICENSE IN licencia.txt`; `composer.json` sin campo `license`. |
| Hash completo | SHA256 `104abbaf689cb9dd951f38cf702bde7c178e159cbe7e7ab217d22be2c47352f6` (idéntico en upstream, fork, los 8 worktrees y la copia de `siu-toba-node`). |
| Blob remoto | `a304ba99ee51ad661ff504fc0e2c889f63931587`, 3070 bytes; igual en `develop` y en `v3.5.2`. |
| Permisos | Usar, copiar, modificar y distribuir SIU-TOBA y su documentación, gratis y a perpetuidad. |
| Obligaciones | Conservar la titularidad en los fuentes; dejar constancia de toda modificación; incluir el texto de la licencia al distribuir; la licencia de una versión adaptada debe respetar las mismas condiciones; el sistema desarrollado con SIU-TOBA debe llevar la leyenda en ayuda en línea o "acerca de". Sin garantía; el incumplimiento revoca la licencia. |
| Prohibido | Relicenciar el framework bajo MIT u otra licencia; quitar el texto de titularidad; redistribuir paquetes sin licencia del `vendor/`. |

`composer.lock` del framework (`/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/legacy/upstream/framework/composer.lock`, SHA256 `0a105cdaf54447474c99cbb3ef5aa8acc383844c1818c5854a1e7712f0d9dcda`) incluye 12 paquetes sin grant verificado: `siu/arai-crypto`, `siu/arai-json-migrator`, `siu/arai-json-parser`, `siu/interfaces-manejador-salida-toba`, `siu/json-util`, `siu/manejador-salida-bootstrap`, `siu/manejador-salida-toba`, `siu-toba/jwt-util`, `siu-toba/rest`, `siu-toba/services_json`, `siu-toba/ssl-cert-utils`, `siu-toba/structures_graph`. El fork tiene esos mismos namespaces bajo `vendor/siu/` y `vendor/siu-toba/`. La clase A cubre solo el código del repositorio `framework`, no su árbol de dependencias.

## 3. Hashes de referencia fijados

| Artefacto | SHA256 |
|---|---|
| `licencia.txt` (todos los clones autorizados) | `104abbaf689cb9dd951f38cf702bde7c178e159cbe7e7ab217d22be2c47352f6` |
| `legacy/upstream/framework/composer.lock` | `0a105cdaf54447474c99cbb3ef5aa8acc383844c1818c5854a1e7712f0d9dcda` |
| `legacy/upstream/framework/composer.json` | `02825cbc4e606752d7202ad27cd3ac241289b7812dac575a5539ec4664b83d3d` |
| `modern/siu-toba-modern/composer.json` | `f8a40bc402dddb0161b4f944e0e5463d6c99cabe7b8bc1237c45ba547b7d77a5` |
| `legacy/upstream/framework/package.json` | `0703b6ff5555a526fc44b57134757ee037978a0ad0b16c334e9ac0e14e0b503a` |
| `modern/siu-toba-node/package.json` | `d4462415568e1cecb9212f8f00df57567c69047f8c2e1aeb1547ec1cd4385cbf` |
| `modern/siu-modernization/backend-node/package.json` | `d569485067b1d08807ca2e559a3d34c6710769a29e093ba2467111c27451dfbb` |
| `modern/siu-modernization/backend/pom.xml` | `4fce7db5bae92d2010eed8c1c1f11739fadbaf2461c955f5367b4b036518ca77` |
| `modern/siu-modernization/LICENSE` | `76e4794cd35099fc323441303f2af3e4318d6be0268f24b820bab012fe7a1c95` |
| `docs/inventory/specs/guarani_v1.json` | `49bf3ac20bb42a5fce07bf024a96e27166df9e1d2076a17fc14ff34761c0cc51` |
| `docs/inventory/specs/guarani_v2.json` | `dd0aa48348a575a30cbd2123aff80cb3deea2a8159fccb3aea2cf549a3d12793` |
| `docs/inventory/specs/wiki_API_REST_GUARANI.html` | `40412e2e9230d5e48ade0c1a3afc184df7c9a1a4104c318b0071e82aaba06d0c` |
| `docs/inventory/specs/wiki_guarani_araucano.html` | `984993835bf248033d7450e0259882c2f3810f10329a7c66be4ea15260995000` |
| `docs/inventory/specs/wiki_procesos_personalizables.html` | `389f3e970182c17717b64686dcb9db82bb7c3ffad5c5aa641e3d85ff5dafb871` |
| `contracts/demo-v1.yaml` | `157d55cfe386c8de03906c0392d386b9ab6b469a6e2b4f0aa4aa334f2de0b36f` |
| `contracts/knowledge-v1.yaml` | `c127ce447f9a3bbdeedc5a210720fb91101b52378d02cdd9263984d93b6d33e2` |

Las specs y wikis de `docs/inventory/specs/` son categoría B ("solo local") según `docs/legal/EXPORT-RULES.md`: no entran en el paquete exportable. El inventario de paths y sus hashes sí son exportables porque son texto propio.

## 4. Runtimes Java y PHP propios: clasificación por consumidor

| Runtime | Ubicación y versión | Consumidor | Clasificación | Fundamento y límite |
|---|---|---|---|---|
| Java 25 + Spring Boot 4.0.10 | `modern/siu-modernization/backend/pom.xml`, paquete `ar.linsaftw.demo` | Gate diferencial y perfil legacy de compatibilidad; `docs/STATUS.md` cita el lote con SHA `d51c368` (202 casos, 0 diferencias, 0 gaps) | **FROZEN_ORACLE** | ADR 0001 y 0016: se congela como oráculo hasta completar gates; no es runtime alternativo activo ni se instala por defecto. Las cifras citadas son históricas respecto del HEAD actual `1baad9f`. |
| Node.js 26.14.0 LTS + TypeScript estricto + Fastify 5 | `modern/siu-modernization/backend-node`, imagen fijada `node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c` | Runtime operativo por defecto; consumidor final es la API propia `/api/demo/v1/...` | **OWNED_PORT** | Código propio Apache-2.0. El digest está registrado pero no reverificado en esta pasada; el host tiene Node 24.16.0. |
| PHP 8.3, baseline `v3.5.2` (`acb20a865`) y `v3.4.3` (`e7efa797`) | `legacy/upstream/framework`, worktree `v3.4.3` y baseline externo | Oráculo PHP autorizado por tag para comparar CLI, REST, metadatos, eventos y esquemas; harness `modern/diff` | **FROZEN_ORACLE** | Diferencial 208/208 artefactos iguales registrado en `docs/compatibility/matrix.yml` (fila `toba-3.5.2-baseline-vs-integ`, sha `2b3c384d5afe`); esquema, autenticación y personalización siguen sin corrida. |
| PHP 8.3, fork `modern/siu-toba-modern` y sus 7 worktrees de modernización | HEAD `7216f341`, ramas `modernization/*` | Adaptaciones propias del harness y del puente; consumidor es el propio equipo de modernización | **OWNED_PORT** | Licencia SIU-TOBA conservada; modificaciones documentadas. No implica que las aplicaciones institucionales puedan ejecutarse sin PHP. |
| PHP con extensiones, metadatos, ABI y personalizaciones de aplicaciones reales | `proyectos/`, `php/modelo/personalizacion/`, `php/consola/` del fork | Guaraní 3.x, Araucano, Mapuche, Wichi y personalizaciones institucionales; perfiles UNQ (SAML) y Guaraní 3w UNSAM | **THIRD_PARTY_REQUIRED** | El mandato §6 exige preservar PHP cuando esos consumidores ejecutan extensiones y no hay equivalente. No hay fuente ni entorno autorizado para esos consumidores (`matrix.yml`: `NOT_RUN`). Node no ejecuta PHP por cambiar extensión. |
| Dependencias `siu/*` y `siu-toba/*` del `vendor/` del fork | `modern/siu-toba-modern/vendor/siu` y `/vendor/siu-toba` | Framework PHP en tiempo de ejecución (autoload y servicios REST, JWT, SSL y manejo de salidas) | **LICENSE_BLOCKED** | Sin texto de licencia verificable; no se incluyen en un paquete distribuible ni se relicencian. |
| Código de terceros vendoreado en `php/3ros/` y dependencias del lock (AGPL-3.0, GPL-3.0, LGPL, copyleft) | `modern/siu-toba-modern/php/3ros`, `composer.lock` | Framework PHP y sus herramientas | **THIRD_PARTY_REQUIRED** | Cada paquete conserva su licencia; `anti-csrf` (AGPL) y `docker-openldap-arai` (GPL) no pueden mezclarse en una distribución no copyleft. |
| Runtime TypeScript propio `siu-toba-node` (paquetes `cli`, `core`, `metadata`, `rest`, `security`, `ui`) | HEAD `2f730027`, sin remotos ni tags | Comparación de CLI y REST contra el oráculo PHP | **OWNED_PORT** (adaptador independiente en las partes no portadas) | `docs/COVERAGE.md`: 10 de 6730 símbolos portados, sin puente PHP asignado; cobertura de símbolos no prueba paridad. Código propio `UNLICENSED`: sin grant de redistribución. |

Decisión operativa derivada: el instalador normal no debe requerir JDK ni PHP. El puente PHP, si existe, se mantiene aislado, de superficie mínima y solo para los perfiles cuya fuente autorizada lo exija; retirarlo exige prueba de consumidor, no ahorro de procesos.

## 5. Contratos públicos disponibles y procedencia

| Contrato | Fuente y ubicación | Estado verificado | Procedencia | Uso permitido |
|---|---|---|---|---|
| API propia demo v1 (`/api/demo/v1/...`) | `contracts/demo-v1.yaml`, OpenAPI 3.0.3, `info.version 1.0.0-demo` | Definición propia; hash en §3 | Código propio Apache-2.0 | **Fuente autorizada propia.** Contrato de coordinación; no se agregan rutas nuevas bajo `/rest/v1|v2`. |
| API de conocimiento (IAC) | `contracts/knowledge-v1.yaml`, OpenAPI 3.1.0, versión `1.0.0-draft` | Borrador propio; hash en §3 | Código propio | Fuente autorizada propia, todavía en borrador. |
| REST Guaraní v1 | Swagger 2.0, `basePath /guarani/rest/v1`, `info.version v1.0`: 35 paths, 39 operaciones, 56 definiciones, sin `operationId`, sin esquemas de seguridad | Descargado con hash registrado el 2026-12-03 | Documentación pública SIU, licencia no verificada | **Adaptador independiente** basado en referencia documental; no redistribuir el JSON. Sin baseline real no hay paridad. |
| REST Guaraní v2 | Swagger 2.0, `basePath /guarani/rest/v2`, `info.version v2.1`: 40 paths, 44 operaciones, 68 definiciones; agrega 5 operaciones sobre v1 | Descargado con hash registrado el 2026-12-03 | Igual que v1 | Igual que v1. Errores 403/422 y semántica de escritura sin documentar. |
| Wiki API REST Guaraní 3.23.0 | `docs/inventory/specs/wiki_API_REST_GUARANI.html/.txt` | `servidor.ini` con `autenticacion = digest` o `basic`; consumidores en `servidor_usuarios.ini`; `formato_respuesta = json`; specs publicadas con `schemes: http` | Documentación pública, licencia no verificada | Referencia local. No inventar login ni credenciales; confirmar el método efectivo en entorno autorizado. |
| Exportaciones Guaraní–Araucano (archivos 0, 1, 2, 3 y 13) | `docs/inventory/specs/wiki_guarani_araucano.html/.txt` y `wiki_procesos_personalizables.*` | Campos generales publicados; **sin layout técnico**, catálogos de códigos ni muestra autorizada | Documentación pública, licencia no verificada; código de Araucano clase C | Adaptador independiente bloqueado: faltan separador, orden de columnas, encoding y catálogos de la versión vigente. |
| CLI del framework Toba | `php/consola/` y `php/consola/comandos/` del fork (incluye `comando_nucleo`, `comando_test`, `comando_instalacion`, `comando_personalizacion` y los 13 subcomandos de núcleo) | `docs/STATUS.md`: 60/60 con handler real (48 puros + 12 con entorno sintético `SIU_PAR_APP` + PostgreSQL); normalización de reloj documentada en `siu-toba-node/docs/PARIDAD-CLI-NORMALIZACION.md` | **Fuente autorizada** (framework clase A, licencia SIU-TOBA) | Puerto con fuente; la paridad semántica no se afirma y los 12 casos de entorno dependen de instalación sintética. |
| REST Toba 3.5.2 del harness | `modern/diff`, rama `modernization/rest`, corrida `20261205T131123` | `docs/STATUS.md`: 26/26 contratos contra Toba real; solo 26 contratos, no todo el REST | **Fuente autorizada** (baseline `v3.5.2`) | Comparación con fuente; la línea de error inesperado está portada sin captura. |
| Metadatos, eventos, permisos, transacciones y esquemas Toba | `php/nucleo`, `php/lib`, `php/modelo`, migraciones `toba_migracion_3_5_0.php` del fork | `matrix.yml`: esquema, auth y personalización `NOT_RUN`; migración V1500 sin aplicar | **Fuente autorizada** (clase A) | Se puede implementar contra la fuente; no se puede declarar DROP_IN_VALIDATED sin corrida. |
| Producto y versión desconocidos de Guaraní, Araucano, Mapuche, Wichi, Pilagá, Kolla, Araí y SUDOCU | Sin código público verificado (`docs/inventory/licencias-repos.md` §4) | Sin tag, sin hash de fuente, sin entorno | Clase C | Solo **adaptador independiente** y registro de gap. Bloquear escritura mientras la versión sea desconocida. |
| SSO/SAML/OIDC | Implementaciones Toba (`saml_onelogin`) y forks de terceros (`simplesamlphp` LGPL-2.1, `simplesamlphp-module-oidc` MIT) | Sin perfil validado; UNQ figura `NOT_RUN` en `matrix.yml` | Mezcla de fuente autorizada y licencias de terceros | No afirmar compatibilidad de identidad; respetar LGPL-2.1 si se embebe. |

Estado de los perfiles según `docs/compatibility/compatibility-profiles.yml`: `guarani-rest-v1`, `guarani-rest-v2` y `guarani-compat-stores` están `PARTIAL`, con `contract_hash: null`, `db_schema_fingerprint: null` (V1500 sin aplicar), sin consumidores reales autorizados y sin evidencia con SHA. `matrix.yml` registra la fila `guarani-rest-status-info` como `PASS` de forma sintética (83 de 83 operaciones), pero explicita que no es compatibilidad real y que los certificados usan una regla inventada: esa regla no debe reutilizarse como contrato.

### Discrepancias a resolver antes de usar esta matriz como evidencia

1. `matrix.yml` afirma 83 de 83 operaciones con handler; `compatibility-profiles.yml` dice que los handlers HTTP v1 no están conectados en `main.ts` y que los hashes de contrato son nulos. No cerrar el perfil hasta conciliar ambos documentos con un SHA concreto.
2. `docs/sources.yml` registra `js-app-launcher` como "none found"; los manifiestos declaran MIT y no hay archivo `LICENSE`. El registro debe corregirse o pedirse el archivo.
3. ADR 0008 afirma que el fork PHP "aún no existe"; el fork y los 8 worktrees están presentes. Actualizar el ADR antes de citarlo como estado vigente.
4. La licencia del tag `v3.4.3` no fue verificada como blob en el tag, aunque la copia local tiene el mismo SHA256 que `develop`; requiere verificación remota.
5. Las cifras de gates (202 casos Java, 208 artefactos PHP, 60/60 CLI, 26/26 REST) corresponden a SHAs anteriores al HEAD actual `1baad9f`; son históricas, no vigentes.

## 6. BLOQUEOS_EXTERNOS

Cada bloqueo se registra con el requisito exacto. Ninguno se resuelve con inferencia de código ni con un demo que funcione.

1. **BLOQUEOS_EXTERNOS-1 — Redistribución de las specs y wikis de Guaraní.** Requisito: autorización **escrita** del titular de `documentacion.siu.edu.ar` que nombre cada artefacto (`guarani_v1.json`, `guarani_v2.json`, las tres wikis en HTML/TXT), su versión, el hash SHA256 fijado en §3 y el uso permitido (inclusión o no en un paquete exportable). Hasta entonces: categoría B, solo local, sin publicación ni copia del texto ajeno.
2. **BLOQUEOS_EXTERNOS-2 — Paquetes `siu/*` y `siu-toba/*` sin licencia.** Requisito: permiso **escrito** de SIU para redistribuir `siu-toba/{rest,jwt-util,ssl-cert-utils,services_json,structures_graph}` y los siete paquetes `siu/*`, más el texto de licencia de cada uno; o sustitución por implementación propia sin copiar código. Además, acceso de solo lectura a `satis.siu.edu.ar` para reproducir `composer install`. Mientras tanto, excluirlos de cualquier paquete distribuible.
3. **BLOQUEOS_EXTERNOS-3 — Fuentes de clase C.** Requisito, por producto (Guaraní 3.x, Araucano, Mapuche, Wichi, Pilagá, Kolla, Araí, SUDOCU): acceso autorizado al repositorio o SVN con **tag o revisión exacta**, hash verificable, licencia o permiso de uso, y entorno de prueba no productivo con datos sintéticos. Sin eso: versión desconocida, bloquear escritura y mantener adaptador independiente.
4. **BLOQUEOS_EXTERNOS-4 — Formato de exportación Araucano.** Requisito: manual de la versión institucional vigente o archivo de muestra autorizado (sin datos personales) con SHA256, que defina separador, orden y longitud de columnas, encoding, cabeceras, formato de fechas, representación de nulos y catálogos completos de códigos y su correspondencia con Araucano/ONA. Sin eso no existe adaptador de exportación.
5. **BLOQUEOS_EXTERNOS-5 — Baseline Guaraní real para paridad.** Requisito: instalación de prueba autorizada con versión exacta (por ejemplo Guaraní 3.23.0), tag o revisión, fingerprint de esquema, hashes de contrato, y corpus sintético reproducible. Sin eso, los 83 endpoints implementados solo prueban forma, no equivalencia funcional.
6. **BLOQUEOS_EXTERNOS-6 — Consumidores institucionales.** Requisito: consentimiento explícito del titular de cada perfil (Araucano, Guaraní 3w UNSAM, UNQ con SAML) para ejecutar pruebas, con datos sintéticos y sin conexión a producción. Las filas correspondientes de `matrix.yml` siguen en `NOT_RUN`.
7. **BLOQUEOS_EXTERNOS-7 — Titularidad del producto propio.** Requisito: confirmación por escrito del titular del copyright para completar `LICENSE` y `NOTICE` de `siu-modernization`, y autorización para redistribuir el código TypeScript de `siu-toba-node` (declarado `UNLICENSED`). `EXPORT-RULES.md` no autoriza publicación por sí mismo.
8. **BLOQUEOS_EXTERNOS-8 — Licencia del tag histórico.** Requisito: verificar el blob de `licencia.txt` en `v3.4.3` (`e7efa797e776ae82ae7f5acdadb6ed1a220110ca`) contra el hash `a304ba99ee51ad661ff504fc0e2c889f63931587`; si difiere, fijar la licencia efectiva de ese tag antes de usarlo como oráculo.
9. **BLOQUEOS_EXTERNOS-9 — Contratos de identidad y firma.** Requisito: documentación oficial o entorno autorizado que defina el protocolo de autenticación efectivo (digest o basic), los formatos de firma y los esquemas de error 4xx/5xx, incluido el significado de 403 y 422 en v2. No se permite inventar esquemas ni formatos de firma.

Cierre: quedan inventariadas las fuentes autorizadas y sus límites. La paridad DROP_IN_VALIDATED no se puede afirmar para ningún perfil mientras persistan los bloqueos 3 a 6; el estado máximo alcanzable con fuentes internas es DONE_INTERNAL con esos perfiles explícitamente excluidos.

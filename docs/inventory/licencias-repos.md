# Inventario de licencias: SIU-Toba y fuentes oficiales (gate 0)

Fecha de relevamiento: 2026-12-03. Fuentes: `gh api` de solo lectura sobre la organización `SIU-Toba`, lectura de `upstream/` (sin modificar), `curl` de verificación de alcance sobre los enlaces oficiales de `docs/SPEC.md` sección 2. No se ejecutó git.

## 1. Resumen

- Repositorios públicos en `SIU-Toba`: 44 (`gh api orgs/SIU-Toba/repos?type=public`). Clasificación: A = 16, B = 28, C = 0 dentro de la organización. Las fuentes C de la sección 2 de la SPEC (Guaraní, Araucano, Mapuche, Pilagá, Kolla, Wichi, Araí, SUDOCU) no tienen código público verificado y se listan aparte como C.
- Único repositorio con licencia propia verificada en el texto: `framework` (licencia de uso SIU-TOBA, `licencia.txt`). Es la única fuente A de SIU propia.
- Riesgo principal: el lock del framework trae 10 paquetes `siu/*` y `siu-toba/*` sin licencia declarada (incluidos `siu-toba/rest`, `siu-toba/jwt-util`, `siu-toba/ssl-cert-utils`, que son repos clase B). Su código no puede redistribuirse dentro de `vendor/` sin un permiso escrito de SIU.

## 2. Contrato de licencia del framework (clase A)

| Campo | Valor |
|---|---|
| Repo | https://github.com/SIU-Toba/framework |
| Rama por defecto | `develop`, HEAD `04dda8aa74f57d06f4069735e36bc8e9a563b595` (coincide con `docs/sources.yml`) |
| Último tag | `v3.5.2` (commit `acb20a86516c55df7e968641479d4cf0bbe06229`) |
| Baseline previo | `v3.4.3` / `e7efa797e776ae82ae7f5acdadb6ed1a220110ca`: NO verificado en esta pasada |
| Archivo | `licencia.txt` (raíz) |
| SHA256 local (`../../legacy/upstream/framework/licencia.txt`) | `104abbaf689cb9dd951f38cf702bde7c178e159cbe7e7ab217d22be2c47352f6` |
| Blob GitHub `licencia.txt` (develop y `v3.5.2`) | `a304ba99ee51ad661ff504fc0e2c889f63931587`, 3070 bytes. Igual en tag y develop. |
| SHA256 `../../legacy/upstream/framework/composer.lock` | `0a105cdaf54447474c99cbb3ef5aa8acc383844c1818c5854a1e7712f0d9dcda` |
| Detección GitHub | `license: null` (licencia propia, no SPDX). `package.json`: `"license": "SEE LICENSE IN licencia.txt"`. `composer.json`: sin campo `license`. |
| Tipo | Licencia propia "LICENCIA DE USO" (Ministerio de Educación, Ciencia y Tecnología, en adelante el Licenciante). No es OSI. |

Texto clave (traducido, no literal):
- Permite usar, copiar, modificar y distribuir SIU-TOBA y su documentación, gratis y a perpetuidad.
- No se puede quitar el texto que describe la titularidad de derechos en los fuentes.
- Toda modificación debe dejar constancia de los cambios.
- Al distribuir SIU-TOBA: incluir el texto de la licencia.
- Al distribuir una versión adaptada: la licencia de esa versión debe contener y respetar las mismas condiciones.
- Al distribuir un sistema desarrollado con SIU-TOBA: la licencia del sistema debe respetar la licencia de SIU-TOBA, y el sistema debe llevar en ayuda en línea o "acerca de" la leyenda de que fue desarrollado con SIU-TOBA.
- Sin garantía; el licenciante no responde por daños. Violar una cláusula revoca la licencia automáticamente.

Implicancias para redistribución:
- Se puede redistribuir el framework (fork real, clase A) si se conserva `licencia.txt`, la titularidad, el registro de cambios y la leyenda en "acerca de" de los sistemas derivados.
- No hay base para relicenciar el framework bajo MIT u otra licencia. Un fork tiene que seguir bajo SIU-TOBA.
- Tag y develop tienen la misma licencia (mismo blob). El baseline `v3.4.3` falta verificarlo.

Licencias de dependencias del framework (`../../legacy/upstream/framework/composer.lock`, 63 paquetes de producción y 7 de desarrollo):

| Licencia | Paquetes (ejemplos) | Nota de redistribución |
|---|---|---|
| MIT | guzzle, psr/*, symfony/* (cache, console, yaml, security-core, ...), phpspreadsheet, onelogin/php-saml, rospdf/pdf-php, ... | Mantener el aviso de copyright y la licencia. |
| BSD-3-Clause / BSD-2-Clause | firebase/php-jwt, laminas/laminas-escaper, nikic/php-parser, robrichards/xmlseclibs, vlucas/phpdotenv, pear/* | Mantener aviso y cláusulas. |
| Apache-2.0 | phpoption/phpoption 1.10.0 | Incluir NOTICE/licencia si existe. |
| ISC | paragonie/sodium_compat | Mantener aviso. |
| LGPL-2.1-only | phpmailer/phpmailer v7.1.1 | Permitir reemplazo/reenlace y ofrecer fuente. Riesgo medio. |
| LGPL-3.0-or-later | siu-toba/structures_graph v1.2.0 (fork de Structures_Graph) | Igual que LGPL-3.0. |
| LGPL-2.0-or-later (solo dev) | simpletest/simpletest v1.3.0 | No se distribuye en producción. |
| BSD (sin cláusula) | siu-toba/services_json 1.0.3.5 | Upstream PEAR, revisar texto. |
| SIN LICENCIA DECLARADA | siu/arai-json-migrator, siu/interfaces-manejador-salida-toba, siu/json-util, siu/manejador-salida-toba, siu-toba/jwt-util, siu-toba/rest, siu-toba/ssl-cert-utils (producción); siu/arai-crypto, siu/arai-json-parser, siu/manejador-salida-bootstrap (desarrollo) | NO redistribuir sin permiso escrito. Fuentes en gitlab.siu.edu.ar (no verificadas) o en repos clase B. |

## 3. Clasificación de repos públicos de SIU-Toba (44)

Leyenda de clase (SPEC sección 2): A = fuente pública y licencia habilitante; B = contrato o documentación pública, código sin licencia verificable; C = sin acceso o sin licencia.

Columnas: nombre, fork, archivado, licencia detectada, evidencia, clase, redistribución.

| Repo | Fork | Arch. | Licencia (evidencia) | Clase | Redistribución |
|---|---|---|---|---|---|
| framework | no | no | Propia SIU-TOBA (`licencia.txt`, blob a304ba) | A | Sí, con condiciones de la licencia propia. |
| docker-openldap-arai | no | no | GPL-3.0 (`LICENSE`) | A | Copyleft. No mezclar en distribución no GPL. |
| swagger-ui | sí | no | Apache-2.0 (`LICENSE` texto SmartBear 2016; GitHub `NOASSERTION`) | A | Según Apache-2.0. Tercero, no SIU. |
| SecurityMultiTool | sí | no | Texto tipo BSD, Pádraic Brady 2013 (`LICENSE`; GitHub `NOASSERTION`) | A | Según texto BSD. Tercero. |
| installers | sí | no | MIT (`LICENSE`) | A | Según MIT. Tercero. |
| Numbers_Words | sí | no | PHP License 3.01 (`LICENSE`; GitHub `NOASSERTION`) | A | Según PHP License. Tercero. |
| djjob | sí | no | MIT (`LICENSE`) | A | Según MIT. Tercero. |
| Structures_Graph | sí | no | LGPL-3.0 (`LICENSE`) | A | LGPL-3.0. Tercero. |
| simplesamlphp | sí | no | LGPL-2.1 (`LICENSE`, `COPYING`) | A | LGPL-2.1. Tercero. |
| php-openssl-cryptor | sí | no | MIT (`LICENSE`) | A | Según MIT. Tercero. |
| js-docker | sí | sí | BSD-3-Clause (`license.txt`) | A | Según BSD-3. Archivado. |
| node-signpdf | sí | no | MIT (`LICENSE`) | A | Según MIT. Tercero. |
| graphene | sí | no | MIT (`LICENSE.md`) | A | Según MIT. Tercero. |
| simplesamlphp-module-oidc | sí | no | MIT en `LICENSE` (GitHub `NOASSERTION`) | A | Según MIT. Tercero. |
| anti-csrf | sí | no | AGPL-3.0 (`LICENSE`) | A | AGPL-3.0. No embeber en distribución no AGPL. |
| jrs-rest-php-client | sí | no | LGPL-3.0 (`LICENSE`) | A | LGPL-3.0. Tercero. |
| rest | no | no | Ninguna (sin `LICENSE`; GitHub `null`) | B | No redistribuir. Dependencia de framework (`siu-toba/rest` v4.1.0), sin permiso explícito. Alto riesgo. |
| template-proyecto-toba | no | no | Ninguna (sin `LICENSE`) | B | No redistribuir copia. Referencia. |
| js-app-launcher | no | no | Sin `LICENSE`. `package.json` y `bower.json` declaran MIT | B (discrepancia) | Candidata a A si se confirma `LICENSE` con MIT. Hoy no: el register dice "none found", pero hay declaración MIT en manifiestos. |
| jwt-session | no | no | Ninguna | B | No redistribuir. |
| jwt-util | no | no | Ninguna (`siu-toba/jwt-util` está en el lock del framework) | B | No redistribuir. Alto riesgo, es dependencia de framework. |
| ssl-cert-utils | no | no | Ninguna (`siu-toba/ssl-cert-utils` en el lock) | B | No redistribuir. Dependencia de framework. |
| docker-php | no | no | Ninguna | B | Referencia. |
| docker-certs | no | no | Ninguna | B | Referencia. |
| cliente-oauth | no | no | Ninguna | B | Referencia. |
| oauth2-server | no | sí | Ninguna | B | Referencia. Archivado. |
| oauth2-server-laravel | no | no | Ninguna | B | Referencia. |
| firmador | no | sí | Ninguna (Java) | B | Referencia. Archivado. |
| jasper | no | no | Ninguna | B | Referencia. |
| inline-template | no | sí | Ninguna | B | Referencia. Archivado. |
| postgres-9.5-sq | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-web | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-guarani | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-toba | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-portal | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-toba-frontend | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-sq-instalador | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-sq-testing | no | sí | Ninguna | B | Referencia. Archivado. |
| docker-toba-jasper | no | sí | Ninguna | B | Referencia. Archivado. |
| docker | no | sí | Ninguna | B | Referencia. Archivado. |
| laravel-saml2 | sí | no | Ninguna | B | No redistribuir. Fork sin licencia; upstream no verificado. |
| Text_Highlighter | sí | no | Ninguna | B | No redistribuir. |
| Poidsy | sí | sí | Ninguna | B | Referencia. Archivado. |
| Services_JSON | sí | no | Ninguna en GitHub; el lock declara BSD (`siu-toba/services_json`) | B | Revisar texto BSD antes de embeber. Hoy no redistribuir. |

Conteo: A = 16 filas, B = 28 filas, total 44.

Relación con la SPEC: ningún repo de la organización es clase C dentro del listado público. Los forks con licencia (clase A) son código de terceros y no implican permiso para el código SIU.

## 4. Fuentes C y documentación oficial (SPEC sección 2)

Enlaces revisados con `curl -I` (código HTTP 200 para todos: alcance, no lectura de contenido):

| Fuente | URL | Clase | Nota |
|---|---|---|---|
| Licencia framework | https://github.com/SIU-Toba/framework/blob/develop/licencia.txt | A | 200. Texto verificado. |
| Catálogo público | https://github.com/orgs/SIU-Toba/repositories | A/B | 200. 44 repos públicos (lista en sección 3). |
| Guaraní 3.23 gestión (SVN Colab) | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/version3.23.0/instalacion_desde_cero/instalacion/gestion/linux | C | 200. SVN institucional sin acceso público confirmado. |
| API Guaraní | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/Version3.23.0/API_REST_GUARANI | B | 200. Documentación pública. No inventar endpoints. |
| Swagger Guaraní v1/v2 | https://documentacion.siu.edu.ar/apis/?spec=guarani_v2 | B | 200. Documentación. Recuperar y contar paths desde la fuente. |
| Guaraní–Araucano | https://documentacion.siu.edu.ar/wiki/Ecosistema/circuitos_funcionales/guarani_araucano | B | 200. Documentación. |
| Wichi | https://documentacion.siu.edu.ar/wiki/SIU-Wichi | C | 200. Código no verificado. |
| Ecosistema | https://documentacion.siu.edu.ar/wiki/Ecosistema | C | 200. Mapuche, Pilagá, Kolla, RHUN, Diaguita, SQ, Araí, Huarpe, SUDOCU sin licencia verificada. |
| Araí | https://documentacion.siu.edu.ar/wiki/SIU-Arai/Trabajo | C | 200. Acceso por institución. |
| SUDOCU | https://sudocu.dev/docs/1.4.22/documentacion-tecnica/quick-start-tecnico/ | B | 200. Multirepo sin verificar. No inferir permiso desde la documentación. |
| IA SIU (novedades) | https://portal.comunidad.siu.edu.ar/archivo-infosiu/1224-nuevas-lineas-de-trabajo-con-inteligencia-articificial-para-2026 | B | 200. Contexto. |
| IA responsable | https://portal.comunidad.siu.edu.ar/noticias/1314-uso-responsable-de-la-ia | B | 200. Lineamientos a cumplir. |

Reglas de la SPEC aplicadas: para A se hace fork real (solo `framework`, y los terceros solo si hacen falta); para B se escribe un adaptador independiente sin copiar código; para C se registra un gap y no se intenta eludir restricciones.

## 5. Lo que no puede redistribuirse (lista de bloqueo)

1. Todo `vendor/` del framework que contenga paquetes sin licencia: `siu/*` y `siu-toba/{rest,jwt-util,ssl-cert-utils}`. Mantener fuera de un paquete distribuible hasta tener permiso escrito de SIU.
2. Código de clase B: `rest`, `template-proyecto-toba`, `jwt-session`, `jwt-util`, `ssl-cert-utils`, `docker-php`, `docker-certs`, `cliente-oauth`, `oauth2-server*`, `firmador`, `jasper`, `inline-template`, `postgres-9.5-sq`, todos los `docker-*` y `docker`, `laravel-saml2`, `Text_Highlighter`, `Poidsy`, `Services_JSON`. Uso solo como referencia de lectura y adaptadores independientes.
3. Copyleft que no puede mezclarse en un paquete no copyleft: `anti-csrf` (AGPL-3.0), `docker-openldap-arai` (GPL-3.0).
4. Cualquier código de C (Guaraní, Araucano, Mapuche, Pilagá, Kolla, Wichi, Araí, SUDOCU): no tocar, no copiar.

## 6. Discrepancias encontradas

1. `docs/sources.yml` dice `js-app-launcher: licence: none found`. El repo declara MIT en `package.json` y `bower.json` y no tiene `LICENSE`. Corregir el register o pedir `LICENSE`.
2. `docs/sources.yml` dice `rest: none found at root, GitHub metadata null`. Confirmado: sin `LICENSE` y sin campo `license`.
3. `simplesamlphp-module-oidc`: GitHub muestra `NOASSERTION`, pero el `LICENSE` es MIT. Tomar MIT con la evidencia del archivo.
4. `framework` tiene `license: null` en GitHub porque es licencia propia. Es esperable, no es un defecto.
5. El lock del framework referencia `siu-toba/rest`, `siu-toba/jwt-util`, `siu-toba/ssl-cert-utils` (clase B) y `siu/*` en GitLab de SIU (no verificado). Esto contradice la idea de "framework = clase A completo". La clase A aplica solo al código del repo `framework`.

## 7. Brechas abiertas

- Baseline `v3.4.3` (`e7efa797...`): no se verificó licencia ni blob en el tag. Revisar con `gh api repos/SIU-Toba/framework/contents/licencia.txt?ref=v3.4.3`.
- Dependientes y contribuciones de cada repo (pedido en la SPEC) no relevados.
- `gitlab.siu.edu.ar` (fuente de paquetes `siu/*`): sin verificar, sin acceso desde esta pasada.
- Los repos de la lista de la SPEC para clase C (Guaraní, Araucano, Mapuche, Pilagá, Kolla, Wichi, Araí, SUDOCU) no tienen código público confirmado. Abrir un gap formal por cada uno.
- Contenido de los enlaces de documentación: solo alcance HTTP (200), no lectura. Swagger: no se recontaron los paths (35/39 v1 y 40/44 v2 quedan para la auditoría).
- No se verificó el SHA256 de cada archivo de contrato, solo de `licencia.txt` y `composer.lock`.
- Los forks de terceros (clase A) no fueron auditados en sus dependencias internas.

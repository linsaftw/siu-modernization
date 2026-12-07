# Toba framework: baseline v3.4.3 vs v3.5.2 y plan de imagen Docker reproducible

Fecha de relevamiento: 2026-12-03. Fuente: `../../legacy/upstream/framework` (solo lectura).

## 0. Método y alcance

- Tags comparados: `v3.4.3` (commit `e7efa797e`) y `v3.5.2` (commit `acb20a865`, merge de `hotfix/v3.5.2`).
- HEAD del clon local es `04dda8aa7` (rama `develop`), posterior a v3.5.2 y no incluido en este análisis. `docs/sources.yml` registra ese HEAD como `head` y los tags como `baseline_tag`/`latest_tag`.
- Lectura con `git show`, `git ls-tree`, `git diff --name-status` y `git archive` hacia el directorio de trabajo temporal. No se hizo checkout del árbol principal ni se modificó `upstream/`.
- Conteos hechos con `rg` sobre los árboles extraídos. Son aproximados donde se indica.
- Nota de contradicción: la consigna pedía no ejecutar git y, al mismo tiempo, usar `git show`/`ls-tree`. Se aplicó lo segundo, en modo solo lectura, únicamente sobre `../../legacy/upstream/framework`.

## 1. Requisitos PHP y Composer

| Ítem | v3.4.3 | v3.5.2 |
|---|---|---|
| `require.php` | `>=7.3` | `>=8.3` (CHANGELOG 3.5.0: "Se eleva el requerimiento mínimo a PHP 8.3") |
| Plataforma en `composer.lock` | `php >=7.3`, `ext-curl *` | `php >=8.3`, `ext-curl *`, `ext-mbstring *` |
| Symfony (lock) | security-csrf 5.4.35, yaml 4.4.45, security-core 6.4.3 | security-csrf 7.4.8, yaml 7.4.23 |
| Guzzle | `guzzlehttp/guzzle ~7.8` (lock 7.8.1), psr7 `~2.4` | `~8.0` (lock 8.5.0), psr7 `^3.0` (lock 3.4.0) |
| PHPMailer | `~6.8.0` (lock 6.8.1) | `~7.1.0` (lock 7.1.1) |
| PhpSpreadsheet | `~1.29` (lock 1.29.0) | `~5.9` (lock 5.11.0) |
| siu-toba/rest | `~3.1` (lock 3.1.0) | `~4.1.0` (lock 4.1.0) |
| laminas-escaper | `~2.13.0` | `~2.18.0` |
| phpdotenv | `~5.6` (lock 5.6.0) | `~5.6` (lock 5.8.0) |
| Repositorio Composer | `https://satis.siu.edu.ar` (excluye siu-toba/rest) | igual |
| `minimum-stability` | `dev` | `dev` |

Observaciones:

- En v3.4.3 `composer.json` declara `php >=7.3`, pero el lock trae Symfony 6.4 (`security-core` 6.4.3). Symfony 6.4 requiere PHP >= 8.1 (verificar con `composer install` en contenedor). Por lo tanto, en la práctica el piso real de v3.4.3 es 8.1, no 7.3.
- v3.4.3 tiene dependencias `dev-*` (`dapphp/securimage: dev-nextgen`, `ioncube/php-openssl-cryptor: dev-master`, `guiguiboy/php-cli-progress-bar: dev-master`). En v3.5.2 se pasaron a `suggest` o se fijaron a versiones estables (`guiguiboy ~0.0.4`).
- `require-dev` sin pin: `simpletest/simpletest: *`, `greenlion/php-sql-parser: @dev`, `siu/arai-crypto: *`, `siu/arai-json-parser: *`. El lock es el único control de reproducibilidad.
- Los scripts `post-install-cmd` y `post-update-cmd` ejecutan `yarn` y `bin/instalar_assets.php` (instala jQuery, jquery-migrate, siu-js-app-launcher, y en 3.4.3 también ckeditor4). Esto exige Node/Yarn en el build y acceso a red. Es un punto de no reproducibilidad.
- `VERSION` dentro del tag v3.4.3 dice `3.4.1` (desfasado). En v3.5.2 dice `3.5.2`.

## 2. Extensiones PHP requeridas

Declaradas en `composer.json`:

- v3.4.3: `ext-curl`.
- v3.5.2: `ext-curl`, `ext-mbstring`.

Requeridas transitivamente por los paquetes del lock (v3.5.2, de `packages[].require`):

- `ext-json` (guzzle), `ext-ctype` (laminas-escaper, phpmailer, phpspreadsheet), `ext-mbstring` (laminas, zipstream, phpspreadsheet, siu-toba/rest), `ext-tokenizer` (php-parser), `ext-filter` y `ext-hash` (phpmailer), `ext-dom`, `ext-xml`, `ext-xmlreader`, `ext-xmlwriter`, `ext-simplexml`, `ext-libxml` (phpspreadsheet), `ext-gd` (phpspreadsheet, wmf), `ext-iconv` (phpspreadsheet, symfony polyfill), `ext-zip` y `ext-zlib` (phpspreadsheet, zipstream), `ext-fileinfo` (phpspreadsheet), `ext-openssl` (onelogin/xmlseclibs, ssl-cert-utils), `ext-pcre` (phpdotenv).
- Código propio: `toba_db_postgres7` usa PDO con DSN `pgsql:` (requiere `pdo_pgsql`) y también `pg_connect` en `get_pg_connect_nativo()`. Esa función no tiene callers dentro del repo, así que `ext-pgsql` solo haría falta para consumidores externos (verificar).
- Driver MySQL (`toba_db_mysql`), SQL Server, ODBC e Informix existen en `php/lib/db/` pero no tienen requerimiento de extensión en composer. Son drivers opcionales.

Lo que trae la imagen `docker-php/8.3-alpine` (`upstream/docker-php`, commit `5f06561`): bash, tzdata, php83, ctype, curl, dom, exif, fileinfo, gd, gmp, iconv, json, mbstring, opcache, openssl, pcntl, pdo_pgsql, phar, session, simplexml, sodium, tokenizer, zip, xml, xmlwriter, xsl, pecl-memcached. Con Apache: apache2 y php83-apache2.

Faltantes detectados en esa lista frente a los requisitos del lock: `xmlreader` (paquete `php83-xmlreader` en Alpine). `zlib`, `filter`, `hash`, `libxml`, `pcre`, `ctype` suelen venir compilados en Alpine, pero hay que confirmarlo con `php -m` dentro de la imagen. `pgsql` (no PDO) no está; solo importa si se usa `get_pg_connect_nativo`.

## 3. Entrypoints

v3.4.3 y v3.5.2 (mismos archivos, salvo lo indicado):

- CLI: `bin/toba` (`require_once('launcher.php')`), `bin/launcher.php` (carga autoload de Composer, Dotenv desde `entorno_toba.env`, luego `php/consola/run.php`), `bin/toba.bat`, `bin/toba_docker` (`docker exec` al contenedor de la instalación, lee `toba_docker.env`), `bin/instalar`, `bin/instalar.bat`, `bin/instalar_assets.php`, `bin/connection_test`, `bin/toba_versionar`, `bin/toba_zippear`, `bin/cambiar_short_tags`, `bin/svn_sincronizar`, `bin/svn_revertir`, `bin/herramientas/`.
- Web de proyecto (plantilla): `php/modelo/template_proyecto/www/aplicacion.php` (front controller de la aplicación), `aplicacion.produccion.php`, `rest.php` (API REST), `servicios.php` (servicios web SOAP/REST legados).
- Web del framework: `proyectos/toba_editor/www/aplicacion.php`, `proyectos/toba_usuarios/www/aplicacion.php`, `proyectos/toba_referencia/www/{aplicacion,rest,servicios}.php`.
- Núcleo: `php/nucleo/toba.php`, `php/consola/run.php`.
- `www/` del framework solo tiene assets (css, js, img, skins, swagger, temp, firmador_pdf).
- `docker-compose.yml`: servicio `pg` con `postgres:18`, servicio `web` con `siudocker/php:8.3-web-v1.6.0`, puerto web 8080 mapeado a 7008, volúmenes `ini_file` (a `/etc/php83/conf.d/90-custom.ini`) y `instalacion`. En v3.5.2 la imagen se actualizó (CHANGELOG 3.5.0).

## 4. CLI `toba` (comandos)

Dispatcher en `php/consola/` (`consola.php`, `interprete.php`, `menu.php`, `comando.php`, `run.php`). Comandos en `php/consola/comandos/`:

- `comando_instancia`, `comando_proyecto`, `comando_item`, `comando_instalacion`, `comando_instalacion_silenciosa`, `comando_nucleo`, `comando_toba`, `comando_personalizacion`, `comando_doc`, `comando_servicios_web`, `comando_test`, `comando_base`, `menu_toba`, `interprete_toba`.
- Opciones de `comando_nucleo` (idénticas en ambos tags): `parsear_ddl`, `migrar_ddl`, `exportar_datos`, `parsear_editores`, `comprimir_js`, `validar_js`, `compilar`, `zipversion`, `versionar`, `comprimir_versiones`, `autoload`, `foto_schema`, `compara_foto_schema`, `crear_caso_test`.
- `comando_test`: `ci`, `automaticos`, `convenciones`.
- Cambio entre tags: se agregaron migraciones (`php/modelo/migraciones/toba_migracion_3_5_0.php` y `php/modelo/migraciones_instancia/toba_migracion_3_5_0.php`). El resto de comandos se mantiene.

## 5. Conteo de clases públicas (aproximado)

Contado por declaraciones `class`, `interface` y `trait` con `rg` (no es un parser PHP; puede haber falsos positivos en comentarios).

| Área | v3.4.3 | v3.5.2 |
|---|---|---|
| Archivos `.php` totales del tag | 2212 | 2219 |
| `php/` sin `3ros/`: archivos `.php` | 564 | 568 |
| `php/` sin `3ros/`: declaraciones class/interface/trait | 601 (580 solo `class`) | 605 (583 solo `class`) |
| `php/3ros/` (código de terceros vendoreado): declaraciones | 241 | 241 |
| `php/modelo/` declaraciones | 205 | 207 |
| `php/nucleo/` declaraciones | 249 | 251 |
| `php/lib/` declaraciones | 50 | 50 |
| `php/convenciones/` declaraciones | 59 | 59 |
| `proyectos/` declaraciones (incluye toba_editor, toba_referencia, toba_usuarios, toba_testing) | 2056 | 2057 |
| `src/SIUToba/` (PSR-4 `SIUToba\Framework\`) | 1 (`Arai/RegistryHooksProyectoToba.php`) | 1 (igual) |

Nota: `php/3ros/` incluye phpCAS, jpgraph, PHP_CodeSniffer, phpDocumentor, simplesamlphp, poidsy, cssparser. Hay que tenerlo en cuenta para licencias y para el alcance del mantenimiento.

## 6. Tablas de metadatos y SQL

- Tablas de metadatos `apex_*` distintas en los DDL: 134 (igual en ambos tags).
- DDL PostgreSQL en `php/modelo/ddl/`: 27 archivos `pgsql_a00..a90` y `pgsql_t01_triggers.sql`, además de `modelo.xml` y subdirectorio `mysql/`.
- Cambio de esquema en 3.5.0: índice `idx_apex_msg_indice ON apex_msg (trim(indice), proyecto)` y `SET CONSTRAINTS` alrededor de la migración. La migración corre con `SET CONSTRAINTS ALL IMMEDIATE`/`DEFERRED`, lo que se justifica por un error de PostgreSQL con triggers pendientes.
- Archivos `.sql` totales del tag: 1389 (ambos). Por directorio: `proyectos/toba_editor` 524, `proyectos/toba_referencia` 356, `proyectos/toba_testing` 231, `proyectos/toba_usuarios` 150, `php/modelo` 72, `proyectos/curso_intro` 56.
- Catálogo y generación de DDL en `php/modelo/estructura_db/` (`toba_db_tablas_nucleo`, `_instancia`, `_proyecto`, `_componente`, `toba_db_secuencias`, `toba_db_catalogo_general`) y `php/lib/db/toba_generador_sentencias_postgres7.php`.
- Migraciones de metadatos: `toba_migracion_2_7_0` a `3_5_0` (v3.5.2) y `toba_migracion.php` base.
- Driver principal: PostgreSQL (`toba_db_postgres7`, `toba_parser_error_db_postgres7`, `toba_auditoria_tablas_postgres`). Los demás (`mysql`, `sqlserver`, `odbc`, `informix`) existen, pero las DDL de MySQL son parciales (un directorio).

## 7. Diferencias v3.4.3 a v3.5.2

- `git diff --shortstat`: 3172 archivos, +35485 / -4547. Estados: 2888 A (agregados), 284 M (modificados), 0 D (eliminados).
- Agregados: 2883 bajo `www/js` (assets, incluido ckeditor/jquery empaquetados según el cambio de `instalar_assets`), más `php/nucleo` (2), `php/modelo` (2, migraciones 3.5.0), `proyectos/toba_referencia` (1).
- Modificados en PHP (206 en total entre A y M): `php/nucleo` 44, `php/modelo` 24, `php/lib` 11 (incluye `lib/db/toba_db.php`, `toba_db_postgres7.php`, `toba_parseo.php`, `toba_svn.php`), `php/consola` 2, `php/toba_autoload.php`, `php/contrib` 1, `proyectos/toba_editor` 72, `proyectos/toba_usuarios` 43, `proyectos/toba_referencia` 30, `proyectos/toba_testing` 3, `www/img` 43, `www/css` 1.
- Cambios funcionales (CHANGELOG):
  - 3.5.0: PHP 8.3 mínimo; `ef_captcha` deprecado en favor de `toba_captcha_interface` (inyección de subclase, ejemplo en toba_referencia); `toba_vista_excel` ajustado a PhpSpreadsheet; índice en `apex_msg`; imagen base PHP/Postgres actualizada en `docker-compose.yml`; `saml_onelogin` acepta `AuthNContext`; `toba_hash::get_salt()` con más vueltas.
  - 3.5.1: fix de notices en exportación de usuarios; eliminación de `deprecateds` en `toba_ei_cuadro` y `toba_mail`.
  - 3.5.2: fix de testeo de WS desde toba_usuarios; ajustes de seguridad; eliminación de deprecateds; actualización de guzzle 8.5.0, onelogin 4.4.1, phpspreadsheet 5.11.0, xmlseclibs 4.0.2, symfony 7.4.x, phpdotenv 5.8.0.
- Riesgo de regresión alto por el salto de dependencias mayores: guzzle 7 a 8 y psr7 2 a 3, phpmailer 6 a 7, phpspreadsheet 1.x a 5.x, symfony 4.4/5.4/6 a 7. Requiere tests de regresión sobre exportación Excel, correo y REST.

## 8. Tests presentes

- Archivos de test (nombre `*test*.php` o `*Test*.php`): 88 en ambos tags. Infraestructura: `php/modelo/lib/testing_unitario/` (`toba_test_grupo_casos`), `php/nucleo/lib/toba_test_reporter.php`, `php/nucleo/lib/rest/rest_test_case.php`, `php/modelo/personalizacion/testing/` (casos de personalización), `php/modelo/lib/testing_selenium/` (conector base).
- Proyecto `proyectos/toba_testing` con 231 archivos SQL y casos de prueba del framework.
- Comando `toba test ci|automaticos|convenciones`. `automaticos` usa simpletest. `php-webdriver/webdriver ~1.8` (require-dev) para selenium, que necesita un servidor Selenium fuera del contenedor base.
- `.gitlab-ci.yml` (v3.5.2): solo job `dockercomposer` (`composer install --no-scripts --ignore-platform-reqs` en `composer:2.0`) y `sonarqube` con `allow_failure: true`. No ejecuta la suite PHP. Gap: no hay gate de tests automatizados en CI del framework.
- No hay `phpunit.xml` ni `phpunit` en dependencias. La suite es simpletest y toba_testing.

## 9. Puntos de extensión

- Interfaces públicas: `toba_interface_usuario`, `toba_interface_sesion`, `toba_interface_contexto_ejecucion`, `toba_autenticable`, `toba_captcha_interface` (3.5.0), `toba_callback_errores_validacion`, `toba_valida_datos`, `toba_tarea`, `toba_nodo_arbol`, `toba_vista_xslfo_callback_generacion`, `toba_impresion`.
- Métodos `extender_*`: `extender_objeto_js` (151 ocurrencias, hook por objeto JS), `extender_ei_grafico_conf`, `extender_componentes`, `extender_clases`, `extender_clase`, `extender`.
- Eventos de componente: clases `toba_evento_usuario`, `toba_molde_evento`, `toba_rf_grupo_eventos`, `toba_rf_subcomponente_evento`. Ventana de extensión por componente documentada en `php/nucleo/componentes/toba_componente.php` (línea 115).
- Autenticación enchufable: `toba_autenticacion_{basica,cas,openid,saml,saml_onelogin,ldap}` en `php/nucleo/lib/autenticacion/`.
- Integración ARAI-cli: `src/SIUToba/Arai/RegistryHooksProyectoToba.php` implementa `HooksInterface` (preConf, preConsume, postConsume, preProvide, postProvide).
- Plantillas de código y metadatos: `php/modelo/moldes_codigo/`, `moldes_metadatos/`, `asistentes/`.

## 10. Plan de imagen Docker reproducible

Objetivo: una imagen base por tag, con versiones fijas y verificables, que levante la instalación y corra CLI, web, REST y tests.

Imagen por tag:

- v3.5.2 (objetivo principal, alineado con `docker-compose.yml`):
  - Base: `alpine:3.23` con `php83` desde `docker-php/8.3-alpine` (o construir `FROM` la imagen del propio repo con digest fijado). Fijar digest sha256 de la imagen y registrar `php -v`.
  - PHP 8.3.x (último parche disponible al construir; pinear). PHP 8.3 es el mínimo declarado (`>=8.3`).
  - Extensiones a sumar sobre la lista actual de `docker-php`: `xmlreader` (faltante explícito), y confirmar con `php -m` que estén `zlib`, `filter`, `hash`, `libxml`, `pcre`, `ctype`, `openssl`, `iconv`, `dom`, `fileinfo`, `tokenizer`, `mbstring`, `curl`, `gd`, `zip`, `simplexml`, `xmlwriter`, `pdo_pgsql`, `json`.
  - Opcional: `pgsql` (solo si se usa `get_pg_connect_nativo`), `intl` (no requerido, solo sugerido por lock).
  - Apache 2.4 con `php83-apache2` (igual que docker-php/web) o FPM; decidir una sola.
  - Zona horaria `America/Argentina/Buenos_Aires` (variable `TZ`), `memory_limit` y demás de `ini_file`.
  - Composer: versión fija (2.x, la misma que `composer:2.0` de CI como mínimo; preferir 2.8+ por seguridad). Instalar con `composer install --no-dev --prefer-dist` usando `composer.lock` versionado y `COMPOSER_AUTH` por variable (sin secretos en la imagen). Gap: `repositories` apunta a `satis.siu.edu.ar`; registrar la disponibilidad y espejar los paquetes `siu-toba/*` y `siu/*` si el satis falla.
  - Node/Yarn: solo en la etapa de build de assets (`post-install-cmd`). Fijar versiones de `jquery`, `jquery-migrate`, `siu-js-app-launcher`. En runtime no hace falta Node.
- v3.4.3 (baseline histórico):
  - PHP 8.2 (o 8.1 como piso real por Symfony 6.4). Verificar con `composer install` antes de fijar. Usar `docker-php/8.2-alpine` como base.
  - Eliminar dependencias `dev-*` cuando sea posible: son fuente de no reproducibilidad (securimage nextgen, ioncube dev-master, cli-progress-bar dev-master). Usar el lock.

Base de datos (ambos):

- PostgreSQL 18 (`postgres:18`, igual que `docker-compose.yml` de v3.5.2). Pinear por digest. Para v3.4.3 usar el mismo major para aislar variables, y documentar si falla el DDL de 3.4.x.
- Encoding UTF8 y locale `es_AR.UTF-8` o `C.UTF-8` (decidir y registrar). Usuario y base creados por variables de entorno en el compose de prueba, sin credenciales reales.
- Verificar la instalación con `toba instalacion` (comando `comando_instalacion_silenciosa`) y migración `migrar_ddl`.

Reproducibilidad:

- Pin de imágenes por digest, `composer.lock` por tag, versión de Node/Yarn fija, hash de la salida de `php -m` y `composer show --locked` en un artefacto del build.
- Un Dockerfile por tag (`docker/toba-3.4.3/`, `docker/toba-3.5.2/`), un `docker-compose.yml` de prueba con postgres y web, y un script de smoke test: arranque de `bin/toba`, carga de `aplicacion.php`, `rest.php` y una corrida de `toba test automaticos`.
- Criterio de aceptación: `php -m` completo sin warnings, `composer install` sin `--ignore-platform-reqs`, `toba instalacion` OK, smoke test HTTP 200 en `aplicacion.php` y `rest.php`.

## 11. Gaps abiertos

1. Verificar `ext-xmlreader` y demás extensiones con `php -m` dentro de la imagen construida (no se pudo ejecutar contenedor en este relevamiento).
2. Confirmar el piso de PHP real para v3.4.3 con `composer install` (Symfony 6.4).
3. Dependencia de `satis.siu.edu.ar` y de `yarn`/CDN en build: no reproducible sin espejo.
4. CI del framework no corre la suite de tests; la suite simpletest requiere confirmar su estado en PHP 8.3.
5. Licencias: `licencia.txt` del framework (SIU-TOBA) es la fuente Clase A según `docs/sources.yml`. `siu-toba/rest`, `template-proyecto-toba`, `js-app-launcher`, `jwt-*`, `docker-php` no tienen licencia clara (Clase B): usar solo como referencia y adaptadores independientes. El `php/3ros/` vendoreado tiene sus propias licencias: revisar antes de redistribuir la imagen.
6. Tag v3.4.3 con `VERSION` desfasado (3.4.1): anotar en el registro de versión.
7. Driver MySQL y los demás drivers no verificados en imagen; fuera de alcance mientras el objetivo sea PostgreSQL.
8. El HEAD de `develop` (04dda8aa7) no se analizó; si se usa en producción, repetir este relevamiento.

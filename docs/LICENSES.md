# Licencias: código propio, SIU-Toba y dependencias

Corte: 2026-12-04, HEAD `93d5b96`. Fuentes medidas: `LICENSE` y `NOTICE` de este repo, `licencia.txt` del repo hermano `../siu-toba-modern` (leído en esta pasada), `docs/inventory/licencias-repos.md`, `docs/sources.yml`, y los SBOM de `docs/sbom/` (conteos calculados con `jq` sobre los campos `licenses` de cada componente).

Esto no es asesoramiento legal. Es un inventario medido, con los huecos marcados.

## 1. Código propio de este repo

| Ítem | Estado | Fuente |
|---|---|---|
| Licencia del código propio | **Apache License 2.0.** El archivo `LICENSE` contiene el texto completo de Apache-2.0 (verificado: cabecera "Version 2.0, January 2004"). `README.md` registra la decisión del titular (2026-12-04). Corrige la versión anterior de este documento que decía "NO ASIGNADA". | `LICENSE`, `README.md` |
| Pendiente | `LICENSE` no nombra titular ni año en su apéndice, y `NOTICE` no identifica al titular. El titular debe confirmar el copyright antes de publicar. No se inventa aquí. | `LICENSE`, `NOTICE` |
| Contribuciones | Apache-2.0 no exige CLA. Decidir si se pide DCO o CLA antes de aceptar contribuciones externas. | `docs/legal/PROVENANCE.md` |
| Datos | Sintéticos y ficticios. Sin datos personales, correos, pagos ni tarjetas reales. | `NOTICE`, `CLAUDE.md` |
| Marca | "Campus Abierto Demo". No es producto oficial del SIU, ni de la universidad, ni del Ministerio, ni de SIU-Toba. | `NOTICE` |

**Estado:** la licencia está asignada (Apache-2.0). Lo que falta es el titular del copyright en `LICENSE`/`NOTICE`. Acción: confirmación del titular. Los artefactos de terceros siguen sus propias licencias (secciones 2 a 4).

## 2. SIU-Toba (framework)

- **No es GPL ni AGPL.** Su licencia es una "LICENCIA DE USO" propia del Ministerio de Educación, Ciencia y Tecnología, no OSI. Texto medido en `../siu-toba-modern/licencia.txt` (encoding Windows-1252; el texto se leyó y no se copió al repo).
- Resumen de cláusulas medidas en ese texto:
  - Permite uso, copia, modificación y distribución gratuitos y a perpetuidad.
  - No se puede remover el texto que describe la titularidad de los derechos en los fuentes.
  - Si se modifica, hay que dejar constancia de los cambios.
  - Si se distribuye, incluir el texto de la licencia. Una versión adaptada debe distribuirse bajo una licencia que respete las mismas condiciones.
  - Un sistema desarrollado con SIU-Toba debe incluir en la ayuda en línea o en "Acerca de" la leyenda de que fue desarrollado con SIU-TOBA.
  - Sin garantía, y el licenciante no responde por daños.
  - La violación de cualquier cláusula revoca automáticamente la licencia.
- **Estado en este repo:** no hay código de SIU-Toba en `siu-modernization`. El fork PHP no existe todavía (ver `docs/COMPATIBILITY.md`). Por eso hoy no aplican las obligaciones de redistribución del framework, pero `NOTICE` ya menciona la leyenda para cuando haya fork.
- Repos de SIU-Toba sin licencia declarada (clase B, `docs/inventory/licencias-repos.md`): solo referencia de lectura, no se redistribuyen. `docs/sources.yml` registra `rest`, `template-proyecto-toba`, `jwt-session`, `jwt-util` y `docker-php` sin licencia encontrada.
- `js-app-launcher`: MIT declarado en `package.json` y `bower.json` (sin archivo LICENSE en la raíz, según `docs/sources.yml`).

## 3. Sistemas SIU no Toba (Guaraní, Araucano, Mapuche, Pilagá, Kolla, Wichi, Araí, SUDOCU, SQ)

- Clase C según el mandato y `docs/sources.yml`: no hay código público verificado con licencia. No se incluye código de estos sistemas en el repo.
- La documentación y las especificaciones (API REST Guaraní, wiki Guaraní-Araucano) se usaron solo para inventario. Su licencia no está verificada; no se redistribuyen salvo el inventario y sus hashes (`docs/inventory/contratos-api.md`).
- **GAP:** no hay licencia verificada para ninguno de estos componentes. No aplica ningún "AGPL/GPL" porque no hay código de ellos.

## 4. Dependencias de terceros (medido en los SBOM)

Fuentes: `docs/sbom/backend-bom.cdx.json` (CycloneDX 1.6, 102 componentes, 0 sin licencia; regenerado en esta pasada con `cyclonedx-maven-plugin` 2.9.1 por CLI, sin tocar `pom.xml`) y `docs/sbom/frontend-bom.cdx.json` (CycloneDX 1.6, regenerado en esta pasada con `@cyclonedx/cyclonedx-npm@4.2.1` desde `frontend/package-lock.json`; 161 componentes, 0 sin licencia).

Backend (Maven), conteo por licencia declarada (`jq` sobre el SBOM; un componente con dos licencias cuenta en ambas filas):

| Licencia | Ocurrencias |
|---|---|
| Apache-2.0 | 82 |
| BSD-3-Clause | 9 |
| EPL-2.0 | 6 |
| MIT | 3 |
| BSD-2-Clause | 2 (`HdrHistogram`, `postgresql`) |
| CC0-1.0 | 2 (`HdrHistogram`, `LatencyUtils`) |
| GPL-2.0 with classpath exception | 2 (`jakarta.annotation-api`, `jakarta.transaction-api`) |
| LGPL-2.1-only | 2 (`logback-classic`, `logback-core`) |
| Sin licencia | 0 |

Frontend (npm), conteo de los componentes del lock (incluye dependencias de desarrollo):

| Licencia | Componentes |
|---|---|
| MIT | 112 |
| Apache-2.0 | 28 |
| MPL-2.0 | 14 (incluye `axe-core` 4.14.1 y `lightningcss`) |
| BSD-2-Clause | 2 |
| BSD-3-Clause | 2 |
| ISC | 2 |
| BlueOak-1.0.0 | 1 |

Lectura de los números:

- No hay AGPL ni GPL sin excepción en las dependencias. Las dos GPL-2.0 que aparecen tienen classpath exception (APIs Jakarta). Las LGPL de logback se usan como dependencias sin modificar.
- MPL-2.0 (axe-core, lightningcss) exige compartir cambios de sus archivos si se modifican. Este repo no los modifica.
- El frontend no tiene componentes GPL ni LGPL (0 entradas con "GPL" en `frontend-bom.cdx.json`). Los datos son declaraciones de `package.json` y del POM, no una auditoría legal: falta revisión jurídica.

**Dependencias fuera del SBOM:** las imágenes base (`postgres`, `eclipse-temurin`, `node`, `nginx-unprivileged`) conservan sus licencias y no están en el SBOM.

## 5. Herramientas y su estado

| Ítem | Estado |
|---|---|
| SBOM backend `backend-bom.cdx.json` | Presente. Regenerado en esta pasada con `cd backend && ./mvnw -B -ntp org.cyclonedx:cyclonedx-maven-plugin:2.9.1:makeAggregateBom -DoutputFormat=json -DoutputName=backend-bom -DschemaVersion=1.6` (CLI, `pom.xml` sin cambios; el plugin se descargó a `~/.m2`). **Exit 0**, 102 componentes. Regenerar requiere red o el plugin ya cacheado. **GAP:** el plugin sigue fuera de `backend/pom.xml`; pedido en `docs/swarm/deps-requests.md` (lo edita el coordinador). |
| SBOM frontend `frontend-bom.cdx.json` | Regenerado en esta pasada con `npx -y @cyclonedx/cyclonedx-npm@4.2.1 --package-lock-only --output-format JSON --spec-version 1.6 frontend/package.json`. Exit 0. |
| SBOM e2e | **No aplica como manifiesto propio:** `e2e/` no tiene `package.json` ni lock. Sus dependencias (`@playwright/test`, `@axe-core/playwright`) están declaradas en `frontend/package.json`, así que el SBOM frontend las cubre. |
| Árbol Maven | `docs/sbom/java-tree.txt`, generado con `./mvnw -o -q dependency:tree` (offline, 163 líneas). Sirve de inventario, no reemplaza al SBOM. |
| Escaneos (Trivy, gitleaks, npm audit) | Ya existen en `docs/sbom/*.json` de corridas anteriores. No se rehicieron en esta pasada. Ver `docs/SECURITY.md`. |

## 6. Atribuciones

- `NOTICE` atribuye SIU-TOBA, dependencias y la aclaración de que el proyecto no es oficial del SIU.
- Imágenes base: cada proyecto aplica su propia licencia.

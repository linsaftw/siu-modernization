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

Árbol de trabajo: 48 hallazgos, distribuidos así:

| Ruta | Regla | Estado | Motivo |
|---|---|---|---|
| `backend/src/test/java/ar/linsaftw/demo/acceso/AccesoIntegracionTest.java` (trackeado) | generic-api-key | **Falso positivo** | Línea 204-205: la cadena `"Otra-Clave-Sintetica-2027"` es una clave sintética de prueba para verificar que un token de un solo uso no se reutiliza. No es credencial real. |
| `upstream/**` (ignorado, framework de terceros) | jwt, private-key, generic-api-key, square-access-token | Fuera de alcance del repo | Material de prueba del framework Toba/SimpleSAML/jpgraph (claves de ejemplo `server.key`, `cliente.pkey`, tokens de tests). Ignorado por `.gitignore`. No se verificó cada hit línea por línea. |
| `.artifacts/gate*.log` (ignorado, 6 archivos) | generic-api-key | **No verificado** | Logs locales de gates; 14-15 hits por archivo. No se abrieron; deben revisarse antes de compartir el directorio. |
| `backend/target/surefire-reports/*.xml` (ignorado) | generic-api-key | Artefactos de build | Reportes de test que incluyen las mismas cadenas sintéticas. |
| `.claude/worktrees/**` (ignorado) | generic-api-key | Copia de trabajo | Misma prueba que el falso positivo de arriba. |
| `upstream/**/curleame.sh` (ignorado) | curl-auth-user | Ejemplos del framework | Fuera de alcance. |

Historia git: 1 hallazgo (el mismo falso positivo, en `f65e764`). No hay secretos reales en la historia analizada.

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

## 9. Lo que no se hizo

- No se ejecutó OWASP dependency-check.
- No se corrieron los tests ni `make demo`; no hay capturas que revisar en esta pasada.
- No se verificó el contenido de `.artifacts/gate*.log` ni cada hit de `upstream/`.
- No se hizo push, no se tocó `.env`, no se borró ningún contenedor ajeno.

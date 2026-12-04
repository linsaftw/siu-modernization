# SBOM, licencias y secretos (SHA 2cf3b508b4d2, 2026-12-04)

Herramientas en /run/media/linsaftw/SDD/work/tools: @cyclonedx/cyclonedx-npm, license-checker-rseidelsohn, gitleaks 8.30.1.
Evidencia: `.artifacts/sbom-20261204/` (CycloneDX JSON por paquete, resumen de licencias, informes gitleaks).

| Control | Resultado |
|---|---|
| SBOM backend-node (prod) | CycloneDX, 61 componentes, rc=0 |
| SBOM frontend (prod) | CycloneDX, 3 componentes, rc=0 (el front se sirve estatico; las dependencias de build no se publican) |
| Licencias backend-node | MIT 53, BSD-3-Clause 5, ISC 4. Sin UNKNOWN ni copyleft |
| Licencias frontend | MIT 3 |
| gitleaks (152 commits) | 6 hallazgos `generic-api-key`, todos falsos positivos: clave sintetica de test (`ark_test_clave_sintetica_0001`), encabezado de doc, claves de test y lista de contrasenas debiles prohibidas. Huellas en `.gitleaksignore`. Segunda corrida con .gitleaksignore: rc=0, no leaks found |
| npm audit | 0 vulnerabilidades (backend-node y frontend) |

Limites: no se genero SBOM Java (`mvn` ausente); osv-scanner no instalado (npm audit cubre npm). Un hallazgo nuevo de gitleaks vuelve a fallar el gate.

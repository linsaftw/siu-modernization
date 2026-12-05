# Dossier B2 — Campus Abierto Demo

## Alcance y veredicto

Este dossier consolida evidencia documental disponible; no certifica una instalación institucional, publicación, envío externo ni tratamiento de datos reales. El plan B2 pide un dossier presentable sin prometer ahorro de horas, seguridad absoluta ni sustitución oficial no demostrada (`docs/UNIVERSIDADES_2027_B2_PLAN.md`, §5 y salida final).

**Estado: PARTIAL.** La evidencia de gates está repartida entre cortes y SHAs; no se declara DONE_INTERNAL ni se afirma que todos los criterios controlables estén verdes en un mismo SHA. La matriz de gates vigente y sus limitaciones están en `docs/STATUS.md`; el detalle y procedencia en `docs/EVIDENCE.md`.

## Qué demuestra la evidencia disponible

- **Runtime y pruebas:** `docs/EVIDENCE.md` registra para el SHA `aabc7efb257cbe7ebe8cb5e42fc1150dbde00594` tsc exit 0, backend-node 823/823, frontend 225/225, diferencial 180/180 y E2E 240/240 (líneas 5–16). Es evidencia de esa corrida y no una garantía sobre otro SHA.
- **Seguridad:** `docs/EVIDENCE.md` informa auditoría npm sin vulnerabilidades para dependencias de producción backend-node y frontend, y pruebas STRIDE H-1 a H-6 (`docs/qa/SEGURIDAD-2026-12-04.md`), en el corte descrito en las líneas 25–41.
- **Experiencia y accesibilidad:** la misma evidencia informa axe en tres viewports, y E2E con 240 resultados en el corte B2 (líneas 15, 37–38). Son resultados de demo, no validación con una universidad.
- **Rendimiento:** benchmark de una corrida: `mvn verify` 317,5 s frente a tsc+Vitest 63,9 s (`docs/EVIDENCE.md`, línea 39; `docs/benchmarks/RESULTADOS-2026-12-04.md`). No se extrapola a ahorro de recursos o tiempo institucional.
- **Operación:** la demo usa datos sintéticos y el runbook documenta instalación/operación y seguridad de recursos (`docs/runbook/RUNBOOK.md`, §§1–3). No ejecutar ni desplegar producción como parte de este dossier.

## Compatibilidad e integración

| Área | Estado | Evidencia y límite |
|---|---|---|
| API propia `/api/demo/v1` | VERIFIED para las rutas/casos cubiertos por sus pruebas, no para integración institucional | Los resultados diferenciales y E2E del corte B2 están en `docs/EVIDENCE.md`; el alcance por caso se documenta en `docs/COMPATIBILITY.md`, §4. |
| Adaptadores REST Guaraní v1/v2 | PARTIAL | 83 operaciones implementadas con forma sintética y pruebas, pero sin baseline real ni autenticación institucional verificada (`docs/COMPATIBILITY.md`, §§1–2 y matriz B2). |
| SIU-Toba y CLI | PARTIAL (solo replay; sin afirmación de compatibilidad) | El CLI comparó byte a byte stdout+exit en 39/60 casos; 21/60 siguen BLOCKED_EXTERNAL. `src/replay.ts` reproduce argv de capturas, no semántica Toba. Evidencia y solicitud externa concreta: `docs/qa/TOBA-CLI-AUDIT-B2.md`; alcance general: `docs/COMPATIBILITY.md`, §1. |
| Araucano oficial | BLOCKED_EXTERNAL | La exportación local/provisional es PARTIAL; homologación oficial no verificada (`docs/COMPATIBILITY.md`, §3 y matriz B2). |
| Wichi, Mapuche, Pilagá, SSO y firma/HSM | BLOCKED_EXTERNAL | Faltan contratos, fixtures, autorización o entorno institucional según cada integración (`docs/COMPATIBILITY.md`, matriz B2). No se conectó a servicios reales. |

La API sintética, los datos sintéticos y las pruebas internas no demuestran interoperabilidad con instalaciones oficiales. Los estados y gates vigentes se detallan en `docs/STATUS.md` y `docs/PROJECT_STATE.md`.

## Límites y siguiente paso

No se declara cumplimiento completo, ahorro medido para una institución, seguridad absoluta, homologación oficial ni reemplazo de sistemas SIU. Los gates parciales/no verificados y sus causas se mantienen tal como los documentan `docs/STATUS.md`, `docs/PROJECT_STATE.md` y `docs/COMPATIBILITY.md`. Próximo paso: cerrar evidencia de gates internos en un SHA según el plan B2; tratar los contratos, accesos y validaciones institucionales como bloqueos externos, sin publicar ni desplegar a producción (`docs/UNIVERSIDADES_2027_B2_PLAN.md`, §§5–6).

## Operación y SBOM (2026-12-05)

- **Guarda de disco:** `make doctor` sale con exit 2: `MISS disco 3G < 12G` en el volumen SDD (`df`: 4.0G libres, 100% usado). El resto de precondiciones pasa (jq, flock, rg, node, npm, docker daemon, .env, heavy.lock libre). Ningún gate pesado debe correr hasta liberar espacio. Candidatos propios de limpieza: `.artifacts/` (66M, contiene evidencia protegida: no borrar sin revisar `docs/EVIDENCE.md`) y `node_modules` regenerables (`backend-node` 91M, `frontend` 158M). Fuera del repo no se borró nada.
- **SBOM refrescados:** `docs/release/sbom-backend-node.json` (100 componentes) y `docs/release/sbom-frontend.json` (97 componentes), CycloneDX 1.6, generados el 2026-12-05 con `npx @cyclonedx/cyclonedx-npm`. Inventario de licencias actualizado en `docs/release/LICENCIAS.md`. Las listas de licencias copyleft (MPL-2.0: 2 en backend-node, 4 en frontend) siguen pendientes de revisión legal; no es dictamen.
- **Pendiente:** Syft/Trivy/gitleaks no están instalados; el escaneo de SBOM con Trivy queda sin regenerar.

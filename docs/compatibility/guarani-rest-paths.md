# Matriz de paths Guarani REST (generada, no editar a mano)

Generada por `scripts/compat/generar-rutas-guarani.sh` desde `docs/inventory/specs/guarani_v1.json` y `guarani_v2.json`.
Estados segun el codigo de `backend-node/src/modules/compat` (v1: `RUTAS_GAP_501`; v2: `estado` en `handlers/v2/operaciones-reales.ts`):
- IMPLEMENTADO: respuesta real (v2 `real`; v1 sin 501).
- PARCIAL: responde con datos sinteticos o persistencia compat (v2 `parcial`); no cuenta como compatibilidad total.
- GAP: responde 501 `COMPAT_NO_IMPLEMENTADO`; no cuenta como compatibilidad.
Paridad con el oraculo Java por operacion: ver `scripts/diff` (diferencial v2).
Auth de la instalacion Guarani, formato de error y paginacion: GAP (ver docs/COMPATIBILITY.md sec. 2).

| Version | Metodo | Ruta | Estado |
|---|---|---|---|
| v1 | GET | `/guarani/rest/v1/alumnos` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/comisiones` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/comisiones/{id_comision}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/comisiones/{id_comision}/docentes` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/convocatorias` | IMPLEMENTADO |
| v1 | PUT | `/guarani/rest/v1/convocatorias/{id_convocatoria}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/aspirantes` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/definicion` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/cursos` | IMPLEMENTADO |
| v1 | POST | `/guarani/rest/v1/cursos` | IMPLEMENTADO |
| v1 | DELETE | `/guarani/rest/v1/cursos/{id_curso}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/cursos/{id_curso}` | IMPLEMENTADO |
| v1 | PUT | `/guarani/rest/v1/cursos/{id_curso}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/cursos/{id_curso}/alumnos` | IMPLEMENTADO |
| v1 | DELETE | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | IMPLEMENTADO |
| v1 | PUT | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/docentes` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}/comisiones` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}/mesas` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/info` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/inscripciones` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/inscripciones-mesas` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/inscripciones/{id_inscripcion}` | IMPLEMENTADO |
| v1 | POST | `/guarani/rest/v1/morosos` | IMPLEMENTADO |
| v1 | POST | `/guarani/rest/v1/notificaciones-pagos` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/oferta-cursos` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/personas` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/agenda` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/datosanalitico` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/datospersonales` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/planes-versiones` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/planes-versiones/{id_plan_version}/actividades` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/preinscriptos` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/preinscriptos/{id_preinscripcion}/agenda` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/propuestas-formativas` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/propuestas-formativas/{id_propuesta}` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/status` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/alumnos` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/alumnos-cambios-calidades` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/alumnos-no-regulares` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/alumnos-pasivos` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/comisiones` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/comisiones/{id_comision}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/comisiones/{id_comision}/docentes` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/convocatorias` | IMPLEMENTADO |
| v2 | PUT | `/guarani/rest/v2/convocatorias/{id_convocatoria}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/cursos` | PARCIAL |
| v2 | POST | `/guarani/rest/v2/cursos` | PARCIAL |
| v2 | DELETE | `/guarani/rest/v2/cursos/{id_curso}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/cursos/{id_curso}` | PARCIAL |
| v2 | PUT | `/guarani/rest/v2/cursos/{id_curso}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/cursos/{id_curso}/alumnos` | PARCIAL |
| v2 | DELETE | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | PARCIAL |
| v2 | PUT | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/docentes` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}/comisiones` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}/mesas` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/info` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/inscripciones` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/inscripciones-mesas` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/inscripciones/{id_inscripcion}` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/licencias-estudiantiles` | PARCIAL |
| v2 | POST | `/guarani/rest/v2/morosos` | PARCIAL |
| v2 | POST | `/guarani/rest/v2/notificaciones-pagos` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/oferta-cursos` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/personas` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/agenda` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/datosanalitico` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/datospersonales` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/planes-versiones` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/planes-versiones/{id_plan_version}/actividades` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/preinscriptos` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/propuestas-formativas` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/propuestas-formativas/{id_propuesta}` | PARCIAL |
| v2 | POST | `/guarani/rest/v2/reaperturas-convocatorias` | PARCIAL |
| v2 | GET | `/guarani/rest/v2/status` | IMPLEMENTADO |

Total: 83 operaciones; IMPLEMENTADO: 47; PARCIAL: 36; GAP: 0.

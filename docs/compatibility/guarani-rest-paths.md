# Matriz de paths Guarani REST (generada, no editar a mano)

Generada por `scripts/compat/generar-rutas-guarani.sh` desde `docs/inventory/specs/guarani_v1.json` y `guarani_v2.json`.
Alcance real: solo `GET /status` y `GET /info` (v1 y v2) estan IMPLEMENTADOS. El resto responde 501 `COMPAT_NO_IMPLEMENTADO` y **no cuenta como compatibilidad**.
Auth de la instalacion Guarani, formato de error y paginacion: GAP (ver docs/COMPATIBILITY.md sec. 2).

| Version | Metodo | Ruta | Estado |
|---|---|---|---|
| v1 | GET | `/guarani/rest/v1/alumnos` | GAP |
| v1 | GET | `/guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}` | GAP |
| v1 | GET | `/guarani/rest/v1/comisiones` | GAP |
| v1 | GET | `/guarani/rest/v1/comisiones/{id_comision}` | GAP |
| v1 | GET | `/guarani/rest/v1/comisiones/{id_comision}/docentes` | GAP |
| v1 | GET | `/guarani/rest/v1/convocatorias` | GAP |
| v1 | PUT | `/guarani/rest/v1/convocatorias/{id_convocatoria}` | GAP |
| v1 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/aspirantes` | GAP |
| v1 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/definicion` | GAP |
| v1 | GET | `/guarani/rest/v1/cursos` | GAP |
| v1 | POST | `/guarani/rest/v1/cursos` | GAP |
| v1 | DELETE | `/guarani/rest/v1/cursos/{id_curso}` | GAP |
| v1 | GET | `/guarani/rest/v1/cursos/{id_curso}` | GAP |
| v1 | PUT | `/guarani/rest/v1/cursos/{id_curso}` | GAP |
| v1 | GET | `/guarani/rest/v1/cursos/{id_curso}/alumnos` | GAP |
| v1 | DELETE | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | GAP |
| v1 | PUT | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | GAP |
| v1 | GET | `/guarani/rest/v1/docentes` | GAP |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}` | GAP |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}/comisiones` | GAP |
| v1 | GET | `/guarani/rest/v1/docentes/{id_docente}/mesas` | GAP |
| v1 | GET | `/guarani/rest/v1/info` | IMPLEMENTADO |
| v1 | GET | `/guarani/rest/v1/inscripciones` | GAP |
| v1 | GET | `/guarani/rest/v1/inscripciones-mesas` | GAP |
| v1 | GET | `/guarani/rest/v1/inscripciones/{id_inscripcion}` | GAP |
| v1 | POST | `/guarani/rest/v1/morosos` | GAP |
| v1 | POST | `/guarani/rest/v1/notificaciones-pagos` | GAP |
| v1 | GET | `/guarani/rest/v1/oferta-cursos` | GAP |
| v1 | GET | `/guarani/rest/v1/personas` | GAP |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/agenda` | GAP |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/datosanalitico` | GAP |
| v1 | GET | `/guarani/rest/v1/personas/{persona}/datospersonales` | GAP |
| v1 | GET | `/guarani/rest/v1/planes-versiones` | GAP |
| v1 | GET | `/guarani/rest/v1/planes-versiones/{id_plan_version}/actividades` | GAP |
| v1 | GET | `/guarani/rest/v1/preinscriptos` | GAP |
| v1 | GET | `/guarani/rest/v1/preinscriptos/{id_preinscripcion}/agenda` | GAP |
| v1 | GET | `/guarani/rest/v1/propuestas-formativas` | GAP |
| v1 | GET | `/guarani/rest/v1/propuestas-formativas/{id_propuesta}` | GAP |
| v1 | GET | `/guarani/rest/v1/status` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/alumnos` | GAP |
| v2 | GET | `/guarani/rest/v2/alumnos-cambios-calidades` | GAP |
| v2 | GET | `/guarani/rest/v2/alumnos-no-regulares` | GAP |
| v2 | GET | `/guarani/rest/v2/alumnos-pasivos` | GAP |
| v2 | GET | `/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}` | GAP |
| v2 | GET | `/guarani/rest/v2/comisiones` | GAP |
| v2 | GET | `/guarani/rest/v2/comisiones/{id_comision}` | GAP |
| v2 | GET | `/guarani/rest/v2/comisiones/{id_comision}/docentes` | GAP |
| v2 | GET | `/guarani/rest/v2/convocatorias` | GAP |
| v2 | PUT | `/guarani/rest/v2/convocatorias/{id_convocatoria}` | GAP |
| v2 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes` | GAP |
| v2 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion` | GAP |
| v2 | GET | `/guarani/rest/v2/cursos` | GAP |
| v2 | POST | `/guarani/rest/v2/cursos` | GAP |
| v2 | DELETE | `/guarani/rest/v2/cursos/{id_curso}` | GAP |
| v2 | GET | `/guarani/rest/v2/cursos/{id_curso}` | GAP |
| v2 | PUT | `/guarani/rest/v2/cursos/{id_curso}` | GAP |
| v2 | GET | `/guarani/rest/v2/cursos/{id_curso}/alumnos` | GAP |
| v2 | DELETE | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | GAP |
| v2 | PUT | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | GAP |
| v2 | GET | `/guarani/rest/v2/docentes` | GAP |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}` | GAP |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}/comisiones` | GAP |
| v2 | GET | `/guarani/rest/v2/docentes/{id_docente}/mesas` | GAP |
| v2 | GET | `/guarani/rest/v2/info` | IMPLEMENTADO |
| v2 | GET | `/guarani/rest/v2/inscripciones` | GAP |
| v2 | GET | `/guarani/rest/v2/inscripciones-mesas` | GAP |
| v2 | GET | `/guarani/rest/v2/inscripciones/{id_inscripcion}` | GAP |
| v2 | GET | `/guarani/rest/v2/licencias-estudiantiles` | GAP |
| v2 | POST | `/guarani/rest/v2/morosos` | GAP |
| v2 | POST | `/guarani/rest/v2/notificaciones-pagos` | GAP |
| v2 | GET | `/guarani/rest/v2/oferta-cursos` | GAP |
| v2 | GET | `/guarani/rest/v2/personas` | GAP |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/agenda` | GAP |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/datosanalitico` | GAP |
| v2 | GET | `/guarani/rest/v2/personas/{persona}/datospersonales` | GAP |
| v2 | GET | `/guarani/rest/v2/planes-versiones` | GAP |
| v2 | GET | `/guarani/rest/v2/planes-versiones/{id_plan_version}/actividades` | GAP |
| v2 | GET | `/guarani/rest/v2/preinscriptos` | GAP |
| v2 | GET | `/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda` | GAP |
| v2 | GET | `/guarani/rest/v2/propuestas-formativas` | GAP |
| v2 | GET | `/guarani/rest/v2/propuestas-formativas/{id_propuesta}` | GAP |
| v2 | POST | `/guarani/rest/v2/reaperturas-convocatorias` | GAP |
| v2 | GET | `/guarani/rest/v2/status` | IMPLEMENTADO |

Total: 83 operaciones; IMPLEMENTADO: 4; GAP: 79.

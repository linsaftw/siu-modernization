# Cobertura de tests por operacion Guarani (generado)

Generado por `scripts/compat/cobertura-operaciones.sh` desde `backend-node/src/modules/compat/operaciones.ts` y `backend-node/tests/compat/`.
Criterio: test dedicado = archivo de tests/compat que no es enumerador generico (`contrato-operaciones.db`, `rutas`, `contrato-specs`) y contiene la ruta y el metodo de la operacion. Heuristica textual: no prueba el assert, solo que hay un caso que la invoca.

| id | Metodo | Ruta | Version | Handler v2 (operaciones-reales.ts) | Tests dedicados |
|---|---|---|---|---|---|
| 84 | GET | `/guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}` | v1 | - | certificados-y-v2-lectura.test.ts, equivalencias-adaptadores.db.test.ts, handlers-v1.test.ts |
| 85 | GET | `/guarani/rest/v1/convocatorias` | v1 | - | handlers-v1.test.ts |
| 86 | GET | `/guarani/rest/v1/inscripciones` | v1 | - | handlers-v1.test.ts |
| 87 | GET | `/guarani/rest/v1/inscripciones-mesas` | v1 | - | handlers-v1.test.ts |
| 88 | GET | `/guarani/rest/v1/preinscriptos` | v1 | - | handlers-v1.test.ts, propuestas-alumnos.db.test.ts |
| 89 | GET | `/guarani/rest/v2/licencias-estudiantiles` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts, handlers-v1.test.ts |
| 90 | GET | `/guarani/rest/v1/propuestas-formativas` | v1 | - | propuestas-alumnos.db.test.ts |
| 91 | GET | `/guarani/rest/v2/propuestas-formativas` | v2 | operaciones-reales.ts | handlers-v2.test.ts |
| 92 | GET | `/guarani/rest/v1/propuestas-formativas/{id_propuesta}` | v1 | - | propuestas-alumnos.db.test.ts |
| 93 | GET | `/guarani/rest/v2/propuestas-formativas/{id_propuesta}` | v2 | operaciones-reales.ts | handlers-v2.test.ts |
| 94 | GET | `/guarani/rest/v1/planes-versiones` | v1 | - | handlers-v1.test.ts |
| 95 | GET | `/guarani/rest/v1/planes-versiones/{id_plan_version}/actividades` | v1 | - | handlers-v1.test.ts, propuestas-alumnos.db.test.ts |
| 96 | POST | `/guarani/rest/v1/notificaciones-pagos` | v1 | - | handlers-v1.test.ts, propuestas-alumnos.db.test.ts |
| 97 | POST | `/guarani/rest/v1/morosos` | v1 | - | handlers-v1.test.ts, propuestas-alumnos.db.test.ts |
| 98 | GET | `/guarani/rest/v1/status` | v1 | - | handlers-v1.test.ts, resto-namespace.db.test.ts, seguridad.db.test.ts |
| 99 | GET | `/guarani/rest/v1/info` | v1 | - | handlers-v1.test.ts |
| 101 | PUT | `/guarani/rest/v1/convocatorias/{id_convocatoria}` | v1 | - | handlers-v1.test.ts |
| 102 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/definicion` | v1 | - | handlers-v1.test.ts |
| 103 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/aspirantes` | v1 | - | handlers-v1.test.ts |
| 104 | POST | `/guarani/rest/v2/reaperturas-convocatorias` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 105 | GET | `/guarani/rest/v1/preinscriptos/{id_preinscripcion}/agenda` | v1 | - | handlers-v1.test.ts |
| 106 | GET | `/guarani/rest/v1/inscripciones/{id_inscripcion}` | v1 | - | handlers-v1.test.ts |
| 107 | GET | `/guarani/rest/v1/personas` | v1 | - | handlers-v1.test.ts |
| 108 | GET | `/guarani/rest/v1/personas/{persona}/agenda` | v1 | - | handlers-v1.test.ts |
| 109 | GET | `/guarani/rest/v1/personas/{persona}/datosanalitico` | v1 | - | handlers-v1.test.ts |
| 110 | GET | `/guarani/rest/v1/personas/{persona}/datospersonales` | v1 | - | handlers-v1.test.ts |
| 111 | GET | `/guarani/rest/v1/docentes` | v1 | - | handlers-v1.test.ts |
| 112 | GET | `/guarani/rest/v1/docentes/{id_docente}` | v1 | - | handlers-v1.test.ts |
| 113 | GET | `/guarani/rest/v1/docentes/{id_docente}/comisiones` | v1 | - | handlers-v1.test.ts |
| 114 | GET | `/guarani/rest/v1/docentes/{id_docente}/mesas` | v1 | - | handlers-v1.test.ts |
| 115 | GET | `/guarani/rest/v1/alumnos` | v1 | - | handlers-v1.test.ts |
| 125 | GET | `/guarani/rest/v1/cursos` | v1 | - | equivalencias-adaptadores.db.test.ts, handlers-v1.test.ts |
| 126 | POST | `/guarani/rest/v1/cursos` | v1 | - | equivalencias-adaptadores.db.test.ts, handlers-v1.test.ts |
| 127 | GET | `/guarani/rest/v1/cursos/{id_curso}` | v1 | - | handlers-v1.test.ts |
| 128 | PUT | `/guarani/rest/v1/cursos/{id_curso}` | v1 | - | handlers-v1.test.ts |
| 129 | DELETE | `/guarani/rest/v1/cursos/{id_curso}` | v1 | - | handlers-v1.test.ts |
| 130 | GET | `/guarani/rest/v1/cursos/{id_curso}/alumnos` | v1 | - | handlers-v1.test.ts |
| 131 | PUT | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | v1 | - | handlers-v1.test.ts |
| 132 | DELETE | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | v1 | - | handlers-v1.test.ts |
| 133 | GET | `/guarani/rest/v1/comisiones` | v1 | - | handlers-v1.test.ts |
| 134 | GET | `/guarani/rest/v1/comisiones/{id_comision}` | v1 | - | handlers-v1.test.ts |
| 135 | GET | `/guarani/rest/v1/comisiones/{id_comision}/docentes` | v1 | - | handlers-v1.test.ts |
| 136 | GET | `/guarani/rest/v1/oferta-cursos` | v1 | - | handlers-v1.test.ts |
| 137 | GET | `/guarani/rest/v2/alumnos-cambios-calidades` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts, propuestas-alumnos.db.test.ts |
| 138 | GET | `/guarani/rest/v2/alumnos-no-regulares` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts, propuestas-alumnos.db.test.ts |
| 139 | GET | `/guarani/rest/v2/alumnos-pasivos` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts, equivalencias-adaptadores.db.test.ts, propuestas-alumnos.db.test.ts, resto-namespace.db.test.ts, seguridad.db.test.ts |
| 145 | GET | `/guarani/rest/v2/convocatorias` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 146 | GET | `/guarani/rest/v2/inscripciones` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 147 | GET | `/guarani/rest/v2/inscripciones-mesas` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 148 | GET | `/guarani/rest/v2/preinscriptos` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 149 | GET | `/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts, handlers-v2.test.ts |
| 150 | GET | `/guarani/rest/v2/planes-versiones` | v2 | operaciones-reales.ts | propuestas-alumnos.db.test.ts |
| 151 | GET | `/guarani/rest/v2/planes-versiones/{id_plan_version}/actividades` | v2 | operaciones-reales.ts | propuestas-alumnos.db.test.ts |
| 152 | POST | `/guarani/rest/v2/notificaciones-pagos` | v2 | operaciones-reales.ts | propuestas-alumnos.db.test.ts |
| 153 | POST | `/guarani/rest/v2/morosos` | v2 | operaciones-reales.ts | handlers-v1.test.ts, propuestas-alumnos.db.test.ts |
| 154 | GET | `/guarani/rest/v2/personas` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 155 | GET | `/guarani/rest/v2/personas/{persona}/agenda` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 156 | GET | `/guarani/rest/v2/personas/{persona}/datosanalitico` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 157 | GET | `/guarani/rest/v2/personas/{persona}/datospersonales` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 158 | GET | `/guarani/rest/v2/docentes` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 159 | GET | `/guarani/rest/v2/docentes/{id_docente}` | v2 | operaciones-reales.ts | certificados-y-v2-lectura.test.ts |
| 160 | GET | `/guarani/rest/v2/docentes/{id_docente}/comisiones` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 161 | GET | `/guarani/rest/v2/docentes/{id_docente}/mesas` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 162 | GET | `/guarani/rest/v2/alumnos` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 163 | GET | `/guarani/rest/v2/cursos` | v2 | operaciones-reales.ts | handlers-v2.test.ts, seguridad.db.test.ts |
| 164 | POST | `/guarani/rest/v2/cursos` | v2 | operaciones-reales.ts | seguridad.db.test.ts |
| 165 | GET | `/guarani/rest/v2/cursos/{id_curso}` | v2 | operaciones-reales.ts | handlers-v2.test.ts, operaciones-sin-caso.test.ts |
| 166 | PUT | `/guarani/rest/v2/cursos/{id_curso}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 167 | DELETE | `/guarani/rest/v2/cursos/{id_curso}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 168 | GET | `/guarani/rest/v2/cursos/{id_curso}/alumnos` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 169 | PUT | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 170 | DELETE | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 171 | GET | `/guarani/rest/v2/comisiones` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 172 | GET | `/guarani/rest/v2/comisiones/{id_comision}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 173 | GET | `/guarani/rest/v2/comisiones/{id_comision}/docentes` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 174 | GET | `/guarani/rest/v2/oferta-cursos` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 175 | GET | `/guarani/rest/v2/status` | v2 | operaciones-reales.ts | handlers-v2.test.ts, status-info.db.test.ts |
| 176 | GET | `/guarani/rest/v2/info` | v2 | operaciones-reales.ts | handlers-v2.test.ts, status-info.db.test.ts |
| 177 | PUT | `/guarani/rest/v2/convocatorias/{id_convocatoria}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 178 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 179 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 180 | GET | `/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |
| 181 | GET | `/guarani/rest/v2/inscripciones/{id_inscripcion}` | v2 | operaciones-reales.ts | operaciones-sin-caso.test.ts |

Total: 83 operaciones; con test dedicado: 83; sin caso explicito: 0.

## Sin caso explicito

Ninguna.

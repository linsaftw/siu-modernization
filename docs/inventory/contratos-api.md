# Inventario de contratos API: SIU-Guaraní v1/v2 y exportaciones Guaraní-Araucano

Fecha de relevamiento: 2026-12-03. Fuentes públicas, sin acceso autenticado, sin scraping detrás de login. Los archivos descargados quedaron en `docs/inventory/specs/`. No se modificó nada en `upstream/` y no se ejecutó git.

## 1. Fuentes y hashes

| Recurso | URL | Archivo local | SHA256 |
|---|---|---|---|
| Swagger 2.0 Guaraní v1 | https://documentacion.siu.edu.ar/apis/specs/guarani_v1.json | `docs/inventory/specs/guarani_v1.json` | `49bf3ac20bb42a5fce07bf024a96e27166df9e1d2076a17fc14ff34761c0cc51` |
| Swagger 2.0 Guaraní v2 | https://documentacion.siu.edu.ar/apis/specs/guarani_v2.json | `docs/inventory/specs/guarani_v2.json` | `dd0aa48348a575a30cbd2123aff80cb3deea2a8159fccb3aea2cf549a3d12793` |
| Visor de docs (Stoplight) | https://documentacion.siu.edu.ar/apis/?spec=guarani_v2 | no guardado (es una página que carga el JSON por `fetch` desde `/apis/specs/<nombre>.json`) | no aplica |
| Wiki API REST Guaraní 3.23.0 | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/Version3.23.0/API_REST_GUARANI | `docs/inventory/specs/wiki_API_REST_GUARANI.html` (+ `.txt`) | `40412e2e9230d5e48ade0c1a3afc184df7c9a1a4104c318b0071e82aaba06d0c` (html) |
| Wiki Guaraní-Araucano | https://documentacion.siu.edu.ar/wiki/Ecosistema/circuitos_funcionales/guarani_araucano (oldid=107884) | `docs/inventory/specs/wiki_guarani_araucano.html` (+ `.txt`) | `984993835bf248033d7450e0259882c2f3810f10329a7c66be4ea15260995000` (html) |
| Wiki personalizaciones 3.21.0 (ancla #Araucano) | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/Version3.21.0/personalizaciones/procesos_personalizables | `docs/inventory/specs/wiki_procesos_personalizables.html` (+ `.txt`) | `389f3e970182c17717b64686dcb9db82bb7c3ffad5c5aa641e3d85ff5dafb871` (html) |

Los hashes son del contenido tal como se descargó el 2026-12-03. Un cambio posterior en el servidor cambia el hash y no implica necesariamente un cambio de contrato; hay que comparar por versión de `info.version`.

## 2. Conteos verificados (Swagger 2.0)

| Métrica | v1 (`info.version` v1.0, basePath `/guarani/rest/v1`) | v2 (`info.version` v2.1, basePath `/guarani/rest/v2`) |
|---|---|---|
| Paths | **35** | **40** |
| Operaciones HTTP | **39** | **44** |
| Operaciones GET / POST / PUT / DELETE | verificado con jq sobre `paths[*]` | idem |
| `operationId` | 0 (ninguna operación lo declara) | 0 |
| Definiciones (`definitions`) | 56 | 68 |
| Esquemas de seguridad (`securityDefinitions`, `security`) | ninguno | ninguno |

Los conteos coinciden con la auditoría previa (v1 35/39, v2 40/44).

Diferencia de operaciones: v1 está incluido por completo en v2. v2 agrega 5 operaciones:
- `GET /alumnos-cambios-calidades`
- `GET /alumnos-no-regulares`
- `GET /alumnos-pasivos`
- `GET /licencias-estudiantiles`
- `POST /reaperturas-convocatorias`

Además, v2 agrega parámetros de query, por ejemplo `cuil`, `fecha_desde`, `fecha_hasta`, `estado`, `plan`, `propuesta`, `motivo_calidad`, `licencia_financiera`, `permite_rendir_examen`, `con_reaperturas`, y el body `reapertura_convocatoria`. Sumá las diferencias de parámetros al relevamiento de campos cuando se diseñe el adaptador.

Operaciones con escritura (idénticas en v1 y v2): `POST /cursos`, `PUT /cursos/{id_curso}`, `DELETE /cursos/{id_curso}`, `PUT /cursos/{id_curso}/comisiones/{id_comision}`, `DELETE /cursos/{id_curso}/comisiones/{id_comision}`, `PUT /convocatorias/{id_convocatoria}`, `POST /morosos`, `POST /notificaciones-pagos`. Como el Swagger es un documento de referencia, no hay garantías de idempotencia ni de efectos secundarios documentados; esto tiene que confirmarse en un entorno de prueba autorizado.

## 3. Autenticación

- El Swagger no declara esquemas de seguridad ni parámetros de cabecera de autenticación. Ni `securityDefinitions` ni `security` aparecen en ninguna operación.
- La wiki de la API REST (3.23.0) indica que el método de autenticación se configura en `servidor.ini` con `autenticacion = digest` o `basic` (ver sección `[settings]`). Se usa una cabecera `Authorization` (la wiki contempla `SetEnvIf Authorization ... HTTP_AUTHORIZATION` en la configuración de Apache).
- Los consumidores externos se definen en `servidor_usuarios.ini` con un usuario y password por cada consumidor. La wiki recomienda separar usuarios por sistema consumidor (Tehuelche, Sanaviron-Quilmes, 3W, SICer).
- Formato de respuesta configurable: `formato_respuesta = json`.
- Esquemas base: `schemes: http` en ambas specs. La wiki muestra `https = "on"` como opción de configuración; el Swagger publicado sigue diciendo `http`.
- No se incluyen credenciales de ejemplo (la wiki muestra contraseñas de ejemplo; no se copian).

## 4. Paginación y filtrado

Parámetros verificados en ambas versiones:
- `page` (integer, defecto 0): "Página".
- `limit` (integer, defecto 20): "Limitar a esta cantidad de registros"; en algunos endpoints se documenta `ilimitado: 0`.
- `order` (string): orden con prefijo `+`/`-` y campos enumerados en la descripción, por ejemplo `+apellido,+nombres,legajo` o `+propuesta_nombre`. El Swagger no define un `enum` formal; los valores válidos están solo en la descripción.

Limitaciones detectadas:
- No hay metadatos de total, cursor, `next` ni `prev` en las respuestas declaradas (búsqueda de `total|count|next|prev|link|meta` en los esquemas: sin resultados; solo aparece el campo de negocio `cantidad_actividades_aprobadas`). Un cliente no puede saber cuántas páginas existen sin pedir la siguiente hasta obtener vacío.
- No hay cabeceras de paginación documentadas (ninguna `x-*`).

## 5. Errores

- Códigos de respuesta declarados (contados por ocurrencia en operaciones):
  - v1: 200 (31), 201 (3), 204 (5), 400 (17), 404 (25), 500 (7).
  - v2: 200 (35), 201 (4), 204 (5), 400 (22), 403 (5), 404 (26), 422 (1), 500 (8).
- Con la fuente verificada, las descripciones de error son textos fijos. Los ejemplos encontrados son "Error en los parámetros" (400), "Error de configuración del server" y "Error Interno en el servidor" (500). El Swagger no define un esquema de cuerpo para errores (no hay definición tipo `Error`).
- Solo v2 declara 403 y 422. El 403 no tiene un significado documentado en la wiki; no hay que asumir que sea "sin permisos de perfil funcional" sin confirmarlo.
- Los formatos de respuesta de error no están especificados; el adaptador debe tolerar cuerpo vacío o texto plano.

## 6. Exportaciones Guaraní-Araucano (archivos 0, 1, 2, 3 y 13)

Fuente: wiki "Ecosistema / circuitos funcionales / guarani_araucano" (oldid=107884) y el anclaje de la personalización 3.21.0.

Generación: operación "Generar Datos SIU-Araucano" en Guaraní. Según la wiki, los criterios cambian periódicamente y los archivos deben generarse con la versión vigente. El período académico informado va del 01/04 al 31/03 del año siguiente (ejemplo de la wiki: "informa 2018" implica 01/04/2018 a 31/03/2019).

| Archivo | Contenido publicado |
|---|---|
| 0 Alumnos | Un registro por alumno que tenga al menos una oferta informada en el archivo 1. Condiciones: inscripción aceptada o pendiente en la propuesta, ingreso en años anteriores o en el año informado, calidad "activo" (o "pasivo" con cambio de calidad posterior al inicio del período). Debe tener actividad en el período (historia académica). Campos adicionales desde mediados de 2019 (nombre, extranjero, país de origen, colegio secundario) y desde el 1.er semestre 2023 (pueblo originario, discapacidad). |
| 1 Oferta académica | Un registro por título obtenido o aspirado por el alumno que no lo tenga o lo haya obtenido en el año informado. Campos publicados: año de ingreso (cohorte), fecha de egreso, forma de ingreso (equivalencia si hay equivalencia externa o reconocimiento), código de unidad académica, dependencia de ingreso y de egreso (códigos de institución Araucano; fallback definido en la wiki). |
| 2 Actividades aprobadas o desaprobadas | Promociones con fecha en el período; exámenes finales aprobados y desaprobados con fecha en el período; equivalencias totales aprobadas con fecha en el período; reconocimientos totales por resolución. Fuente: actas cerradas. No se informan equivalencias parciales. |
| 3 Actividades regularizadas | Cursadas aprobadas, desaprobadas o ausentes (libre por inasistencia o sin cursada), y equivalencias de regularidad. Campos: año de cursada (solo cursadas) y dependencia de cursada (código Araucano). Fuente: actas de regularidades cerradas y trámites de equivalencia cerrados. |
| 13 Estudiantes internacionales de movilidad | Alumnos de propuestas con `sga_propuestas_tipos.informar_movilidad_internacional = 'S'`, certificados con `sga_certificados.movilidad_internacional = 'S'`, alumnos con `mdp_personas.nacionalidad = 2` (extranjero), y alumnos con domicilio de procedencia fuera del país o sin domicilio, o con título anterior de institución extranjera. |

Relacionados: "Información Nominal de Estudiantes de Ingreso" (operación separada) con documento, CUIL, género, fecha de nacimiento y fecha de alta, entre otros.

Prerrequisitos publicados: asociar códigos SIU-Araucano/ONA en Unidades de Gestión (Administrar Instituciones, Administrar Responsables Académicas) y en Propuestas Formativas (Administrar Certificado); actualizar catálogos desde SIU-Araucano ("Comunicación con otros Sistemas > Exportar títulos para Guaraní 3").

## 7. Qué NO está disponible públicamente

- Layout técnico de los archivos 0, 1, 2, 3 y 13: separador, orden de columnas, longitud fija o delimitada, encoding, cabeceras, formato de fechas y nulos. La wiki habla de "campos" pero no publica el diseño de registro. Se necesita el manual de la versión vigente o un archivo de muestra autorizado.
- Catálogos completos de códigos (tipo de documento, país, forma de ingreso, calidad, motivo de calidad, tipo de cursada, etc.) y su correspondencia con los códigos Araucano/ONA.
- Esquemas de respuesta para errores 4xx y 5xx, y significado del 403 y del 422 en v2.
- Modelos de datos de respuesta de los endpoints (los `definitions` existen en el Swagger, pero no se extrajeron aquí campo por campo; queda como trabajo pendiente).
- Reglas de negocio de los endpoints de escritura (`POST`, `PUT`, `DELETE`) y de idempotencia.
- Límites de rate, tiempos de respuesta, SLA y versiones de deprecación de v1.
- Configuración real de la instalación del cliente (puertos, rutas, usuarios). No es pública ni debe buscarse.
- Código fuente de Guaraní 3.x (la wiki indica SVN institucional sin acceso público confirmado) y del servicio de generación de archivos Araucano.
- Documentación de Araucano (la aplicación externa) más allá de los pasos de la wiki.

## 8. Gaps abiertos

1. Confirmar con documentación oficial (o con un entorno de prueba autorizado) el layout de los archivos 0, 1, 2, 3 y 13 para la versión vigente. Sin eso no hay adaptador de exportación.
2. Extraer el modelo de respuesta por endpoint (campos y tipos) desde `definitions` y mapear v1 vs. v2 campo por campo.
3. Verificar en un entorno autorizado el esquema de errores real y el significado de 403/422.
4. Definir la estrategia de paginación del cliente (sin total ni cursor, usar `page`/`limit` hasta respuesta vacía, o limitar el tamaño).
5. Confirmar el método de autenticación efectivo de la instalación (digest o basic) y cómo se maneja la cabecera `Authorization` en el adaptador. No se debe asumir ni inventar un login.
6. Revisar licencia de la documentación y del Swagger antes de redistribuir: el repositorio no tiene una licencia verificada para estos artefactos; el uso es de referencia.

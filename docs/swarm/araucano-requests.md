# Araucano (A01): pedidos al coordinador y gaps

Rama: `feature/araucano`. Rango de migraciones: V600-U600. Paquete: `ar.linsaftw.demo.araucano`.

## Entregado

- Migración `backend/src/main/resources/db/migration/V600__araucano_catalogos_exportacion.sql`: catálogos (`araucano_institucion`, `araucano_titulo`), fuente sintética por período (`araucano_fuente_registro`, solo `origen='SINTETICO'` y `alumno_id ~ '^ALU-[0-9]{6}$'`), exportaciones (`araucano_exportacion`, única por período/archivo/layout/codificación, contenido persistido solo al completarse).
- Reversa: `backend/db/rollback/U600__araucano_catalogos_exportacion.sql`. Se ubicó fuera de `src/main/resources` para que no viaje en el jar. Si el coordinador prefiere `db/rollback` dentro de resources, es un movimiento de carpeta.
- Endpoints bajo `/api/demo/v1/araucano` (ver abajo).
- Tests: `AraucanoIntegrationTest` (Testcontainers PostgreSQL 17, sin H2) y `AraucanoUnitTest`.
- Compilación: `./mvnw -q -DskipTests compile` y `test-compile` pasan. No se ejecutó ninguna prueba.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/instituciones?page&limit` | Catálogo paginado (`items,total,page,limit`, limit máx. 200) |
| PUT | `/instituciones/{codigo}` | Upsert idempotente `{nombre, activa}` |
| GET / PUT | `/titulos`, `/titulos/{codigo}` | Igual para títulos `{nombre, activo}` |
| POST | `/periodos/{anio}/exportaciones` | Body `{archivos:[0,1,2,3,13], codificacion}`. Genera o reutiliza. Respuesta: lista de `{id, periodoAnio, archivo, layoutVersion, codificacion, registros, sha256}` |
| GET | `/exportaciones/{id}` | Metadatos de una exportación completa |
| GET | `/exportaciones/{id}/contenido` | Bytes del archivo, `text/plain; charset=<codificación>` |
| POST | `/fuente-sintetica/{anio}` | Siembra sintética determinista (semilla 2027). Idempotente |
| DELETE | `/fuente-sintetica/{anio}?confirmar=BORRAR-SINTETICO-{anio}` | Borra solo fuente sintética y exportaciones del período |

Errores: `{codigo, mensaje, accion, errores[{archivo, fila, campo, codigo, mensaje, accion}]}`. Códigos: `ARAU-400-*`, `ARAU-403-SINTETICO-DESHABILITADO`, `ARAU-404-EXPORTACION`, `ARAU-409-LAYOUT-NO-VERIFICADO`, `ARAU-422-VALIDACION` (incluye `CATALOGO_INEXISTENTE`, `FECHA_FUERA_DE_PERIODO`, `CARACTER_NO_CODIFICABLE`, `CAMPO_CON_SEPARADOR`, etc.).

## Configuración (no tocada en `application.properties`, que no es mío)

- `araucano.export.permitir-layout-provisional` (default `false`). Sin esta bandera la exportación responde 409. Solo activarla en demo local.
- `araucano.sintetico.habilitado` (default `false`). Sin esta bandera la siembra y el borrado responden 403.

Los tests activan ambas.

## Pedidos (ownership ajeno, no editados)

1. **contracts/demo-v1.yaml** (coordinador): agregar los endpoints de la tabla anterior, con los esquemas de `AraucanoDto` y `AraucanoException.Respuesta`. Los nombres de campo en JSON son camelCase (`periodoAnio`, `layoutVersion`).
2. **Seguridad (acceso/comun)**: todas las rutas `/api/demo/v1/araucano/**` quedan detrás del filtro global de Spring Security. Las mutaciones (PUT, POST, DELETE) deben exigir rol administrador. Los controladores no tienen `@PreAuthorize` porque `@EnableMethodSecurity` es de comun.
3. **comun / TestcontainersConfiguration**: usa `postgres:latest`. El contrato fija PostgreSQL 17. Mis pruebas usan `postgres:17` explícito. Conviene que comun lo fije también.
4. **application.properties (coordinador o comun)**: documentar las claves de la sección de configuración para el perfil demo.
5. **Dependencias**: ninguna nueva. Se usan `spring-boot-starter-data-jpa` (JdbcClient, Flyway, TransactionTemplate), `webmvc`, Testcontainers y `json-path` de los starters de test. Si `json-path` no está en el classpath de test, hace falta agregarlo en pom.xml (pedido al coordinador, no editado).

## Gaps (no inventados)

- **G1, layout de archivos 0, 1, 2, 3 y 13 (crítico)**: el separador, el orden de columnas, la longitud, el encoding, las cabeceras, el formato de fechas y los nulos no son públicos (contratos-api.md §7). El layout `PROVISIONAL-V0` del código es un placeholder marcado como tal. Se necesita el manual de la versión vigente o una muestra autorizada.
- **G2, códigos de catálogo**: el formato real de los códigos de institución y título de SIU-Araucano no es público. El código acepta `[A-Za-z0-9]{1,16}`, sin confirmar.
- **G3, encoding**: no se conoce la codificación oficial. El default es UTF-8. ISO-8859-1 y windows-1252 son opciones de prueba.
- **G4, reglas de negocio**: se implementan solo las que publica la wiki (archivo 0 solo con oferta en archivo 1; período 01/04 a 31/03; tipos de calidad y motivos según wiki). Los catálogos completos de códigos (tipo de documento, país, forma de ingreso, calidad) no son públicos. Los valores usados (`ACTIVO`, `INGRESO_DIRECTO`, `PROMOCION`, etc.) son provisionales.
- **G5, campos nominales**: no hay datos nominales en el modelo ni en la fuente. El informe de "Información Nominal de Estudiantes de Ingreso" queda fuera de alcance.
- **G6, idempotencia de escrituras de Araucano**: el reinicio es idempotente sobre la base del módulo (clave natural, transacción atómica por lote). No hay evidencia de cómo se comporta el servicio externo de generación.
- **G7, errores 403/422 de Guaraní**: no aplica a A01. Solo se usa el formato propio de error.
- **G8, `json-path`**: los tests usan `com.jayway.jsonpath.JsonPath`. `test-compile` pasó, así que está en el classpath de test. Falta confirmarlo en ejecución.
- **G9, sin ejecución**: ninguna prueba fue corrida, por instrucción del orquestador. Queda como pendiente de la verificación global.

## Próximos pasos sugeridos

1. Conseguir el manual SIU-Araucano vigente o una muestra autorizada (G1, G2). Sin eso no hay adaptador real de exportación.
2. Confirmar la matriz de autorización con acceso (G04).
3. Ejecutar `AraucanoIntegrationTest` y `AraucanoUnitTest` en la verificación global, con Docker disponible.

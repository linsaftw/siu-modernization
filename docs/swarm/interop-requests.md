# Pedidos del modulo interop (W01) al coordinador

Estado: el modulo compila (`backend`: `mvnw compile` y `test-compile`). No se ejecuto la suite global.

## Dependencias
- Ninguna nueva. El modulo usa `spring-boot-starter-jdbc` (via data-jpa), Jackson 3 (`tools.jackson`), validation, security-test y testcontainers ya presentes en `pom.xml`.

## Contrato OpenAPI (`contracts/demo-v1.yaml`, lo edita el coordinador)
Operaciones nuevas bajo `/api/demo/v1/interop`:
- `GET /fuentes`
- `POST /lotes/sinteticos` (body: fuente, institucion, periodo, cantidad, semilla opcional)
- `POST /lotes` (carga manual; 403 salvo `interop.cargas-manuales.habilitadas=true`)
- `GET /lotes/{id}`
- `GET /lotes/{id}/quarantine`
- `POST /lotes/{id}/replay`
- `GET /entidades/{id}/linaje`
- `GET /agregados?institucion=&periodo=`

## Migraciones
- `backend/src/main/resources/db/migration/V700__interop_base.sql` (rango 700-799).
- Rollback: `backend/db/rollback/U700__interop_base.sql`. Si el coordinador prefiere otra ruta para `db/rollback/`, indicarla.

## Seguridad (gap abierto, requiere modulo acceso)
- Los endpoints solo exigen autenticacion por la configuracion por defecto. Falta restringir a roles ANALISTA/ADMINISTRADOR en el `SecurityFilterChain` del modulo acceso (o con `@PreAuthorize`).
- Pedido: que acceso registre la regla `/api/demo/v1/interop/**` para roles analista y administrador.

## Puertos
- Los puertos (`PuertoFuenteOrigen`) viven en `ar.linsaftw.demo.interop.adaptadores` porque el paquete `adaptadores` global no es de este modulo. Si el coordinador quiere un paquete compartido de puertos, hay que moverlos y reajustar imports.
- No hay conectores reales. Las fuentes Guarani, Araucano, Mapuche, Pilaga y Kolla solo tienen adaptador sintetico. Un conector real requiere autorizacion, contrato y layout publicado (ver `docs/inventory/contratos-api.md` seccion 7). Hasta entonces la API responde `conectorReal: DESHABILITADO`.

## Configuracion
- `interop.agregados.minimo-grupo` (defecto 5): supresion de grupos pequenos.
- `interop.cargas-manuales.habilitadas` (defecto false).
- Sugerencia: agregar ambas claves a `application.properties` con sus valores por defecto para documentarlas.

## Pruebas
- Tests nuevos: `ReglasCalidadTest` (unitario), `InteropPostgresTest` y `InteropApiTest` (Testcontainers PostgreSQL 17, sin H2).
- Observacion: `backend/src/test/.../TestcontainersConfiguration.java` usa `postgres:latest`. El contrato fija PostgreSQL 17; el coordinador deberia alinearlo. Este modulo usa `postgres:17` en sus propias clases.

## Gaps conocidos
- Pseudonimizacion: `interop_entidad.campos` conserva el documento tal como llega. Es aceptable con datos sinteticos; con datos reales habria que pseudonimizarlo antes de persistir.
- Reproceso: solo reevalua registros en cuarentena con las reglas vigentes. No reprocesa un lote completo.
- Los layouts de archivos Araucano (0, 1, 2, 3, 13) no estan publicados. Los campos canonicos son propios y se declaran como hipotesis, no como formato oficial.

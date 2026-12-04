# Fixtures del diferencial: excepciones restantes

Run de referencia: `fx-f-1` (`.artifacts/fx-f-1/diff/report.json`), comparador `scripts/diff/diff-routes.sh`.
Base: oraculo Java `siu_diff_java` (sintetico, semilla 2027), Node sobre `dif_f` con V1200, V1300 y V1500 aplicadas.

Resultado: `pass=32 diff=137 gap=11 sin_fixture=0` (antes: `sin_fixture=80`).

## Causa de las 80 `sin_fixture`

No faltaban parametros ni cuerpos: `docs/node/routes.tsv` ya tenia cubiertos todos los `{placeholder}` y
todos los POST/PUT concretos en `bodies.json`. Las 80 rutas salian `sin_fixture` porque el comparador
no tenia credencial para los perfiles `docente`, `analista`, `admin` y `compat` (Basic de Guarani).
Se resolvio con un archivo de credenciales sintetico fuera del repo (`SIU_QA_CREDENCIALES`), con el formato
`[{"perfil","usuario","clave"}]`. Nunca se versiona.

## Rutas que siguen en `gap` (11)

Ninguna queda en `sin_fixture`. Los `gap` no son fixtures faltantes; son comportamientos de implementacion o de limitador:

- `POST /guarani/rest/v2/reaperturas-convocatorias`, `POST /guarani/rest/v2/notificaciones-pagos`, `POST /guarani/rest/v2/morosos`, `POST /guarani/rest/v2/cursos`, `PUT /guarani/rest/v2/cursos/{id_curso}`, `DELETE /guarani/rest/v2/cursos/{id_curso}`, `PUT|DELETE /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}`, `PUT /guarani/rest/v2/convocatorias/{id_convocatoria}` (perfil `compat`): Node responde 501 (`COMPAT_NO_IMPLEMENTADO`), por lo tanto gap y no PASS. Pendiente de implementacion en `backend-node/src/modules/compat`.
- `POST /api/demo/v1/acceso/sesiones` y `POST /api/demo/v1/acceso/recuperaciones` (perfil `anonimo`): 429 del limitador de tasa en ambos lados por el volumen de logins del run. Es una colision de la cuota del limitador con el comparador, no un fixture faltante. Se reduce con un run mas espaciado; no se relaja el limitador.

## Pendiente de medicion (no es excepcion de fixture)

- `137 diff`: diferencias reales de contrato entre Node y Java (cuerpos, cabeceras, codigos). Se atacan por modulo; no se cuentan aqui.
- Los ids de `params.json` son sinteticos (`"1"`): las tablas de catalogo de `siu_diff_java` estan vacias (count 0), asi que muchas rutas devuelven 404 en ambos lados. Esa comparacion es valida como paridad de 404, pero no prueba el camino feliz. Pendiente: sembrar datos en el oraculo para ids reales.

## Mutaciones

Las mutaciones usan ids inexistentes o cuerpos desechables, de modo que el run no altera datos de forma util. Los `POST` de inscripcion y pagos llevan `Idempotency-Key` fijo por ruta (`qa-<id>-POST`).

## Diferencial 2026-12-04 (nodo.sh cmp h2): 180 pass / 0 diff / 0 gap / 0 sin_fixture
- Normalizador: `token` (CSRF aleatorio: Java base64url, Node uuid) se enmascara; `campos` de errores de validacion se ordena (Java los emite desde un Set no determinista).
- Requisito de reproduccion: el oraculo Java guarda en memoria los almacenes Guarani de cursos/comisiones/inscripciones; cada corrida los muta. Antes de cada corrida: `docker restart siu-diff-java-2` y `delete from acc_limite_tasa` en siu_diff_java. Node usa semilla V1510 (cursos 1-3 de DEMO-UNIV).

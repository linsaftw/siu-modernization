# Pedidos del modulo notas (G06)

Ownership: `backend/src/main/java/ar/linsaftw/demo/notas/**`, `backend/src/test/java/ar/linsaftw/demo/notas/**`,
`backend/src/main/resources/db/migration/V500__*`, `backend/src/main/resources/db/rollback/U500__*`.
No se editaron `pom.xml`, `contracts/`, `comun/` ni lockfiles.

## Dependencias

Ninguna nueva. Se usan starters ya presentes en `pom.xml`: JPA, Flyway, Security, Validation, WebMVC,
PostgreSQL, Testcontainers (`testcontainers-postgresql`) y spring-security-test.

## Contratos pedidos al coordinador / modulo acceso

1. **Principal de sesion (acceso, G04).** El modulo resuelve el actor desde `Authentication`:
   - roles como autoridades `ROLE_ADMIN`, `ROLE_DOCENTE`, `ROLE_ALUMNO`;
   - tenant como autoridad `INSTITUCION_<uuid>`;
   - `name` = id de usuario.
   Sin tenant responde 403 `SIN_INSTITUCION`. Pedido: que acceso emita esas autoridades desde la sesion HTTP-only.
   Hasta entonces la configuracion Boot por defecto deja `/api/demo/v1/notas/**` sin acceso util (403).
2. **Asignacion docente-comision (catalogo G07 / inscripcion G02).** Hoy cualquier DOCENTE del tenant puede
   operar cualquier acta. Pedido: consulta de asignacion docente-comision para restringir cargas por recurso.
3. **Inscripciones de la comision.** `POST /api/demo/v1/notas/actas` recibe la lista `inscripcionIds` como texto
   opaco. Pedido: que inscripcion (G02/G03) provea las inscripciones activas de la comision para no depender de
   listas enviadas por el cliente.
4. **Tabla de instituciones.** `institucion_id` es UUID sin FK, porque la tabla pertenece a `comun`. Pedido:
   confirmar que `comun` expone el UUID de institucion y que la migracion de comun precede a V500 (rango 1-99).
5. **Vista del alumno.** Pendiente: `GET` de la nota propia (alumno) una vez publicada el acta. No se implementa
   en este modulo porque requiere la regla de publicacion aprobada por la institucion.

## Preguntas abiertas para la institucion (no inventadas)

- Escala: el modulo soporta escala numerica 0..9999,99 con hasta 2 decimales, nota de aprobacion y decimales
  0..2. Falta confirmar si las instituciones usan escalas conceptuales (Aprobado/Desaprobado) o notas con
  redondeo distinto de `HALF_UP` (hoy se exige que la nota ya tenga la cantidad de decimales de la escala).
- Reapertura: hoy solo ADMIN, motivo minimo 10 caracteres. Confirmar si la reapertura requiere doble aprobacion.

## Gaps conocidos

- Sin rutas de frontend (fuera de ownership).
- Sin tests ejecutados en esta entrega: solo compilacion del modulo, segun instruccion del coordinador.

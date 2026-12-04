# Tablero (W02) | pedidos al coordinador

Modulo: `ar.linsaftw.demo.tablero` · Migracion: `V800__tablero_schema.sql` (rango 800-899) · Rollback: `backend/src/main/resources/db/rollback/U800__tablero_schema.sql`

## Contrato OpenAPI (coordinador edita `contracts/demo-v1.yaml`)

- `GET /api/demo/v1/tablero/diccionario?indicador=` (autenticado)
- `GET /api/demo/v1/tablero/{indicador}?institucion=&periodo=&carrera=&turno=&cohorte=` (JSON agregado)
- `GET /api/demo/v1/tablero/{indicador}/export.csv?...` (text/csv UTF-8, attachment)
- `indicador` in `oferta | retencion | cobertura | dedicaciones`
- Errores: 400 (parametro invalido o no aplicable), 403 (rol), 404 (indicador)

## Dependencias y decisiones pedidas

1. **acceso (G04):** los endpoints exigen authority `ROLE_ANALISTA` o `ROLE_ADMINISTRADOR`. Pedido: que el login demo asigne esos roles. Falta: claim de institucion por usuario para impedir leer otra institucion (hoy cualquier analista puede pedir cualquier `institucion`).
2. **comun:** ninguna dependencia nueva; uso `spring-boot-starter-data-jpa` (JdbcTemplate), `webmvc`, `validation`, Testcontainers ya presentes en `pom.xml`.
3. **interop (W01):** las tablas `tab_*` son agregados propios del tablero. Decidir si W01 las alimenta (linaje por origen) o si el tablero las consume como vistas. Hoy el tablero es dueno de la escritura.
4. **Rollback path:** coloque `U800` en `src/main/resources/db/rollback/` (Flyway no lo lee). Confirmar si la convencion del repo es otra.
5. **Seed:** `demo.tablero.seed=true` siembra el fixture sintetico (semilla 2027, idempotente). Pedido: activarlo solo en perfil demo.

## Gaps conocidos

- Supresion primaria solamente (grupo con poblacion < k=5 se suprime). Falta supresion complementaria y proteccion contra diferencias entre consultas con filtros distintos.
- `k` no puede bajar de 5 (`TableroProperties`).
- Frontend `frontend/src/features/tablero` no implementado.
- Playwright E2E no implementado.
- Comparacion de capacidades con Wichi (SPEC W02) no hecha.
- Sin auditoria de consultas ni rate limit.

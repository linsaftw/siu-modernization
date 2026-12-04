# ADR 0004: Tenancy por institución mediante columna `institucion_id`

- **Estado:** aceptada para acceso, inscripción, notas, tablero e interop. Parcial para el resto.
- **Fecha:** 2026-12-03

## Contexto

SPEC §4.2 pide "tenancy e identificadores de origen" y SPEC §7 pide que no haya "datos cruzados entre instituciones". El demo guarda datos de varias instituciones en la misma base PostgreSQL.

## Decisión

- Cada tabla de dominio con datos de institución tiene `institucion_id`. Ejemplos verificados: `acc_usuario.institucion_id NOT NULL` con índice `(institucion_id, rol)` (`V100__acceso_esquema.sql`), `V400__inscripcion_esquema.sql` (25 ocurrencias), `V500__notas_actas.sql` (6 ocurrencias).
- Los repositorios filtran por `institucion_id` en las consultas (`WHERE institucion_id = :inst AND id = :id` en `InscripcionRepository`).
- La autorización por rol y tenancy se valida en servidor (`AccesoIntegracionTest.autorizacionPorRolYTenancyEnServidor`).
- Tablero: `institucionesNoSeCruzan` (`TableroIntegracionTest`) compara los agregados contra grupos publicables.
- Oferta de otra institución no se alcanza (`InscripcionIdempotenciaTest.unaOfertaDeOtraInstitucionNoSeAlcanza`).

## Consecuencias

- Positivo: un solo esquema, fácil de migrar, y el filtro queda en la consulta.
- Negativo: la protección depende de que cada consulta incluya el filtro. No hay Row Level Security de PostgreSQL ni un filtro global verificado. Una consulta nueva sin el filtro expone datos entre instituciones.
- Negativo: la regla de "sin base central nominal pública" (SPEC §4.2) sólo se cumple como intención. No hay política de replicación.
- Pendiente: revisar todas las consultas de `interop` y `pagos` por el filtro, o agregar RLS.

## Evidencia

- Migraciones `V100`, `V400`, `V500`.
- Pruebas citadas arriba.
- No verificado: que todas las consultas de todos los módulos filtren por institución. No se hizo un recorrido exhaustivo.

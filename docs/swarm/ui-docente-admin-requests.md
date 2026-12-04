# ui-docente-admin: pedidos al coordinador

Módulo: pantallas docente y admin (G06 notas/actas, G07 oferta, W02 tablero, W03 simulador, A01 Araucano, E01 pagos).
Ownership: `frontend/src/features/docente/**`, `frontend/src/features/admin/**`, `e2e/**`.

## 1. Contratos de API que la UI consume (el OpenAPI `contracts/demo-v1.yaml` debe declararlos)

Todas bajo `/api/demo/v1`. Errores en JSON `{codigo, mensaje}`.

| Método | Ruta | Uso | Respuesta |
|---|---|---|---|
| GET | `/notas/comisiones/{comisionId}/acta` | acta y escala | `{actaId, estado: abierta\|cerrada, escala:{minimo,maximo,decimales,notaAprobacion}, alumnos:[{inscripcionId, legajoSintetico, nombreSintetico, calificacion: string\|null}]}` |
| PUT | `/notas/actas/{actaId}/calificaciones/{inscripcionId}` | carga o corrección | body `{calificacion: string\|null, motivo?}`; calificación como string decimal canónico (`"7.50"`) |
| POST | `/notas/actas/{actaId}/cierre` | cierre del acta | 200 |
| GET | `/catalogo/docentes/me/comisiones` | oferta del docente | `{comisiones:[{id, materia, turno, cupo, inscriptos, correlativas[]}]}` |
| GET | `/tablero/agregados?institucion&periodo&carrera?` | agregados W02 | `{filas:[{grupo, poblacion, retenidos}]}` (conteos enteros; la UI suprime < 5) |
| POST | `/araucano/salidas` + header `Idempotency-Key` | salida por período | body `{institucion, periodo}`; respuesta `text/csv` UTF-8, separador `;` |
| GET | `/pagos/sandbox/operaciones` | operaciones fixture | `{operaciones:[{id, referencia, montoCentavos, moneda, estado}]}` |
| GET | `/pagos/sandbox/asientos` | asientos contables fixture | `{asientos:[{referencia, montoCentavos}]}` |

Notas de contrato:
- Las notas llegan y se guardan como texto decimal; el backend usa BigDecimal y debe rechazar fuera de escala y más decimales que la escala (la UI valida antes, pero la autoridad es el servidor).
- Corrección de nota ya cargada: el servidor debe exigir `motivo` y registrar auditoría.
- Simulador (W03) corre en cliente con datos ingresados; no requiere endpoint.
- Autorización: el docente sólo ve sus comisiones; el admin ve agregados. Reglas en servidor.

## 2. Rutas del shell (coordinador)

La UI exporta componentes por defecto, sin registrar rutas:
- `features/docente/NotasActa.tsx` (`comisionId: string`), `features/docente/Oferta.tsx`
- `features/admin/Tablero.tsx`, `Simulador.tsx`, `Araucano.tsx`, `Pagos.tsx`

Rutas esperadas por `e2e/docente-admin.a11y.spec.ts`: `/docente/oferta`, `/docente/comisiones/:id/acta`, `/admin/tablero`, `/admin/simulador`, `/admin/araucano`, `/admin/pagos`. Registrarlas en el router del shell.

## 3. Dependencias y decisiones pendientes

- **Araucano columnas**: `ARAUCANO_COLUMNAS` en `features/admin/Araucano.tsx` es provisional (`clave;titulo;cantidad`). Confirmar contra el formato oficial documentado en `docs/inventory/specs/` antes de cerrar A01.
- **Playwright en `e2e/`**: `e2e/*.ts` importa `@playwright/test` y `@axe-core/playwright`, que están en `frontend/package.json`. Desde la raíz no hay `node_modules`. Pedido: resolver con workspace o `NODE_PATH`, o mover la ejecución a `frontend/` con `-c ../e2e/playwright.config.ts`.
- **Fixtures**: las pruebas E2E asumen la comisión `c1` y el seed 2027 del backend (`fixtures/`).
- **Dependencia nueva**: ninguna. Sin cambios en `package.json` ni lockfile.
- **Servidor**: la UI usa `credentials: same-origin` y el header `X-XSRF-TOKEN` leído de la cookie `XSRF-TOKEN`; el backend debe emitirla (SPEC 4.2, CSRF).

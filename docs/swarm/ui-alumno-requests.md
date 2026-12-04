# ui-alumno: pedidos de contrato y rutas al coordinador

Módulo: `frontend/src/features/alumno` (rama `feature/ui-alumno`).

## Contrato API supuesto (pendiente en `contracts/demo-v1.yaml`)

Namespace propio `/api/demo/v1/alumno`. Ningún endpoint bajo `/rest/v1|v2`.

| Método | Ruta | Uso en UI | Notas |
|---|---|---|---|
| GET | `/preinscripcion/carreras` | Lista de carreras y sedes | `[{id,nombre,sedes[]}]` |
| GET | `/preinscripcion/borrador` | Recuperar borrador del servidor | `{datos,paso}` o `null` |
| PUT | `/preinscripcion/borrador` | Autosave (con demora de 800 ms) | cuerpo `{datos,paso}` |
| POST | `/preinscripcion/envios` | Envío final | header `Idempotency-Key` obligatorio; responde recibo |
| GET | `/inscripcion/oferta?carrera=<id>` | Comisiones de una carrera | incluye `cumpleRequisitos`, `requisitos[]` |
| GET | `/inscripcion/inscripciones` | Historial con estados | `estado`: CONFIRMADA, EN_ESPERA, CANCELADA |
| POST | `/inscripcion/inscripciones` | Inscribir o anotar en espera | `{comisionId}` + `Idempotency-Key` |
| DELETE | `/inscripcion/inscripciones/{id}` | Cancelación reversible | 204 |
| GET | `/notas` | Calificaciones | `nota` como string decimal (BigDecimal), `null` si no hay |
| POST | `/acceso/recuperacion` | Pedido de enlace | `{identificador}`; respuesta igual exista o no la cuenta; 429 con `Retry-After` |
| POST | `/acceso/recuperacion/confirmacion` | Nueva clave | `{token,nuevaClave}`; 400/404/410 si el token venció o se usó |

Formato de error esperado: `{codigo, mensaje, reintentarEn?}`. La UI muestra `mensaje`.

## Rutas que el coordinador debe montar (shell y router son suyos)

- `/preinscripcion` → `PreinscripcionPage`
- `/inscripcion` → `InscripcionPage`
- `/notas` → `NotasPage`
- `/recuperar-acceso` → `RecuperacionAccesoPage` (lee `?token=` de la URL)
- `/ingresar` → enlace de la pantalla de clave lista (no existe aún; lo define el módulo de acceso o el shell)

Importar desde `frontend/src/features/alumno/index.ts`. Ese archivo importa `alumno.css`, con estilos acotados a `.alumno-pagina`.

## Dependencias

Ninguna nueva. Se usan React, Vitest y oxlint ya presentes en `frontend/package.json`.

## Gaps abiertos (ui-alumno)

- Sin Playwright ni axe en `e2e/` para G01-G05 (Playwright ya está en devDependencies; falta la suite que corre contra el servidor).
- Sin capturas 360/768/1440: no hay backend para servir datos. Los estados de carga y error sí se alcanzan sin servidor.
- Warnings de oxlint `react(set-state-in-effect)` en `PreinscripcionPage.tsx` (3) e `InscripcionPage.tsx` (1). Son el patrón de carga inicial; conviene migrar a un hook de carga.
- Las pruebas con Testcontainers PostgreSQL no aplican a este módulo (frontend). Las de concurrencia de cupos (G03) corresponden al backend de `inscripcion`.

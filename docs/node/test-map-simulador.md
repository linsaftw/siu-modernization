# Mapa de pruebas: simulador (backend-node)

Port de `backend/src/main/java/ar/linsaftw/demo/simulador` (oraculo Java). Ruta propia `/api/demo/v1/simulador`.
Plugin: `backend-node/src/modules/simulador/index.ts` (default export, sin `fastify-plugin`, no registrado en `main.ts`).

| Archivo | Cubre | Requiere DB | Estado |
|---|---|---|---|
| `tests/simulador/calculadora.test.ts` | Calculo puro: horas, cupos, banda, costo, violaciones, hash, Dec HALF_UP/CEILING | no | PASS (10) |
| `tests/simulador/dtos.test.ts` | Validacion tipo Bean Validation, orden de campos, UUID de ruta | no | PASS (8) |
| `tests/simulador/plugin.test.ts` | 401 sin sesion, 400 con campos, 400 UUID, 404 texto Java, lista vacia | no (cliente vacio) | PASS (5) |

## No cubierto aun (pendiente de PostgreSQL 17 compartido)

- CRUD completo contra `sim_*` (V900), incluido `SELECT ... FOR UPDATE` en escrituras.
- Corridas persistidas: hash y `escenario_version` reproducibles desde la base.
- 409 por SQLSTATE clase 23 (duplicados de codigo de docente, comision o nombre de escenario).
- Paridad diferencial contra el oraculo Java con los mismos escenarios sinteticos.

## Diferencias conocidas con Java

- Decimales en JSON como numero (`Dec.toJSON`), igual que notas: se pierde el formato de escala (`10.00` sale `10`).
- Sesion: el controlador Java no tiene roles propios; el port exige solo sesion (401). Sin chequeo de tenant.
- Errores: formato ProblemDetail con `type: about:blank` y `campos` en validacion (Spring por defecto no los incluye).

---
name: siu-verify
description: Verificar cambios en siu-modernization con los gates reales de scripts/dev.sh, en un verify-batch por SHA. Usar antes de decir que algo funciona o pasa.
---
# siu-verify

Regla: se integra primero y se verifica por lote. No compilar ni testear por cada modificacion.

Elegir el gate por el area cambiada (`scripts/dev.sh changed`):

- Rapido, siempre: `make quick` (tests DX en bash, sin build).
- Lote por SHA (default): `make verify-batch` (un build por SHA, un owner del lock, reusa PASS del SHA si existe; `--force` repite). Corre backend Java, backend-node, frontend y E2E segun corresponda.
- Backend Java: `make verify-backend`; con filtro `T=NombreTest make verify-backend`.
- Backend Node: Vitest por batch; filtrar solo archivos tocados cuando haga falta diagnosticar.
- Frontend: `make verify-frontend`.
- E2E: `make verify-e2e` (stack propio del run, baja al terminar).
- Compat Toba: `make compat`.
- Todo: `make verify`.

Lectura del resultado:
- `PASS` solo si exit 0, reporte legible, tests > 0 y 0 fallos/errores.
- `FAIL (sin reporte)`, `FAIL (cero tests)`: el gate no verifico nada. No es verde.
- `STALE`: el gate corrio en otro SHA; volver a correr el batch.
- Cada gate guarda su log en `.artifacts/runs/<run-id>/`. Ver con `make logs RUN=<id>`.

Colas: si hay muchos lotes o agentes pendientes, se encolan y se atienden en orden. No hay tope fijo de agentes; el unico cuello es el flock de carga pesada.

Nunca reportar PASS sin el veredicto, el SHA y el run-id. Si no corriste un gate, escribir NOT_RUN.

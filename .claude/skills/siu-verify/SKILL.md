---
name: siu-verify
description: Verificar cambios en siu-modernization con los gates reales de scripts/dev.sh. Usar antes de decir que algo funciona o pasa.
---
# siu-verify

Elegir el gate por el area cambiada (`scripts/dev.sh changed`):

- Rapido, siempre: `make quick` (tests DX en bash, sin build).
- Backend: `make verify-backend`; con filtro `T=NombreTest make verify-backend`.
- Frontend: `make verify-frontend`.
- E2E: `make verify-e2e` (stack propio del run, baja al terminar).
- Compat Toba: `make compat`.
- Todo: `make verify`.

Lectura del resultado:
- `PASS` solo si exit 0, reporte legible, tests > 0 y 0 fallos/errores.
- `FAIL (sin reporte)`, `FAIL (cero tests)`: el gate no verifico nada. No es verde.
- Cada gate guarda su log en `.artifacts/runs/<run-id>/`. Ver con `make logs RUN=<id>`.

Nunca reportar PASS sin el veredicto, el SHA y el run-id. Si no corriste un gate, escribir NOT_RUN.

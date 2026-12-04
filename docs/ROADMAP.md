# Roadmap

Orden por valor. Cada item cierra con un gate en verde para su SHA, no con un "parece bien".

## Ahora

1. **Verificar los gates de producto por primera vez con reporte.** Correr `make verify-frontend` (confirma el reporte vitest JSON) y `make verify-backend` cuando el otro workflow suelte `backend/src/main`. Registrar el veredicto en `docs/STATUS.md`.
2. **Cablear el reporte del baseline Toba.** `modern/scripts/baseline.sh` debe emitir JUnit (o el gate debe leer `SUMMARY.txt`). Hasta entonces `make baseline` falla por diseno.
3. **Crear pruebas `*Compat*` o `*Toba*`.** Sin ellas `make compat` falla. Empezar por los endpoints `/rest/v1` del inventario (`docs/COMPATIBILITY.md`).

## Despues

4. **Crear el paquete `adaptadores`** (puertos y REST v1/v2 de compat) segun `docs/CONTRACTS.md`. Hoy no existe.
5. **E2E con gate real.** Correr `make verify-e2e` y verificar que el stack del run se baja y que el JUnit se copia al run-dir.
6. **Paridad con CI.** `.github/workflows/ci.yml` usa `runs-on: ubuntu-24.0` en el job de imagenes (typo: no existe ese runner) y no usa `scripts/dev.sh`. Corregir es de `infra`, no de DX.
7. **Frontend: `npm ci` por gate es lento.** Medir y, si pesa, reutilizar `node_modules` con el lock como clave.
8. **Guard: cubrir redirecciones y pipes.** Hoy solo analiza el texto del comando; un `> /ruta/fuera` no se detecta.

## Observado y no atendido

- El arbol de trabajo tiene ~60 archivos sin commitear del workflow de backend y frontend. No se tocaron.

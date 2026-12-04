---
name: siu-compat
description: Revisar o correr la compatibilidad Toba/Guarani de siu-modernization (baseline, contratos /rest, release probado). Usar para cualquier pregunta de "es compatible" o "podemos reemplazar Toba".
---
# siu-compat

1. Leer `docs/COMPATIBILITY.md` y `docs/adr/0005-toba-compat-first.md`. Hoy el fork de Toba y el harness diferencial estan NO IMPLEMENTADOS: decirlo primero.
2. Baseline: `make baseline V=3.5.2` (o `V=3.4.3`). Hoy no emite JUnit: el gate queda FAIL por "sin reporte" hasta cablearlo.
3. Pruebas de compat: `make compat`. Si no hay tests `*Compat*`/`*Toba*`, falla: es el estado correcto hasta escribirlos.
4. Un release compatible exige `make compat` en verde para el SHA y el baseline registrado en `docs/STATUS.md`.
5. Nunca endpoints nuevos bajo `/rest/v1|v2`.

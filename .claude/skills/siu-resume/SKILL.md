---
name: siu-resume
description: Retomar el trabajo en siu-modernization. Usar al empezar una sesion o cuando el usuario pida "donde quedamos". Lee el estado real del repo y de los gates antes de proponer nada.
---
# siu-resume

1. `make status` (o `scripts/dev.sh status --json`): rama, SHA, archivos sin commitear, gates por SHA.
2. `scripts/dev.sh changed`: que areas tocaste sin commitear.
3. Leer `docs/STATUS.md` y la primera seccion abierta de `docs/ROADMAP.md`.
4. Si un gate esta STALE, DIRTY, NONE o CORRUPT, eso es lo primero que se dice en el resumen.
5. Responder con: estado actual, proximo paso concreto, gate que hay que correr. No asumir que algo pasa sin el veredicto del gate.

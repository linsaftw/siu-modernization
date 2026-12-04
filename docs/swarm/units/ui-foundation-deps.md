# Unidad: dependencias para pruebas DOM de la capa UI

Origen: workflow de UI foundation (frontend/src/ui).

Pedido al coordinador (no editado por el worker: lockfile y package.json son del coordinador):

- devDependencies: `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.
- Vitest config con `environment: 'jsdom'` solo para `frontend/src/ui/**/*.dom.test.tsx` (o por comentario `@vitest-environment jsdom`).

Pruebas pendientes que dependen de esto:

- Dialog: Tab y Shift+Tab atrapados, Escape cierra, foco inicial dentro, foco restaurado al disparador.
- WorkspaceNav: el boton de menu alterna `aria-expanded` y `data-abierto`.
- FormField: el foco va al control con error.

Criterio de aceptacion: `scripts/dev.sh frontend` en verde con esas pruebas, mas captura de 320 px sin scroll horizontal.

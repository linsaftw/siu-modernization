# Accesibilidad: lo verificado y lo pendiente

Alcance: Campus Abierto Demo (datos sinteticos). Objetivo: WCAG 2.2 AA.

## Defecto corregido: boton primario en enlaces (Araucano)

- Pantalla: `frontend/src/features/admin/Araucano.tsx`, boton "Descargar archivo 1 (.txt)".
- Causa verificada en el CSS: `frontend/src/index.css` fija `a { color: #1d4ed8 }` y `a:hover { color: #1e3a8a }`.
  El `a:hover` (especificidad 0,1,1) pisaba el color de `.ui-button--primario` cuando el puntero o el foco estaban encima.
  Resultado: texto azul oscuro `#1e3a8a` sobre fondo `#184d84`, contraste 1.5:1 aprox. (minimo 4.5:1).
- Por que axe no lo detectaba: axe mide el estado por defecto (sin hover). En reposo el texto es blanco sobre `#184d84` (contraste de tokens >= 4.5:1), asi que la regla `color-contrast` pasa.
- Correccion: `frontend/src/styles/components.css` redefine el color de `.ui-button--primario` y `.ui-button--secundario` en `:hover`, `:visited` y `:focus-visible` con especificidad mayor que `a:hover`.
- Prueba: `frontend/src/ui/boton-enlace.test.ts` (5 tests). Afirma el valor de `a:hover` en index.css, que el selector de componentes gana, y que el contraste texto/acento es >= 4.5:1 en ambos temas. Es una comprobacion estatica de la cascada; no mide pixeles.
- Pendiente: medir el color computado en hover en un navegador real sobre `/recuperar-acceso` (enlace `ui-button--primario`).

## Prueba de teclado (Playwright, sin raton)

Archivo: `e2e/a11y-teclado.spec.ts`. Cubre:

- G01 preinscripcion (wizard, sesion alumno): Enter sobre "Siguiente" sin datos anuncia el error en `role="alert"`; boton con foco visible. No avanza pasos: el borrador es compartido con `preinscripcion.g01.spec.ts`.
- G02 inscripcion (alumno): elige carrera, orden de Tab, foco visible en el boton "Inscribirme". No pulsa Enter (inscribiria al alumno compartido). La inscripcion no abre dialogo: la parte Escape/retorno de foco queda sin cubrir hasta que exista un dialogo.
- G04 recuperar acceso: foco visible en campo, Enter sin datos con anuncio en `role="alert"`.
- G05 notas (acta docente, sesion docente, acta preparada por `prepararActaDemo`): foco visible en la celda de nota (`textbox` "Calificación de ..."), Escape no altera el valor.
- Reflujo a 320 px en `/preinscripcion` y `/recuperar-acceso`: `scrollWidth <= clientWidth`.

Criterio de foco visible: `outline-style` distinto de `none` y `outline-width >= 2px`, o `box-shadow` no vacio.

Defecto corregido: `ui/FormField.tsx` anuncia el error de campo con `role="alert"` (antes solo quedaba ligado por `aria-describedby`; la prueba G04 no lo oia).

Limitaciones de esta prueba:

- Los controles ausentes ahora fallan (sin `if (count)`). Las partes sin control real en el producto se omiten de forma explicita, no en silencio.
- El zoom 200% se cubre con reflujo a 320 px, no con el zoom del navegador.
- El resultado depende del gate `make verify-e2e` (ver el informe de la ejecucion).

## Sin verificar

- Lector de pantalla (NVDA, JAWS, VoiceOver, TalkBack): NO revisado. Ningun anuncio, orden de lectura ni nombre accesible se ha escuchado.
- Modo alto contraste de Windows y `forced-colors`: NO revisado.
- Movimiento reducido (`prefers-reduced-motion`): NO revisado.
- Zoom 200% del navegador sobre escritorio: solo simulado por reflujo a 320 px.
- Contraste medido en pixeles sobre hover real: pendiente (ver arriba).

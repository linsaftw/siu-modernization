# Capa UI compartida (`frontend/src/ui`)

Contrato para los duenos de pantallas. Tokens y clases: `docs/UI.md`. Estilos: `frontend/src/styles/`
(`tokens.css`, `themes.css`, `base.css`, `components.css`), importados desde `frontend/src/index.css`.

Importar todo desde el barrel:

```tsx
import { PortalShell, PageHeader, Panel, FormField, Button, Status, DataTable, Dialog, AsyncState, Receipt } from '../../ui'
```

Marca: `MARCA_DEMO` ("Campus Abierto Demo") o `crearMarca({ nombre, pie, enlaces, capacidades })` para una institucion.
Sin logos, assets ni CSS de SIU.

## Componentes

| Componente | Props principales | Notas de accesibilidad |
|---|---|---|
| `PortalShell` | `marca?`, `nav?`, `children`, `idContenido?` | Skip-link, `header`, `main#contenido` (tabIndex -1), `footer`. Muestra la cuenta si hay `AccountProvider`. |
| `AccountProvider` / `AccountSummary` / `useCuenta` | `cuenta: { nombre, rol, onSalir? } \| null` | Sin cuenta no renderiza nada. |
| `PublicNav` | `enlaces: {etiqueta, href}[]`, `rutaActual`, `etiqueta?` | `aria-current="page"` en la ruta actual. |
| `WorkspaceNav` | `items: {id, etiqueta, href}[]`, `actualId`, `etiqueta`, `etiquetaMenu?` | Boton de menu con `aria-expanded` y `aria-controls` (se pliega en 640 px o menos). |
| `AuthPanel` | `titulo`, `accion`, `onEnviar`, `error?`, `pendiente?`, `descripcion?` | Error con `role="alert"`; boton deshabilitado mientras `pendiente`. Campos como children. |
| `Panel` | `titulo`, `children` | `section` ligada al titulo con `aria-labelledby`. |
| `PageHeader` | `titulo`, `descripcion?`, `acciones?` | Un unico `h1`. |
| `FormField` | `etiqueta`, `ayuda?`, `error?`, `children(control)` | `children` recibe `{ id, aria-describedby, aria-invalid }` y devuelve el input. Label siempre visible. |
| `Button` | `variante?: 'primario' \| 'secundario' \| 'peligro'` + atributos de `button` | `type="button"` por defecto. Altura minima 44 px. |
| `Status` | `tipo: 'exito' \| 'alerta' \| 'error' \| 'info'`, `forma?: 'alerta' \| 'badge'`, `children` | Icono + texto. `error` = `role="alert"`; resto = `role="status"`. |
| `DataTable` | `caption`, `columnas: {clave, etiqueta, render?}[]`, `filas`, `claveFila(fila)`, `vacio` | `scope="col"`; `data-label` por celda para apilar en movil. Sin filas muestra `vacio`. |
| `Dialog` | `abierto`, `onCerrar`, `titulo`, `children` | `role="dialog"`, `aria-modal`. Foco al primer control, Tab/Shift+Tab atrapados, Escape cierra, foco vuelve al disparador. |
| `AsyncState` | `estado: 'cargando' \| 'vacio' \| 'error' \| 'listo'`, `textoVacio`, `accionVacio?`, `textoError?`, `accionError?`, `children` | Cargando `role="status"`, error `role="alert"`, vacio con accion siguiente. |
| `Receipt` | `titulo`, `filas: {etiqueta, valor}[]`, `codigo?` | Lista de definicion; `codigo` va fuera de la lista como referencia. |

Clases CSS que los componentes usan y que una pantalla puede reutilizar: `.ui-card`, `.ui-badge--{exito|alerta|error|info}`,
`.ui-alert--*`, `.ui-empty`, `.ui-steps` con `aria-current="step"` en el paso activo, `.ui-stack`, `.ui-row`,
`.ui-visually-hidden`, `.ui-nav`, `.ui-nav__item`.

## Utilidades

- `siguienteIndiceFoco(actual, total, atras)` y `SELECTOR_FOCUSABLE` (`foco.ts`).
- `razonContraste(a, b)`, `luminanciaRelativa(hex)`, `leerTokensColor(css)` (`contraste.ts`).

## Reglas para consumidores

- No escribir hexadecimales, `px` fuera de la escala ni `z-index` numericos en componentes: usar `--ui-*`.
- Un `PageHeader` por pantalla. Usar `PortalShell` como unico contenedor de pagina.
- Errores de operacion: `AuthPanel error` o `Status tipo="error"`. Errores de campo: `FormField error`.
- Tema oscuro: `document.documentElement.dataset.theme = 'oscuro'` (sobrescribe los tokens en `themes.css`).
- Tests: Vitest; `renderToStaticMarkup` para marcado y ARIA (ver `componentes.test.tsx`).

## Bordes (decision WCAG 1.4.11)

Dos tokens, dos papeles. No se intercambian:

| Token | Claro | Oscuro | Contraste sobre superficie | Uso |
|---|---|---|---|---|
| `--ui-color-borde-control` | `#6b7a8c` | `#7d8ea3` | 4.38:1 (claro) | Contorno que identifica un control: `.ui-button`, `.ui-field__input`, `.ui-steps__item`, `.ui-empty` (zona de accion). Minimo 3:1. |
| `--ui-color-borde` | `#c8d2de` | `#2c3e54` | 1.53:1 (claro) | Solo separadores decorativos: filas de tabla, borde de `.ui-panel`/`.ui-card`, `.ui-table tr`. |

Motivo: `#c8d2de` queda debajo de 3:1 sobre blanco, asi que un campo con ese contorno no se distinguiria
para una persona con baja vision. El control usa siempre el borde de control. Un separador no identifica nada
y puede ser mas suave. `tokens.test.ts` fija ambos casos (ratio y reglas de `components.css`).

## Estado de verificacion

- Contraste calculado (WCAG) en tema claro y oscuro: `tokens.test.ts`. Texto >= 4.5:1, componentes y foco >= 3:1.
- Teclado y foco en DOM real (jsdom + `@testing-library/user-event`), archivos `dialog.test.tsx` e `interaccion.test.tsx`:
  - `Dialog`: foco al primer control, Tab y Shift+Tab atrapados y con vuelta, Escape cierra una vez, foco restaurado al disparador.
  - `WorkspaceNav`: `aria-expanded` y `data-abierto` siguen al boton, `aria-controls` apunta a la lista, Enter activa el menu.
  - `PublicNav`: `aria-current="page"` solo en la ruta exacta.
  - `FormField`: `aria-describedby` apunta a ayuda y error, `aria-invalid` solo con error.
  - `DataTable`: `columnheader` con `scope="col"` en el orden de `columnas`, `data-label` en cada celda, caption como nombre.
  - `AsyncState`: el reintento de `accionError` se activa con clic y con Enter; `cargando` es `role="status"`.
- Los archivos que usan DOM declaran `// @vitest-environment jsdom` en la primera linea. El resto corre en `node`.
- `DataTable` en movil (apilado por `data-label`) y reflujo 320 px: NO verificado en navegador (pendiente de captura).
- Scroll horizontal en 320 px: pendiente de captura en navegador (no ejecutado).

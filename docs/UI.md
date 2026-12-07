# Sistema visual propio: Campus Abierto Demo

Estado: **especificación**. A 2026-12-03 no hay tokens `--ui-*` ni clases `.ui-*` en `frontend/src` (`rg -- '--ui-' frontend/src` sin resultados). Esta página fija el contrato que la UI debe cumplir; no afirma que esté implementado.

## Reglas de origen

- Marca propia: **Campus Abierto Demo**. Sin logo, paleta, tipografía, íconos ni CSS de SIU, Guaraní, Araucano ni Toba. Ninguna captura de sistemas SIU se usa como referencia visual.
- Los assets y estilos del `framework` Toba (`../../legacy/upstream/framework`) no se importan. Son referencia de comportamiento, no fuente de CSS.
- El frontend no declara afiliación con SIU. Textos y pie de página lo dicen en es-AR.
- Todo dato de pantalla es sintético (semilla 2027, `fixtures/`).

## Tokens

Nombres en `--ui-<grupo>-<nombre>`, definidos en `:root` y sobrescritos en `[data-theme="oscuro"]`. Los valores de color se eligen para contraste WCAG 2.2 AA (texto normal >= 4.5:1, texto grande y componentes gráficos >= 3:1). Los valores concretos se fijan en la primera implementación y se validan con la tabla de contraste de este documento.

| Grupo | Tokens | Uso |
|---|---|---|
| Color base | `--ui-color-fondo`, `--ui-color-superficie`, `--ui-color-texto`, `--ui-color-texto-suave` | Fondo, tarjetas, texto principal y secundario |
| Acento | `--ui-color-acento`, `--ui-color-acento-texto` | Botones primarios, enlaces, foco |
| Estado | `--ui-color-exito`, `--ui-color-alerta`, `--ui-color-error`, `--ui-color-info` | Mensajes y badges; nunca solo color (siempre ícono o texto) |
| Foco | `--ui-foco-color`, `--ui-foco-grosor` (2px minimo), `--ui-foco-desfase` (2px) | Anillo de foco visible en todos los controles |
| Espaciado | `--ui-space-1` a `--ui-space-8` (4, 8, 12, 16, 24, 32, 40, 48 px) | Padding, gap y márgenes |
| Tipografía | `--ui-font-sans`, `--ui-font-size-sm/md/lg/xl` (14, 16, 18, 22 px), `--ui-line-height` (1.5) | Escala única; cuerpo nunca menor de 16 px en móvil |
| Radio y sombra | `--ui-radius-sm/md` (6, 10 px), `--ui-shadow-1` | Tarjetas y overlays |
| Movimiento | `--ui-motion-rapido` (120 ms), `--ui-motion-normal` (200 ms) | Respetar `prefers-reduced-motion` (sin transición si está activo) |
| Z-index | `--ui-z-nav`, `--ui-z-overlay`, `--ui-z-modal` | Orden fijo, sin valores sueltos |

Tokens prohibidos en componentes: colores hexadecimales directos, `px` fuera de la escala, `z-index` numérico.

## Componentes y clases

Prefijo `.ui-` para toda clase de componente. Sin selectores por etiqueta fuera de la base.

| Clase | Componente | Notas |
|---|---|---|
| `.ui-shell` | Contenedor de página con cabecera, navegación y contenido | Un solo shell para coordinador (CONTRACTS §Frontend) |
| `.ui-nav` / `.ui-nav__item` | Navegación principal | En móvil: menú plegable con botón `aria-expanded` |
| `.ui-button` + `--primario`, `--secundario`, `--peligro` | Botón | Altura mínima 44 px (objetivo táctil) |
| `.ui-field` / `.ui-field__label` / `.ui-field__ayuda` / `.ui-field__error` | Campo de formulario | Label siempre visible; error ligado con `aria-describedby` |
| `.ui-card` | Tarjeta | Contenido de lista de inscripciones, cupos |
| `.ui-table` | Tabla de datos | En móvil se convierte en lista apilada con `data-label` por celda; sin desborde horizontal |
| `.ui-badge` + `--exito`, `--alerta`, `--error`, `--info` | Estado | Texto + color + ícono |
| `.ui-alert` | Mensaje de estado | `role="status"` para informativos, `role="alert"` para errores |
| `.ui-dialog` | Modal | Foco atrapado, cierre con Escape, devuelve foco al disparador |
| `.ui-steps` | Pasos del borrador de preinscripción | `aria-current="step"` en el paso activo |
| `.ui-empty` | Estado vacío | Siempre con acción siguiente |
| `.ui-skip-link` | Saltar al contenido | Primer foco de la página |

## Accesibilidad: criterios de aceptación

Se verifican en cuatro anchos: **320, 360, 768 y 1440 px**. El ancho 320 es el mínimo de reflujo WCAG 1.4.10 (sin scroll horizontal en contenido con texto).

Criterios por pantalla:

1. **Sin desborde horizontal** en 320, 360, 768 y 1440 (`document.documentElement.scrollWidth <= clientWidth`). Hoy el test de desborde está en `e2e/` (`alumno.journeys`, `docente-admin.a11y`).
2. **axe-core sin violaciones** de nivel serious o critical con etiquetas WCAG 2.0/2.1/2.2 AA. Cero violaciones nuevas por PR.
3. **Teclado completo**: todo control alcanzable con Tab, orden de foco igual al orden visual, foco visible con `--ui-foco-*`.
4. **Objetivos táctiles** de 44 x 44 px como mínimo en 360 y 320.
5. **Errores anunciados**: cada error de formulario tiene texto, está ligado al campo y se anuncia.
6. **Contraste**: 4.5:1 en texto, 3:1 en bordes de control y foco, en ambos temas.
7. **Movimiento reducido** respetado.

Limitación declarada: no hay prueba con lector de pantalla real ni revisión manual de teclado a la fecha (ver `docs/EVIDENCE.md`, G05).

## Microcopia es-AR

- Tratamiento de voseo neutro en acciones: "Continuá", "Revisá los datos", "Guardá el borrador". Sin "usted" ni "tú".
- Errores accionables: qué pasó y qué hacer. Ejemplo: "No pudimos guardar el borrador. Revisá tu conexión y volvé a intentar." Nunca solo "Error 500".
- Fechas `dd/mm/aaaa`, números con coma decimal, moneda `$` con separador de miles de punto.
- Sin lenguaje de culpa al usuario ni mayúsculas sostenidas.
- Textos de sistema en el footer: "Campus Abierto Demo · datos sintéticos · no es un sistema oficial".

## Criterios de revisión visual

Una captura se acepta si:
- Se ve el shell completo, sin marca SIU ni logos ajenos.
- Los 4 anchos renderizan sin solapamiento de texto (cajas sin overlap en el DOM: se mide con `getBoundingClientRect`).
- El estado de foco es visible en el control enfocado.

Las capturas viven en `.artifacts/screens/` (no versionadas). Cada revisión registra ancho, ruta y lo observado.

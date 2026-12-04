# Mapa de pruebas: tablero W02 (Node, slot 16)

Oraculo: `backend/src/main/java/ar/linsaftw/demo/tablero/` (tag `baseline-java-b1v1`).
Codigo: `backend-node/src/modules/tablero/`. Pruebas: `backend-node/tests/tablero/supresion.test.ts`.

## Estado

- Escrito, **no compilado ni ejecutado** (regla del slot: sin `npm install`, sin `tsc`, sin Vitest en este turno).
- Pendiente de gate: `npm test` (vitest) por el coordinador, `tsc --noEmit` estricto, y pruebas de base real
  contra `tab_*` (V800) con Postgres 17.
- Plugin **no registrado** en `main.ts` (fuera de ownership del slot). El registro lo hace el coordinador con
  `tableroPlugin` y `{ db, principal, kAnonimato }`.

## Casos y su prueba

| Caso | Prueba | Estado |
|---|---|---|
| Primaria: poblacion < k oculta, k=5 | `decidirSupresion` (primaria) | escrito, no ejecutado |
| Complementaria: una sola primaria oculta el visible de menor poblacion | `decidirSupresion` (complementaria) | escrito |
| Dos primarias no agregan complementaria | `decidirSupresion` | escrito |
| k < 5 rechazado; clave duplicada rechazada | `validarK`, `decidirSupresion` | escrito |
| Herencia: materia oculta si un subgrupo carrera/turno esta oculto | `gruposOcultos` sobre `MAPA` | escrito |
| Decision independiente del filtro (turno TARDE no revela subgrupo) | `construirVista` + `gruposOcultos` | escrito |
| Ningun filtro cambia el conjunto oculto | iteracion de combinaciones | escrito |
| Vista filtrada nunca publica cifra < k | aserción sobre `inscriptos` | escrito |
| Ratio 4 decimales HALF_EVEN (0.3333, 0.6667, 0.1562, 0.0938) | `ratioDecimal` | escrito |
| NUMERIC(12,2) a centavos | `aCentavos`, `deCentavos` | escrito |
| Validacion de filtros por indicador (400) | `validarFiltros` | escrito |
| CSV: neutralizacion de formulas, comillas, suprimidos vacios | `celdaTexto`, `generarCsv` | escrito |

Mapa sintetico: 5 comisiones, dos carreras, tres materias. Subgrupos: C1|M-A|MANANA=30,
C1|M-A|TARDE=20, C1|M-B|MANANA=3, C2|M-B|TARDE=25, C2|M-C|MANANA=12. Resultado esperado: M-B y M-C ocultas.

## Divergencias deliberadas respecto de Java (requieren aprobacion)

1. **Supresion complementaria** (no existe en Java): cuando una sola celda queda primaria, se oculta
   tambien la visible de menor poblacion.
2. **Herencia por subgrupos**: una materia se oculta si cualquier subgrupo carrera/turno esta oculto,
   aunque el agregado tenga poblacion >= k. Sobre-supresion aceptada: evita despejar un subgrupo por diferencia
   entre el agregado y un filtro de turno.
3. **Decision independiente de filtros**: en Java el filtro aplicaba antes de suprimir. Aqui la decision sale del
   universo (institucion, periodo); el filtro solo elige filas.
4. Texto de `REGLA_SUPRESION` se mantiene identico al Java. La regla nueva no esta en el diccionario publicado:
   pendiente decidir si se publica (cambia contrato del diccionario).

## No verificado (declarado)

- Forma JSON de decimales: Java serializa `BigDecimal` como numero (`0.6250`); Node emite `Number("0.6250")`
  (`0.625`). Sin consumidor probado, no esta confirmado que sea equivalente.
- Cuerpo de error: Java usa `ResponseStatusException` (formato de Spring). Node usa `{codigo, mensaje}` de la
  plataforma. Cambia el cuerpo de error respecto del oraculo.
- Usuario sin sesion: Node responde 401 (`NO_AUTENTICADO`); Java respondia 403 desde `exigirLectura`.
- Content-Type de CSV: Node `text/csv; charset=utf-8`; Java `text/csv;charset=UTF-8` (equivalente, no comparado byte a byte).
- Escala: el universo se carga completo en memoria (`filas*`). Con volumen real hay que empujar la agregacion a
  SQL manteniendo la misma regla y probar equivalencia contra estas funciones.
- Regla complementaria: sin total publicado, es una cota practica y no una prueba formal de no-inferencia.
  Pendiente ADR de privacidad y pruebas de ataque por diferencias entre consultas reales.
- Orden de filas: `compararClaves` por codigo de punto; Java usa el collation de Postgres. Pendiente comparar con DB real.
- Sin pruebas de base real (Testcontainers/Postgres 17) para `repositorio.ts`.

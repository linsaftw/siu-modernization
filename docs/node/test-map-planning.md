# Mapa de pruebas: planning (Node, cluster QA CSV/k)

Codigo: `backend-node/src/modules/planning/`. Pruebas: `backend-node/tests/qa/csv-injection.test.ts`, `backend-node/tests/qa/k-supresion.test.ts`.

## Decisiones

1. **Supresion complementaria (k)**: solo aplica si hay exactamente UNA celda primaria Y la candidata
   (la publicada mas pequena) tiene n > k. Con n == k no se suprime: `[4,5,9]` publica el 5.
   Esto cambia el comportamiento previo, que suprimia cualquier candidata publicada con una sola primaria.
   Es una divergencia respecto de la regla anterior; sin total publicado la complementaria es una cota practica,
   no una prueba formal de no-inferencia (ver `test-map-tablero.md`). Pendiente de aprobacion.
2. **CSV**: `escaparCelda` neutraliza con apostrofo los valores que empiezan por `= + - @ TAB CR`, y reemplaza un CR suelto por espacio
   (no es salto de linea CSV valido). `escaparCelda` ya no entrecomilla: el entrecomillado (`" , LF`) lo hace
   `exportarCsv`. Consecuencia: `tests/planning/calculo.test.ts` (fuera de este cluster) espera el entrecomillado
   en `escaparCelda` y debe actualizarse.
3. **Import de cohorte**: `student_id` debe empezar por alfanumerico o `_`; asi `-1` y demas formulas se rechazan.

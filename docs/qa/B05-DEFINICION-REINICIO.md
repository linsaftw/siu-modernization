# B05: definicion de "reinicio" (PENDIENTE DE CONFIRMAR POR EL USUARIO)

Estado: PENDIENTE DE CONFIRMAR POR EL USUARIO. No hay aprobacion registrada. Las fuentes de verdad (`docs/SPEC.md`, `docs/PROJECT_STATE.md`, `docs/qa/MATRIZ-BCD-B2.md`) no fijan el criterio: solo dicen que la definicion espera al usuario. SPEC B05 no existe como fila propia; el requisito es el de la matriz.

## Fuentes revisadas
- `docs/SPEC.md`: "reinicio/idempotencia" aparece solo en A01 (catalogos), no define B05.
- `docs/PROJECT_STATE.md` y `docs/qa/MATRIZ-BCD-B2.md`: "la definicion de reinicio espera al usuario".
- Codigo: `backend-node/src/modules/planning/index.ts` (`POST .../cohortes/snapshots/:id/reinicio`) recalcula `hashEntrada` desde el payload persistido (`b_cohort_snapshot`) y responde 409 `HASH_DIVERGENTE` si no coincide. No hay job ni scheduler de operacion.

## Criterios implementados (dos, separados)
1. Reinicio de proceso con persistencia: `backend-node/tests/planning/b05-reinicio.db.test.ts`, bloque "criterio 1". Importa y reinicia en un proceso; cierra app y pool; abre app y pool nuevos contra la misma base; el reinicio del mismo snapshot devuelve el mismo hash, `reproducible: true` y el mismo `resultado`.
2. Re-ejecucion determinista: mismo bloque, "criterio 2". La misma entrada en distinto orden de filas y en otra importacion produce el mismo hash y el mismo `resultado` de reinicio, y repetir el reinicio es estable.

Ambos usan PostgreSQL real de la base aislada del run (`DATABASE_URL`). Sin mocks de la base.

## Fuera de alcance (no demostrado)
- Reinicio de escenario/simulacion o de job de operacion: no existe en el modulo.
- Reinicio del servidor completo (proceso del SO): el test reabre app y pool en el mismo proceso Node, no un proceso separado.

## Accion pendiente
El usuario debe confirmar si "reinicio" significa los criterios 1 y 2 aqui descritos, o otra cosa (p. ej. job de operacion). Hasta confirmar, la fila B05 queda PASS solo para lo demostrado por estos criterios, marcada PENDIENTE DE CONFIRMAR.

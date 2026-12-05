# GOAL PARIDAD 100% (lider de enjambre nativo)

Fuente de verdad del goal. Texto corto del goal: docs/GOAL-PARIDAD-100.goal.txt (<=4000 chars).

## Definicion de 100%
Paridad = cada fila de los inventarios con test/captura propio que verifique el criterio de la fila (no solo el ID), sobre un SHA exacto, con JSON/JUnit. Estados validos: PASS real, BLOCKED_EXTERNAL con peticion exacta. Un bloqueo nuevo NO detiene el trabajo: se registra y se sigue con el resto; se vuelve a intentar con otro metodo (instalar la herramienta, buscar fuente, escribir el equivalente).

## Areas abiertas (cada una = una unidad paralela, dueno unico por archivo)
1. CLI Toba (siu-toba-node): 12 BLOCKED (c17,c25,c26,c27,c48,c51-c57). Intentar: capturar en contenedor PHP con proyecto/instancia sintetica, wiki local, phpDocumentor, extension wsf; pasar de replay a implementacion real de la semantica; normalizar TIEMPO con criterio documentado; objetivo 60/60 y reimplementacion, no solo replay.
2. Matriz B/C/D (docs/qa/MATRIZ-BCD-B2.md): auditar fila por fila que el test prueba el criterio; reescribir los que solo coinciden por ID; D04: decidir con evidencia y unificar plan vs docs/factory/README.md; C04: test de PII_BLOQUEADA.
3. Compatibilidad Toba/Guarani drop-in: levantar Toba 3.5.2 real en contenedor con DB sintetica, correr contratos /rest v1/v2 y baseline contra Node; cerrar diferencias; siu-toba-modern/modern/PARITY.md al dia.
4. Rendimiento: baseline Java medido (RSS/PSS, tiempo, p95) vs Node en 10/100/500 VU; demostrar -50% RAM/tiempo con numeros o documentar el real.
5. Datos: V602 borra demo sintetica; definir seed demo posterior; upgrade historico con mas fixtures; backup/restore de la demo completa.
6. Frontend: a11y axe en 360/768/1440 en todas las rutas, flujos G/A/W/E/AI completos, E2E sin skips.
7. Operacion: disco (<12 GB libres) con limpieza propia segura, runbook, doctor, release dossier, SBOM/licencias en el SHA final, CLAUDE.md/.claude al dia, tarball de Downloads regenerado.
8. Diferencial: ampliar diff-routes mas alla de 180 rutas hasta cubrir el 100% del inventario de rutas del oraculo.

## Ciclo
plan -> lanzar TODO en paralelo (Workflow/Agent nativos) -> verificar diff y tests uno mismo -> integrar -> un verify-batch por SHA (tsc, vitest, diferencial, E2E) -> corregir por cluster -> repetir. Cada "next" de un worker es una unidad nueva.

## Seguridad operativa
Un dueno de Docker/migraciones/gates, flock /run/media/linsaftw/SDD/work/heavy.lock, sin prune/rm global, matar solo PIDs propios, DBs aisladas, datos sinteticos, sin push, sin produccion, sin shells/monitors de fondo que bloqueen. Diferencial: RUN_ID nuevo cada vez (evidencia inmutable). Entornos de gates: ver docs/EVIDENCE.md.

## Cierre
Solo cuando todas las filas esten PASS o BLOCKED_EXTERNAL con peticion exacta (y los externos no sean evitables), todo en un SHA, procesos propios detenidos. Registrar en docs/EVIDENCE.md.

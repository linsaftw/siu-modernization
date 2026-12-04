# Benchmark Java (oraculo) vs Node, 2026-12-04

SHA: 85e4a1c (arbol limpio salvo trabajo de agentes). Datos sinteticos, DB PostgreSQL 17 compartida (clon del oraculo para Node).

## Comando exacto
```
scripts/diff/nodo.sh up bm 18370
SIU_QA_CREDENCIALES=<cred.json> node scripts/bench/carga.mjs --destino java=http://127.0.0.1:18090 \
  --destino node=http://127.0.0.1:18370 --niveles 10,100,500 --segundos 15
scripts/bench/mem.sh node <pid>; scripts/bench/mem.sh java   # docker stats --no-stream
```
Carga: GET autenticado alternando /api/demo/v1/catalogo/carreras y /periodos, una sesion (alumno.a) por destino, 15 s por nivel, nivel -> destino alternados. Un solo cliente generador en la misma maquina (comparte CPU con ambos servidores; hay otro proyecto ajeno activo en la maquina: ruido no controlado). Una sola corrida por nivel, sin repeticiones: no hay intervalo de confianza.

## Latencia y throughput (0 errores en todos los niveles)

| VU | destino | rps | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|
| 10 | Java | 2025 | 3.58 | 13.12 | 22.93 |
| 10 | Node | 1589 | 4.76 | 15.24 | 23.98 |
| 100 | Java | 2410 | 35.36 | 85.23 | 127.02 |
| 100 | Node | 2653 | 34.77 | 63.69 | 87.07 |
| 500 | Java | 2919 | 161.9 | 250.64 | 332.05 |
| 500 | Node | 2772 | 172.71 | 260.65 | 283.53 |

Lectura: paridad de orden de magnitud; Node mas lento a 10 VU (-22% rps), mejor a 100 VU (+10% rps, p95 -25%), empate a 500 VU (-5% rps). Sin ventaja de rendimiento demostrable.

## Memoria

| momento | Node (proceso) | Java (contenedor) | cociente Node/Java |
|---|---|---|---|
| reposo | RSS 88.5 MB, PSS 39.3 MB | 264.3 MiB | 0.33 (RSS) |
| tras carga 10/100/500 | RSS 217.3 MB, PSS 167.6 MB | 681.8 MiB | 0.32 (RSS) |

Salvedad: `docker stats` del contenedor Java mide memoria cgroup (incluye cache de pagina y JVM completa) y el Node se mide por proceso en el host; no son metricas identicas. Aun asi la diferencia (~3x) supera el margen de la salvedad.

## Veredictos contra los objetivos del GOAL
- -50% RAM: **CUMPLE en esta medicion** (-67% en reposo, -68% tras carga), con la salvedad de metrica y una sola corrida.
- -50% tiempo de verificacion: **NO VERIFICADO**. Node: `tsc --noEmit` + Vitest completo = 44-75 s (611 tests). No hay medicion de `mvn verify` Java en esta sesion para el cociente.
- Rendimiento: sin ventaja ni perdida significativa (ver tabla). Bun/Rust/Go: sin motivo medido para cambiar.

## Pendiente
Repetir 3 corridas por nivel en maquina sin otras cargas, medir `mvn verify` Java y duracion de arranque.

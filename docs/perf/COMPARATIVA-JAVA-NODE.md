# Comparativa acotada Java (oraculo) vs Node, 2026-12-05

SHA del repo: 0c8fb46 (con el script `scripts/perf/comparativa-java-node.sh` sin commitear). Corrida: `.artifacts/perf-comparativa-20261205T131658Z/`.
Datos: sinteticos, semilla 2027, perfil `alumno.a`. Un solo cliente generador en la misma maquina; comparte CPU con ambos servidores.

## Conclusion

- **RAM: se confirma -50% y mas, con una salvedad de metrica.** Node 90,9 MB RSS en reposo frente a 509,6 MB RSS del proceso Java (-82%). Tras carga de 10/100/500 concurrentes: Node 151,2 MB RSS frente a 591,7 MB RSS Java (-74%); en el contenedor, cgroup 564 MiB. El PSS de Java no se pudo medir (permiso denegado sobre `/proc/<pid>/smaps_rollup`, sin sudo); el PSS de Node tras carga es 101 MB.
- **Tiempo de latencia por peticion: no se alcanza -50% de forma general.** Node es mas rapido en p50 y p95 en 5 de 6 casos, pero la mejora es -19% a -35% en p50 y el p95 a 100 concurrentes queda en paridad (Node 11,95 ms frente a Java 10,81 ms).
- **Tiempo de verificacion: no comparable con la cifra existente.** La fase vitest backend de Node dura 26,27 s (run b2-d51c368). El baseline Java de 317,5 s es de otra corrida (SHA 85e4a1c, `mvn verify`, 302 tests, 2026-12-04). No se ha re-medido el Java en esta corrida. Diferencia de alcance: 797 tests Node frente a 302 Java. Es una comparacion de registros, no una medicion equivalente.
- **Arranque: Node 1,02 s hasta health. Java 8,17 s segun su log de Spring Boot.** Metodos distintos: Node medido de punta a punta con curl; Java es el tiempo interno reportado por Spring, no hasta health HTTP.

## Tabla de memoria

| momento | Node RSS | Node PSS | Java RSS (proceso) | Java cgroup (docker stats) | Java PSS |
|---|---|---|---|---|---|
| reposo | 90,9 MB | 42,0 MB | 509,6 MB | 483,6 MiB | no disponible |
| 10 concurrentes (pico muestreado) | 119,4 MB | 73,7 MB (al final) | 542,3 MB | 522,3 MiB | no disponible |
| 100 concurrentes (pico muestreado) | 130,1 MB | 80,0 MB (al final) | 565,8 MB | 538,7 MiB | no disponible |
| 500 concurrentes (pico muestreado) | 151,2 MB | 102,2 MB | 591,8 MB | 564,4 MiB | no disponible |
| tras carga | 151,2 MB | 101,1 MB | 591,7 MB | 564,2 MiB | no disponible |

HWM del proceso Java: 624,6 MB (pico de vida del proceso, no solo de esta carga). HWM Node: 151,2 MB.

## Tabla de latencia y throughput (1000 peticiones por nivel, 0 errores)

| concurrencia | destino | rps | p50 ms | p95 ms |
|---|---|---|---|---|
| 10 | Java | 449 | 5,24 | 13,47 |
| 10 | Node | 704 | 4,24 | 9,54 |
| 100 | Java | 541 | 5,69 | 10,81 |
| 100 | Node | 734 | 4,87 | 11,95 |
| 500 | Java | 391 | 6,86 | 21,61 |
| 500 | Node | 897 | 4,46 | 13,83 |

Cuatro de las seis peticiones de Node son mejores en p50. En p95 Node gana a 10 y 500, pierde a 100.

## Arranque y verificacion

| metrica | Node | Java | nota |
|---|---|---|---|
| arranque hasta health | 1,02 s (reinicio del proceso con el mismo entorno) | 8,17 s (log Spring, no medido hasta health) | metodos distintos |
| preparacion | 6,45 s (`nodo.sh up`: clon de DB, tsc, arranque) | n/a | |
| verificacion | 26,27 s vitest backend (b2-d51c368) | 317,5 s mvn verify (85e4a1c, 2026-12-04) | distinto SHA y alcance, no re-medido |

## Metodo

- Script: `scripts/perf/comparativa-java-node.sh`, bajo `flock -w 900 /run/media/linsaftw/SDD/work/heavy.lock`.
- Login con `alumno.a` (CSRF + POST `/api/demo/v1/acceso/sesiones`), cookie en directorio temporal.
- Cargas: `xargs -P <N> curl -w '%{http_code} %{time_total}'`, 1000 peticiones por nivel, rutas en round-robin. Orden de destinos alterna por nivel. Pausa de 3 s entre niveles.
- Memoria: `VmRSS`/`VmHWM` de `/proc/<pid>/status`, `Pss` de `smaps_rollup` (Node), `scripts/bench/mem.sh java` (cgroup). Muestreo de RSS cada 0,2 s durante cada nivel.
- Node: `scripts/diff/nodo.sh up bm 18370` con `SCRATCH` en el scratchpad de sesion. Para medir el arranque se reinicio solo el proceso con el mismo entorno que usa `nodo.sh`. Al final `nodo.sh down bm`.
- Java: contenedor `siu-diff-java-2` (PID host 4106849, perfil demo, puerto 18090). No se reinicio.

## Limitaciones (importantes)

- Se usaron **2 rutas GET** (`/api/demo/v1/catalogo/carreras` y `/periodos`), no 3. La ruta `/api/demo/v1/tablero` devuelve 404 para `alumno` (exige ANALISTA) y la ruta tablero/agregados tambien exige ANALISTA; no se probo con un perfil ANALISTA en esta corrida.
- Una sola corrida por nivel. Sin repeticiones ni intervalos de confianza.
- El cliente de carga y los dos servidores comparten maquina. Hay un proyecto ajeno en la maquina.
- El PSS de Java no es accesible sin privilegios; la comparacion de RAM de Java usa RSS y cgroup, y la de Node RSS y PSS.
- La verificacion Java es de otro SHA y otro alcance. Para cerrar esa comparacion hace falta correr `mvn verify` en el SHA actual.
- Java arrancado en un perfil de demo con datos sinteticos. Cualquier cambio de configuracion del oraculo altera las cifras.

## Veredicto por objetivo

- -50% RAM: **cumple** en esta medicion (-74% a -82%), con metricas distintas por proceso y sin PSS de Java.
- -50% tiempo de verificacion: **no demostrado**. El dato disponible (26 s frente a 317 s) no es comparable: distinto SHA, distinto conjunto de tests. Se requiere `mvn verify` re-medido en el mismo SHA.
- -50% tiempo de respuesta: **no alcanzado** de forma general (p50 -19% a -35%; p95 en paridad a 100 concurrentes).

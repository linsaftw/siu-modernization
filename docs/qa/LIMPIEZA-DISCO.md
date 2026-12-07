# Limpieza de disco — SDD (2026-12-05)

Estado inicial: `/run/media/linsaftw/SDD` con 3.953.422.336 B libres (3,68 GiB). Umbral de `make/dev.sh`: MIN_GB=12.

## 1. Medición

| Zona | Tamaño | Nota |
|---|---|---|
| Repo `siu-modernization` (total) | 1,3 G | Pequeño; no es donde está el problema |
| `.artifacts/` | ~86 M | 153 corridas viejas; se conservan b2-a03d1b5, b2-f94dc9b |
| `frontend/node_modules` | 158 M | Regenerable (`npm ci`), no se borra (rompe dev) |
| `backend-node/node_modules` | 91 M | Idem |
| `.claude/worktrees/` | 528 M → 6 M | Worktrees git de agentes; no se tocan (pueden tener cambios sin commit) |
| `../../legacy/upstream/framework` | 264 M | Código vendorizado; no regenerable local, no se toca |
| `/work` (total) | 177 G | Fuera del repo; no se borra desde este paso |
| Docker: imágenes | 58,25 G (13,26 G reclaimable) | Ver sección 3 |
| Docker: contenedores parados | 4,49 G | Ver sección 3 |
| Docker: volúmenes | 34,46 G (29,42 G reclaimable) | Ver sección 3 |
| Docker: build cache | 4,8 G (3,56 G reclaimable) | Ver sección 3 |

Top /work: perf-runs 28G, ffaa-runtime-copy-retry-20261201-231846 20G, lag-head-tests 14G, motionbricks 12G, tools 11G, gamebanana-downloads 9,3G, integrate 8,9G, live-smoke 8,5G, ab-control 6,7G, bg3-import 6,4G, lag-head-clean 5,1G, bg3-port1-tmp 3,4G, opencode-upstream-merge 3,2G, untrusted 2,7G, b28 2,6G, tmp-authme 2,1G, bq-fixes 2,0G.

## 2. Candidatos dentro del repo (borrados en este paso)

| Ruta | Tamaño | Por qué es regenerable |
|---|---|---|
| `.artifacts/*` salvo keep-list (230 entradas) | ~47 M | Salidas de corridas viejas (screenshots, logs, JSON). Se regeneran con sus scripts |
| `.artifacts/e2e/test-results` | 17 M | Salida de Playwright; se regenera con `e2e` |
| `backend-node/dist` | 2,4 M | Build TS; `npm run build` |
| `backend-node/dist-h2v2` | 3,2 M | Build de variante; regenerable |
| `backend-node/dist-bm` | 2,4 M | Build de variante; regenerable |
| `backend-node/.vitest` | 28 K | Caché de vitest |

Keep-list (no tocar): `.artifacts/b2-a03d1b5`, `.artifacts/b2-f94dc9b`, `.artifacts/b2-a03d1b5-diff`, `.artifacts/benchmarks`, `.artifacts/bench-20261204`, `.artifacts/sbom`, `.artifacts/gitleaks`, `.artifacts/screens`.

Total repo: ~80 M. No alcanza para 10 G.

## 3. Propuestas para decisión del usuario (NO ejecutadas)

`docker rmi` está bloqueado por hook; no se borró nada de Docker.

| Propuesta | Liberaría | Comando sugerido (decisión del usuario) |
|---|---|---|
| Contenedores parados | 4,49 G | `docker container prune` (revisar antes: `siu-test-pg` está arriba, no se toca) |
| Build cache Docker | 3,56 G | `docker builder prune` |
| Imágenes `siu-*` no usadas (revisar con `docker ps -a`) | parte de 13,26 G | `docker rmi <id>` manual, por imagen |
| Volúmenes sin uso (601 total, 29,42 G reclaimable) | hasta 29 G | `docker volume prune` tras revisar nombres |
| `/work/perf-runs` | 28 G | Corridas de perf; borrar si no hay análisis pendiente |
| `/work/ffaa-runtime-copy-retry-20261201-231846` | 20 G | Copia de runtime con public/docs; regenerable desde el repo |
| `/work/lag-head-tests` | 14 G | Pruebas de lag; regenerables |
| `/work/motionbricks` (venv 5,3 G, src 5,9 G) | 12 G | Venv regenerable con pip; src es herramienta, confirmar |
| `/work/ab-control`, `/work/ab-head`, `/work/ab-variant1`, `/work/lag-head-clean` | ~20 G | Copias A/B; regenerables |

Recomendación: borrar `perf-runs` + `ffaa-runtime-copy-retry-*` + `lag-head-tests` (≈62 G) y `docker builder prune` da más de 10 G sin tocar código. Decisión del usuario.

## 4. Resultado

Medido con `df -B1`:
- Antes: 3.954.266.112 B libres (3,68 GiB). Después: 4.030.799.872 B libres (3,75 GiB).
- Liberado: 76,5 MB. Objetivo de >=10 GB NO alcanzado con artefactos del repo.
- Borrado: `.artifacts/*` salvo keep-list (230 entradas), `.artifacts/e2e/test-results`, `backend-node/{dist,dist-h2v2,dist-bm,.vitest}`.
- Quedan en `.artifacts/`: b2-a03d1b5, b2-f94dc9b, b2-a03d1b5-diff, benchmarks, bench-20261204, sbom, gitleaks, e2e, screens.
- Para llegar a 12 GB hace falta decisión del usuario sobre sección 3 (Docker y /work).

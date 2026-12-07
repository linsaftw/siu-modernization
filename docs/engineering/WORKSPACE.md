# WORKSPACE — rutas actuales y recuperación (B3)

## Mudanza ejecutada (2026-12-07)
| Antes | Ahora |
|---|---|
| `LinsaFTW/siu-modernization` | `SIU/modern/siu-modernization` |
| `LinsaFTW/siu-toba-node` | `SIU/modern/siu-toba-node` |
| `LinsaFTW/siu-toba-modern` | `SIU/modern/siu-toba-modern` |
| `LinsaFTW/siu-toba-wt-<area>` (7) | `SIU/modern/.worktrees/<area>` |
| `LinsaFTW/siu-toba-worktrees/v3.4.3` | `SIU/modern/.worktrees/v3.4.3` |
| `siu-modernization/upstream/framework` | `SIU/legacy/upstream/framework` |
| `/run/media/linsaftw/SDD/work/toba-baseline` | sin cambios (fuera de raíz); puntero reparado |

## Verificación posterior
- `git -C SIU/modern/siu-toba-modern worktree list --porcelain` devuelve 9 worktrees con las rutas nuevas y los mismos HEAD/branch.
- Los conteos de archivos sucios y los hashes del trabajo local coinciden con el manifest y el backup.
- El clon upstream quedó limpio (`git diff --exit-code` implícito: 0 archivos), con license y tags intactos.
- Backup local: `/tmp/opencode/siu-backup-20261207` con `SHA256SUMS` y `pre-move.txt`.

## Recuperación
1. Leer `SIU/workspace-manifest.json` y este archivo; no asumir rutas del chat.
2. Si un worktree queda con el gitdir roto, desde `SIU/modern/siu-toba-modern`:
   `git worktree repair /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/.worktrees/<area>`
   (y `/run/media/linsaftw/SDD/work/toba-baseline` si hace falta).
3. Nunca usar `git worktree prune`, `reset --hard`, `clean`, ni clonar y borrar el origen. Si una reparación falla, restaurar desde el backup y revisar hashes antes de reintentar.
4. Si la sesión de OpenCode perdió su cwd, reabrirla en `SIU/` o en `SIU/modern/siu-modernization`; el manifest es la fuente de verdad de rutas.

## Referencias a rutas viejas
B3-P01 cerró: 19 docs de `siu-modernization`, 2 scripts de `siu-toba-node`, 5 archivos del fork y 3 del worktree `integration` fueron reparados; `bash -n` y `git grep` de rutas viejas dieron exit 0. Quedan como nombres históricos (no rutas) las menciones a repos en texto, y las huellas de gitleaks bajo `/repo/...`, que no se alteran para no falsificar evidencia. El archivo `GOAL-PARIDAD-100.goal.txt` se corrigió aparte por estar fuera del ownership original.

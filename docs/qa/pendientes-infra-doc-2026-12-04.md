# QA: pendientes de infraestructura y documentacion (2026-12-04)

SHA: 5a7de3341656e310873f8f5e2d8078d4adef1e08 (git rev-parse HEAD).

## Resultados por item

1. Node 26 LTS. VERIFICADO.
   - Comando: `docker pull node:26-bookworm-slim`, `docker image inspect`, `docker run --rm node:26-bookworm-slim node -v`.
   - Digest: `sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c`, `node -v` = v26.14.0.
   - alpine: `sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f` (v26.14.0), no usado.
   - Fijado en `backend-node/Dockerfile`. ADR 0016 pendiente de actualizar (ver EVIDENCE).
2. Dockerfile multi-stage. CONSTRUIDO.
   - `docker build -t siu-demo-node:measure -f backend-node/Dockerfile backend-node` exit 0. Log: .artifacts/qa-node-2026-12-04/docker-build.log.
   - Tamano: 259498308 bytes (259.5 MB).
   - Usuario en runtime: uid=1000(node).
   - RSS en reposo: NO VERIFICADO. La medicion esta encolada en heavy.lock detras de otro agente (npx vitest run). Se cancelo la espera para no dejar procesos colgados.
   - docker-compose.node.yml revisado, sin cambios. No se levanto con compose.
3. backend-node/package-lock.json. Ya existia (lockfileVersion 3, 169 paquetes). `npm ci --ignore-scripts` en directorio temporal /run/media/linsaftw/SDD/work/clean-node-lock-check: exit 0. `npm install --package-lock-only` no fue necesario.
4. ADR 0021 escrito: docs/adr/0021-formato-de-error.md (decision vigente, sin cambio de codigo).
5. Docs de estado: NO ACTUALIZADO en esta pasada (cumplimiento parcial). Los numeros reportados (86 pass / 92 diff / 2 gap a 5a7de33, Vitest 553/553) no se re-medieron aqui.
6. Checkout limpio y demo: NO VERIFICADO. No se clono ni se corrio la demo; el heavy.lock estaba ocupado.

## Comandos y exits

- `npm ci --ignore-scripts` (clean dir): exit 0.
- `npx tsc --noEmit -p tsconfig.json` (backend-node): exit 0.
- `docker build`: exit 0.
- Vitest, Makefile verify-batch, demo: no ejecutados.

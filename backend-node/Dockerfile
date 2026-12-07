# syntax=docker/dockerfile:1
# Build multi-stage de backend-node. Contexto de build: raiz del repo.
# La raiz es necesaria para incluir scripts/db/migrar.mjs (B3-W02) y db/canonico:
# el mismo codigo migra en compose y en el host, sin duplicar SQL.
#
# Imagen fijada por digest (verificado 2026-12-04 con docker pull; node -v = v26.14.0).
ARG NODE_IMAGE=node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY backend-node/package.json backend-node/package-lock.json ./
RUN npm ci --ignore-scripts

FROM deps AS build
COPY backend-node/tsconfig.json backend-node/tsconfig.build.json ./
COPY backend-node/src ./src
RUN npm run build

FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY backend-node/package.json backend-node/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
# Arbol que espera scripts/db/migrar.mjs: <raiz>/backend-node/{node_modules,dist,db}.
COPY --from=prod-deps --chown=node:node /app/node_modules ./backend-node/node_modules
COPY --from=build --chown=node:node /app/dist ./backend-node/dist
COPY --chown=node:node backend-node/db ./backend-node/db
COPY --chown=node:node scripts/db/migrar.mjs ./scripts/db/migrar.mjs
# La app se ejecuta desde /app como antes; los enlaces apuntan al mismo arbol del migrador.
RUN ln -s backend-node/node_modules node_modules && ln -s backend-node/dist dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/demo/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# Absoluto y realpath: si se usa el symlink /app/dist, Node resuelve import.meta.url
# al realpath pero process.argv[1] conserva el symlink y esEntradaPrincipal() daria false.
CMD ["node", "/app/backend-node/dist/main.js"]

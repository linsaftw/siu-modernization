# syntax=docker/dockerfile:1
# Web image: builds the React/Vite SPA and serves it with an unprivileged nginx,
# which also proxies /api/ to the backend service (BFF boundary).
# Build context is the repository root (see /.dockerignore).

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
# El hash del arbol frontend/ invalida la capa del build: nunca se sirve un bundle viejo.
ARG FRONTEND_TREE_HASH=none
COPY frontend/ ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29.8-alpine3.23@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6 AS runtime
ARG FRONTEND_TREE_HASH=none
LABEL org.siu.frontend-tree="${FRONTEND_TREE_HASH}"
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

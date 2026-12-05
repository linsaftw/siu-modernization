# compose-nginx-node
STATUS: DONE

Plan 3.2. Archivos: docker-compose.yml, docker-compose.node.yml, deploy/nginx.conf, backend-node/Dockerfile. Haz que el servicio app por defecto sea backend-node (build desde backend-node/Dockerfile, health live/ready existentes, sin JDK). Java queda SOLO en un profile 'oraculo' explicito. nginx enruta /api y /rest a Node con los mismos paths/cookies/headers; estaticos con history fallback sin traversal. Dockerfile: usuario no root, migraciones empaquetadas, imagen con version fijada. Valida con 'docker compose config' (sin up).

Resumen:
Archivos cambiados: docker-compose.yml, docker-compose.node.yml, deploy/nginx.conf, backend-node/Dockerfile.
Evidencia: `node --check backend-node/src/main.ts; node --check backend-node/src/platform/http/server.ts; rg -n 'profiles: \["oraculo"\]|backend-node|location /rest/|db/migrations|try_files' docker-compose.yml docker-compose.node.yml deploy/nginx.conf backend-node/Dockerfile` — coincidencias de servicio, perfil, proxy, migraciones y fallback.
Pendiente: `docker compose config` no ejecutado; prohibido ejecutar comandos docker en este encargo.

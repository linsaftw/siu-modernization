export JAVA_HOME ?= $(HOME)/.sdkman/candidates/java/current
COMPOSE ?= docker compose
DEMO_COMPOSE_FILES ?=
export DEMO_COMPOSE_FILES

.DEFAULT_GOAL := help
.PHONY: help env verify demo benchmark reset-demo seed compose-config

help:
	@echo "make demo          start db + backend + web (prod-like), then seed (idempotent)"
	@echo "make verify        backend mvn verify (incl. Testcontainers), frontend build + tests, compose config check"
	@echo "make benchmark     k6 G03 last-seat benchmark against a running stack"
	@echo "make reset-demo CONFIRM=yes   delete the demo DB volume (fixture only) and rebuild"

# Creates .env with synthetic demo values if missing. Never overwrites an existing .env.
env:
	@test -f .env || (cp .env.example .env && echo "created .env from .env.example (synthetic demo values)")

compose-config: env
	@$(COMPOSE) -f docker-compose.yml config -q && echo "compose config: ok"

verify: env compose-config
	cd backend && ./mvnw -B verify
	cd frontend && npm ci && npm run build && npm test --if-present

demo: env
	$(COMPOSE) up -d --build --wait --wait-timeout 300
	$(MAKE) --no-print-directory seed
	@echo "demo: web http://127.0.0.1:$${DEMO_WEB_PORT:-8088} | api http://127.0.0.1:$${DEMO_APP_PORT:-8080}"

seed: env
	scripts/seed-demo.sh

benchmark:
	scripts/benchmark.sh

# Destructive: removes the project volume siu-demo-db. Requires an explicit CONFIRM=yes.
reset-demo: env
	@test "$(CONFIRM)" = "yes" || (echo "refusing: set CONFIRM=yes (deletes the synthetic demo DB volume only)"; exit 1)
	$(COMPOSE) down -v --remove-orphans
	$(MAKE) --no-print-directory demo

export JAVA_HOME ?= $(HOME)/.sdkman/candidates/java/25.0.5.1+2-tem
COMPOSE ?= docker compose
DEMO_COMPOSE_FILES ?=
export DEMO_COMPOSE_FILES

# Toda la logica vive en scripts/dev.sh; este Makefile solo nombra los comandos.
DEV := scripts/dev.sh
RUN ?=
ARGS ?=

.DEFAULT_GOAL := help
.PHONY: help doctor bootstrap env status status-json changed quick verify verify-backend verify-frontend verify-e2e \
        compat baseline benchmark checkpoint logs demo demo-urls demo-down seed compose-config reset-demo \
        verify-batch stop-demo restore-demo

help:
	@echo "make doctor            herramientas, JDK 25, disco, lock, estado del repo"
	@echo "make bootstrap         .env sintetico + npm ci del frontend (con lock)"
	@echo "make status            rama, SHA, dirty y gates por SHA (PASS/FAIL/STALE/DIRTY/NONE)"
	@echo "make status-json       lo mismo en JSON"
	@echo "make changed           archivos cambiados por area (ARGS='--base master')"
	@echo "make quick             tests DX en bash + estado (rapido, sin build)"
	@echo "make verify            backend + frontend + e2e, cada uno con reporte; falla si alguno no pasa"
	@echo "make verify-backend    mvnw verify (T=Clase para un test)"
	@echo "make verify-frontend   npm ci, tsc, vite build, vitest con reporte JSON"
	@echo "make verify-e2e        stack demo propio del run + Playwright con JUnit"
	@echo "make compat            pruebas de compatibilidad Toba (*Compat*, *Toba*); 0 tests = FAIL"
	@echo "make baseline          baseline Toba (V=3.5.2|3.4.3); sin JUnit = FAIL hasta cablear"
	@echo "make benchmark         k6 G03 contra un stack ya corriendo (solo exit code)"
	@echo "make checkpoint        guarda el estado en .artifacts/checkpoints/"
	@echo "make logs [RUN=<id>]   ultimas corridas con exit real, o detalle de una"
	@echo "make demo              stack demo (db + backend + web) y seed idempotente"
	@echo "make demo-urls         puertos y proyecto del stack demo leidos de .env (o del entorno)"
	@echo "make demo-down         baja el stack demo sin borrar volumenes"
	@echo "                       clon en paralelo: COMPOSE_PROJECT_NAME=<otro> DEMO_WEB_PORT=<p> DEMO_APP_PORT=<p> DEMO_DB_VOLUME=<otro>-db make demo"
	@echo "make reset-demo CONFIRM=yes   borra el volumen demo y reconstruye (destructivo)"
	@echo "make verify-batch [ARGS=--sha SHA]  un build por SHA para el lote"
	@echo "make stop-demo         alias explicito de demo-down (sin -v)"
	@echo "make restore-demo SNAPSHOT=<dir> CONFIRM=yes  verifica snapshot sintetico (carga pendiente)"

doctor:
	@$(DEV) doctor

bootstrap: env
	@$(DEV) bootstrap

# Creates .env with synthetic demo values if missing. Never overwrites an existing .env.
env:
	@test -f .env || (cp .env.example .env && echo "created .env from .env.example (synthetic demo values)")

status:
	@$(DEV) status

status-json:
	@$(DEV) status --json

changed:
	@$(DEV) changed $(ARGS)

quick:
	@$(DEV) quick

compose-config: env
	@$(COMPOSE) -f docker-compose.yml -f docker-compose.node.yml config -q && echo "compose config: ok"

# Un batch = un build por SHA; reusa PASS del SHA si existe (ver scripts/dev.sh verify-batch).
verify-batch: env compose-config
	@$(DEV) verify-batch $(ARGS)

# Baja el stack demo sin borrar volumenes (demo-down no usa -v).
stop-demo:
	@$(DEV) demo-down

# Verifica un snapshot sintetico (SNAPSHOT=<dir con sha256sums.txt>) antes de cualquier carga.
# La carga real a la BD todavia no esta implementada: el target falla despues de verificar.
restore-demo: env
	@test -n "$(SNAPSHOT)" || (echo "uso: make restore-demo SNAPSHOT=<run-dir-sintetico> CONFIRM=yes"; exit 2)
	@test "$(CONFIRM)" = "yes" || (echo "refusing: set CONFIRM=yes (la restauracion sera destructiva sobre la BD demo)"; exit 2)
	@scripts/evidence/run.sh verify "$(SNAPSHOT)" || exit 1
	@jq -e '.kind == "snapshot" and .synthetic == true' "$(SNAPSHOT)/manifest.json" >/dev/null || (echo "refusing: el snapshot no esta marcado sintetico"; exit 1)
	@echo "restore-demo: hashes OK; carga a la BD demo NO implementada aun (ver docs/swarm/infra-requests.md)"; exit 3

verify: env compose-config
	@$(DEV) verify || { echo "make verify: FALLO (ver resumen arriba)"; exit 1; }

verify-backend:
	@$(DEV) verify-backend

verify-frontend:
	@$(DEV) verify-frontend

verify-e2e: env
	@$(DEV) verify-e2e

compat:
	@$(DEV) compat

baseline:
	@$(DEV) toba

benchmark:
	@$(DEV) benchmark

checkpoint:
	@$(DEV) checkpoint

logs:
	@$(DEV) logs $(RUN)

demo: env
	@$(DEV) demo

demo-urls:
	@$(DEV) demo-urls

demo-down:
	@$(DEV) demo-down

seed: env
	scripts/seed-demo.sh

# Destructive: removes the project volume siu-demo-db. Requires an explicit CONFIRM=yes.
reset-demo: env
	@test "$(CONFIRM)" = "yes" || (echo "refusing: set CONFIRM=yes (deletes the synthetic demo DB volume only)"; exit 1)
	$(COMPOSE) down -v --remove-orphans
	$(MAKE) --no-print-directory demo

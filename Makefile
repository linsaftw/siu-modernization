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
        verify-batch verify-batch-sha _verify-batch-run stop-demo restore-demo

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
	@echo "make verify-batch      tsc + vitest backend-node/frontend + diferencial (E2E=1 suma e2e); un flock, .artifacts/<RUN_ID>/resumen.json"
	@echo "make verify-batch-sha [ARGS=--sha SHA]  un build por SHA para el lote (comportamiento anterior)"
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
# Lote de integracion: un flock, un RUN_ID, un resumen.json. Pasos finitos; el lock lo toma el propio make.
#   make verify-batch                       tsc + vitest backend-node + vitest frontend + diferencial (+ e2e con E2E=1)
#   make verify-batch RUN_ID=<id> E2E=1     run propio y e2e Playwright (requiere docker)
#   Diferencial: exporta SIU_QA_ORACLE, SIU_QA_NODE, SIU_QA_CREDENCIALES; sin ellas el paso queda FAIL (exit 2).
HEAVY_LOCK ?= /run/media/linsaftw/SDD/work/siu-heavy.lock
RUN_ID ?= batch-$(shell date -u +%Y%m%dT%H%M%SZ)
E2E ?= 0

verify-batch: env
	@mkdir -p .artifacts/$(RUN_ID)
	@flock "$(HEAVY_LOCK)" $(MAKE) --no-print-directory _verify-batch-run RUN_ID=$(RUN_ID) E2E=$(E2E); r=$$?; \
	 echo "verify-batch: resumen en .artifacts/$(RUN_ID)/resumen.json (exit $$r)"; exit $$r

_verify-batch-run:
	@set -u; R=.artifacts/$(RUN_ID); : > $$R/steps.txt; export DEV_HEAVY_HELD=1; \
	run() { n="$$1"; shift; "$$@" >"$$R/$$n.log" 2>&1; rc=$$?; echo "$$n $$rc" >>"$$R/steps.txt"; echo "[batch] $$n exit=$$rc"; }; \
	run tsc sh -c 'cd backend-node && npx tsc --noEmit -p tsconfig.json'; \
	run vitest-backend sh -c 'cd backend-node && SIU_TEST_DB_ADMIN_URL=$${SIU_TEST_DB_ADMIN_URL:-postgres://siu_test:siu_test_local@127.0.0.1:55432/postgres} npx vitest run --maxWorkers=4'; \
	run vitest-frontend sh -c 'cd frontend && npx vitest run'; \
	run diferencial sh -c 'if [ -n "$${SIU_QA_ORACLE:-}" ] && [ -n "$${SIU_QA_NODE:-}" ] && [ -n "$${SIU_QA_CREDENCIALES:-}" ]; then scripts/diff/diff-routes.sh $(RUN_ID); else echo "faltan SIU_QA_ORACLE/SIU_QA_NODE/SIU_QA_CREDENCIALES"; exit 2; fi'; \
	if [ "$(E2E)" = 1 ]; then run e2e make --no-print-directory verify-e2e; fi; \
	sha=$$(git rev-parse HEAD 2>/dev/null || echo unknown); \
	jq -Rn --arg run "$(RUN_ID)" --arg sha "$$sha" '[inputs | select(length>0) | split(" ") | {name: .[0], exit: (.[1] | tonumber)}] as $$s | {run: $$run, sha: $$sha, steps: $$s, veredicto: (if ($$s | length) > 0 and all($$s[]; .exit == 0) then "PASS" else "FAIL" end)}' <"$$R/steps.txt" >"$$R/resumen.json"; \
	test "$$(jq -r .veredicto "$$R/resumen.json")" = PASS

# Antiguo comportamiento (un build por SHA, reuso de PASS) conservado con su nombre.
verify-batch-sha: env compose-config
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

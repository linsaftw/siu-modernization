COMPOSE ?= docker compose
DEMO_COMPOSE_FILES ?=
export DEMO_COMPOSE_FILES

# Toda la logica vive en scripts/dev.sh; este Makefile solo nombra los comandos.
DEV := scripts/dev.sh
RUN ?=
ARGS ?=

.DEFAULT_GOAL := help
.PHONY: help doctor bootstrap env setup status status-json changed quick verify verify-backend verify-frontend verify-e2e \
        compat baseline benchmark checkpoint logs demo demo-urls demo-down seed compose-config reset-demo \
        verify-batch verify-batch-sha _verify-batch-run stop-demo restore-demo stop

help:
	@echo "make doctor            herramientas Node, disco, Docker opcional, lock y estado"
	@echo "make bootstrap         .env sintetico + npm ci del frontend (con lock)"
	@echo "make setup             configura .env (secretos ocultos, 0600) y prueba DB con timeout"
	@echo "                       exit setup: 0 ok, 2 dato/cancelado, 3 timeout, 4 DNS, 5 TLS, 6 auth, 7 version, 8 permisos, 9 otro"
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
	@echo "make prod              perfil productivo: valida y despliega, o falla con exit 2 sin prometer inicio"
	@echo "                       requiere SIU_PROD_CONFIRM=yes, SIU_PROD_PROFILE=production, SIU_PROD_TLS=terminated,"
	@echo "                       SIU_PROD_PUBLIC_URL=https://..., secretos por entorno o SIU_PROD_ENV_FILE 0600,"
	@echo "                       COMPOSE_PROJECT_NAME no demo y backup con .sha256 verificado; sin seeds demo"
	@echo "                       detener: bash scripts/prod.sh stop (down sin -v); pruebas: bash scripts/prod.sh --self-test"

doctor:
	@$(DEV) doctor

install-demo: env
	@$(DEV) install-demo

start:
	@$(DEV) demo

# B3-W06: perfil productivo controlado. scripts/prod.sh falla con exit 2 y nombra lo que falta;
# nunca imprime exito falso. No depende de `env` (evita crear un .env demo).
prod:
	@bash scripts/prod.sh

test:
	@$(DEV) test

bench:
	@$(DEV) benchmark

backup-demo:
	@scripts/db/backup.sh

upgrade-preflight:
	@node scripts/db/upgrade-qa-v601.mjs --preflight

clean:
	@$(DEV) clean

clean-temp:
	@$(DEV) clean-temp

evidence:
	@scripts/evidence.sh

restore-demo:
	@scripts/db/restore.sh $(ARGS)

bootstrap: env
	@$(DEV) bootstrap

# Creates .env with synthetic demo values if missing. Never overwrites an existing .env.
env:
	@test -f .env || (cp .env.example .env && echo "created .env from .env.example (synthetic demo values)")

# B3-W05: configuracion interactiva + prueba de conexion timeboxed (sin Docker, sin leer datos).
# Codigos de salida compartidos con scripts/db/probar-conexion.mjs; ver help.
setup:
	@bash scripts/setup.sh || { rc=$$?; echo "make setup: configuracion NO lista (exit $$rc)"; exit $$rc; }
	@node scripts/db/probar-conexion.mjs || { rc=$$?; echo "make setup: .env listo, pero conexion FALLO (exit $$rc); revise el mensaje y, si aplica, levante DB con make demo."; exit $$rc; }
	@echo "make setup: configuracion lista y conexion verificada (exit 0)"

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
# Lote de integracion: UN solo owner pesado en SIU_HEAVY_LOCK (default <git-common-dir>/siu-heavy.lock),
# la misma ruta que dev.sh, test-db.sh y upgrade-historico-test.sh. Sin espera infinita: falla cerrado con exit 76.
# Nota: GNU make devuelve 2 cuando una recipe falla; el mensaje del lock senala el exit 76 de la causa.
#   make verify-batch                       tsc + vitest backend-node + vitest frontend + diferencial (+ e2e con E2E=1)
#   make verify-batch RUN_ID=<id> E2E=1     run propio y e2e Playwright (requiere docker)
#   Diferencial: exporta SIU_QA_ORACLE, SIU_QA_NODE, SIU_QA_CREDENCIALES; sin ellas el paso queda FAIL (exit 2).
SIU_HEAVY_LOCK ?= $(shell c=$$(git rev-parse --git-common-dir 2>/dev/null || true); if [ -z "$$c" ]; then printf '%s\n' '.artifacts/heavy.lock'; elif [ "$${c#/}" != "$$c" ]; then printf '%s\n' "$$c/siu-heavy.lock"; else printf '%s\n' "$(CURDIR)/$$c/siu-heavy.lock"; fi)
export SIU_HEAVY_LOCK
SIU_HEAVY_LOCK_TIMEOUT ?= 5
export SIU_HEAVY_LOCK_TIMEOUT
RUN_ID ?= batch-$(shell date -u +%Y%m%dT%H%M%SZ)
E2E ?= 0

verify-batch: env
	@mkdir -p .artifacts/$(RUN_ID)
	@set -u; lock="$(SIU_HEAVY_LOCK)"; timeout="$(SIU_HEAVY_LOCK_TIMEOUT)"; \
	if [ "$${DEV_HEAVY_HELD:-0}" = 1 ]; then \
	  echo "verify-batch: lock reentrante (owner pesado ya activo: $$lock)"; \
	  $(MAKE) --no-print-directory _verify-batch-run RUN_ID=$(RUN_ID) E2E=$(E2E); r=$$?; \
	else \
	  command -v flock >/dev/null 2>&1 || { echo "verify-batch: falta flock (exit 76)" >&2; exit 76; }; \
	  case "$$timeout" in ''|*[!0-9]*) echo "verify-batch: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76;; esac; \
	  [ "$$timeout" -gt 0 ] || { echo "verify-batch: SIU_HEAVY_LOCK_TIMEOUT debe ser positivo (exit 76)" >&2; exit 76; }; \
	  mkdir -p "$$(dirname "$$lock")" 2>/dev/null || { echo "verify-batch: no se pudo crear el directorio del lock (exit 76)" >&2; exit 76; }; \
	  : >>"$$lock" 2>/dev/null || { echo "verify-batch: lock no escribible: $$lock (exit 76)" >&2; exit 76; }; \
	  ( exec 9>>"$$lock"; \
	    flock -w "$$timeout" 9 || { echo "verify-batch: no se pudo tomar $$lock en $$timeout s; otro owner pesado activo; no se espera ni se borra (exit 76)" >&2; exit 76; }; \
	    export DEV_HEAVY_HELD=1; \
	    $(MAKE) --no-print-directory _verify-batch-run RUN_ID=$(RUN_ID) E2E=$(E2E); \
	  ); r=$$?; \
	fi; \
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

stop: stop-demo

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

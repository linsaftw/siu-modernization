export JAVA_HOME ?= $(HOME)/.sdkman/candidates/java/current
.PHONY: verify demo benchmark reset-demo
verify:
	cd backend && ./mvnw -B verify
	@if [ -d frontend ]; then cd frontend && npm ci && npm run build && npm test --if-present; fi
demo:
	docker compose up -d --build
benchmark:
	@echo "see docs/BENCHMARKS.md (k6 pending)"
reset-demo:
	@test "$(CONFIRM)" = "yes" || (echo "set CONFIRM=yes (fixture DB only)"; exit 1)
	docker compose down -v && docker compose up -d --build

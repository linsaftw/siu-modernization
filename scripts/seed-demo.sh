#!/usr/bin/env bash
# Idempotent seed for the demo database.
#
# - Applies deploy/seed/*.sql in lexical order, each file in its own transaction.
# - Records every applied file (name + sha256) in public.demo_seed_history.
# - Re-running is a no-op for files already applied with the same checksum.
# - A file whose content changed after being applied is a hard error (no silent re-apply).
# - Runs psql inside the db container, so no PostgreSQL client is needed on the host.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

SEED_DIR="${SEED_DIR:-deploy/seed}"
COMPOSE=(docker compose)
if [[ -n "${DEMO_COMPOSE_FILES:-}" ]]; then
  read -r -a files <<<"$DEMO_COMPOSE_FILES"
  COMPOSE=(docker compose $(printf -- '-f %s ' "${files[@]}"))
fi

psql_db() {
  # $1: name of the file to read SQL from on stdin; extra psql args follow.
  "${COMPOSE[@]}" exec -T db sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' _ "$@"
}

if ! "${COMPOSE[@]}" ps --status running --services 2>/dev/null | grep -qx db; then
  echo "seed-demo: db service is not running. Start it with: make demo" >&2
  exit 1
fi

# B3-W01C: nunca sembrar sobre un esquema incompleto. Reutiliza evaluarMigraciones()
# del servidor (mismo manifiesto y conjunto de versiones); el history lo escribe
# scripts/db/migrar.mjs bajo lock, un seed aislado no cuenta.
versiones=$(psql_db -At 2>/dev/null <<'SQL' || printf 'ERROR'
SELECT version::text FROM flyway_schema_history
 WHERE success = true AND version ~ '^[0-9]+$' ORDER BY version::int;
SQL
)
if [ "$versiones" = "ERROR" ]; then
  echo "seed-demo: no se pudo leer el historial de migraciones. No se siembra." >&2
  echo "seed-demo: ejecuta 'make demo' o 'docker compose run --rm migracion' (scripts/db/migrar.mjs)." >&2
  exit 1
fi
if ! printf '%s\n' "$versiones" | "${COMPOSE[@]}" exec -T app node -e '
const fs = require("node:fs");
import("/app/backend-node/dist/platform/http/server.js")
  .then(({ evaluarMigraciones }) => {
    const aplicadas = fs.readFileSync(0, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
    const decision = evaluarMigraciones(aplicadas);
    if (!decision.listo) {
      console.error(`${decision.id ?? "ERR_MIGRACIONES"}: ${decision.motivo ?? "esquema incompleto"}`);
      process.exit(1);
    }
  })
  .catch(() => process.exit(1));
' 2>/dev/null; then
  echo "seed-demo: validacion de esquema fallida. No se siembra." >&2
  echo "seed-demo: ejecuta 'make demo' o 'docker compose run --rm migracion' (scripts/db/migrar.mjs); diagnostico: docker compose logs --no-color migracion app" >&2
  exit 1
fi

psql_db <<'SQL'
CREATE TABLE IF NOT EXISTS public.demo_seed_history (
    file       text PRIMARY KEY,
    sha256     text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

shopt -s nullglob
applied=0
skipped=0
for seed in "$SEED_DIR"/*.sql; do
  name="$(basename "$seed")"
  sum="$(sha256sum "$seed" | cut -d' ' -f1)"

  recorded="$(printf "SELECT sha256 FROM public.demo_seed_history WHERE file = :'f';\n" \
    | psql_db -At -v "f=$name")"

  if [[ -n "$recorded" ]]; then
    if [[ "$recorded" != "$sum" ]]; then
      echo "seed-demo: $name changed after it was applied (recorded ${recorded:0:12}, now ${sum:0:12}). Refusing to re-apply; add a new numbered file instead." >&2
      exit 1
    fi
    skipped=$((skipped + 1))
    continue
  fi

  {
    echo "BEGIN;"
    cat "$seed"
    echo ";"
    printf "INSERT INTO public.demo_seed_history (file, sha256) VALUES (:'f', :'s');\n"
    echo "COMMIT;"
  } | psql_db -q -v "f=$name" -v "s=$sum" >/dev/null
  echo "seed-demo: applied $name"
  applied=$((applied + 1))
done

echo "seed-demo: done (applied=$applied, already_present=$skipped)"

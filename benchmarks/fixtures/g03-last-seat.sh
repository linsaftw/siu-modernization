#!/usr/bin/env bash
# Creates a fresh G03 offering with exactly SEATS free seats in the demo DB (synthetic data only).
# Usage: g03-last-seat.sh <offering_id> <seats>. Uses the demo db container through docker compose (proyecto BENCH_PROJECT, default siu-bench).
# Idempotent per offering id: refuses to run if the id already exists (a new id per benchmark run).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
OFFERING="${1:?offering id}"
SEATS="${2:-1}"
[[ "$OFFERING" =~ ^[A-Za-z0-9._:-]{1,64}$ ]] || { echo "invalid offering id" >&2; exit 2; }
[[ "$SEATS" =~ ^[0-9]+$ ]] || { echo "invalid seats" >&2; exit 2; }
# institucion_id de inscripcion_oferta es el codigo de tenant (acc_institucion.codigo = INST-SINT-A), no el id numerico.
docker compose -p "${BENCH_PROJECT:-siu-bench}" -f docker-compose.yml -f benchmarks/compose.bench.yml exec -T db sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v oid="$1" -v seats="$2"' _ "$OFFERING" "$SEATS" <<'SQL'
INSERT INTO inscripcion_oferta (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta)
SELECT 'INST-SINT-A', :'oid', 'BENCH-G03', 'Oferta sintetica benchmark G03', :seats, 0, true
WHERE NOT EXISTS (SELECT 1 FROM inscripcion_oferta WHERE institucion_id = 'INST-SINT-A' AND oferta_id = :'oid');
SQL
echo "fixture: offering=$OFFERING seats=$SEATS"

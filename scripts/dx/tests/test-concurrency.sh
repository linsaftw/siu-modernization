#!/usr/bin/env bash
# Dos runs concurrentes: run-ids distintos, dirs propios y serializados por el flock unico.
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
fx=$(make_fixture concurrency) || exit 1
cd "$fx" || exit 1

# dev.sh nombra cada run-dir <RUN_ID>-<gate>: cc-a-fake, cc-b-fake
DEV_SH_FAKE=1 FAKE_SLEEP=2 FAKE_TESTS=3 RUN_ID=cc-a scripts/dev.sh fake >"$DX_ART/cc-a.out" 2>&1 &
pa=$!
DEV_SH_FAKE=1 FAKE_SLEEP=2 FAKE_TESTS=3 RUN_ID=cc-b scripts/dev.sh fake >"$DX_ART/cc-b.out" 2>&1 &
pb=$!
wait "$pa"; ra=$?
wait "$pb"; rb=$?

eq "0" "$ra" "run A termina en 0"
eq "0" "$rb" "run B termina en 0"
eq "2" "$(ls -1d .artifacts/runs/cc-* | wc -l | tr -d ' ')" "dos run-dirs distintos, uno por RUN_ID"
eq "PASS PASS" "$(jq -r .verdict .artifacts/runs/cc-a-fake/fake.json) $(jq -r .verdict .artifacts/runs/cc-b-fake/fake.json)" "ambos runs quedan con veredicto propio"

# serializacion: el que arranca segundo no empieza su gate hasta que el primero libera el lock
a_start=$(jq -r .started .artifacts/runs/cc-a-fake/fake.json); a_end=$(jq -r .ended .artifacts/runs/cc-a-fake/fake.json)
b_start=$(jq -r .started .artifacts/runs/cc-b-fake/fake.json); b_end=$(jq -r .ended .artifacts/runs/cc-b-fake/fake.json)
if [ "$a_start" -le "$b_start" ]; then first_end=$a_end; second_start=$b_start; else first_end=$b_end; second_start=$a_start; fi
if [ "$second_start" -ge "$first_end" ]; then ok "gates serializados: el segundo arranca tras liberar el lock"
else ko "gates solapados: segundo arranca en $second_start antes de fin del primero en $first_end"; fi

finish

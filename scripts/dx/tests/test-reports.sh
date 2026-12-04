#!/usr/bin/env bash
# Veredicto de gates: exit real, reporte ausente o corrupto, cero tests y fallos => FAIL.
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
fx=$(make_fixture reports) || exit 1
cd "$fx" || exit 1

# run <rid> <env...>: corre el gate fake y deja el veredicto en VERDICT/REASON/RC
run() {
  local rid="$1"; shift
  env DEV_SH_FAKE=1 RUN_ID="$rid" "$@" scripts/dev.sh fake >"$DX_ART/$rid.out" 2>&1
  RC=$?
  local j=".artifacts/runs/$rid-fake/fake.json"  # dev.sh nombra el run-dir <RUN_ID>-<gate>
  VERDICT=$(jq -r '.verdict' "$j" 2>/dev/null || echo MISSING)
  REASON=$(jq -r '.reason' "$j" 2>/dev/null || echo MISSING)
  EXIT=$(jq -r '.exit' "$j" 2>/dev/null || echo MISSING)
}

run r-pass FAKE_TESTS=3
eq "0" "$RC" "3 tests sin fallos: dev.sh termina en 0"
eq "PASS" "$VERDICT" "3 tests sin fallos: veredicto PASS"

run r-zero FAKE_TESTS=0
eq "1" "$RC" "cero tests: dev.sh termina distinto de 0"
eq "FAIL" "$VERDICT" "cero tests nunca es PASS"
eq "cero tests" "$REASON" "cero tests: motivo explicito"

run r-missing FAKE_REPORT=missing
eq "1" "$RC" "reporte ausente: termina en 1"
eq "sin reporte" "$REASON" "reporte ausente: motivo explicito"

run r-corrupt FAKE_REPORT=corrupt
eq "cero tests" "$REASON" "reporte corrupto cuenta como cero tests"
eq "FAIL" "$VERDICT" "reporte corrupto: FAIL"

run r-exit FAKE_TESTS=3 FAKE_RC=3
eq "3" "$EXIT" "exit real del comando queda en el run json"
eq "exit=3" "$REASON" "exit distinto de 0 gana sobre los tests"
eq "1" "$RC" "exit 3 del comando: dev.sh termina en 1"

run r-fail FAKE_TESTS=5 FAKE_FAIL=2
eq "fallos=2 errores=0" "$REASON" "fallos en el reporte: FAIL con cuenta de fallos"
eq "1" "$RC" "fallos en el reporte: termina en 1"

logs=$(scripts/dev.sh logs r-exit-fake 2>&1)
case "$logs" in *'"exit":3'*) ok "dev.sh logs muestra el exit real del run" ;; *) ko "dev.sh logs no muestra exit=3" ;; esac

# run-id unico: reusar un id se rechaza sin tocar el run anterior
env DEV_SH_FAKE=1 RUN_ID=r-pass scripts/dev.sh fake >/dev/null 2>&1; rc=$?
eq "2" "$rc" "reusar un RUN_ID existente se rechaza (exit 2)"

# el gate fake exige su variable: no puede correr por accidente
env -u DEV_SH_FAKE scripts/dev.sh fake >/dev/null 2>&1; rc=$?
eq "2" "$rc" "gate fake sin DEV_SH_FAKE=1 se niega"
env -u DEV_SH_FAKE scripts/dev.sh _fake "$fx" >/dev/null 2>&1; rc=$?
eq "2" "$rc" "_fake sin DEV_SH_FAKE=1 se niega"

finish

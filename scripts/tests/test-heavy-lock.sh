#!/usr/bin/env bash
# B3-LOCK: tests focales de lock unico, reentrancia y fail-closed (flock simulado; sin gates, DB ni Docker).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp="$(mktemp -d /tmp/opencode/siu-lock-test.XXXXXX)" || { echo "no se pudo crear temporal"; exit 1; }
trap 'rm -rf "$tmp"; rmdir "$ROOT/.artifacts/locktest-fail" "$ROOT/.artifacts/locktest-re" "$ROOT/.artifacts/locktest-default" 2>/dev/null || true' EXIT

mkdir -p "$tmp/bin"
cat >"$tmp/bin/flock" <<'STUB'
#!/usr/bin/env bash
ruta="$(readlink -f "/proc/$$/fd/9" 2>/dev/null || printf '-')"
printf '%s | %s\n' "$*" "$ruta" >>"${FLOCK_LOG:-/dev/null}"
exit "${FLOCK_RC:-0}"
STUB
printf '#!/usr/bin/env bash\nexit 0\n' >"$tmp/bin/fake-make"
chmod +x "$tmp/bin/flock" "$tmp/bin/fake-make"
export PATH="$tmp/bin:$PATH"
export FLOCK_LOG="$tmp/flock.log"
export SIU_HEAVY_LOCK="$tmp/lock/siu-heavy.lock"
export SIU_HEAVY_LOCK_TIMEOUT=1
export FLOCK_RC=0

fallos=0
chk() {
  local esperado="$1" nombre="$2" rc
  shift 2
  "$@" >/dev/null 2>&1
  rc=$?
  if [[ "$rc" -eq "$esperado" ]]; then echo "ok   $nombre (rc=$rc)"; else echo "FAIL $nombre: rc=$rc esperado=$esperado"; fallos=$((fallos+1)); fi
}
chk_rc() {  # compara un exit ya capturado sin reejecutar el comando
  local esperado="$1" nombre="$2" actual="$3"
  if [[ "$actual" -eq "$esperado" ]]; then echo "ok   $nombre (rc=$actual)"; else echo "FAIL $nombre: rc=$actual esperado=$esperado"; fallos=$((fallos+1)); fi
}
utf() {
  local nombre="$1" ruta="$2"
  if grep -Fq -- "| $ruta" "$FLOCK_LOG"; then echo "ok   $nombre"; else echo "FAIL $nombre: no aparece $ruta"; fallos=$((fallos+1)); fi
}

common="$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null || true)"
case "$common" in
  "") DEFAULT="$ROOT/.artifacts/heavy.lock" ;;
  /*) DEFAULT="$common/siu-heavy.lock" ;;
  *)  DEFAULT="$ROOT/$common/siu-heavy.lock" ;;
esac

echo '=== una sola variable y una sola ruta ==='
for f in scripts/dev.sh Makefile scripts/db/test-db.sh scripts/db/upgrade-historico-test.sh; do
  chk 0 "$f usa SIU_HEAVY_LOCK" grep -Fq SIU_HEAVY_LOCK "$ROOT/$f"
done
if grep -nE '/run/media/linsaftw/SDD/work/(siu-)?heavy\.lock' \
    "$ROOT/scripts/dev.sh" "$ROOT/Makefile" "$ROOT/scripts/db/test-db.sh" "$ROOT/scripts/db/upgrade-historico-test.sh" >/dev/null; then
  echo 'FAIL: queda una ruta de lock antigua en los cuatro archivos'
  fallos=$((fallos+1))
else
  echo 'ok   sin rutas de lock antiguas en los cuatro archivos'
fi

echo '=== dev.sh: ruta inyectada, default, reentrancia y fail-closed ==='
source "$ROOT/scripts/dev.sh"
chk 0 "dev.sh heavy_lock_path inyectado" test "$(heavy_lock_path)" = "$SIU_HEAVY_LOCK"
default_path="$(env -u SIU_HEAVY_LOCK bash -c 'source "$1" >/dev/null; heavy_lock_path' _ "$ROOT/scripts/dev.sh")"
chk 0 "dev.sh heavy_lock_path default" test "$default_path" = "$DEFAULT"

: >"$FLOCK_LOG"
( unset DEV_HEAVY_HELD; heavy_lock ) >/dev/null 2>&1
chk 0 "dev.sh toma lock con stub" test $? -eq 0
utf "dev.sh flock usa ruta inyectada" "$SIU_HEAVY_LOCK"

: >"$FLOCK_LOG"
( export DEV_HEAVY_HELD=1; FLOCK_RC=1; heavy_lock ) >/dev/null 2>&1
rc=$?
chk 0 "dev.sh reentrante no llama a flock" test "$rc" -eq 0
if [[ -s "$FLOCK_LOG" ]]; then echo 'FAIL dev.sh reentrancia llamo a flock'; fallos=$((fallos+1)); else echo 'ok   dev.sh reentrancia sin flock'; fi

: >"$FLOCK_LOG"
( unset DEV_HEAVY_HELD; export FLOCK_RC=1; heavy_lock ) >"$tmp/dev-fail.txt" 2>&1
rc=$?
chk_rc 76 "dev.sh fail-closed" "$rc"
chk 0 "dev.sh mensaje exit 76" grep -Fq 'exit 76' "$tmp/dev-fail.txt"

: >"$FLOCK_LOG"
env -u SIU_HEAVY_LOCK -u DEV_HEAVY_HELD FLOCK_RC=0 SIU_HEAVY_LOCK_TIMEOUT=1 \
  bash -c 'source "$1" >/dev/null; unset DEV_HEAVY_HELD; heavy_lock' _ "$ROOT/scripts/dev.sh" >/dev/null 2>&1
chk 0 "dev.sh toma lock con ruta default" test $? -eq 0
utf "dev.sh default coincide con git-common-dir" "$DEFAULT"

echo '=== Makefile: ruta, reentrancia y fail-closed (MAKE falso) ==='
: >"$FLOCK_LOG"
env -u DEV_HEAVY_HELD FLOCK_RC=1 make --no-print-directory -o env verify-batch \
  SIU_HEAVY_LOCK="$SIU_HEAVY_LOCK" SIU_HEAVY_LOCK_TIMEOUT=1 RUN_ID=locktest-fail MAKE="$tmp/bin/fake-make" \
  >"$tmp/make-fail.txt" 2>&1
rc=$?
chk_rc 2 "verify-batch fail-closed (make devuelve 2; mensaje 76)" "$rc"
chk 0 "verify-batch mensaje exit 76" grep -Fq 'exit 76' "$tmp/make-fail.txt"
utf "verify-batch usa ruta inyectada" "$SIU_HEAVY_LOCK"

: >"$FLOCK_LOG"
env DEV_HEAVY_HELD=1 FLOCK_RC=1 make --no-print-directory -o env verify-batch \
  SIU_HEAVY_LOCK="$SIU_HEAVY_LOCK" SIU_HEAVY_LOCK_TIMEOUT=1 RUN_ID=locktest-re MAKE="$tmp/bin/fake-make" \
  >"$tmp/make-re.txt" 2>&1
rc=$?
chk 0 "verify-batch reentrante" test "$rc" -eq 0
if [[ -s "$FLOCK_LOG" ]]; then echo 'FAIL verify-batch reentrancia llamo a flock'; fallos=$((fallos+1)); else echo 'ok   verify-batch reentrancia sin flock'; fi

: >"$FLOCK_LOG"
env -u SIU_HEAVY_LOCK -u DEV_HEAVY_HELD FLOCK_RC=0 SIU_HEAVY_LOCK_TIMEOUT=1 \
  make --no-print-directory -o env verify-batch RUN_ID=locktest-default MAKE="$tmp/bin/fake-make" \
  >"$tmp/make-default.txt" 2>&1
chk 0 "verify-batch ruta default" test $? -eq 0
utf "verify-batch default coincide con git-common-dir" "$DEFAULT"

echo '=== test-db.sh: ruta, reentrancia y fail-closed (sin Docker) ==='
DBURL='postgres://siu_test:siu_test_local@127.0.0.1:55432/postgres'
: >"$FLOCK_LOG"
env -u DEV_HEAVY_HELD FLOCK_RC=0 SIU_TEST_DB_ADMIN_URL="$DBURL" \
  bash "$ROOT/scripts/db/test-db.sh" run true >/dev/null 2>&1
chk 0 "test-db run con lock" test $? -eq 0
utf "test-db usa ruta inyectada" "$SIU_HEAVY_LOCK"

: >"$FLOCK_LOG"
env DEV_HEAVY_HELD=1 FLOCK_RC=1 SIU_TEST_DB_ADMIN_URL="$DBURL" \
  bash "$ROOT/scripts/db/test-db.sh" run true >/dev/null 2>&1
rc=$?
chk 0 "test-db reentrante" test "$rc" -eq 0
if [[ -s "$FLOCK_LOG" ]]; then echo 'FAIL test-db reentrancia llamo a flock'; fallos=$((fallos+1)); else echo 'ok   test-db reentrancia sin flock'; fi

: >"$FLOCK_LOG"
env -u DEV_HEAVY_HELD FLOCK_RC=1 SIU_TEST_DB_ADMIN_URL="$DBURL" \
  bash "$ROOT/scripts/db/test-db.sh" run true >"$tmp/db-fail.txt" 2>&1
rc=$?
chk_rc 76 "test-db fail-closed" "$rc"
chk 0 "test-db mensaje exit 76" grep -Fq 'exit 76' "$tmp/db-fail.txt"

: >"$FLOCK_LOG"
env -u SIU_HEAVY_LOCK -u DEV_HEAVY_HELD FLOCK_RC=0 SIU_HEAVY_LOCK_TIMEOUT=1 SIU_TEST_DB_ADMIN_URL="$DBURL" \
  bash "$ROOT/scripts/db/test-db.sh" run true >/dev/null 2>&1
chk 0 "test-db ruta default" test $? -eq 0
utf "test-db default coincide con git-common-dir" "$DEFAULT"

echo '=== upgrade-historico-test.sh: fail-closed antes de DB/build ==='
: >"$FLOCK_LOG"
env -u DEV_HEAVY_HELD FLOCK_RC=1 \
  bash "$ROOT/scripts/db/upgrade-historico-test.sh" >"$tmp/upg-fail.txt" 2>&1
rc=$?
chk_rc 76 "upgrade historico fail-closed" "$rc"
chk 0 "upgrade historico mensaje exit 76" grep -Fq 'exit 76' "$tmp/upg-fail.txt"
utf "upgrade historico usa ruta inyectada" "$SIU_HEAVY_LOCK"
chk 0 "upgrade historico reentrancia declarada" grep -Fq 'DEV_HEAVY_HELD' "$ROOT/scripts/db/upgrade-historico-test.sh"

if [[ "$fallos" -eq 0 ]]; then
  echo 'VEREDICTO=PASS'
  exit 0
fi
echo "VEREDICTO=FAIL ($fallos)"
exit 1

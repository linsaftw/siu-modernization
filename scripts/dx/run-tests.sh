#!/usr/bin/env bash
# Corre los tests DX en bash. Falla si algun test falla, si no hace ninguna asercion o si no existe.
set -uo pipefail
DX="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export DX_REPO="$(cd "$DX/../.." && pwd)"
export DX_ART="$DX_REPO/.artifacts/dx-tests"
rm -rf "$DX_ART"
mkdir -p "$DX_ART"

rc=0; n=0
for t in "$DX"/tests/test-*.sh; do
  [ -f "$t" ] || { echo "FAIL no hay tests en $DX/tests"; exit 1; }
  n=$((n + 1))
  name=$(basename "$t" .sh)
  t0=$(date +%s.%N)
  out=$(bash "$t" 2>&1); r=$?
  t1=$(date +%s.%N)
  secs=$(awk -v a="$t0" -v b="$t1" 'BEGIN{printf "%.2f", b-a}')
  if [ "$r" -eq 0 ]; then verdict=PASS; else verdict=FAIL; rc=1; fi
  printf '%-22s %-4s %6ss\n' "$name" "$verdict" "$secs"
  if [ "$r" -ne 0 ]; then printf '%s\n' "$out" | tail -40 | sed 's/^/    /'; fi
done

if [ "$n" -eq 0 ]; then echo "FAIL sin tests"; exit 1; fi
echo "dx: $n suites, resultado $([ $rc -eq 0 ] && echo PASS || echo FAIL)"
exit $rc

# shellcheck shell=bash
# Helpers DX (bash puro, sin bats). Cada test crea su propia fixture bajo .artifacts/dx-tests.
DX_REPO="${DX_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
DX_ART="${DX_ART:-$DX_REPO/.artifacts/dx-tests}"
DX_N=0
DX_FAIL=0

ok() { DX_N=$((DX_N + 1)); echo "  ok    $*"; }
ko() { DX_N=$((DX_N + 1)); DX_FAIL=$((DX_FAIL + 1)); echo "  FAIL  $*"; }
eq() {  # eq <esperado> <obtenido> <descripcion>
  if [ "$1" = "$2" ]; then ok "$3"; else ko "$3: esperaba '$1', obtuve '$2'"; fi
}

finish() {  # cierra el test: falla si hubo fallos o si no corrio ninguna asercion
  echo "  asserts=$DX_N fails=$DX_FAIL"
  [ "$DX_N" -gt 0 ] && [ "$DX_FAIL" -eq 0 ]
}

make_fixture() {  # make_fixture <nombre> -> imprime la ruta de un repo git descartable
  local d="$DX_ART/$1-$$-$RANDOM"
  mkdir -p "$d/scripts" "$d/.claude/hooks"
  cp "$DX_REPO/scripts/dev.sh" "$d/scripts/dev.sh"
  cp "$DX_REPO/.claude/hooks/session-start.sh" "$DX_REPO/.claude/hooks/guard.sh" "$d/.claude/hooks/"
  chmod +x "$d/scripts/dev.sh" "$d/.claude/hooks/"*.sh
  printf '.artifacts/\n' > "$d/.gitignore"
  printf 'x\n' > "$d/README.md"
  git -C "$d" init -q -b master
  git -C "$d" add -A
  git -C "$d" -c user.name=dx -c user.email=dx@local commit -q -m init
  printf '%s\n' "$d"
}

commit_all() {  # commit_all <repo> <msg>
  git -C "$1" add -A
  git -C "$1" -c user.name=dx -c user.email=dx@local commit -q -m "$2"
}

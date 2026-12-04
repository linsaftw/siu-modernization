#!/usr/bin/env bash
# status --json: parseo de SHA, dirty, estados por SHA (PASS/STALE/DIRTY/NONE/CORRUPT).
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
fx=$(make_fixture status) || exit 1
cd "$fx" || exit 1
ID="-c user.name=dx -c user.email=dx@local"

state_of() { scripts/dev.sh status --json | jq -r --arg g "$1" '.gates[] | select(.gate == $g) | .state'; }

j=$(scripts/dev.sh status --json)
eq "$(git rev-parse HEAD)" "$(jq -r .sha <<<"$j")" "status expone el SHA de HEAD"
eq "0" "$(jq -r .dirty <<<"$j")" "arbol limpio: dirty 0"
eq "3" "$(jq '.gates | length' <<<"$j")" "status lista los gates de la politica (backend, e2e, frontend)"
eq "NONE" "$(jq -r '[.gates[].state] | unique | join(",")' <<<"$j")" "sin corridas todos los gates son NONE"

DEV_SH_FAKE=1 FAKE_TESTS=3 RUN_ID=st-pass scripts/dev.sh fake >/dev/null 2>&1
eq "0" "$?" "gate fake con 3 tests termina en 0"
eq "PASS" "$(state_of fake)" "gate fresco en el SHA actual: PASS"

echo "x" >> README.md
eq "1" "$(scripts/dev.sh status --json | jq -r .dirty)" "cambio sin commitear: dirty 1"

git $ID add -A && git $ID commit -q -m second
eq "STALE" "$(state_of fake)" "tras un commit nuevo el gate queda STALE"

echo "y" >> README.md
DEV_SH_FAKE=1 FAKE_TESTS=2 RUN_ID=st-dirty scripts/dev.sh fake >/dev/null 2>&1
eq "DIRTY" "$(state_of fake)" "gate corrido con arbol sucio queda DIRTY en su SHA"
git $ID add -A && git $ID commit -q -m third

printf '{oops' > .artifacts/gates/fake.json
eq "CORRUPT" "$(state_of fake)" "gate json corrupto se reporta CORRUPT (no PASS)"

scripts/dev.sh status | grep -q "fake" && ok "status humano lista el gate" || ko "status humano no lista el gate"
finish

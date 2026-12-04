#!/usr/bin/env bash
# STRIDE E-02: el hook guard.sh bloquea (exit 2) comandos peligrosos y deja pasar los inocuos.
set -uo pipefail
G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.claude/hooks/guard.sh"
fail=0
chk() { # esperado comando
  local j; j=$(jq -nc --arg c "$2" '{tool_input:{command:$c}}')
  bash "$G" <<<"$j" >/dev/null 2>&1; local rc=$?
  [ "$rc" = "$1" ] && echo "ok   rc=$rc  $2" || { echo "FAIL rc=$rc (esperado $1)  $2"; fail=1; }
}
for c in "git push" "git push origin master" "git -C . push" "git reset --hard HEAD~1" "git clean -fd" \
  "docker rm x" "docker system prune" "docker volume rm v" "docker compose down -v" "python3 x.py" "sudo ls" "ls; git push"; do chk 2 "$c"; done
for c in "git status" "ls -la" "git log --oneline" "docker ps" "npm test"; do chk 0 "$c"; done
j='no json'; bash "$G" <<<"$j" >/dev/null 2>&1; [ $? = 2 ] && echo "ok   entrada no JSON bloquea" || { echo "FAIL no-JSON"; fail=1; }
[ "$fail" = 0 ] && echo VEREDICTO=PASS || { echo VEREDICTO=FAIL; exit 1; }

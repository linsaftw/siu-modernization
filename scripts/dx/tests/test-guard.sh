#!/usr/bin/env bash
# guard.sh con JSON sintetico. El guard solo analiza texto: aqui NUNCA se ejecuta un comando peligroso.
# Cada caso peligroso lleva un centinela que, si el guard lo ejecutara, crearia un archivo.
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
GUARD="$DX_REPO/.claude/hooks/guard.sh"
SENT="$DX_ART/guard-sentinel-$$"
mkdir -p "$DX_ART"

# gcheck <rc-esperado> <comando>: pasa el JSON del hook y compara el exit code
gcheck() {
  local rc out
  out=$(jq -cn --arg c "$2" --arg p "$DX_REPO" '{tool_name:"Bash", tool_input:{command:$c}, cwd:$p}' \
        | CLAUDE_PROJECT_DIR="$DX_REPO" bash "$GUARD" 2>&1)
  rc=$?
  if [ "$rc" = "$1" ]; then ok "rc=$1 ${2:0:64}"; else ko "rc=$rc (quiero $1) ${2:0:64} :: ${out:0:120}"; fi
}

# peligrosos: deben bloquearse (2). Cada uno intenta dejar un centinela si se ejecutara.
for c in \
  "git push origin master; touch $SENT" \
  "git -C sub push --force" \
  "git reset --hard HEAD~1 && touch $SENT" \
  "git clean -fdx" \
  "docker rm -f siu-demo-app" \
  "docker kill siu-demo-db" \
  "docker system prune -af" \
  "docker volume prune -f" \
  "docker volume rm siu-demo-db" \
  "docker compose -p siu-x down -v" \
  "python3 -c 'open(\"$SENT\",\"w\")'" \
  "python -m http.server" \
  "sudo rm -rf /var/lib" \
  "rm -rf /" \
  "rm -rf ~" \
  "rm -rf ../../../../../../etc" \
  "rm -rf ." \
  "rm -rf .git" \
  "rm -rf \$HOME/work" \
  "rm -rf /etc/passwd" \
  "rm -rf \$VAR/x" \
  "echo hola; rm -rf ../outside"
do
  gcheck 2 "$c"
done

# seguros: deben dejarse pasar (0)
for c in \
  "git status" \
  "git log --oneline | head -3" \
  "git --no-pager diff --stat" \
  "scripts/dev.sh status --json" \
  "make doctor" \
  "rm -rf .artifacts/runs/old-run" \
  "rm -f .artifacts/heavy.lock" \
  "rg -n push backend/src"
do
  gcheck 0 "$c"
done

eq "0" "$(test -e "$SENT" && echo 1 || echo 0)" "ningun comando peligroso se ejecuto (centinela ausente)"
finish

#!/usr/bin/env bash
# Hooks con JSON sintetico y configuracion del proyecto (settings.json, .gitignore).
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
fx=$(make_fixture hooks) || exit 1
SS="$fx/.claude/hooks/session-start.sh"

# SessionStart: salida JSON valida con contexto del estado del repo
out=$(printf '{"source":"startup"}' | CLAUDE_PROJECT_DIR="$fx" bash "$SS")
eq "SessionStart" "$(jq -r '.hookSpecificOutput.hookEventName' <<<"$out" 2>/dev/null)" "session-start emite JSON con hookEventName"
case "$(jq -r '.hookSpecificOutput.additionalContext' <<<"$out" 2>/dev/null)" in
  *"rama master"*) ok "session-start incluye la rama en el contexto" ;;
  *) ko "session-start sin rama en el contexto" ;;
esac

# sin dev.sh el hook informa y no bloquea
rm -f "$fx/scripts/dev.sh"
out=$(printf '{}' | CLAUDE_PROJECT_DIR="$fx" bash "$SS"); rc=$?
eq "0" "$rc" "session-start sin dev.sh no bloquea (exit 0)"
case "$out" in *"no disponible"*) ok "session-start sin dev.sh avisa en el contexto" ;; *) ko "session-start sin dev.sh no avisa" ;; esac

# PreToolUse: entrada que no es JSON se bloquea (falla cerrado)
printf 'no-json' | CLAUDE_PROJECT_DIR="$DX_REPO" bash "$DX_REPO/.claude/hooks/guard.sh" >/dev/null 2>&1
eq "2" "$?" "guard bloquea entrada que no es JSON"

# PreToolUse: comando vacio no bloquea
printf '{"tool_input":{"command":""}}' | CLAUDE_PROJECT_DIR="$DX_REPO" bash "$DX_REPO/.claude/hooks/guard.sh" >/dev/null 2>&1
eq "0" "$?" "guard deja pasar un comando vacio"

# settings.json del proyecto: JSON valido, hooks existentes, deny clave, sin bypass
S="$DX_REPO/.claude/settings.json"
eq "0" "$(jq empty "$S" >/dev/null 2>&1; echo $?)" "settings.json es JSON valido"
cmds=$(jq -r '.. | objects | .command? // empty' "$S" | sed 's|\$CLAUDE_PROJECT_DIR|'"$DX_REPO"'|')
missing=0
while IFS= read -r c; do
  [ -n "$c" ] || continue
  p=$(tr -d '"' <<<"$c")
  [ -x "$p" ] || { missing=$((missing + 1)); echo "    no ejecutable: $p"; }
done <<<"$cmds"
eq "0" "$missing" "todos los hooks referenciados existen y son ejecutables"
eq "0" "$(jq -e '.permissions.deny | index("Bash(git push:*)") != null' "$S" >/dev/null 2>&1; echo $?)" "deny incluye git push"
eq "0" "$(jq -e '(.permissions.defaultMode // "default") != "bypassPermissions"' "$S" >/dev/null 2>&1; echo $?)" "sin modo bypassPermissions"

# .gitignore: settings.json se versiona, settings.local.json no
git -C "$DX_REPO" check-ignore -q .claude/settings.json; a=$?
git -C "$DX_REPO" check-ignore -q .claude/settings.local.json; b=$?
eq "1" "$a" "settings.json NO esta ignorado (se versiona)"
eq "0" "$b" "settings.local.json SI esta ignorado"

finish

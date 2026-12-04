#!/usr/bin/env bash
# PreToolUse(Bash) guard. Lee el JSON del hook por stdin y ANALIZA el comando como texto.
# Nunca ejecuta el comando recibido. Exit 2 = bloquear (stderr va al modelo); 0 = dejar pasar.
# Falla cerrado si falta jq. Limitacion conocida: no sigue pipes ni redirecciones hacia afuera.
set -uo pipefail

command -v jq >/dev/null 2>&1 || { echo "guard: falta jq; bloqueo por seguridad" >&2; exit 2; }

block() {
  echo "guard: bloqueado ($1). Comando no ejecutado. Usa scripts/dev.sh o pide permiso al usuario." >&2
  exit 2
}

input=$(cat)
jq -e . >/dev/null 2>&1 <<<"$input" || block "entrada del hook no es JSON"
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
cwd=$(jq -r '.cwd // empty' <<<"$input")
[ -n "$cmd" ] || exit 0

proj=$(realpath -m -- "${CLAUDE_PROJECT_DIR:-$(pwd)}")
[ -n "$cwd" ] || cwd="$proj"

# Patrones (en variables para que bash no confunda los parentesis)
B='(^|[[:space:];&|(])'   # inicio de comando
E='([[:space:]]|$)'       # fin de palabra
re_push="${B}git([[:space:]]+[^[:space:];&|]+)*[[:space:]]+push${E}"
re_reset="${B}git[[:space:]].*reset[[:space:]].*--hard"
re_clean="${B}git[[:space:]].*clean[[:space:]]+-[a-zA-Z]*[fdx]"
re_dkill="${B}docker[[:space:]]+(kill|rm|rmi)${E}"
re_dprune="docker[[:space:]]+(system|volume|container|image|builder|network)[[:space:]]+prune"
re_dvrm="docker[[:space:]]+volume[[:space:]]+rm"
re_dcv="docker[[:space:]]+compose[[:space:]].*[[:space:]](-v|--volumes)${E}"
re_py="${B}(python|python2|python3)${E}"
re_sudo="${B}sudo${E}"

[[ $cmd =~ $re_push ]]   && block "git push"
[[ $cmd =~ $re_reset ]]  && block "git reset --hard"
[[ $cmd =~ $re_clean ]]  && block "git clean"
[[ $cmd =~ $re_dkill ]]  && block "docker kill/rm/rmi"
[[ $cmd =~ $re_dprune ]] && block "docker prune"
[[ $cmd =~ $re_dvrm ]]   && block "docker volume rm"
[[ $cmd =~ $re_dcv ]]    && block "compose con -v (borra volumenes)"
[[ $cmd =~ $re_py ]]     && block "python ad-hoc (regla del usuario: bash o jq)"
[[ $cmd =~ $re_sudo ]]   && block "sudo"

# ---- rm: cada destino se canonicaliza y debe quedar dentro del proyecto -----------
# Separadores de shell -> espacios; luego tokenizar sin ejecutar nada.
norm=$(printf '%s' "$cmd" | sed -E 's/&&/ ; /g; s/\|\|/ ; /g; s/[;|()&]/ ; /g')
read -ra toks <<<"$norm"
in_rm=0
for t in "${toks[@]}"; do
  if [ "$t" = ";" ]; then in_rm=0; continue; fi
  case "$t" in
    rm|*/rm) in_rm=1; continue ;;
  esac
  [ "$in_rm" = 1 ] || continue
  case "$t" in -*) continue ;; esac
  t="${t//\"/}"; t="${t//\'/}"
  p="$t"
  p="${p//\$\{CLAUDE_PROJECT_DIR\}/$proj}"
  p="${p//\$CLAUDE_PROJECT_DIR/$proj}"
  p="${p//\$\{HOME\}/$HOME}"
  p="${p//\$HOME/$HOME}"
  case "$p" in "~"|"~/"*) p="$HOME${p#\~}" ;; esac
  case "$p" in *\$*) block "rm con variable no resoluble: $t" ;; esac
  case "$p" in /*) abs="$p" ;; *) abs="$cwd/$p" ;; esac
  canon=$(realpath -m -- "$abs")
  if [ "$canon" = "$proj" ] || [ "$canon" = "/" ] || [ "$canon" = "$HOME" ]; then
    block "rm sobre raiz del proyecto, / o HOME ($canon)"
  fi
  case "$canon" in
    "$proj"/.git|"$proj"/.git/*) block "rm sobre .git" ;;
    "$proj"/*) ;;
    *) block "rm fuera del proyecto ($canon)" ;;
  esac
done

exit 0

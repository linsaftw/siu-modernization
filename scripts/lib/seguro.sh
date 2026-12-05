#!/usr/bin/env bash
# Funciones de limpieza seguras (B2). Se usan con `source`.
#  - matar_pid_propio <pid> <patron-cmdline>: mata solo si el pid es entero > 1 y su cmdline contiene el patron.
#    Nunca recibe 0 ni vacio (kill 0 mata el grupo de procesos entero).
#  - nombre_db_propio <nombre>: true solo para bases que creamos nosotros; jamas el oraculo ni las de sistema.
matar_pid_propio() {
  local pid="${1:-}" patron="${2:-}"
  [[ "$pid" =~ ^[0-9]+$ ]] && (( pid > 1 )) || return 0
  [[ -n "$patron" ]] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -qF -- "$patron" || return 0
  kill "$pid" 2>/dev/null || true
}
nombre_db_propio() {
  local n="${1:-}"
  case "$n" in siu_diff_java|siu_test|siu_demo|postgres|template0|template1|"") return 1;; esac
  [[ "$n" =~ ^(siu_[a-z0-9]{0,24}_[0-9a-f]{8}|dif_[a-z0-9]+|upg_[a-z0-9_]+|limpio_[0-9]+)$ ]]
}
soltar_db_propia() {  # soltar_db_propia <nombre> <comando-psql...>
  local n="${1:-}"; shift
  nombre_db_propio "$n" || { echo "seguro: no borro '$n' (no es una base propia)" >&2; return 1; }
  "$@" -d postgres -c "DROP DATABASE IF EXISTS \"$n\" WITH (FORCE)" >/dev/null 2>&1 || true
}

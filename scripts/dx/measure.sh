#!/usr/bin/env bash
# shellcheck shell=bash
# Medicion scoped (RSS/PSS, pico, CPU, duracion) y composicion por subsistema.
# Solo lectura de /proc y de docker (stats/inspect/images). Nunca crea, para ni borra contenedores.
#
# Uso:
#   measure.sh run [-n NOMBRE] [-d DIR] [-i MS] [-S SUBSIS=REGEX]... -- CMD [ARGS...]
#       Ejecuta CMD y muestrea su arbol de procesos cada MS (defecto 250) ms.
#   measure.sh pid [-n NOMBRE] [-S SUBSIS=REGEX]... PID
#       Foto unica del arbol de procesos de un PID ya existente (sin esperar).
#   measure.sh container [-n NOMBRE] [-S SUBSIS=REGEX]... CONTENEDOR
#       Foto de un contenedor ya corriendo: State.Pid por docker inspect (solo lectura).
#   measure.sh docker-stats [-n NOMBRE]          docker stats --no-stream (solo lectura).
#   measure.sh docker-images [-n NOMBRE] [REGEX] tamano exacto de imagenes existentes.
#
# Salida: JSON en .artifacts/measure/<NOMBRE>-<UTC>-<pid>.json (o $MEASURE_OUT). Imprime la ruta.
# Campos (run/pid/container):
#   duration_ms, cpu_ms (utime+stime+cutime+cstime de la raiz), samples,
#   rss_kb_peak / pss_kb_peak (suma del arbol en el peor muestreo),
#   pss_kb_avg (promedio de muestras), vmhwm_kb_peak (pico del kernel por proceso),
#   subsystems[]: pss_kb_avg, pss_kb_peak, rss_kb_peak, procs_max, share_avg (fraccion del PSS del arbol,
#   promedio de muestras). Sin -S todo cae en "otros".
# Diseno: el muestreo es bash puro sin subshells por proceso (cada fork cuesta ms y sesgaba la medicion).
set -uo pipefail

DX_REPO="${DX_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
OUT_DIR="${MEASURE_OUT:-$DX_REPO/.artifacts/measure}"
CLK_TCK="$(getconf CLK_TCK)"

die() { echo "measure: $*" >&2; exit 2; }

# --- lectura de /proc (solo lectura, sin subshells) -----------------------------------------
# Globales de salida: ST_STATE ST_PPID ST_UT ST_STIME ST_CUT ST_CSTIME MEM_RSS MEM_PSS HWM

# read_stat <pid> -> 0 si existe. Campos de /proc/<pid>/stat tras el nombre entre parentesis.
read_stat() {
  local line rest
  ST_STATE=; ST_PPID=0; ST_UT=0; ST_STIME=0; ST_CUT=0; ST_CSTIME=0
  read -r line 2>/dev/null < "/proc/$1/stat" || return 1
  rest=${line##*) }
  # shellcheck disable=SC2086
  set -- $rest                 # $1=state (campo 3); campo n -> ${n-2}
  ST_STATE=$1; ST_PPID=$2
  ST_UT=${12}; ST_STIME=${13}; ST_CUT=${14}; ST_CSTIME=${15}
  return 0
}

# read_mem <pid> -> MEM_RSS / MEM_PSS en kB desde smaps_rollup (0 si no hay permiso)
read_mem() {
  local k v _
  MEM_RSS=0; MEM_PSS=0; MEM_SRC=smaps
  if ! { exec 3< "/proc/$1/smaps_rollup"; } 2>/dev/null; then
    # procesos de contenedores (otro uid/userns) no dejan abrir smaps: VmRSS de status, PSS = RSS
    MEM_SRC=status_vmrss
    { exec 3< "/proc/$1/status"; } 2>/dev/null || return 0
    while read -r k v _ <&3; do
      if [ "$k" = "VmRSS:" ]; then MEM_RSS=$v; MEM_PSS=$v; break; fi
    done
    exec 3<&-
    return 0
  fi
  while read -r k v _ <&3; do
    case "$k" in
      Rss:) MEM_RSS=$v ;;
      Pss:) MEM_PSS=$v ;;
    esac
  done
  exec 3<&-
}

# read_hwm <pid> -> HWM en kB (VmHWM, pico del kernel)
read_hwm() {
  local k v _
  HWM=0
  [ -r "/proc/$1/status" ] || return 0
  while read -r k v _; do
    if [ "$k" = "VmHWM:" ]; then HWM=$v; return 0; fi
  done < "/proc/$1/status" 2>/dev/null
}

# descendants <root> -> imprime root y descendientes (BFS), una sola pasada sobre /proc
descendants() {
  local root=$1 pid ppid p c
  local -A parent=() kids=()
  for d in /proc/[0-9]*; do
    pid=${d#/proc/}
    read_stat "$pid" || continue
    parent[$pid]=$ST_PPID
  done
  for pid in "${!parent[@]}"; do
    ppid=${parent[$pid]}
    [ "$ppid" != 0 ] && kids[$ppid]+="$pid "
  done
  local -a queue=("$root")
  local head=0
  while [ "$head" -lt "${#queue[@]}" ]; do
    p=${queue[$head]}; head=$((head + 1))
    printf '%s\n' "$p"
    for c in ${kids[$p]:-}; do queue+=("$c"); done
  done
}

# sample_line <root> <ts_ms> [SUBSIS=REGEX ...] -> imprime una linea NDJSON con la foto del arbol
sample_line() {
  local root=$1 ts=$2; shift 2
  local rss_t=0 pss_t=0 hwm_max=0 pid name cmd i spec subs="" sep="" src=smaps
  local -a names=() regexes=()
  for spec in "$@"; do names+=("${spec%%=*}"); regexes+=("${spec#*=}"); done
  local -A s_pss=() s_rss=() s_n=()
  local cpu_ticks=0 tree_ticks=0
  for pid in $(descendants "$root"); do
    read_stat "$pid" && tree_ticks=$((tree_ticks + ST_UT + ST_STIME))
    read_mem "$pid"; [ "$MEM_SRC" = smaps ] || src=status_vmrss
    [ "$MEM_PSS" -eq 0 ] && [ "$MEM_RSS" -eq 0 ] && continue
    read_hwm "$pid"
    rss_t=$((rss_t + MEM_RSS)); pss_t=$((pss_t + MEM_PSS))
    [ "$HWM" -gt "$hwm_max" ] && hwm_max=$HWM
    name=otros
    if [ "${#regexes[@]}" -gt 0 ]; then
      cmd=$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null)
      for i in "${!regexes[@]}"; do
        if [[ "$cmd" =~ ${regexes[$i]} ]]; then name=${names[$i]}; break; fi
      done
    fi
    s_pss[$name]=$(( ${s_pss[$name]:-0} + MEM_PSS ))
    s_rss[$name]=$(( ${s_rss[$name]:-0} + MEM_RSS ))
    s_n[$name]=$(( ${s_n[$name]:-0} + 1 ))
  done
  # CPU acumulada: procesos vivos del arbol + lo ya esperado por la raiz (cutime/cstime)
  if read_stat "$root"; then cpu_ticks=$((tree_ticks + ST_CUT + ST_CSTIME)); fi
  for name in "${!s_pss[@]}"; do
    subs+="${sep}\"${name//\"/}\":{\"pss_kb\":${s_pss[$name]},\"rss_kb\":${s_rss[$name]},\"procs\":${s_n[$name]}}"
    sep=,
  done
  printf '{"t_ms":%s,"rss_kb":%s,"pss_kb":%s,"vmhwm_kb_max":%s,"cpu_ticks_root":%s,"mem_src":"%s","subs":{%s}}\n' \
    "$ts" "$rss_t" "$pss_t" "$hwm_max" "$cpu_ticks" "$src" "$subs"
}

# summarize <samples.ndjson> <name> <kind> <extra-json> <cpu_ticks> <duration_ms> <exit_code>
summarize() {
  local samples=$1 name=$2 kind=$3 extra=$4 ticks=$5 dur=$6 rc=$7
  jq -s -c --arg name "$name" --arg kind "$kind" --argjson extra "$extra" \
    --argjson ticks "$ticks" --argjson tck "$CLK_TCK" --argjson dur "$dur" --argjson rc "$rc" \
    --arg host "$(uname -n)" --arg when "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '
    . as $s
    | ($s | map(select(.pss_kb > 0))) as $v
    | ($v | length) as $nv
    | ([ $v[].subs | keys[] ] | unique) as $names
    | ($names | map(. as $n | {
        name: $n,
        pss_kb_avg: ((([ $v[] | .subs[$n].pss_kb // 0 ] | add) / (if $nv > 0 then $nv else 1 end)) | floor),
        pss_kb_peak: ([ $v[] | .subs[$n].pss_kb // 0 ] | max // 0),
        rss_kb_peak: ([ $v[] | .subs[$n].rss_kb // 0 ] | max // 0),
        procs_max: ([ $v[] | .subs[$n].procs // 0 ] | max // 0),
        share_avg: ((([ $v[] | (.subs[$n].pss_kb // 0) / (if .pss_kb > 0 then .pss_kb else 1 end) ] | add) / (if $nv > 0 then $nv else 1 end)) * 1000 | round / 1000)
      }) | sort_by(-.pss_kb_avg)) as $subs
    | {
        schema: "siu.measure/1",
        kind: $kind, name: $name, host: $host, when_utc: $when,
        exit_code: $rc,
        duration_ms: $dur,
        cpu_ms: ((([$ticks, ($s | map(.cpu_ticks_root) | max // 0)] | max) / $tck) * 1000 | floor),
        samples: ($s | length),
        rss_kb_peak: ($s | map(.rss_kb) | max // 0),
        pss_kb_peak: ($s | map(.pss_kb) | max // 0),
        pss_kb_avg: (if $nv > 0 then (([ $v[].pss_kb ] | add) / $nv | floor) else 0 end),
        vmhwm_kb_peak: ($s | map(.vmhwm_kb_max) | max // 0),
        mem_source: ($s | map(.mem_src // "smaps") | unique),
        subsystems: $subs,
        extra: $extra
      }' "$samples"
}

# write_out <name> <json> -> escribe el JSON y devuelve la ruta
write_out() {
  mkdir -p "$OUT_DIR"
  local f="$OUT_DIR/$1-$(date -u +%Y%m%dT%H%M%SZ)-$$.json"
  printf '%s\n' "$2" > "$f" && printf '%s\n' "$f"
}

parse_common() {  # deja NAME, SUBS[], INTERVAL_MS, DIR y REST[]
  NAME=""; SUBS=(); REST=(); INTERVAL_MS=250; DIR=""
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -n) NAME=$2; shift 2 ;;
      -S) SUBS+=("$2"); shift 2 ;;
      -i) INTERVAL_MS=$2; shift 2 ;;
      -d) DIR=$2; shift 2 ;;
      --) shift; REST+=("$@"); break ;;
      *) REST+=("$1"); shift ;;
    esac
  done
}

cmd_run() {
  parse_common "$@"
  [ "${#REST[@]}" -gt 0 ] || die "run: falta CMD tras --"
  local name=${NAME:-$(basename "${REST[0]}")}
  local tmp; tmp=$(mktemp -d "${TMPDIR:-/tmp}/measure.XXXXXX") || die "mktemp"
  local samples="$tmp/samples.ndjson" log
  mkdir -p "$OUT_DIR"; log="$OUT_DIR/$name-$(date -u +%Y%m%dT%H%M%SZ)-$$.stdout.log"
  local interval_s t0 t1 root rc=0 ts=0 ticks=0
  interval_s=$(awk -v m="$INTERVAL_MS" 'BEGIN{printf "%.3f", m/1000}')
  t0=$(date +%s%N)
  if [ -n "$DIR" ]; then
    (cd "$DIR" && exec "${REST[@]}") > "$log" 2>&1 &
  else
    "${REST[@]}" > "$log" 2>&1 &
  fi
  root=$!
  while read_stat "$root" && [ "$ST_STATE" != Z ]; do
    ticks=$((ST_UT + ST_STIME + ST_CUT + ST_CSTIME))   # ultima lectura viva (bash recolecta el zombie)
    sample_line "$root" "$ts" "${SUBS[@]}" >> "$samples"
    ts=$(( ts + INTERVAL_MS ))
    sleep "$interval_s"   # cadencia del muestreo, no espera de condicion
  done
  # CPU de la raiz: ultima lectura viva (incluye cutime/cstime de hijos esperados)

  wait "$root"; rc=$?
  t1=$(date +%s%N)
  local dur=$(( (t1 - t0) / 1000000 ))
  [ -s "$samples" ] || printf '{"t_ms":0,"rss_kb":0,"pss_kb":0,"vmhwm_kb_max":0,"cpu_ticks_root":0,"subs":{}}\n' > "$samples"
  local extra; extra=$(jq -n --arg log "$log" '{stdout_log: $log}')
  local out; out=$(summarize "$samples" "$name" run "$extra" "$ticks" "$dur" "$rc") || die "summarize"
  write_out "$name" "$out"
  rm -rf "$tmp"
}

# snapshot <pid> <name> <kind> <extra> -> foto unica de un arbol ya existente
snapshot() {
  local pid=$1 name=$2 kind=$3 extra=$4
  local tmp; tmp=$(mktemp -d "${TMPDIR:-/tmp}/measure.XXXXXX") || die "mktemp"
  sample_line "$pid" 0 "${SUBS[@]}" > "$tmp/s.ndjson"
  read_stat "$pid" && local ticks=$((ST_UT + ST_STIME + ST_CUT + ST_CSTIME)) || ticks=0
  local out; out=$(summarize "$tmp/s.ndjson" "$name" "$kind" "$extra" "$ticks" 0 0) || die "summarize"
  write_out "$name" "$out"
  rm -rf "$tmp"
}

cmd_pid() {
  parse_common "$@"
  local pid=${REST[0]:-}
  [ -n "$pid" ] && [ -d "/proc/$pid" ] || die "pid: PID inexistente"
  snapshot "$pid" "${NAME:-pid-$pid}" snapshot '{}'
}

cmd_container() {
  parse_common "$@"
  local c=${REST[0]:-}
  [ -n "$c" ] || die "container: falta NOMBRE"
  local pid status cname
  cname=$(docker inspect -f '{{.Config.Image}}' "$c" 2>/dev/null) || die "container: no existe $c"
  status=$(docker inspect -f '{{.State.Status}}' "$c")
  pid=$(docker inspect -f '{{.State.Pid}}' "$c")
  [ "$status" = running ] && [ "$pid" -gt 0 ] || die "container: $c no esta corriendo"
  local extra; extra=$(jq -n --arg c "$c" --arg img "$cname" --argjson hpid "$pid" \
    '{container:$c, image:$img, host_pid:$hpid}')
  snapshot "$pid" "${NAME:-$c}" container-snapshot "$extra"
}

cmd_docker_stats() {
  parse_common "$@"
  local name=${NAME:-docker-stats} rows
  rows=$(docker stats --no-stream --format '{{json .}}' 2>/dev/null | jq -s '.') || die "docker stats"
  local out; out=$(jq -n --arg name "$name" --arg host "$(uname -n)" \
    --arg when "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --argjson rows "$rows" '{
      schema:"siu.measure/1", kind:"docker-stats", name:$name, host:$host, when_utc:$when,
      containers: ($rows | map({name: .Name, cpu_perc: .CPUPerc, mem_usage: .MemUsage, mem_perc: .MemPerc, pids: .PIDs}))}')
  write_out "$name" "$out"
}

cmd_docker_images() {
  parse_common "$@"
  local re=${REST[0]:-.} name=${NAME:-docker-images}
  local list="" repo tag id size
  while IFS=$'\t' read -r repo tag id; do
    [[ "$repo:$tag" =~ $re ]] || continue
    size=$(docker image inspect -f '{{.Size}}' "$id" 2>/dev/null) || size=0
    list+="$(jq -cn --arg r "$repo:$tag" --argjson s "${size:-0}" '{image:$r, size_bytes:$s}')"$'\n'
  done < <(docker images --no-trunc --format '{{.Repository}}	{{.Tag}}	{{.ID}}' 2>/dev/null)
  local out; out=$(printf '%s' "$list" | jq -s --arg name "$name" --arg host "$(uname -n)" \
    --arg when "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{schema:"siu.measure/1", kind:"docker-images", name:$name,
      host:$host, when_utc:$when, images: (sort_by(-.size_bytes)), total_bytes: (map(.size_bytes)|add // 0)}')
  write_out "$name" "$out"
}

if [ -z "${MEASURE_LIB:-}" ]; then
  case "${1:-}" in
    run) shift; cmd_run "$@" ;;
    pid) shift; cmd_pid "$@" ;;
    container) shift; cmd_container "$@" ;;
    docker-stats) shift; cmd_docker_stats "$@" ;;
    docker-images) shift; cmd_docker_images "$@" ;;
    -h|--help|"") sed -n '2,20p' "${BASH_SOURCE[0]}" ;;
    *) die "subcomando desconocido: $1" ;;
  esac
fi

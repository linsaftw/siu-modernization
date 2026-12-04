#!/usr/bin/env bash
# Memoria por destino, una linea JSON por lectura (kB o MiB segun origen).
#   node: VmRSS y VmHWM (pico) de /proc/<pid>/status, y Pss de /proc/<pid>/smaps_rollup.
#   java: docker stats --no-stream del contenedor (MemUsage), convertido a MiB.
# Uso: scripts/bench/mem.sh node <pid>
#      scripts/bench/mem.sh java [contenedor]   (por defecto siu-diff-java-2)
set -euo pipefail
KIND="${1:?node|java}"; ARG="${2:-}"

case "$KIND" in
  node)
    PID="$ARG"
    ST="/proc/$PID/status"; SR="/proc/$PID/smaps_rollup"
    RSS=$(awk '/^VmRSS:/{print $2}' "$ST")
    HWM=$(awk '/^VmHWM:/{print $2}' "$ST")
    PSS=$(awk '/^Pss:/{print $2}' "$SR" 2>/dev/null || true)
    echo "{\"destino\":\"node\",\"pid\":$PID,\"rss_kB\":$RSS,\"hwm_kB\":$HWM,\"pss_kB\":${PSS:-null}}" ;;
  java)
    C="${ARG:-siu-diff-java-2}"
    LINEA=$(docker stats --no-stream --format '{{.MemUsage}}|{{.MemPerc}}|{{.CPUPerc}}' "$C")
    USO="${LINEA%%|*}"; USO="${USO%% /*}"
    MIB=$(awk -v u="$USO" 'BEGIN{
      n=u+0; s=u; sub(/^[0-9.]+/,"",s);
      if (s ~ /^GiB/) m=n*1024; else if (s ~ /^GB/) m=n*1024; else if (s ~ /^MiB/) m=n; else if (s ~ /^MB/) m=n; else if (s ~ /^KiB/) m=n/1024; else if (s ~ /^kB/) m=n/1024; else m=-1;
      printf "%.1f", m }')
    echo "{\"destino\":\"java\",\"contenedor\":\"$C\",\"mem_usage\":\"$USO\",\"mem_MiB\":$MIB,\"cpu_perc\":\"${LINEA##*|}\"}" ;;
  *) echo "uso: $0 node <pid> | java [contenedor]" >&2; exit 2 ;;
esac

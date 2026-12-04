#!/usr/bin/env bash
# Reporta el tamano de la imagen Docker del backend Node. Solo lectura: no construye ni levanta nada.
# Uso: scripts/dx/image-size.sh [imagen] (por defecto siu-demo-node:local)
# Si la imagen no existe, sale con 2 y recuerda que el build lo hace verify-batch.
set -uo pipefail
IMG="${1:-siu-demo-node:local}"

command -v docker >/dev/null 2>&1 || { echo "FAIL docker no disponible"; exit 1; }

if ! docker image inspect "$IMG" >/dev/null 2>&1; then
  echo "MISSING imagen '$IMG' no existe localmente (no se construye aqui; ver verify-batch)"
  exit 2
fi

read -r size layers < <(docker image inspect -f '{{.Size}} {{len .RootFS.Layers}}' "$IMG")
mib=$(awk -v s="$size" 'BEGIN{printf "%.1f", s/1048576}')
user=$(docker image inspect -f '{{.Config.User}}' "$IMG")
hc=$(docker image inspect -f '{{if .Config.Healthcheck}}yes{{else}}no{{end}}' "$IMG")
echo "image=$IMG bytes=$size mib=$mib layers=$layers user=${user:-root} healthcheck=$hc"
exit 0

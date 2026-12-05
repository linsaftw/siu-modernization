#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/.artifacts/evidence"
mkdir -p "$out"
printf 'sha=%s\n' "$(git -C "$root" rev-parse HEAD 2>/dev/null || echo unknown)" > "$out/manifest.txt"
find "$root/.artifacts" -maxdepth 2 -type f ! -path '*/evidence/*' -print0 2>/dev/null | sort -z | xargs -0 -r sha256sum >> "$out/manifest.txt"
printf 'evidence: %s\n' "$out/manifest.txt"

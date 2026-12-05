#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
mkdir -p docs/release
scripts/security/sbom-node.sh backend-node docs/release/sbom-backend-node.json siu-backend-node
scripts/security/sbom-node.sh frontend docs/release/sbom-frontend.json siu-frontend

# LICENCIAS.md se genera desde los SBOM (no a mano) y se verifica con el verificador de scripts/factory/licenses.mts.
node scripts/release/licencias.mts
node scripts/release/licencias.mts --check

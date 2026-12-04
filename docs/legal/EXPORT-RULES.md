# Reglas de exportación del repositorio

Estado: reglas de trabajo. Publicar, subir o compartir fuera del equipo lo decide el titular. Este documento no autoriza ninguna publicación.

## 1. Tres categorías

| Categoría | Qué incluye | Dónde vive |
|---|---|---|
| **A. Exportable público** | Código propio Apache-2.0, `README.md`, `LICENSE`, `NOTICE`, `CHANGELOG.md`, `contracts/`, `frontend/`, `backend/` (código y migraciones propias), `e2e/`, `scripts/`, `docs/` salvo las excepciones de la categoría B, `fixtures/` sintéticos, lockfiles y manifiestos (`pom.xml`, `frontend/package-lock.json`), `.env.example` (valores sintéticos "change-me") | Git del repo. Lista generada por `scripts/export/own-code-manifest.sh` |
| **B. Solo local** | `docs/inventory/specs/` (specs Guaraní y wiki de origen externo, licencia no verificada); `upstream/`; `.vendor/`; `.env` y cualquier `.env.*` distinto de `.env.example`; `node_modules/`, `target/`, `frontend/dist/`, `.artifacts/`, logs; `docs/sbom/gitleaks-*.json` (hallazgos de escaneo pendientes de revisión); `.claude/settings.local.json` | Se conserva en disco y, cuando ya está versionado, en git local. Nunca entra en el paquete ni en un export |
| **C. Revisar antes de exportar** | Capturas de `docs/capturas/` y `docs/DELIVERY.md` con evidencias de ejecución; `docs/sbom/*.json` de escaneos; `docs/inventory/*.md` que citen contenido de specs | Revisión manual del titular. Mientras tanto, no se considera exportable |

## 2. Reglas

1. Nada de categoría B sale del repo: ni en tar, ni en zip, ni en un push, ni en un paquete de release.
2. El paquete se arma con `scripts/export/own-code-manifest.sh`, que lista solo archivos rastreados por git y filtra las rutas de categoría B. No se usa `tar` del directorio de trabajo.
3. Los hashes y el inventario de endpoints (`docs/inventory/contratos-api.md`) pueden exportarse. El texto de las specs ajenas no.
4. No se publica el tar crudo recibido en auditorías previas (`01-siu-v1-codigo-propio-*.tar.gz`) ni los archivos de trabajo con worktrees de otros repos.
5. Datos: solo sintéticos y ficticios. Un hallazgo de dato real o credencial real corta la exportación y se escala al titular. No se copia el valor a logs ni a reportes.
6. Un cambio de licencia de terceros que afecte a una fila de categoría B reabre la clasificación.

## 3. Antes de cualquier publicación

- Ejecutar `scripts/export/own-code-manifest.sh` y revisar el conteo.
- Confirmar el titular del copyright en `LICENSE` y `NOTICE`.
- Revisar la categoría C.
- Confirmar que `make env` crea `.env` desde `.env.example` en un checkout limpio.
- Escaneo de secretos del paquete publicable (no del historial): pendiente, no hecho en esta pasada.

## 4. Lo que este documento no garantiza

No verifica licencias legales de terceros. No reemplaza una revisión jurídica. No confirma que el paquete esté libre de secretos: solo define qué se excluye.

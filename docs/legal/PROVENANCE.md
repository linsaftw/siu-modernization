# Procedencia y licencias de los materiales del repositorio

Estado: inventario de procedencia. No es asesoramiento legal. Cada fila dice de dónde viene un material y qué permiso está verificado. Lo no verificado figura como GAP y no se afirma como permitido.

Referencia de reglas de exportación: `docs/legal/EXPORT-RULES.md`. Licencias medidas: `docs/LICENSES.md`.

## 1. Código propio (escrito en este repositorio)

| Material | Procedencia | Licencia verificada | Estado |
|---|---|---|---|
| `backend/`, `frontend/`, `e2e/`, `contracts/`, `scripts/`, `docs/` (salvo lo indicado abajo) | Escrito en este repo | Apache-2.0 (`LICENSE`, texto completo) | Verificado en archivo. Titular del copyright no nombrado en `LICENSE` ni `NOTICE`: GAP de titular |
| `fixtures/` | Generados en este repo, semilla 2027 | Apache-2.0 (código propio) | Datos sintéticos y ficticios (`NOTICE`) |
| `README.md`, `CHANGELOG.md`, `NOTICE` | Escritos en este repo | Apache-2.0 para el texto propio | Sin cambio |

Decisión de licencia: `README.md` sección "Licencia" registra Apache-2.0 como decisión del titular. El archivo `LICENSE` coincide con ese texto. Los documentos que decían "no asignada" quedaron corregidos en `docs/LICENSES.md` y `docs/PRESENTACION.md`.

## 2. SIU-Toba (framework PHP)

| Material | Procedencia | Licencia | Estado |
|---|---|---|---|
| Código del framework | Repositorio upstream SIU-Toba (`https://github.com/SIU-Toba/framework`, a verificar) | "LICENCIA DE USO" propia del Ministerio de Educación, Ciencia y Tecnología, no OSI | No hay código de Toba en este repo. El fork PHP no existe aquí. Ver `docs/COMPATIBILITY.md` |
| Repos de SIU-Toba sin licencia declarada (clase B) | `docs/inventory/licencias-repos.md` | Sin licencia | Solo lectura. No se redistribuyen |

Obligaciones que aplicarán si se crea un fork: conservar la licencia y el registro de cambios, y la leyenda "desarrollado con SIU-TOBA" en la ayuda de los sistemas derivados (ver `docs/LICENSES.md` sección 2).

## 3. Especificaciones y documentación de Guaraní y otros SIU

| Material | Ruta | Origen | Licencia | Redistribución |
|---|---|---|---|---|
| API REST Guaraní, versión 1 (JSON) | `docs/inventory/specs/guarani_v1.json` | Descargado de documentacion.siu.edu.ar para inventario | No verificada | **Solo local.** No se publica en el paquete exportable |
| API REST Guaraní, versión 2 (JSON) | `docs/inventory/specs/guarani_v2.json` | Igual | No verificada | **Solo local.** No se publica |
| Wiki API REST Guaraní (HTML/TXT) | `docs/inventory/specs/wiki_API_REST_GUARANI.*` | Igual | No verificada | **Solo local** |
| Wiki Guaraní-Araucano (HTML/TXT) | `docs/inventory/specs/wiki_guarani_araucano.*` | Igual | No verificada | **Solo local** |
| Wiki procesos personalizables (HTML/TXT) | `docs/inventory/specs/wiki_procesos_personalizables.*` | Igual | No verificada | **Solo local** |
| Inventario y hashes de endpoints | `docs/inventory/contratos-api.md` | Escrito en este repo, a partir de las specs | Apache-2.0 (texto propio) | Publicable: contiene inventario y hashes, no el texto de las specs |

Estado: los archivos de `docs/inventory/specs/` están versionados en git del repo local. Se conservan como referencia local autorizada. Se excluyen del paquete exportable por `scripts/export/own-code-manifest.sh`. El contrato propio y el mapa de evidencia se generan a partir de ellos sin copiar el texto ajeno.

GAP: la licencia y el permiso de redistribución de estas specs no están verificados. Antes de cualquier publicación se requiere permiso escrito del titular de la documentación.

## 4. Dependencias de terceros

- Backend: 102 componentes en `docs/sbom/backend-bom.cdx.json`, con licencia declarada en todos.
- Frontend: 161 componentes en `docs/sbom/frontend-bom.cdx.json`, con licencia declarada en todos.
- Cada dependencia conserva su licencia. El paquete publicable no redistribuye fuentes de dependencias, solo manifiestos y lockfiles.

## 5. Imágenes base de contenedor

`postgres`, `eclipse-temurin`, `node`, `nginx-unprivileged`. Cada proyecto aplica su licencia. Ninguna imagen se incluye en el paquete.

## 6. Referencias de terceros no incluidas

- Fuentes de referencia en `upstream/` y `.vendor/`: no existen en este checkout y están excluidas por reglas de `.gitignore` y del manifiesto.
- Capturas y datos de prueba externos: no hay ninguno registrado. Los datos son sintéticos.

## 7. GAPs abiertos

1. Titular del copyright no nombrado en `LICENSE` ni `NOTICE`. Lo confirma el titular.
2. Permiso de redistribución de `docs/inventory/specs/*` no verificado. Solo local hasta confirmar.
3. Procedencia del fork SIU-Toba: el remoto upstream y la copia de `licencia.txt` deben verificarse en el repo hermano `siu-toba-modern` antes de cualquier fork.
4. Gitleaks: `docs/sbom/gitleaks-*.json` contiene hallazgos en referencias de terceros (reportados, no validados aquí). Se excluyen del paquete exportable hasta revisión.

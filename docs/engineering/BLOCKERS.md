# BLOCKERS — insumos externos y decisiones del titular (B3)

Estado: los ítems de esta tabla son **BLOCKED_EXTERNAL**, no PASS. Ninguno habilita afirmar paridad DROP_IN_VALIDATED. Fuentes: `INVENTORY.md` §6, auditorías B3-D01/D02/D03/D04 y `docs/COMPATIBILITY.md`.

| ID | Requisito exacto | Razón / impacto | Evidencia faltante |
|---|---|---|---|
| EXT-01 | Copia autorizada de SIU-Toba 3.4.3 y 3.5.2 con licencia, contratos ABI/CLI y una instalación anonimizada con configuración y extensiones | Imposible comparar semántica real de extensiones/metadata sin fuente y entorno autorizados | Diff diferencial autorizado por versión y extensión |
| EXT-02 | Instalación Guaraní de prueba con versión declarada, API/DB anonimizada y fingerprint de esquema | No se puede validar `/rest v1/v2` más allá de contratos públicos | Corpus sintético y resultados por versión |
| EXT-03 | Documentación autorizada de los wikis/specs con hash y permiso de uso | Evita inferir contratos de páginas no licenciadas | Autorización escrita del titular |
| EXT-04 | Permiso escrito de SIU para redistribuir paquetes `siu/*` y `siu-toba/*`, textos de licencia y acceso de solo lectura | 12 paquetes sin licencia están `LICENSE_BLOCKED` | Licencias y autorización de redistribución |
| EXT-05 | Autorización del titular de copyright para el código propio `siu-toba-node` (hoy UNLICENSED) | Bloquea distribución legal del runtime Node | LICENSE/NOTICE firmados |
| EXT-06 | Manual o muestra autorizada sin datos personales con SHA256 de layouts Araucano 0/1/2/3/13 y catálogos de códigos | No se inventan formatos de exportación | Muestra autorizada y hash |
| EXT-07 | Contratos/versionado y DB anonimizada para Wichi, Mapuche y Pilagá | Versión desconocida debe bloquear escritura | Esquemas y contratos por producto |
| EXT-08 | Contrato de firma electrónica, perfil criptográfico, certificados de prueba y HSM/sandbox | No se fabrica formato de firma | Contrato y sandbox autorizado |
| EXT-09 | Metadata SAML/OIDC, claims/scopes, credenciales de prueba y entorno autorizado | No se valida SSO real | Config del IdP y entorno no productivo |
| EXT-10 | Tarifa contractual real de ARK AI y sandbox con clave de prueba | C06 no medible; sólo estimación por tokens | Factura/tarifa y clave de prueba |
| EXT-11 | Decisión del titular sobre el significado de "reinicio" en B05 | Test 2/2 existe fuera del lote y la definición está pendiente | Confirmación escrita del criterio |
| EXT-12 | Acceso/verificación de imagen Node 26.14.0 (`docker buildx imagetools inspect`) y host Node 26 | Host tiene 24.16.0; gate de toolchain no verificable | Digest verificado y entorno Node 26 |
| EXT-13 | Instalación de gitleaks, trufflehog, osv-scanner y CycloneDX CLI; JDK25 activo para SBOM Java | Scanners ausentes; `java` por defecto es 21 aunque mvn y JDK25 están presentes | Binarios en PATH y SBOM Java del SHA final |
| EXT-14 | Autorización de dueño del host para limpiar/poseer `.artifacts` root y liberar `/` | `/` con 2,5 GB libres (100%) < `MIN_GB=12`; bloquea gates pesados | `chown`/limpieza autorizada y `df` por debajo del umbral |
| EXT-15 | Extensión `wsf`, captura de instalación original para c51, phpDocumentor 2.9.1 para c26 y rama "Error Inesperado" del REST Toba | Paridad CLI/REST incompleta sin esas fuentes | Capturas y entorno autorizado con hash |

Nota: EXT-11 es la única decisión que depende directamente del titular para trabajo interno; el resto son insumos legítimos externos. Mientras persistan, el cierre máximo es **DONE_INTERNAL** con perfiles validados explícitamente, nunca paridad universal.

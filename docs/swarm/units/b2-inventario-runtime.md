# inventario-runtime
STATUS: DONE

Plan 3.2. Solo lectura + informe docs/qa/INVENTARIO-RUNTIME-B2.md: inventario completo de .java .php pom.xml gradle composer Dockerfile ENTRYPOINT JARs y CI en siu-modernization, siu-toba-modern, siu-toba-node (y otros repos propios bajo ../). Clasifica cada grupo OWNED_PORT / FROZEN_ORACLE / THIRD_PARTY_REQUIRED / LICENSE_BLOCKED, con 'git grep'-style conteos reales, y lista servicios por defecto que aun arrancan Java/PHP. No borres nada.

- Cambios: creado `docs/qa/INVENTARIO-RUNTIME-B2.md`; actualizado este estado.
- Evidencia: `find`/`rg` de inventario produjo rutas con códigos backend, PHP upstream, manifests, Dockerfiles y `.github/workflows/ci.yml`; salida numerosa truncada, sin conteo total verificable.
- Pendiente: conteos tracked exactos, inspección de licencias/dependencias/CI y comprobación de repos hermanos y grafo de servicios.
- Estado del inventario: PARTIAL; repos no inspeccionados quedan BLOCKED_EXTERNAL. No se inició servicio ni se declaró compatibilidad.
- Checks: no ejecutados; brief restringe checks baratos y no hubo acceso a comando comprobable tras salida truncada.

Resumen final:
Archivos cambiados: `docs/qa/INVENTARIO-RUNTIME-B2.md`; `docs/swarm/units/b2-inventario-runtime.md`.
Evidencia: `find`/`rg` de inventario; salida real mostró rutas Java/PHP, `backend/Dockerfile`, `backend-node/Dockerfile`, `backend/pom.xml` y `.github/workflows/ci.yml`, sin conteo total disponible.
Checks: no se ejecutaron.
Pendiente: conteos tracked reproducibles, inspección de licencias/dependencias y verificación autorizada de repos hermanos y servicios por defecto.

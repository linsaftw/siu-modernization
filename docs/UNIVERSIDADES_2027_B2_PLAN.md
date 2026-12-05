# Universidades 2027 — B2: cierre técnico, modernización e instalación
**Fecha:** 2026-12-04 (Argentina) · **Dirección:** Juan Cruz Linsalata (LinsaFTW)  
**Entrada:** snapshot `siu-modernization-fuentes-20261204-eabba54.tar.gz` + informe de sesión adjunto.  
**Repos:** `LinsaFTW/siu-modernization` y, si están presentes/autorizados, `siu-toba-node`, `siu-toba-modern`.  
**Mandato:** terminar lo pendiente, no comenzar otro rewrite ni crear otro prototipo paralelo. Documento subordinado a los contratos/criterios de los planes originales, actualizado con los hallazgos B2. Ninguna publicación, envío, conexión a producción o tratamiento de datos personales reales implícitos.

## 0. Objetivo final y reglas de honestidad

Entregar un release autocontenido, moderno, liviano y verificable, con un solo stack operativo de **TypeScript/JavaScript + Node.js + Fastify + PostgreSQL + React/Vite**. Adoptar una interfaz propia, familiar, accesible, responsiva y rápida, sin clonar interfaces propietarias. Los usuarios deben poder realizar sus mismas tareas, aprovechar nuevas herramientas docentes, reducir papeleo y utilizar los datos existentes en las versiones efectivamente soportadas, sin pérdida ni modificación arbitraria de reglas académicas.

- **DONE_INTERNAL** = todos los criterios controlables de este documento verdes en el mismo SHA, instalador limpio, evidencia reproducible, cleanup completo y dossier. Es el objetivo de cierre del /goal.
- **BLOCKED_EXTERNAL** = compatibilidad con un sistema SIU real sin acceso autorizado a código/contratos/BD/entorno/credenciales o licencia adecuada. Identificar producto, versión, contrato, pruebas faltantes, responsable y solicitud exacta. No usar este estado para saltarse trabajos controlables.
- **DROP_IN_VALIDATED(version, profile)** = instalación y actualización ensayadas sobre copia autorizada, anonimizada, de la versión indicada, con DB, API, identidad, personalizaciones, migraciones y rollback validados. No existe esta evidencia en el snapshot y no puede declararse por analogía.
- Objetivos no negociables: integridad de datos, contratos, autorización, aislamiento, licencias, recuperación, reproducibilidad. No afirmar que se sustituyó Guaraní, Araucano, Mapuche, Wichi, Pilagá u otros productos cerrados porque se cubra una demo independiente.
- Los ahorros de tiempo docente son hipótesis hasta medición humana; reducción de RAM reportada no equivale a reducción demostrada de presupuesto o personal. Demostrar una tarea completa con revisión y correcciones incluidas. Open source del código propio cuando se autorice publicar; no redistribuir código de terceros sin licencia.

## 1. Auditoría de partida: qué preservar y qué falta

El snapshot es fuente, no checkout limpio: sin .git, sin informes brutos completos, sin repos hermanos, incluye cambios locales posteriores al último resultado registrado. La sesión reporta resultados, no son ejecuciones independientes de este auditor. Antes de modificar, verificar la realidad local: SHA, status, archivos no trackeados, worktrees, commits de workflows y todos los resultados originales en .artifacts. **No resetear cambios de otros agentes.** Comparar con esta lista y eliminar tareas ya demostradas.

| Componente | Evidencia | Acción |
|---|---|---|
| Node | 15 módulos: acceso, araucano, catálogo, compat, factory, inscripción, interop, knowledge, notas, pagos, planning, preinscripción, simulador, tablero, tickets. Fastify/pg/Ajv/Pino/bcryptjs. | Preservar. Cerrar regresiones y runtime real. |
| Frontend | React/TS/Vite, 225 tests reportados, 231 E2E reportados sobre SHA anterior 88ccad8. | Preservar. Nuevo CSS y e2e/a11y-teclado.spec.ts sin evidencia final. |
| Pruebas | docs/EVIDENCE.md: 799 backend (107 archivos), 225 frontend (20 suites), 180/180 comparaciones contra demo Java interna, typecheck verde; .vitest JSON del snapshot solo contiene 3 tests/2 archivos. | Recuperar logs completos y redo final; no confundir equivalencia interna con Guaraní oficial. |
| Legacy Java | 227 archivos .java: 163 main, 64 test. Runtime Spring Boot sigue como app predeterminado; Maven permanece en scripts/CI. | Retirar **runtime y dependencia operativa**, portar capacidades que falten; conservar oráculo legado congelado para contraste. |
| BD | 22 migraciones históricas en backend/ y V1500/V1510 Node; Node main.ts no migra; Dockerfile Node no instala SQL. | SQL canónico, runner, upgrade, backup/restore y preflight real. |
| Toba | Repos hermanos no incluidos. Informe: Node 85/85 unit; CLI 0/65 equivalencia; PHP candidato 208/208 comparaciones parciales. | P0: localizar repos, comparar ABI/CLI y reconstruir diferencias. |
| B, C, D | Módulos y pruebas implementados; docs/qa/PLAN-BCD.md, CASOS-BCD-2026-12-04.md registran entregables, algunas páginas obsoletas. | No recrearlos. Completar trazabilidad y flujos comprobables. |
| Recursos | docs/benchmarks/RESULTADOS-FINAL-2026-12-04.md informa 707→236 MB pico RSS (−66,6%), 15s, lectura catálogo, Java vs Node compartiendo PG. | Comparabilidad controlada, microbench de 1s, decommission stack viejo. |
| Instalación | docker-compose.yml app Java; docker-compose.node.yml override aditivo, nginx apunta app:8080. Makefile default verify y CI Maven. | Fix default Node, no levantar dos backends. |
| Evidencia | docs/PROJECT_STATE.md, STATUS.md, README y docs/EVIDENCE.md no siempre coinciden; histórico 300/302 pruebas Java, casos E2E 144/150/231 en contextos diferentes. | Reconciliar con inventarios SHA y logs exactos. |

**Fuentes a consultar antes de asignar tareas:** docs/GOAL.md, docs/GOAL-ULTRALIGERO.md, docs/SPEC.md, docs/qa/PLAN-A.md, docs/qa/PLAN-BCD.md, docs/CONTRACTS.md, docs/OWNERSHIP.yml, docs/sources.yml, docs/COMPATIBILITY.md, docs/qa/MAPEO-*.tsv, docs/adr/0016*, 0017*, 0018*, 0019*, 0020*, 0021*, docs/SECURITY.md, docs/STRIDE.md, .claude/, CLAUDE.md. Si la rama local ya avanzó, actualizar el estado, no sobrescribir soluciones.

## 2. P0 inmediato — Docker, restos de sesiones y desarrollo eficiente

**Hallazgos concretos del snapshot**
- `scripts/dev.sh` arranca/compila y ejecuta down/remove-orphans + borrado de volumen en rutas E2E. `scripts/diff/nodo.sh` también recicla el stack. Compose base tiene `restart: unless-stopped` para db/app/web.
- `Makefile` y `scripts/db/test-db.sh` usan locks diferentes: siu-heavy.lock y heavy.lock bajo ruta absoluta del disco. No garantizan exclusión; son poco portables.
- Test PG usa nombre siu-test-pg; revisar etiquetas, propiedad, redes, imagen digest y colisiones. Revisar el fallback de DATABASE_URL para test y `scripts/db/prepare-run-db.mjs drop`: un regex de nombre NO acredita permiso de borrado.
- `scripts/demo/instalar-limpio.sh` contiene trap con `kill "${PID:-0}"`: PID=0 señala al grupo del proceso. Corregir antes de ejecutar.
- Informes mencionan miles de artefactos compilados/versionados; no se confirma su propiedad a partir de tar. Verificar git ls-files para dist*, .vitest, logs, screenshots generadas y artefactos antiguos. Conservar evidencia seleccionada, no basura.

### 2.1 Diagnóstico en la computadora del usuario (un owner, antes de oleadas)
Ejecutar en el host LOCAL donde se usó Docker, no asumir que notificación significa crash; capturar diagnóstico acotado:
```bash
docker context ls
docker info
docker compose ls -a
docker ps -a --format '{{.ID}} {{.Names}} {{.Status}} {{.Labels}}'
docker system df -v
docker stats --no-stream
ps -eo pid,ppid,etime,stat,rss,args | grep -E 'dockerd|containerd|compose|siu|vitest|playwright'
```
Filtrar recursos por proyecto/labels y repos, inspeccionar restart count, policy, State.Health, OOMKilled, ExitCode, mount, puertos, owner. Revisar docker events en intervalo **cerrado** (--since y --until) y logs acotados; journalctl del servicio pertinente (systemd de usuario/rootless o sistema) cuando aplique. Correlacionar timestamps con notificaciones/locks, detectar múltiples contextos/daemons, reinicios por falta de RAM, watchers o procesos huérfanos. No matar Docker, alterar sistema de usuario ni reiniciar daemon como remedio especulativo. Registrar diagnóstico/causa/fix/evidencia antes/después.

### 2.2 Limpieza precisa
1. Inventariar primero `git status --short`, worktrees, locks activos y manifests de runs. Si no se puede demostrar ownership, no borrar. Preservar commits, archivos no trackeados del usuario, datos y volúmenes de demo útiles.
2. Detener contenedores y procesos **identificados** del proyecto que ya no se usan. Cleanup solo de containers, redes, databases y volúmenes sintéticos explícitamente propios, sin mount real; no `docker system prune -a --volumes`, `docker volume prune`, `killall`, `git clean -fdx`, rm indiscriminado, ni borrado de recursos ajenos. Mantener caches e imágenes reutilizables.
3. Si un cleanup revela datos desconocidos, registrar y preservar. Un test que no permita comprobar owner debe fallar cerrado. Limpiar temporales .artifacts obsoletos mediante manifest/retención, no eliminar gate logs necesarios.
4. `git rm --cached` únicamente para rutas generadas verificadas; completar .gitignore para dist*, .vitest, reports/caches locales correctos. No modificar contenido de otros agentes; no borrar lockfiles npm. Separar evidencia curada de artefactos pesados.
5. Antes del cierre, comprobar cero workers huérfanos y cero contenedores temporales propios en ejecución. Si el usuario tenía una instancia de demo persistente, preservarla salvo que sea desechable identificada; distinguir dev/production/demo/test en estado.

### 2.3 Control de ciclo de vida
- Un orquestador único para Docker, migraciones, pruebas de integración, benchmark, build pesado. Un lock común y reentrante para Makefile y scripts: resolver desde git common dir/workspace real, configurable, sin ruta específica a disco. Mutex de host cuando los worktrees comparten puertos/DB. Identificar PID, comando, SHA, run id y cuándo expiró; nunca borrar un lock activo.
- Un PG17 reutilizable por lote. Etiquetas de owner/proyecto/run, DB sintética aislada por test/suite, password local no reutilizable; cada worker tiene DB independiente. Compartir instancia no implica compartir datos. El helper valida host, contexto, nombre exacto del manifest, owner, rol y marca sintética; nunca usar DATABASE_URL real como fallback de borrado. Test containers no reinician automáticamente.
- Un `up` y un `stop` por lote completo; down solo para recursos descartables al cierre cuando esté justificado. Ningún subagente lanza Docker por su cuenta, ni watcher persistente. Procesos Node/Playwright: trackear PIDs que realmente se iniciaron, validar antes de señalar; cleanup idempotente en EXIT/INT/TERM, salida original preservada; no kill 0. Evitar polling abusivo, compilación doble y servicios duplicados.
- Reutilizar dependencias, browser cache, imágenes y build por hash del lockfile + fuentes. Unit tests puros sin Docker. Usar límites de procesos/DB, worktrees y concurrency de Vitest/Playwright adaptados al host. Si RAM se agota, encolar trabajo; no chocar por exceso de agentes.

## 3. P0 — Consolidar JavaScript/TypeScript y camino de instalación

### 3.1 Arquitectura de destino
Conservar Node/TS estricto ESM y versiones fijadas verificadas (el repo declara Node >=26 y documentación/digest de 26.14.0: confirmar disponibilidad antes de usar), Fastify, pg, Ajv, Pino, React/Vite estático, PostgreSQL 17. Un monolito modular y una DB; en producción servir frontend compilado desde mismo origen bien configurado (preferir stack existente nginx ligero o servir estático seguro desde Node; no dos servidores Node). No meter Bun, Deno, framework distinto, Redis, ORM pesado, microservicios ni modelos locales por gusto. ADR si cambia compatibilidad/rendimiento. ARK AI remoto opcional; offline default. No convertir SQL/CSS/YAML/shell por literalismo. Usar cryptografía/bibliotecas autorizadas y mantenidas; no reimplementar firma electrónica, autenticación institucional o algoritmos propios sin contrato y pruebas.

### 3.2 Trabajo por archivo/sistema
- `docker-compose.yml`: sustituir app runtime por backend-node build; conservar nombres/URLs de servicios/ports contractuales y health checks. Adaptar `docker-compose.node.yml` a compatibilidad transitoria o retirarlo documentadamente; Java en un perfil explícito de oráculo, no dependencia por defecto. `deploy/nginx.conf` debe enrutar API a Node; mismos paths, cookies, tipos, headers; límites y caching sólo donde corresponda. Verificar estáticos, history fallback, traversal/symlinks y rutas URL. `scripts/e2e/servir-stack-node.mjs`: servidor dev-only, validar decode y path boundary/realpath; eliminarlo del camino productivo.
- `backend-node/Dockerfile`, `main.ts`, config: empaquetar migraciones e instalador, startup sin compilación innecesaria, secrets por env/file, no credenciales demo en production, fail-fast ante config insegura. Health live sin DB, ready verifica DB y versión migraciones; shutdown drena HTTP y pool; rootless cuando viable, imágenes versionadas. Node debe funcionar sin JDK/PHP instalado.
- `Makefile`, `scripts/dev.sh`, `.github/workflows/ci.yml`, README, `scripts/compat/generar-rutas-guarani.sh`, `scripts/demo/instalar-limpio.sh`, `scripts/diff/nodo.sh`: Node default, CI tests/build sin Java, retirar ruta SDKMan hardcoded; comparación Java exclusiva reproducible con baseline congelado. Integración y E2E apuntan a la misma distribución Node, no dev proxy alternativo como sustituto.
- Inventario completo de `.java`, `.php`, Maven/Gradle/Composer, imágenes, JAR ejecutables, CI, ENTRYPOINT, transitive deps, scripts, módulos externos en cada repo propio. Clasificar OWNED_PORT / FROZEN_ORACLE / THIRD_PARTY_REQUIRED / LICENSE_BLOCKED. Para OWNED_PORT, portar comportamiento que falte y testear antes de eliminar runtime anterior. No eliminar test oráculo; preservar histórico/commit referencia. Para terceros, usar protocolo oficial/adaptador externo aislado con versión documentada si requerido.
- Al terminar, `git grep`/inventario y smoke sobre entorno sin JDK/PHP, comprobar grafo de servicios, procesos, SBOM y rutas; no declarar toda la organización migrada por haber cambiado una imagen. No portar trabajo ya implementado equivalente.

### 3.3 BD/migraciones
Mover/centralizar las 22 migraciones históricas SQL desde backend/src/main/resources/db/migration (verificar ruta real) byte a byte, registrar hashes/checksums Flyway y versiones aplicadas; incluir V1500/V1510 Node. No editar migraciones ejecutadas ni instalar dos veces. Portar soporte de migraciones de `backend-node/tests/soporte/dbAislada.ts`, `scripts/db/upgrade-preflight.sh`, `scripts/db/upgrade-qa-v601.mjs`, demo, diff, CI a fuente canónica independiente de Java.
- Runner Node pequeño: orden, historia versionada, compatibilidad con Flyway schema_history y checksums reales (no inventar algoritmo; validar con fixtures autorizadas), transacciones cuando válidas, advisory lock, error explícito ante huecos/checksum mismatch, no reparación automática destructiva. Roles separados runtime/migrator, privilegio mínimo. Pruebas de instalación limpia, reaplicación idempotente, crash/fallo parcial, concurrencia de runner, downgrade bloqueado, bad checksum y schema incorrecto.
- Preflight por versiones, tablas, constraints, índices, secuencias, vistas/funciones, extensiones, collation/encoding/timezone, relaciones, datos, permisos y versionamiento. Preservar registros e IDs existentes, cardinalidades y transacciones. Evaluar casos heredados V204/V402 y V601/V602, V1500/V1510; reportes de hash de V601 sintéticos y counts no certifican datos arbitrarios. Comparar hashes deterministas, nulls, secuencias, audit trail, invariantes y permisos antes/después.
- Backup consistente con pg_dump validado y restore a base nueva aislada; verificar checksums y restore smoke. `make restore-demo` hoy placeholder exit 3; implementar backup/restore real con guardas, opción no destructiva por defecto. Rollback debe ser recuperación desde backup + reinstalación compat, no revertir SQL a ciegas. No alterar producción ni conectarse a DB no autorizada.
- Perfiles por versión; import/export reversible y esquema detectado antes de tocarlo. Si DB desconocida, **NO MIGRAR** y emitir preflight explícito. Demostrar install limpio/upgrade sintético/rollback, luego listar documentación necesaria para piloto real.

### 3.4 SIU-Toba y multiversión
Localizar `../siu-toba-node`, `../siu-toba-modern` (si existen); verificar Git provenance, remotes/SHAs, licencias por archivo/subrepo, v3.4.3 y v3.5.2. No re-clonar o publicar repos no autorizados. Informe indica 0/65 matches CLI, revisar qué compara harness: exit code/stdout/stderr/archivos/efectos DB, normalizaciones justificadas, errores exactos y entorno. No contar scaffold como equivalencia.
- Priorizar inventario de símbolos/CLI/rutas, metadata/proyectos, persistencia, seguridad/sesiones/roles, UI ext, REST y extensiones. Implementar faltantes con TS/JS y comparar diferencialmente en fixtures de cada versión. Verificar CLI 65/65 o equivalencia de todos los casos legítimos después de validar denominador; no suprimir discrepancias relevantes. Usar PHP **solo** como oráculo autorizado; consumidores que necesitan ABI PHP dinámico deben quedar como integración externa explícita/perfil compatible, no emular por falso contrato.
- Guaraní 3.x: usar contratos v1/v2 documentados (39 + 44 operaciones en inventario) y ejemplos validados. Tests de method, path, headers, encoding, status/error, auth, paginación, idempotencia y payload por versión. Araucano: layout provisional no equivale a formato oficial; distinguir export sintético de homologado. Wichi/Mapuche/Pilagá/adaptadores, idem. Firma/HSM, SSO/SAML/OIDC, certificados, personalizaciones y procesos administrativos requieren contrato/entorno autorizado. No asumir fuentes cerradas disponibles.
- `docs/COMPATIBILITY.md`: matriz producto/versión/operación/esquema/auth/personalización/evidencia/status, etiquetas VERIFIED / PARTIAL / BLOCKED_EXTERNAL; generar adaptadores configurables sólo para contratos comprobados. Cualquier nuevo gap propio debe cerrarse; gap externo registrar con solicitud precisa. Sin copiar visualmente identidades oficiales.

## 4. P1 — Completar pilares originales sin duplicar trabajo

Restablecer matriz contra docs/SPEC.md y docs/qa/PLAN-BCD.md. Identificar requisito, flujo, fuente/versión, test (nombre exacto + ruta), resultado, SHA/log y owner. Verificar mapeos A/B/C y frontend/E2E; reportar tests únicos vs multiplicación por viewport/parametrización; no rebajar conteo ni reemplazar prueba funcional por grep de archivo. Cerrar cada caso controlable. 

### A. Modernización SIU
- G01–G07, A01, W01–W03, E01, AI01, según definiciones de SPEC; acceso/recuperación/CSRF/invalidez sesiones, catálogo, preinscripción, inscripción/cupos/lista de espera, notas/actas/exportaciones, interoperabilidad, tablero/simulador, pagos sandbox, tickets. Verificar flujos alumnos/docentes/gestión y transiciones negativas, no solo vistas. Cerrar bugs públicos reproducibles con fuente → fixture → regresión → fix → evidencia.
- G03: 100 solicitudes concurrentes al último cupo, éxito exactamente uno, cero sobreventa, lista y DB invariantes, reintentos/idempotencia y aislamiento. Confirmar suite específica además de totals.
- Accesibilidad 360/768/1440, WCAG 2.2 AA por checks automáticos + keyboard real en Playwright, foco visible, labels, contraste, tamaño/destinos, navegación y skip-link. Nueva regresión e2e/a11y-teclado.spec.ts y CSS sin ejecución final confirmada; revisar solapamiento salto/header a 768, reejecutar varias veces sobre SHA final y full suite. Sin ocultar elementos, bajar estándar o excluir rutas para aprobar. UI original y familiar (no copia propietaria).
- Compatibilidad versiones en A sin vulnerar licencia; pagos y firma sólo sandbox, nunca transacción real. No publicar branding engañoso.

### B. Tableros y planificación institucional (B01–B06)
Reusar planning/tablero/simulador y sus fixtures. Revisar import CSV/preview/errores/duplicados, cohortes (fixture 72/100; distinguir desconocidos), definiciones de retención y denominadores, B02 stale/as-of/historia/filtros/export, B03 RBAC/XSS y ámbito, B04 reinicio y hash, B05 escenario/supuestos sin doble conteo ni extrapolación, B06 flujo E2E. Supresión k<5 y complementary suppression; evitar deducción mediante filtros sucesivos, permisos y export equivalentes. El tablero no presume fraude, incumplimiento docente ni reducción de personal; revisión humana, datos sintéticos, trazabilidad y estimación de horas reales por tarea.

### C. IA docente compartida y conocimiento (C01–C06)
Reusar knowledge y platform/ai. Verificar ingesta de corpus sintético y fuentes citables/licencias/ediciones, alcance global vs por institución/docente, ACL **previo** a retrieval y cache, retracción/reindexación, conversación y memoria privada opt-in, contribuciones revisadas a conocimiento compartido (no aprender de conversaciones privadas sin autorización), citas y abstención, quotas/costos, auditoría y borrado. Resumen de literatura no reemplaza el trabajo científico original. Demostrar flujo consulta → fuentes → respuesta → revisión/corrección, distinguir hechos e incertidumbre. ARK AI vía vars de entorno (ver ADR 0018 y código lite/flash/pro), offline default; mocks locales HTTP, timeouts/budget/circuit breaker/SSRF/DNS redirect, errores, fallback que no invente citas. No exponer API key, prompt privado o PII; solicitud real sólo opt-in autorizada, fixtures sintéticos, límite de gasto.

### D. Fábrica automatizada de mejoras (D01–D06 / AI01)
Reusar factory y tickets, CLI JSONL y panel ya implementados. Validar DAG/leases/locks, ownership y symlink/path traversal, allowlist, salida/estado, test rojo inicial comprobado → fix real → test verde → revisión independiente → diff/PR simulado local, presupuesto, abort/reintentos, detección de secretos, SBOM/licencias, aislamiento. Ejecutar flujo completo contra repositorio fixture desechable; no enviar PR, publicar ni conectar tickets reales. Confirmar que el pipeline no falsea test rojo/verde y que no altera aserciones para pasar. Ingreso datos no confiables no dicta acciones de herramienta, prompt injection ni exfiltración. Retirar documentación anterior que afirma que no hay UI o rutas si ya existen.

## 5. P1 — Scripts operativos y DX

No construir otra capa de wrappers sin necesidad: simplificar Makefile y scripts existentes, un owner, comandos pequeños e idempotentes. Implementar interfaz documentada y verificar cada target (nombres objetivo, adaptar alias conservando compatibilidad):
| Comando | Contrato |
|---|---|
| make doctor | versiones realmente soportadas, RAM/disco, Docker opcional para unit, contexto/ports/secret config; no cambios |
| make install-demo | un comando desde checkout limpio: dependencias/build, migración y fixtures sintéticos, arranque, URL y credenciales demo explícitas no prod |
| make demo / make start | arrancar/reutilizar stack Node, health/ready, sin resets |
| make prod | validar config real, no seeds, preflight/migrator separado, TLS/infra guía; no despliegue externo |
| make status / make stop | ver y parar sólo stack propio (conservar DB), listar servicios y salud |
| make test / make verify-batch / make verify | test unit sin Docker / integración completa agrupada / gate final Node, frontend, E2E, compat |
| make bench | microbench 1s repetible, resultados máquina-legibles, fixtures sintéticas |
| make backup-demo / make restore-demo / make upgrade-preflight | backup comprobado/restore aislado y validación previa sin tocar datos reales |
| make clean / make clean-temp | dry-run por defecto + limpieza explícita del scope propio; preservar caches/DB salvo intención clara |
| make evidence | compilar manifest verificable del SHA, logs, checksums, resultados y capturas, sin secretos |

Npm ci sólo cuando lockfile/caches lo requieren, CI instala limpio y valida lockfile. No bajar herramientas en cada agente, no duplicar transpilers/JDK. Benchmark y gate usan misma instancia test PG pero DB por run y ejecución pesada serializada. `make verify-batch` hace checks estáticos, unit tests, integraciones, E2E, seguridad y logs, sin apagar/encender entre fases. Comparador legado separado con baseline autorizado y parada al terminar. Tests no modifican fuente. Comandos reproducibles con rutas relativas y manejo de señales. Verificar shell syntax, permisos ejecutables, timeouts y logs.

## 6. P1 — Pruebas finales y benchmarks ultracortos

### Gate final (mismo SHA, checkout limpio)
G0: status, licencias, seeding y preflight, toolchains exactos, secret scan, lock owner, grafo Node-only.  
G1: npm ci/typecheck/build/lint real (si configurado), unit y Vitest backend/frontend.  
G2: integración PG real, compatibilidad interna/diferenciales, migrador y restore, G03, RBAC multitenant/privacidad.  
G3: mismo artefacto distribuido, instalación un comando, Playwright + axe en 360/768/1440, flujos BCD y AI01, teclado/regresión repetida.  
G4: microbench, recursos, seguridad/SBOM, QA docs y limpieza final. 

Capturar comando exacto, versión host/DB/Node, SHA+dirty=false, exit code, duración, counts passed/failed/errors/skipped, JUnit/JSON por gate, report hashes, fixture seed, recursos, entorno y criterios. No truncar logs esenciales ni proclamar éxito por un `echo exit=0` posterior al fallo. pipefail y propagación de status. Cada fallo → raíz, cambio limitado, nueva prueba cuando falta, integración por cluster, repetir lote completo en SHA final. No saltar tests, falsificar, debilitar aserciones o testear solamente el fix. Tests previos pueden migrarse si se demuestra desajuste con contrato, con review y equivalencia. Mantener cobertura inicial y target de >=90% ramas críticas verificadas (medir, no asumir). Para no inflar umbrales exigir cobertura de invariantes y riesgos, identificar excepciones justificadas; si plan original tiene umbral más estricto, conservarlo.

### Microbench estilo usuario
- Usar k6 si ya disponible; si no, herramienta Node ligera con temporización monotónica, sin añadir runtime pesado y con metodología verificable. Warmup breve 1–2s **no medido**; ventana medida 1s por escenario, repetir 5 veces, mediana y rango. 10/100/500 VUs según caso, errores/requests y p50/p95 si muestra válida; p99 sólo si N suficiente. Un spike exacto de 100 solicitudes para G03 verifica invariantes, no sólo latencia.
- Lecturas de catálogo, acceso seguro con fixtures, escritura inscripción, endpoint tablero representativo; mantener scope realista. Igual fixture, dataset, hardware, versión DB, configuración pool, auth, código de respuesta y concurrencia. Comparar Java baseline vs Node **secuencialmente** para evitar interferencia, sin Docker reciclando por iteración. No medir fixtures distintas ni llamar throughput capacidad sostenida.
- Medir RSS/PSS idle/peak por servicio, cgroup y DB/CPU, imagen/disco sin caches infladas, tiempo de verificación full equivalente, latencias y errores. Registrar limitaciones por ventana de 1s. Referencia anterior: 707 vs 236 MB; 10VU RPS 2412 vs 3396; 100VU 4062 vs 3478; 500VU 3463 vs 3489. No afirmar victoria universal; objetivo original −50% RAM/tiempo de verificación con carga equivalente, corregir regresiones de rendimiento justificadas con evidencia. Comparar Java 266s y Vitest 22s con set diferente no valida objetivo full. 
- No ejecutar stress de 1–2 minutos por defecto. Si se necesita evaluación sostenida para producción, documentarla como prueba externa/especial opcional, no inflar microbench. No bloquear por imposibilidad de comparar baseline externo, pero sí por benchmark interno faltante. No emitir SLO universal ni estimación presupuestaria a partir de 1s.

### Seguridad del release
STRIDE y H1–H7 ya documentados: rastrear tests y resultados de SSRF/redirect/DNS ARK, prompt injection, PII, auditoría, scopes/roles, tenants, CSRF/sesiones, rate-limit, tokens, XSS/SQL, secretos, paths, backup/restore. Probar cierre sesiones expiradas (401), access denied CSRF (403), no datos cruzados, limites, logs redactados. QA de deps producción vs dev, CycloneDX SBOM, npm audit/OSV/gitleaks u herramientas disponibles verificables; no afirmar 0 vulnerabilidades si scanner no pudo consultar DB, fijar/registrar riesgo y no liberar críticas/altas sin resolver. Auditar licencias de código/componentes y fuentes; ausencia licencia no es permiso. Bloqueos externos documentados. Mantener scope seguro y revisión humana previa a cualquier acción externa.

## 7. Workflow de Claude y continuidad

Organizador: antes de asignar, construir DAG y plan de ownership. Subagentes nativos/workflows permitidos, sin tope fijo de 20/50 para trabajos independientes; colas dinámicas por RAM/CPU y límites reales del proveedor. Un solo owner de tareas pesadas, no confundir agente con contenedor. Cada agente declara alcance, archivos ganados, dependencias, resultado, pruebas escritas y riesgos; no ejecutar Docker ni suites salvo owner. Nada de reiniciar repos o bucles de spam.

1. Oleada 0: host diagnóstico/limpieza + auditoría SHA/working trees y contratos, retorno rápido; infra DB/Docker tiene owner único.
2. Oleada 1 (difusión): owners por Node runtime+DB, scripts/DX, Toba CLI/ABI dividido por área, compat/licencias, A regressions, B+C+D e2e/seguridad, documentación. Todos implementan y escriben tests en paralelo, en worktrees; interfaces/migraciones ya acordadas. Sin probar por edición.
3. Oleada 2: integrar dependencias topológicas y resolver conflictos sin perder cambios; ejecutar un batch de gates usando stack reusable. Paralelizar tareas livianas independientes, agrupar fallos por raíz; fixes en worktrees si hace falta.
4. Oleada 3: un batch final en checkout limpio, microbench, dossier, limpieza y cierre. Sólo repetir si falla gate o cambia SHA. No volver a compilar por cada revisión documental si hash del artefacto inmutable y gate evidencia lo permite; asociar prueba y artefacto al release exacto.

Actualizar CLAUDE.md (resumen breve de trabajo obligatorio), .claude/rules (testing, Docker lifecycle, migration/compat, PII/security, docs), .claude/agents y skills actuales sólo si mejoran consistencia; preservar configuraciones útiles. Hooks livianos de protecciones, no disparar Docker/test por cada tool/edit; nada de loops en Stop hook. Guardar en docs/PROJECT_STATE.md: fecha, SHA, etapa, ownership/DAG, comandos, resultados con links a artifacts, pendientes/blocked, siguiente operación concreta. Actualizar docs/OWNERSHIP.yml, docs/STATUS.md, ROADMAP, docs/PROJECT.md, README, ADRs, EVIDENCE, COMPATIBILITY, BENCHMARKS, SECURITY, LICENSES, DELIVERY, DOSSIER, PRESENTACION, UI/ACCESIBILIDAD según cambios; reconciliar ADR 0018 duplicado con referencias sin romper historial. Un runbook de incidencias Docker, política de temporales y recursos, matriz por versión y tabla de test→evidencia. No guardar secretos ni prompts privados en memoria/repo.

## 8. Checklist de aceptación /goal

Marcar PASS sólo con enlaces a artefactos reales. Toda casilla interna debe estar resuelta, no “implementada pero sin ejecutar”:

- [ ] Inventario actualizado, cambios locales preservados, repos autorizados/ADR/contratos revisados.
- [ ] Causa de Docker diagnosticada en host, locks unificados, una sesión DB por batch, sin loops ni procesos temporales; cleanup seguro y probado.
- [ ] Node único runtime normal, CI/Makefile/Compose/nginx/default sin JDK/PHP, SQL independiente de Java, instalación desde cero sin dependencia legada.
- [ ] Capacidad propia restante de Toba/CLI/ABI portada/validada; baseline histórico aislado; diferencias externas explícitas por versión.
- [ ] Fresh install, upgrade fixture, preflight/rollback/restore, pérdida cero demostrada en datos de prueba, health/ready, UI/API.
- [ ] Gates backend/frontend/E2E completo sobre release exacto, regresión a11y resuelta, cero fallos y skip injustificados, contratos/tenant/G03.
- [ ] A, B, C, D + AI01 integrados: flujos reales sintéticos, fábrica red→green local, ARK opcional y seguro.
- [ ] Benchmark 1s repetible, registros de recursos comparables, cobertura, SBOM, licencias, secretos y riesgos mitigados.
- [ ] Dossier de demo, capturas, repos/SHAs, cambios B1→B2, runbook, matriz y manifiesto de evidencia, archivos temporales fuera del Git.
- [ ] Identificar todo BLOCKED_EXTERNAL con prueba que falta, motivo, quién autoriza, petición técnica exacta. No declarar DROP_IN_VALIDATED sin probar el perfil.

**Salida final al dueño (sin envío externo):**
1. Estado DONE_INTERNAL o NOT_DONE, compat por perfil; SHA de cada repo, cambios, pruebas (pasadas/fallidas/no ejecutadas y por qué).
2. `make install-demo` instrucciones exactas que realmente funcionaron; URL, requisitos y modo stop/clean, demo con datos sintéticos.
3. Tabla antes/después de recursos/performance con método; evidencia y capturas; lista de CLI/APIs/versiones.
4. Lista de bloqueos externos para SIU y universidad: acceso/licencia/copy anonimizada/contratos/integraciones/validación, checklist de piloto.
5. Dossier B2 listo para presentar: más herramientas docentes y de gestión, experiencia moderna de alumnos, reducción medible de consumo, metodología y límites. No prometer ahorro de horas, seguridad absoluta ni sustitución oficial no demostrada.

Si un gate falla, arreglar causa y continuar. Si sólo quedan bloqueos externos identificados y todos los gates internos verdes, cerrar /goal como DONE_INTERNAL, no mantener loops infinitos esperando terceros. No publicar, enviar ni desplegar producción.

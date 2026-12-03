# SIU 2027 | mandato de ingeniería

**Autor y responsable de producto:** Juan Cruz Linsalata (GitHub: LinsaFTW). **Fecha:** 03/12/2026.  
**Objetivo:** una modernización de alto impacto del ecosistema universitario, demostrada con código, contratos y pruebas verificables. Trabajo interno, sin presentación institucional hasta revisión del titular.

## 0. Principios y alcance

- Ejecutar de principio a fin; no limitarse a recomendaciones. Maximizar velocidad de implementación por IA, calidad y reutilización. No prometer una reimplementación productiva de todo el SIU en una tarde sin demostrarla.

- Fase A: recode exhaustivo de componentes públicos cuya licencia permite modificación y distribución, con inventario completo de API/ABI, comportamiento y consumidores. Fase B: reconstrucción independiente integrada de los módulos académicos, estadísticos y gerenciales mediante especificaciones públicas y datos exclusivamente sintéticos. Fase C: migración real de módulos restringidos sólo cuando el SIU autorice acceso, modificación, distribución y pruebas. Entregar A/B ahora; registrar C como dependencia, no bloquear trabajo permitido.

- Los repositorios de propuesta y demo deben tener marca original, no parecer una versión oficial ni copiar exactamente una interfaz propietaria. Mantener conceptos y flujos, no clonar su diseño visual. Mantener derechos de terceros; no usar marca SIU para aparentar afiliación.

- No divulgar grabaciones, transcripciones, datos académicos reales, credenciales, PII, secretos ni códigos de Colab/hub privados. No scraping autenticado, fuzzing, carga o cambios de producción. No enviar mails ni contactar autoridades. No utilizar reportes de foro como prueba de fallo atribuible al core sin reproducción.

## 1. Evidencia y razones del proyecto

La conversación de 67 minutos del 03/12/2026 con Cristian Pérez Centeno (investigador/docente y gestor UNTREF) aporta puntos accionables:

- 12:04–15:10: herramientas de decisión basadas en evidencia, alineadas a planes institucionales; rectorados, áreas económico-financieras y planeamiento son interlocutores. No imponer cambios presupuestarios ni políticos desde software.

- 21:21–24:39: ejemplo de horas adicionales de oferta para evitar abandono y restricción presupuestaria. Mantener la oferta: no optimizar reduciendo comisiones, horarios o trabajo académico invisible. No tomar sus números ilustrativos como padrón exacto.

- 28:54–31:05: acuerdo institucional, objetivos comunes, no reemplazar gobernanza.

- 33:05–42:46: ya existen registros de personal, rendiciones, auditorías y evaluaciones. Mejorar interoperabilidad, evidencia, carga administrativa y detección de inconsistencias; no asumir fraude. 40:37–41:23: conciliar obligaciones con actividad/cobertura.

- 43:30–45:26 y 50:55–51:38: ofreció compartir trabajos, explorar contacto económico-financiero y facilitar plan de desarrollo; no aval oficial, no compromiso de contratar.

- 52:05–57:05: mantenimiento activo, tickets y versiones, instalaciones heterogéneas, costo de despliegue y riesgo de regresión. Ejemplo concreto de pago extranjero; evaluar con sandbox de pagos y requisitos, sin pagos reales. No convertir velocidad de crear parche en obligación de actualizar todo el campus cada día.

- 58:06–59:37 y 01:02:30–01:06:27: dificultad de acceso y cruce de datos, duplicación de tareas de reporte y errores; deseo de tableros, API y análisis de IA. Wichi ya integra varios orígenes. La solución debe complementar, no duplicar lo que funciona.

- 01:00:15–01:01:11: Juan aporta la UX que percibió como alumno, necesidad de interfaz moderna y automatización de desarrollo. 01:01:16–01:02:30: Cristian dice no haber escuchado quejas de obsolescencia, admite riesgos técnicos y recomienda interlocutores SIU.

- Usuario desea una oportunidad profesional remunerada si hay valor probado; el presupuesto preliminar de herramientas IA es USD 200, no un costo total estimado ni ahorro demostrado.

No compartir estas notas de reunión con terceros fuera de la propuesta aprobada. Usar evidencia pública siguiente para presentar resultados, no atribuirle apoyo personal a Cristian.

## 2. Fuentes oficiales y control de licencias (gate 0)

Registrar fecha, URL, tag/commit, SHA256 de archivos de contrato, licencia textual y alcance en docs/sources.yml. Comprobar vigencia en ejecución. Preferir fuentes oficiales y releases estables; no confundir rama develop con release.
| Componente | Fuente | Decisión |
|---|---|---|
| SIU-Toba | https://github.com/SIU-Toba/framework | Clonar/fork con licencia comprobada; baseline previo revisado v3.4.3 commit e7efa797e776ae82ae7f5acdadb6ed1a220110ca (corroborar). Comparar con último tag estable y fijar ambos si útil. |
| Licencia | https://github.com/SIU-Toba/framework/blob/develop/licencia.txt | Uso/copia/modificación/distribución gratuitos, conservar titulares, texto y aviso de modificaciones; revisar licencia del tag y de cada subdependencia antes de redistribuir. No relicenciar sin base. |
| Catálogo público | https://github.com/orgs/SIU-Toba/repositories | Inventariar REST, template-proyecto-toba, js-app-launcher, jwt-session, docker-php y librerías pertinentes. Inspeccionar dependientes, licencia y contribución. No asumir idéntica licencia para todo. |
| Guaraní 3.23 gestión | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/version3.23.0/instalacion_desde_cero/instalacion/gestion/linux | SVN Colab institucional; no acceso público confirmado. No es el framework Toba. |
| API Guaraní | https://documentacion.siu.edu.ar/wiki/SIU-Guarani/Version3.23.0/API_REST_GUARANI | API de integración documentada v1/v2; preservarla, no inventar endpoints de login/inscripción. |
| Swagger | https://documentacion.siu.edu.ar/apis/?spec=guarani_v2 | En auditoría previa se recuperaron Swagger 2.0 v1 (35 paths, 39 operaciones) y v2 (40 paths, 44 operaciones); recuperar de fuente y verificar versión/conteo. |
| Guaraní–Araucano | https://documentacion.siu.edu.ar/wiki/Ecosistema/circuitos_funcionales/guarani_araucano | Catálogos y exportación 0,1,2,3,13; consultar documentación versión vigente, los formatos reales y criterios del período académico. |
| Wichi | https://documentacion.siu.edu.ar/wiki/SIU-Wichi | Ya integra cubos/ETL/reportes y portal de transparencia; construir demostración complementaria. |
| Ecosistema | https://documentacion.siu.edu.ar/wiki/Ecosistema | Relevar Mapuche, Pilagá, Kolla, RHUN, Diaguita, SQ, Araí, Huarpe, SUDOCU y comunicación; fuente, licencia, contratos y dependencias por módulo. |
| Araí | https://documentacion.siu.edu.ar/wiki/SIU-Arai/Trabajo | Portal hub con permisos por institución; no asumir acceso público a proyectos. |
| SUDOCU | https://sudocu.dev/docs/1.4.22/documentacion-tecnica/quick-start-tecnico/ | Multirepo API/Inicio/Gestión/MPD/MPC; verificar repositorios y licencias, no inferir permiso de la documentación. |
| IA SIU | https://portal.comunidad.siu.edu.ar/archivo-infosiu/1224-nuevas-lineas-de-trabajo-con-inteligencia-articificial-para-2026 | MARGA ya existe; no decir que IA es novedosa para SIU. Complementar con QA y automatización controlada. |
| IA responsable | https://portal.comunidad.siu.edu.ar/noticias/1314-uso-responsable-de-la-ia | Revisar lineamientos y documentar cumplimiento. |

Buscar repositorios adicionales en los enlaces oficiales, no repositorios de terceros que contengan copias eventualmente no autorizadas. Clasificar A=fuente pública y licencia habilitante; B=contrato/documentación pública, código no verificable; C=sin acceso/licencia. Para A implementar fork real; para B adaptador independiente; C registrar gap, nunca intentar eludir restricciones.

## 3. Repositorios GitHub y entrega

Namespace propuesto: github.com/LinsaFTW. Verificar identidad con gh auth status / gh api user --jq .login, nunca imprimir token. Consultar repos existentes antes de crear para evitar duplicados. 

- LinsaFTW/siu-modernization: monorepo demo original de flujos, contratos, adaptadores, datos ficticios, pruebas y documentación; nombre no oficial.

- Fork nativo de SIU-Toba/framework (nombre propuesto LinsaFTW/siu-toba-modern o el nombre disponible que GitHub permita), upstream remoto conservado. Para mantener revisión privada mientras se prepara el proyecto, usar clone local + rama/remote privado cuando la licencia lo permita; recordar que forks nativos de repos públicos normalmente son públicos. Crear/publicar el fork nativo y asociar upstream solo tras gate de licencia y revisión del titular. No esconder autoría ni copiar historial truncado.

- Repos pequeños separados sólo si una librería pública merece cambios autónomos: evitar explosión de repos y duplicación. Para cada uno, registrar upstream, SHA, rama, cambios, licencia, estado de paridad, comandos de prueba; README y NOTICE/audit de dependencias.

- Commits claros, ramas por módulo, PRs draft, sin force-push, sin editar upstream. Mantener ramas y remotos locales seguros; si no hay credenciales, finalizar local y devolver instrucciones exactas para push. Si ya existe repo privado autorizado, usarlo. Publicar sólo después de revisión, sin documentación interna ni datos personales. 

## 4. Arquitectura y elección tecnológica

### 4.1 Fork del framework: compatibilidad primero

No sustituir Toba entero por Java sin preservar interoperabilidad: Guaraní Gestión depende del runtime PHP y metadatos de Toba.

- Inspeccionar composer/npm/yarn lock y PHP requerido por release; Guaraní 3.23 usa Toba 3.4.x/PHP 8.1, verificar documentación exacta; rama develop de Toba declara PHP >=8.3. Mantener soporte del baseline en la capa compat cuando corresponda. Modernizar con PHP tipado, composables, PSR, inyección de dependencias interna y seguridad, manteniendo APIs públicas, firmas, nombres legacy, plugins, rutas, hooks, CLI, plantillas, permisos, transacciones, metadatos y comportamiento observables.

- Inventario automatizado de símbolos PHP, funciones, clases, herencia, interfaces, eventos, recursos web, configuración, endpoints, esquemas SQL y fixtures; documentar todos, caracterizar vía harness; ningún archivo olvidado. Migrar por módulos completos, minimizar duplicación, mantener shim explícito sólo donde haga falta. UI original nueva opcional mediante adaptadores, responsive y accesible; no arruinar las personalizaciones.

- Baseline reproducible con imagen compatible; ejecutar una batería diferencial de inputs/outputs y estado persistente en baseline y fork. Benchmarks equivalentes. Sólo declarar full recode de un componente cuando inventario y paridad de comportamiento estén completos. Si queda código sin recodificar que no conviene tocar, explicar decisión e impacto; nunca sustituir por stub.

### 4.2 Demo original y puente institucional

- Backend Java 25 LTS + Spring Boot (verificar release estable compatible; fijar BOM/Maven Wrapper). Monolito modular con límites de dominio, PostgreSQL misma generación compatible con fuente verificada y perfil de actualización opcional. Flyway, JDBC/JPA según necesidad, BigDecimal para importes/notas. I/O acotada y concurrencia segura; no microservicios prematuros. React + TypeScript + Vite versiones fijadas, SPA/BFF, interfaz original responsive y WCAG 2.2 AA; diseño en español argentino.

- Esquema de contratos separado del modelo interno. API propia bajo /api/demo/v1; no confundir con /rest/v1 y /rest/v2 públicos. Adaptadores v1/v2 documentados, OpenAPI validator, datos fixture, autenticación/errores/paginación/fechas/encoding exactos donde disponibles. Sin endpoint funcional nuevo en namespace legacy sin evidencia.

- Puertos para Guaraní Gestión/Autogestión/Preinscripción, Araucano (import/export), Wichi (agregados), Mapuche/Pilagá (cargos/finanzas), Kolla (encuestas), SUDOCU/Araí (documentos/identidad), SQ (pagos). Implementar el camino funcional de demo con datos sintéticos, adaptadores no conectados a sistemas reales por defecto. Deshabilitar por configuración explícita lo no aprobado; no mockear resultados y llamarlos integración real. Para desconocidos, anotar contrato, responsable, pregunta y test pendiente.

- Modelo de persona/identidad por institución, carrera, plan, materia, comisión, prerequisito, curso, horario, matrícula, inscripción, calificación, acta, título, dedicación, actividad, presupuesto, reporte. Tenancy e identificadores de origen, controles de roles y estado por registro; reglas parametrizables por universidad, calendario, sede y programa. Sin base central nominal pública ni replicación irrestricta.

- SSO institucional mediante OIDC/SAML cuando exista acceso autorizado; demo autenticación local con credenciales ficticias y roles alumno/docente/administrador/analista. Sesión segura HTTP-only, SameSite, CSRF. Reglas de autorización en servidor, no sólo UI.

- Docker Compose con DB y app; dev/prod separados, secrets en env/secret store; imágenes fixadas; health/readiness, logs estructurados y métricas; no telemetry con datos personales. Seed idempotente. Scripts make demo, make verify, make benchmark, make reset-demo (sólo fixture, confirmación/bandera explícita para borrar). Linux local, CI reproducible.

- Upgrade gradual: adapter/strangler, contrato versionado, migraciones expand/contract, backup/restauración comprobados, publicación por lotes con rollback. Compatibilidad de clientes entre versiones y customizaciones; no exigir actualización masiva campus por cada ticket.

## 5. Alcance funcional de la demo y casos medibles

Fuentes públicas para research: https://foro.comunidad.siu.edu.ar/t/problemas-para-completar-el-formulario-de-preinscripcion/31152 ; https://foro.comunidad.siu.edu.ar/t/error-al-procesar-las-preinscripciones/31763 ; https://www.reddit.com/r/argentina/comments/1gp7qpt ; https://www.reddit.com/r/rediturras/comments/1rv988r/ . Leer cada hilo, extraer síntomas, versión/institución si constan y no asumir prevalencia ni causa. Respetar derechos y privacidad; paraphrase.
| ID | Función | Criterio de aceptación / evidencia |
|---|---|---|
| G01 | Preinscripción con borrador | pasos, validación de campo, autosave, reanudar con autenticación tras caída/red; confirmación verificable; sin pérdida de campos ni doble envío. |
| G02 | Autogestión/inscripción | selección de carrera/materia, requisitos, historial/estados y recibo durable; repetir request (idempotency key), mismo resultado; cancelación reversible según reglas. |
| G03 | Concurrencia/cupos | último cupo: N peticiones concurrentes sobre DB real, nunca sobreventa, repetición segura, lista espera y transacción correcta; prueba fallos/reintentos. |
| G04 | Acceso | recuperar cuenta/clave de prueba con tokens de un uso, expiración, rate limit y sin enumerar usuarios; clear errors; bloqueo y autorización verificables. |
| G05 | UX móvil | flujos alumno/docente/admin, teclado, screen reader, contraste, focus, etiquetas, estados de carga/error; 360/768/1440; axe + Playwright, originales. |
| G06 | Notas y actas | decimal exacto (BigDecimal), escala institucional, corrección auditada, cierre/permiso/reapertura, historial, export; locales y coma/punto; reglas parametrizadas. |
| G07 | Oferta/currícula | materias, comisiones, turnos, calendario, correlativas, cupos, historial, certificados demo; reglas reproducibles y pruebas de no regresión. |
| A01 | Araucano | catálogos instituciones/títulos, salida por período académico y archivos oficialmente documentados; fixture conocido, recuentos, encoding, validación, errores accionables, reinicio/idempotencia. No publicar datos nominales. |
| W01 | Interoperabilidad | fuentes sintéticas Guaraní/Araucano/Mapuche/Pilagá/Kolla, linaje por origen, calidad de dato, deduplicación con reglas explícitas, errores/quarantine y replay; agregados por institución/período. |
| W02 | Tablero de gestión | filtros de oferta, retención, cobertura, dedicaciones, ejecución/actividad; export CSV/API agregada con diccionario, privacidad, supresión de grupos pequeños. No duplicar Wichi sin comparar capacidades. |
| W03 | Simulador | escenarios con restricciones por materia/comisión, cupo, horas frente a alumnos y tareas no docentes; separar horas contratadas, actividad reportada y cobertura; mostrar incertidumbre/costos, no emitir decisiones laborales. |
| E01 | Pagos/documentos | sandbox de pago extranjero con fixture, idempotencia y conciliación contable; documento demo/estado/confirmación; nunca tarjetas ni cobros reales. |
| AI01 | Tickets/QA | ticket público o sintético triage→reproducción→test rojo→parche→verde→PR, reporte de evidencia y aprobación del mantenedor; no cerrar tickets externos ni auto-deploy. |
Cada caso debe tener fuente o etiqueta explícita de hipótesis, pasos reproducibles, resultado antes/después si baseline ejecutable, links a tests, capturas y benchmark cuando sea pertinente. No presentar bug como arreglado en Guaraní real si sólo se probó demo.

## 6. Trabajo en difusión: Claude orquesta 20+ agentes

El agente principal es lead técnico y mantiene plan DAG, ownership y contratos, no se limita a supervisar. Usar capacidades nativas de Workflows/subagents efectivamente disponibles; si no existe una capability, simular oleadas mediante worktrees y agentes disponibles en lugar de inventar comandos. Verificar límites reales, paralelizar agresivamente sin saturar disco/RAM/tokens, aumentar por encima de 20 si hay unidades independientes y capacidad comprobada.

1. **Inventario corto:** agentes 1–5 examinan fuentes/licencias, API/formatos, baseline Toba, casos públicos y requisitos/amenazas. Principal fija interfaces y matriz, hashes upstream, versiones, dataset determinista y estructura.

2. **Implementación en abanico:** 1 núcleo/runtime Toba, 2 persistencia/metadatos Toba, 3 seguridad/sesiones Toba, 4 CLI/extensiones, 5 UI/assets Toba, 6 librerías REST/compat, 7 preinscripción, 8 inscripción/cupos, 9 catálogo/currícula, 10 notas/actas, 11 auth/roles, 12 UI alumno, 13 UI docente/admin, 14 Araucano export/import, 15 adaptadores Mapuche/Pilagá/Kolla, 16 Wichi-like y simulación, 17 pagos/doc/identidad demo, 18 CI/Docker/obs, 19 QA automatizada y fixtures independientes, 20 documentación/evidencia/benchmark. Particionar en subworktrees adicionales si resultan independientes. Cada agente actualiza tests del módulo según contrato pero no corre suite global durante edición; puede hacer chequeo mínimo de sintaxis/build para consumidor bloqueado. Un agente único controla lockfiles, OpenAPI, migraciones numeradas y contratos compartidos.

3. **Fusión:** cada agente entrega commits, archivos tocados, callers/config/tests/fixtures afectados y gaps. Integrador revisa diffs y aplica merges ordenados según DAG, resolver conflictos preservando comportamiento. No correr test a test durante la primera oleada.

4. **Gates masivos en paralelo:** tras integrar todos los cambios, ejecutar suites completas de cada partición en paralelo, separando puertos, DB schemas y artefactos; colectar logs JUnit/SARIF, guardar fallos y tiempos. Los agentes depuran grupos por causa raíz, sin cambiar tests salvo demostrar expectativa desalineada con contrato. Repetir gates completos tras cada oleada de fixes; no ocultar flaky, skip ni fallos. Investigación independiente de seguridad y compatibilidad.

5. **Entrega:** reproducir checkout limpio, build/seed/demo/verify, verificar evidencias, tags, commits, hashes, licencias y secretos. No publicar, cambiar producción ni enviar mensajes automáticamente. Notificar alcance real y fallos; si falta una gate, goal no completado.
Use worktrees por módulo, branches feature/xxx, cola de merges, artefactos logs in .artifacts/ (sin secretos). Evitar cambios duplicados; métricas agentes/tiempo real y costo (no prometer velocidad antes de medir).

## 7. Test matrix y criterios de aceptación

| Gate | Tecnología/criterio |
|---|---|
| Compilación/reproducibilidad | Maven Wrapper, npm ci, composer install con lock oficial, Docker Compose; make verify en equipo limpio. Prohibir versiones latest flotantes y lockfile conflictivo. |
| Unit / property | JUnit 5, jqwik si compatible, PHPUnit u harness upstream, Vitest; límites, dinero, orden/estados, nulos/errores, fechas, redondeo y combinaciones de reglas. Cobertura objetivo >=90% branch en invariantes críticas, reportar real por módulo; 100% casos críticos definidos. |
| Diferencial | baseline Toba/versión al lado del fork, fixtures golden y tests de consumidores; comparar status, headers/errores, serialización estable, resultado DB, eventos, perfiles, personalizaciones y CLI (normalizar sólo no determinismo documentado). |
| API / integración | Testcontainers PostgreSQL, contratos OpenAPI v1/v2 y fixtures oficiales autorizados; validar rutas, payload, errores, autorización, migraciones, rollback, idempotencia y concurrencia. No usar DB en memoria como prueba de bloqueo real. |
| E2E/UI | Playwright journeys G01-G07, A01, W01-W03, E01, error states; axe y teclado/manual smoke mínimo; capturas en móvil/desktop. |
| Seguridad | threat model STRIDE, controles OWASP ASVS aplicables, SAST/CodeQL cuando disponible, SBOM CycloneDX, dependency/license audit, secret scan, dynamic test sólo local. Zero vulnerabilidades críticas/altas sin mitigación documentada/revisión; no IDOR, XSS, CSRF, SQLi, traversal, replay, auth bypass, datos cruzados entre instituciones, fuga en logs. |
| Datos | carga sintética repeatable seed; migración/restauración de fixture, reconciliation counts/checksums, inyección de fallos, recovery, backup, retención, export correcto y audit trail. |
| Rendimiento | k6/Locust local, mismo dataset, hardware, versión de DB, concurrencia, warmup y duración. Registrar p50/p95/p99, throughput, tasa de errores, CPU/RSS, DB y recursos. G03 100 concurrentes vs último cupo, 0 sobreventas; pruebas de 10/100/500 usuarios según equipo, reportar resultados. No comparar peras con manzanas. |
| Regresión operacional | upgrade/rollback blue-green/canary simulado, compat entre versiones, pérdida de conexión, retries, restore, documentación de pasos; tiempo de despliegue, un rollback exitoso; no hacer despliegue prod. |
No medir éxito por LOC, agentes o cantidad bruta de tests. Medir comportamiento, reducción de incidentes, tiempo al diagnóstico/test, accesibilidad, uso de recursos, disponibilidad y costo total.

## 8. Entrega y Definition of Done

- [ ] Registro de origen/licencias, inventario de todos los repos evaluados (incluidos bloqueados), commits y matriz de paridad por símbolo/flujo/contrato. No afirmar paridad si no se ejecutó contra baseline.

- [ ] Fork/branch Toba y otros A implementados según alcance y verificados; preservar ABI; demo original con G01-G07/A01/W01-W03/E01/AI01 funcionando. B/C claramente etiquetados; sin código restringido.

- [ ] make demo y make verify desde checkout limpio; CI en verde, cero tests críticos omitidos, suites masivas completas y logs reales. Incluir lista de tests, versiones, tiempos, cobertura medida, fallos históricos y fixes.

- [ ] docs/EVIDENCE.md: fuente→síntoma→reproducción→test→commit→resultado→limitación; docs/COMPATIBILITY.md: matriz de operación, estado (implementado/verificado/pendiente), configuración; docs/BENCHMARKS.md; docs/SECURITY.md; ADRs; changelog; LICENSE/NOTICE/SBOM; dataset reproducible ficticio y README en español.

- [ ] demo accesible localmente, grabación/capturas antes/después (no copiar interfaz propietaria), script de presentación de 5 minutos, arquitectura, beneficios medidos, riesgos, requerimientos institucionales y próximos pasos.

- [ ] Registros Git local/remotos; ramas y PRs draft; sin exposición de archivos internos, claves, datos reales ni fuentes sin derecho. Entregar enlaces verificables si disponibles, si no checkout local/hash/comandos.

- [ ] Dossier de handoff: resumen de repos/commits, instrucciones de ejecución, capturas, CI, reporte métricas, brechas y tiempo/costo observado. No declarar cumplimiento de fase C hasta acceso oficial y pruebas con staging.

- [ ] Marcar /goal completado sólo si todas las gates exigibles a A/B pasan; si alcance prometido falta, devolver estado no completado, evidencias y blocker explícito con menor siguiente acción. La fase C será un goal futuro tras autorización.

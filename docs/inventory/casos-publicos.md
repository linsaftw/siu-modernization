# Casos públicos: hilos de foro y pautas de IA del SIU

Fecha de revisión: 2026-12-03. Alcance: SPEC sección 5 (cuatro hilos públicos) y SPEC sección 2 (páginas de lineamientos de IA). Todo parafraseado. Sin nombres de usuario ni datos de contacto. Las asignaciones a G01-G07/E01 son hipótesis, no causas confirmadas. No se asume prevalencia.

## 1. Hilos públicos

### Caso 1. Preinscripción: no se puede completar el formulario (foro, hilo 31152)

- **Síntomas reportados:**
  - Quien empezó la preinscripción y no la terminó no puede retomarla. Al ingresar sus credenciales queda en la pantalla de login, sin mensaje de error.
  - Según el autor, se podían crear cuentas nuevas después de la fecha de cierre.
  - Los botones de la página de preinscripción cambian la URL pero no actualizan el contenido.
  - El autor dice que afectó a todas las propuestas formativas y que muchos aspirantes quedaron bloqueados (dato no verificado).
- **Versión:** 3.22.0 declarada. Institución no nombrada.
- **Respuestas y desarrollo:** soporte pidió capturas de todas las pestañas de la administración de períodos y los logs. Soporte dijo que los botones funcionaban de su lado y preguntó qué navegador se usaba. El autor comparó producción con un entorno de prueba que funcionaba y reportó un archivo con formato alterado, sin explicar quién lo alteró ni por qué; tras corregirlo, el login volvió a funcionar. Después deshabilitó la inscripción, pero el botón "Registrate" seguía mostrando el formulario de alta. El problema original de completar el formulario quedó sin resolver según el propio autor.
- **No consta:** qué archivo se alteró, el contenido de los logs, el navegador usado, el mensaje de error exacto, la resolución final.
- **Mapeo tentativo:**
  - G01 (preinscripción con borrador: reanudar con autenticación tras caída). Hipótesis fuerte por el síntoma de login sin retorno al borrador.
  - G04 (acceso: alta de cuentas fuera de período, posible enumeración o control de alta insuficiente). Hipótesis, a verificar.
  - G05 (estados de error y feedback de UI: botones sin efecto, sin mensaje). Hipótesis.
  - No hay evidencia para E01 (pagos y documentos) en este hilo.
- **Fuente:** https://foro.comunidad.siu.edu.ar/t/problemas-para-completar-el-formulario-de-preinscripcion/31152

### Caso 2. Preinscripciones: lista "PERIODO INSCRIPCIÓN" vacía (foro, hilo 31763)

- **Síntomas reportados:** tras abrir el período de preinscripción, al intentar inscribir aspirantes a un programa desde el área de preinscripción, el desplegable "PERIODO INSCRIPCIÓN" aparece vacío para todos los programas. Ya se habían revisado fechas y otras configuraciones.
- **Versión:** 3.22.1 declarada. Institución no nombrada.
- **Respuestas y desarrollo:** los respondedores pidieron capturas del calendario de períodos. Explicaron que el período existente era de tipo "Pre-inscripción", correcto para la preinscripción, y que para procesar inscripciones hace falta crear un período de tipo "inscripción" para los programas. El autor informó que se resolvió con esa guía.
- **No consta:** el texto del error (solo aparece en una imagen), los pasos exactos de configuración, si es un bug o un comportamiento esperado en otras versiones.
- **Mapeo tentativo:**
  - G07 (oferta y calendario: períodos de inscripción por programa, sede y modalidad). Hipótesis: el problema parece de configuración y de claridad del modelo de períodos, no de un fallo confirmado.
  - G05 (feedback y etiquetas: distinguir tipos de período en la UI). Hipótesis.
  - E01 no aplica.
- **Fuente:** https://foro.comunidad.siu.edu.ar/t/error-al-procesar-las-preinscripciones/31763

### Caso 3. Hilo de r/argentina (1gp7qpt)

- **Estado:** no accesible. WebFetch devolvió error de acceso a reddit.com. El intento con old.reddit.com fue rechazado y el fetch vía exa devolvió CRAWL_EMPTY_CONTENT.
- **Mapeo:** sin datos. Queda como gap.

### Caso 4. Hilo de r/rediturras (1rv988r)

- **Estado:** igual que el caso 3. No accesible con las herramientas disponibles.
- **Mapeo:** sin datos. Queda como gap.

## 2. Pautas de IA del SIU (SPEC sección 2)

### InfoSIU: uso responsable de la IA (portal.comunidad.siu.edu.ar, noticia 1314)

- Lo elabora el área de Producción de Software a partir de relevamientos internos. Remite al boletín InfoSIU #142 para el detalle completo.
- Principios: la IA es apoyo y no reemplaza el criterio profesional; quien la usa responde por los resultados; se exige trazabilidad; hay que resguardar la información sensible y sostener los estándares de calidad.
- Usos recomendados: generación de código, análisis de requerimientos, documentación y testing.
- Riesgos señalados: exponer información confidencial, aceptar resultados sin validación humana, dependencia excesiva.
- No consta: herramientas permitidas o prohibidas, cómo documentar la trazabilidad, qué es información sensible, procedimientos de validación, sanciones. Las "modalidades de uso" se mencionan pero no se describen.
- Implicancia para el proyecto: documentar cumplimiento con trazabilidad y revisión humana; el texto completo de InfoSIU #142 queda pendiente.

### InfoSIU: líneas de trabajo con IA para 2026 (portal.comunidad.siu.edu.ar, archivo 1224)

- Proyectos existentes: MARGA (asistente virtual, en mejora) y Caracterizador académico (piloto en 2024-2025 con la UNSJ y otras universidades; ampliación prevista para 2026).
- Nuevas exploraciones: IA en módulos como análisis de facturas en SIU-Pilagá; IA en soporte interno y bots de documentación.
- Lineamientos: en definición. La IA es apoyo; la responsabilidad final es de los equipos; todo resultado debe poder entenderse, revisarse y validarse. Usos valiosos: requerimientos, documentación, revisión de código y casos de prueba.
- Seguridad: validar la identidad de quien consulta y controlar la autorización de acceso a datos, sobre todo en agentes que consultan información institucional.
- No consta: plazos, presupuesto, universidades participantes salvo San Juan, modelos o proveedores, métricas de pruebas, medidas técnicas concretas.
- Implicancia para el proyecto: no presentar IA como novedad para SIU; complementar con QA y automatización controlada, como indica la SPEC.

## 3. Gaps abiertos

1. Los dos hilos de Reddit no se pudieron leer. Hay que reintentar con otro método o registrar el hilo como sin acceso.
2. El texto completo de InfoSIU #142 no se consultó; las pautas de IA solo se resumieron desde las páginas listadas.
3. Los hilos de foro no nombran institución ni traen logs ni capturas. No se puede reproducir ningún caso con datos públicos.
4. El caso 1 menciona una alteración de archivo sin detalle. No se puede mapear a un hallazgo verificable.
5. Sin evidencia en fuentes públicas para E01 (pagos y documentos).

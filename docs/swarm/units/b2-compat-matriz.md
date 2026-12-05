# compat-matriz
STATUS: DONE

Plan 3.4. Archivo: docs/COMPATIBILITY.md. Matriz producto/version/operacion/esquema/auth/personalizacion/evidencia/estado (VERIFIED/PARTIAL/BLOCKED_EXTERNAL) para Toba 3.4.3/3.5.2, Guarani v1 (39 ops) y v2 (44), Araucano (layout provisional != oficial), Wichi/Mapuche/Pilaga, firma/HSM/SSO. Usa solo evidencia existente en docs/ y tests (cita rutas). Cada BLOCKED_EXTERNAL con la peticion exacta de codigo/licencia/API/DB necesaria.

Archivos cambiados: `docs/COMPATIBILITY.md`; esta unidad.
Evidencia: `rg -n 'SIU-Toba 3\\.4\\.3|SIU-Toba 3\\.5\\.2|Guaraní REST v1|Guaraní REST v2|Araucano oficial|BLOCKED_EXTERNAL' docs/COMPATIBILITY.md` — filas de matriz localizadas.
Verificación: `rg -n '^STATUS: DONE$|^Archivos cambiados:|^Evidencia:|^Verificación:|^Pendientes:' docs/swarm/units/b2-compat-matriz.md` — cinco campos de cierre presentes.
Pendientes `next`: obtener contratos, licencias, fixtures anonimizadas y entornos autorizados descritos para cada bloqueo; validar allí compatibilidad diferencial.
Riesgo: estados externos permanecen bloqueados; no se declara interoperabilidad oficial ni compatibilidad drop-in.

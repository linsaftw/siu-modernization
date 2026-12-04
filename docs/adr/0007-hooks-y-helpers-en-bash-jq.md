# ADR 0007: Hooks y helpers en bash + jq (desviación del addendum)

Estado: aceptada (2026-12-03).

## Contexto

El addendum del usuario pedía hooks y helpers en Python. La regla de trabajo del usuario prohíbe scripts Python ad hoc: sobrecargan la máquina y no son reproducibles en el flujo de agentes. El repo ya usa `scripts/dev.sh` (bash, con `flock` y guarda de disco) como entrada única de tests pesados (`docs/CONTRACTS.md`).

## Decisión

- Hooks, helpers de evidencia y utilidades de JSON van en **bash** con **jq** y **rg**, dentro de `scripts/`.
- No se agregan scripts Python al repo para tareas de desarrollo, evidencia o CI.
- Parseo de reportes (surefire XML, junit XML) se hace con `rg`/`sed` en bash; JSON de k6 con `jq`.
- Las dependencias de herramientas quedan declaradas en la cabecera de cada script (`command -v jq rg`).

## Consecuencias

- Desviación explícita del addendum, registrada aquí.
- Menos runtimes que instalar; el mismo entorno que el resto del flujo.
- Límite conocido: XML complejo se parsea por patrones, no por un parser. Para evidencia, los números se citan del archivo tal cual; no se recalculan con un parser.

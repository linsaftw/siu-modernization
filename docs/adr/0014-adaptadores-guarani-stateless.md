# ADR 0014: Adaptador compat Guarani stateless y acceso de /status e /info

Estado: aceptada (2026-12-04). Estado de implementacion: **parcial** (solo `GET /status` e `GET /info`).
Actualizacion: la decision `permitAll` para endpoints con datos queda reemplazada por ADR 0015 (HTTP Basic sintetico; solo status e info son publicos).

## Contexto

El paquete `adaptadores` (puertos y REST compat `/guarani/rest/v1|v2`, ver `docs/CONTRACTS.md`) no existia. Los specs
`docs/inventory/specs/guarani_v1.json` (basePath `/guarani/rest/v1`, 35 paths, 39 operaciones) y `guarani_v2.json`
(basePath `/guarani/rest/v2`, 40 paths, 44 operaciones) son la unica fuente declarada del contrato publico.

Verificado con `jq` sobre los specs:

- Ningun spec declara `securityDefinitions` ni `security` (ni global ni por operacion).
- `GET /status` declara solo 200 (API activa) y 404 (no se pudo conectar). Sin schema.
- `GET /info` declara 200 con `definitions/info` y 500 (error de configuracion del server). El schema `info` tiene
  cinco campos string (`nombre`, `version`, `api_version`, `api_major`, `api_minor`) y ningun `required`.
  Ambos existen identicos en v1 y v2.
- Auth de la instalacion, formato de error y paginacion: **no declarados** (GAP, `docs/COMPATIBILITY.md` sec. 2).

## Decision

1. **Cadena propia y acotada.** `ConfiguracionAdaptadores` declara una `SecurityFilterChain` con
   `securityMatcher("/guarani/rest/**")`, orden `LOWEST_PRECEDENCE - 1` (antes de la de resto de `acceso`).
   No es catch-all: no cubre `/api/demo/v1/**` ni otros modulos (ADR 0013).
2. **Stateless.** `SessionCreationPolicy.STATELESS`, CSRF deshabilitado, sin form login, sin basic, sin logout.
   Ninguna respuesta del namespace emite `Set-Cookie` (verificado en `GuaraniRestoCompatIntegracionTest`).
   CSRF no aplica porque no hay sesion ni estado que proteger.
3. **`/status` e `/info` son publicos.** El spec no declara security, asi que no hay base para exigir sesion. Son
   metadatos sin datos de alumnos ni de la institucion. Se responden sin cookie ni token.
4. **Resto del spec: 501 sin autenticacion, sin datos.** El resto de operaciones responde
   `501 application/problem+json` con `codigo: COMPAT_NO_IMPLEMENTADO`. La regla de acceso del namespace es
   `anyRequest().permitAll()` **solo porque el controlador no devuelve datos**. Es la unica excepcion a la regla de
   "no permitAll" de ADR 0013 y queda acotada a este namespace. Cuando un endpoint devuelva datos reales, su regla pasa
   a `authenticated()` en esta misma cadena, y su decision se registra en un ADR nuevo.
5. **404 y 405 explicitos.** Ruta que no existe en el spec: `404` con `codigo: COMPAT_RUTA_NO_EXISTE`. Metodo no
   declarado para una ruta del spec: `405` con cabecera `Allow`. Versiones distintas de v1/v2 no se mezclan
   (una operacion solo de v2 responde 404 en v1).
6. **Tabla generada, no a mano.** `RutasGuarani.java` y `docs/compatibility/guarani-rest-paths.md` salen de
   `scripts/compat/generar-rutas-guarani.sh` (bash + jq). El modo `--check` y la prueba
   `laTablaGeneradaCoincideConLosDosSpecs` detectan deriva entre el spec y el codigo.

## Valores de info

`InfoGuarani` devuelve valores de la demo sintetica: `nombre = "Campus Abierto Demo (compat Guarani sintetica)"`,
`version = "demo"`, `api_version`/`api_major` igual a la version del path (`1` o `2`), `api_minor = "0"`. Son
valores propios de este adaptador, no datos verificados de una instalacion Guarani real.

## Consecuencias

- Positivo: el namespace compat queda testeado de punta a punta (83 operaciones) sin tocar `acceso`.
- Positivo: la matriz y el codigo salen de la misma fuente (el spec), con `--check` para evitar deriva.
- Negativo: `anyRequest().permitAll()` en esta cadena obliga a revisarla antes de exponer datos. El contrato lo
  cubre porque los 79 GAP deben seguir respondiendo 501.
- GAP (no resuelto aqui): autenticacion real de la instalacion Guarani, formato de error del spec, paginacion
  `page`/`limit`, semantica de escrituras (POST/PUT/DELETE), y los modelos de respuesta de cada endpoint.
  Ninguno es compatibilidad hoy.
- Pendiente de la cadena de `acceso` (ADR 0013): el bean `restoSecurityFilterChain` sigue en `acceso`; mover o
  fusionar es trabajo de otro dueno.

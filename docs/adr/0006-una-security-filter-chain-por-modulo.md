# ADR 0006: Una SecurityFilterChain por módulo

Estado: aceptada (2026-12-03). Estado de implementación: **parcial**.

## Contexto

Spring Security 6+ (Boot 4, ADR 0001) aplica la primera `SecurityFilterChain` cuyo `securityMatcher` coincide. Varias cadenas sin matcher explícito o con matchers solapados producen reglas que cambian según el orden de beans, y el CSRF, la sesión o el manejo de 401/403 quedan distintos por ruta.

## Decisión

- Cada módulo de `backend/src/main/java/ar/linsaftw/demo/<modulo>` declara **a lo sumo una** `SecurityFilterChain`, con `securityMatcher` explícito sobre su namespace `/api/demo/v1/<modulo>/**`.
- El namespace compat `/rest/v1|v2` tiene su propia cadena en `adaptadores`, nunca compartida con un módulo.
- Ningún módulo agrega `permitAll()` global. Las rutas públicas se listan una por una.

## Estado actual (verificado con `rg SecurityFilterChain backend/src/main`)

- `acceso/ConfiguracionAcceso.java`: 2 beans (`accesoSecurityFilterChain`, `restoSecurityFilterChain`). **Incumple** la regla: el segundo bean es un chain de resto, debe moverse o fusionarse con `adaptadores`.
- `pagos/PagosSecurityConfig.java`: 1 bean (`pagosWebhookSandboxChain`). Cumple.
- Otros módulos: sin bean propio.

No se corrigió en esta pasada: el código de `backend/src/main` lo edita otro workflow (wiwzv2plt).

## Consecuencias

- Positivo: orden de cadenas explícito y testeable con `MockMvc` por ruta.
- Negativo: la regla exige mover un bean de `acceso` a `adaptadores` antes de cerrar G04. Queda como unidad pendiente.

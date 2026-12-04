# ADR 0001: Java 25 y Spring Boot 4 para el backend

- **Estado:** aceptada (mandato de SPEC §4.2). Sin ADR previo.
- **Fecha:** 2026-12-03

## Contexto

SPEC §4.2 pide backend Java 25 LTS con Spring Boot, release estable verificada y BOM fijado con Maven Wrapper. CONTRACTS.md fija el paquete raíz `ar.linsaftw.demo`.

## Decisión

- `backend/pom.xml`: `spring-boot-starter-parent` 4.0.10, `java.version` 25.
- Dependencias del starter: actuator, data-jpa, flyway, security, validation, webmvc. `flyway-database-postgresql` para Flyway sobre PostgreSQL.
- Pruebas de integración con Testcontainers y PostgreSQL 17. No se usa H2.
- Maven Wrapper (`mvnw`) como único camino de build.
- JDK de build y runtime: `eclipse-temurin:25.0.5.1_2` por digest (`backend/Dockerfile`). CI usa temurin 25.

## Consecuencias

- Positivo: un solo runtime, y el compose usa la misma versión que CI.
- Negativo: no verifiqué en esta pasada que Spring Boot 4.0.10 sea la última release estable de su línea. Hay que revisarlo antes de cada fijación de versión.
- Pendiente: jqwik (property tests) no está en el pom. SPEC §7 lo pide "si compatible".

## Evidencia

- `backend/pom.xml` (líneas de versión y dependencias).
- `.github/workflows/ci.yml`, job `backend`, `java-version: "25"`.
- `.artifacts/gate8.log`: `BUILD SUCCESS`, 179 tests. Anterior a `941232e`.

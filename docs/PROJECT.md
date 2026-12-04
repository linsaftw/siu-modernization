# Proyecto: siu-modernization

Demo Java de un sistema de gestion universitaria estilo SIU-Guarani, con datos sinteticos. Objetivo: mostrar la arquitectura modular y la compatibilidad con el legado, sin usar datos ni marca reales.

## Alcance

- Backend Java 25, Spring Boot 4.0.10, un paquete por modulo bajo `ar.linsaftw.demo`.
- Frontend React + TypeScript + Vite, un directorio por modulo.
- Base de datos PostgreSQL 17 con migraciones Flyway y rollbacks.
- Compatibilidad drop-in con Toba (repo hermano `../siu-toba-modern`): objetivo declarado, aun no implementado (ADR 0005).

## Fuera de alcance

- Datos reales, correo real, pagos reales, marca o assets de SIU, afiliacion con SIU.
- Reemplazo directo de Toba o Guarani.

## Fuentes de verdad

- Coordinacion y contratos: `docs/CONTRACTS.md`.
- Especificacion: `docs/SPEC.md`.
- Decisiones: `docs/adr/`.
- Estado: `docs/STATUS.md`. Plan: `docs/ROADMAP.md`. Como trabajar: `docs/DEVELOPMENT.md`.

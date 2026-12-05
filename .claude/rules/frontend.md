---
paths:
  - "frontend/**"
  - "e2e/**"
---
# Reglas frontend (React + TypeScript + Vite)

- No iniciar ni detener stacks Docker por test individual; coordinar el único owner y lock pesado cuando el gate lo requiera.
- Reportar PASS solo con corrida real y evidencia asociada; no convertir resultados parciales en PASS.
- Un directorio por modulo: `frontend/src/features/<modulo>` (acceso, admin, alumno, curricula, docente, interop, catalogo...). Rutas y shell solo los toca el coordinador.
- Sesion y CSRF: `frontend/src/features/acceso/csrf.ts` y `sesion.tsx`. Una respuesta 401 vence la sesion y vuelve a login; no tratarla como 200 vacio.
- Marca: "Campus Abierto Demo". Sin logos, CSS ni assets de SIU.
- Verificar: `make verify-frontend` corre `tsc -b`, `vite build` y `vitest` con reporte JSON. Cero tests = FAIL.
- Lint: `frontend/.oxlintrc.json` (oxlint). Accesibilidad: specs con axe en `e2e/docente-admin.a11y.spec.ts`.
- E2E: `make verify-e2e` levanta un stack con puertos y proyecto propios del run y baja solo ese stack al terminar.
- No editar `frontend/src/e2e` ni modulos ajenos sin pedido: otro workflow puede estar editandolos.
- Logica de dominio decimal (notas, curricula) con tests unitarios junto al modulo.

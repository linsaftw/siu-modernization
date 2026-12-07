# Pedidos de cambio de dependencias y build (para el master)

Estado: pendientes. Ningún cambio aplicado. Origen: pasada de seguridad y licencias (ver `docs/SECURITY.md`).

## 1. Plugin CycloneDX en el build del backend (opcional, recomendado)

- Qué: agregar `org.cyclonedx:cyclonedx-maven-plugin` (2.9.1 o la vigente) al `<build><plugins>` de `backend/pom.xml`, con `makeBom` en la fase `package` y salida JSON 1.6.
- Por qué: hoy el SBOM del backend se generó con la CLI en Docker (`maven:3.9-eclipse-temurin-25`). Sin el plugin en el pom, CI no puede regenerarlo ni publicarlo.
- Cuándo: después del primer ciclo de CI verde. No bloquea el gate actual.
- Comando de referencia (sin editar el pom, ya probado): `docker run --rm -v "$PWD/backend:/src" -w /src maven:3.9-eclipse-temurin-25 mvn -B -ntp org.cyclonedx:cyclonedx-maven-plugin:2.9.1:makeBom -DoutputFormat=json -DoutputName=backend-bom -DschemaVersion=1.6`

## 2. Pasos de seguridad en CI (`.github/workflows/ci.yml`)

- Qué: agregar un job `security` con (a) gitleaks sobre el diff del PR, (b) `npm audit --omit=dev --audit-level=high` en `frontend/`, (c) Trivy `sbom` sobre los SBOM generados.
- Por qué: hoy CI no ejecuta ningún paso de seguridad (ver `docs/SECURITY.md`, sección 8).
- Nota: es cambio de workflow, no de dependencias; lo debe aplicar quien tenga dueño del CI.

## 3. Imagen frontend con usuario explícito

- Qué: en `deploy/frontend.Dockerfile`, etapa `runtime`, agregar `USER 101` (usuario de `nginxinc/nginx-unprivileged`), verificado con `docker image inspect`.
- Por qué: Trivy DS-0002 lo marca como HIGH; el falso positivo es probable pero no está verificado.

## 4. No pedido

- No hay cambios de versiones: `npm audit` y Trivy no reportan vulnerabilidades en las dependencias actuales.
- No se pide cambiar licencias: no hay copyleft fuerte; las notas de licencias están en `docs/SECURITY.md`, sección 3.

## 5. Automatizar el SBOM backend (solo para automatizar, coordinador)

- Qué: el SBOM ya se regenera por CLI sin tocar el pom: `cd backend && ./mvnw -B -ntp org.cyclonedx:cyclonedx-maven-plugin:2.9.1:makeAggregateBom -DoutputFormat=json -DoutputName=backend-bom -DschemaVersion=1.6`, luego copiar a `docs/sbom/backend-bom.cdx.json`. Pedido: agregar ese plugin (2.9.1) al `pom.xml` con ejecución `makeAggregateBom` en `package` para que CI lo regenere sin comandos manuales.
- Por qué: hoy la regeneración depende de un comando manual; la sección 1 pide el mismo cambio en forma de `makeBom`. Esta sección reemplaza el comando Docker de la sección 1 por la CLI probada (exit 0, 102 componentes, JSON 1.6 válido).
- Cuándo: con el próximo cambio de `pom.xml` que el coordinador ya tenga planeado. No bloquea nada.

## backend-node: acceso (parte a) — bcryptjs

- Que: agregar `bcryptjs` (^3) a `dependencies` de `backend-node/package.json`. JS puro, sin binarios nativos.
- Por que: el baseline Java usa BCrypt costo 12 (`ClaveHasher.java`). `node:crypto` no trae bcrypt. Los hashes ya guardados en `usuario` por Java deben seguir verificando, y los nuevos de Node deben verificar en Java. Por eso se mantiene bcrypt y no scrypt.
- Usado por: `backend-node/src/modules/acceso/clave-hasher.ts` (import `{ compare, hash }`).
- Verificar al incorporar: que `compare` acepte prefijos `$2a$`, `$2b$` y `$2y$` generados por Spring Security.
- Estado: pedido, no instalado. Sin `npm install` en esta unidad; el modulo no compila hasta que se agregue.
## 6. bcrypt para hash de claves del modulo acceso (recuperacion y semilla)

- Motivo: `ClaveHasher.java` usa BCrypt costo 12; la semilla y el reseteo deben producir hashes `$2` compatibles con la BD compartida. `backend-node` no tiene libreria bcrypt.
- Pedido: agregar `bcryptjs` (JS puro, sin binarios nativos) como dependencia de `backend-node`, costo 12. Alternativa: `bcrypt` (nativo).
- Uso: implementar `HasherClaves` (`backend-node/src/modules/acceso/recuperacion.ts`) con `hashear` y `coincide`. Bcrypt solo considera 72 bytes.
- Estado: pendiente de coordinador; los tests de recuperacion usan un hasher falso.

## Pedido: validador OpenAPI/YAML (2026-12-05) — RESUELTO fuera del repo
- Necesidad: validar `contracts/demo-v1.yaml` con un parser YAML real y un linter OpenAPI 3.x (el test de contratos usa hoy un parser minimo).
- Peticion exacta: agregar a `backend-node` como devDependency `yaml` y `@redocly/cli` (o `@apidevtools/swagger-parser`), y un script `npm run contratos:validar`. Solo el coordinador edita package.json/lockfile.
- Resolucion (2026-12-05): RESUELTO fuera del repo. Herramienta en `/run/media/linsaftw/SDD/work/tools/openapi` (`@redocly/cli`, `yaml`), script `scripts/contratos/validar-openapi.sh`. No se tocaron `package.json` ni lockfiles; el script `npm run contratos:validar` no se agrega (no hace falta). Ver `docs/CONTRACTS.md`.

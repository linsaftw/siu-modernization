---
paths:
  - "fixtures/**"
  - "docs/SECURITY.md"
  - "docs/inventory/amenazas-stride.md"
  - ".env.example"
  - "docker-compose*.yml"
  - "deploy/**"
---
# Seguridad y datos
- Usar exclusivamente fixtures y credenciales sintéticas. No consultar producción ni incorporar datos personales reales.
- No divulgar secretos en logs, evidencia o documentación; reportar hallazgos al coordinador sin reproducir el valor.
- La limpieza debe limitarse a recursos propios: `scripts/lib/seguro.sh` ofrece `matar_pid_propio` y `soltar_db_propia`; no terminar procesos o desconectar bases ajenos.
- Docker global: no usar `prune` ni eliminar volúmenes; coordinar un owner y un lock para trabajo pesado.

- Datos sinteticos deterministas, semilla 2027, en `fixtures/`. Ningun dato real, ni nombres, DNI o correos reales.
- `.env` no se versiona (`.gitignore`); `.env.example` solo con valores sinteticos marcados "change-me".
- Compose: puertos publicados solo en loopback (`127.0.0.1:`). No abrir puertos a todas las interfaces.
- No loguear datos personales. Los logs JSON de compose son el canal oficial.
- Agregar un hallazgo nuevo: registrarlo en `docs/SECURITY.md` y mapearlo a `docs/inventory/amenazas-stride.md`.
- Probes contra produccion: prohibidos. Nada de login ni fuzzing fuera del stack local del run.
- Cualquier secreto encontrado en el repo: no copiarlo a logs ni a respuestas; avisar al coordinador.

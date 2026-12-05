# Auditoria CLI SIU-Toba (B2)

## Alcance y procedencia

Evidencia del commit `b42a8b3` en `../siu-toba-node`, paquete `packages/cli`: comparacion byte a byte de stdout y exit frente a capturas del oraculo PHP 3.5.2 con `TOBA_DIR=/app`. Resultado: 39/60 equivalentes en la reproduccion y 21/60 **BLOCKED_EXTERNAL**. No se evaluan stderr ni efectos sobre archivos/BD. Es un REPLAY por argv de capturas (`src/replay.ts`), no una reimplementacion de la semantica Toba; este resultado no demuestra compatibilidad.

El resultado aplica a las 60 invocaciones unicas; no se ejecutaron baterias ni se hicieron cambios en los repos hermanos.

## Resultado de paridad

La corrida original marco 0/65 porque el oraculo se ejecuto sin `TOBA_DIR`; `parity-cli.sh` corrigio esa configuracion y produjo el resultado 39/60. La igualdad considera unicamente stdout y exit.

Los 21 bloqueos externos son: c17,c54 (configuracion de instalacion); c25 (descarga wiki); c26 (fatal PHP phpDocumentor); c27 (rutas absolutas); c36,c38-c45 (captura truncada a 1 MiB); c48 (arbol de checkout); c51 (extension `wsf`); c52,c53,c55,c56,c57 (instancia/proyecto inexistente). **PARTIAL** describe exclusivamente el resultado del replay; no es afirmacion de compatibilidad.

El denominador bruto contiene 65 ejecuciones, pero no 65 operaciones unicas: c12–c16 se repiten al final (5 duplicados de los casos c12–c16 anteriores). Hay 60 IDs distintos, antes de resolver si cada invocacion es un caso valido y reproducible. Ademas, `--help` produce exit 0 en PHP y mide interfaz/ayuda, no comportamiento funcional; las invocaciones de error/instancia pueden depender del fixture. Asi, 0/65 es un conteo correcto de igualdad de las 65 ejecuciones registradas, no una medida limpia de cobertura funcional ni del universo de operaciones Toba.

## Inventario de ejecuciones

Estado: **PARTIAL** = replay con 39/60 igualdades byte a byte y los casos restantes bloqueados externamente; no implica compatibilidad semantica. Identificadores y argumentos segun capturas.

| ID | Operacion | Estado |
|---|---|---|
| c01 | `doc --help` | falta |
| c02 | `instalacion --help` | falta |
| c03 | `instalacion_silenciosa --help` | falta |
| c04 | `instancia --help` | falta |
| c05 | `item --help` | falta |
| c06 | `nucleo --help` | falta |
| c07 | `personalizacion --help` | falta |
| c08 | `proyecto --help` | falta |
| c09 | `servicios_web --help` | falta |
| c10 | `test --help` | falta |
| c11 | `toba --help` | falta |
| c12 | `base --help` | falta |
| c13 | `base` | falta |
| c14 | `doc` | falta |
| c15 | `toba` | falta |
| c16 | `comando_inexistente` | falta |
| c17 | `base listar --help` | falta |
| c18 | `base registrar --help` | falta |
| c19 | `base desregistrar --help` | falta |
| c20 | `base crear --help` | falta |
| c21 | `base eliminar --help` | falta |
| c22 | `base ejecutar_sql --help` | falta |
| c23 | `base test_conexion --help` | falta |
| c24 | `base actualizar_secuencias --help` | falta |
| c25 | `doc wiki --help` | falta |
| c26 | `doc api_php --help` | falta |
| c27 | `doc api_js --help` | falta |
| c28 | `instancia info --help` | falta |
| c29 | `instancia verifica_existencia --help` | falta |
| c30 | `instancia exportar --help` | falta |
| c31 | `instancia regenerar --help` | falta |
| c32 | `instancia crear_usuario --help` | falta |
| c33 | `instancia editar_acceso --help` | falta |
| c34 | `instancia desbloquear_ips --help` | falta |
| c35 | `instancia migrar_toba --help` | falta |
| c36 | `proyecto info --help` | falta |
| c37 | `proyecto crear --help` | falta |
| c38 | `proyecto compilar --help` | falta |
| c39 | `proyecto ver_log --help` | falta |
| c40 | `proyecto roles_script --help` | falta |
| c41 | `proyecto actualizar --help` | falta |
| c42 | `proyecto autoload --help` | falta |
| c43 | `proyecto publicar --help` | falta |
| c44 | `test automaticos --help` | falta |
| c45 | `test convenciones --help` | falta |
| c46 | `test ci --help` | falta |
| c47 | `item ejecutar --help` | falta |
| c48 | `nucleo validar_js --help` | falta |
| c49 | `nucleo zipversion --help` | falta |
| c50 | `personalizacion test --help` | falta |
| c51 | `servicios_web serv_generar_doc --help` | falta |
| c52 | `instancia info -i desarrollo` | falta |
| c53 | `test convenciones -p toba_testing -i desarrollo` | falta |
| c54 | `base listar --opcion_inexistente` | falta |
| c55 | `instancia info -i no_existe_instancia` | falta |
| c56 | `proyecto info -p no_existe_proyecto -i desarrollo` | falta |
| c57 | `test convenciones -p no_existe -i desarrollo` | falta |
| c58 | `servicios_web comando_inexistente` | falta |
| c59 | `instalacion instalar --help` | falta |
| c60 | `doc --version` | falta |
| c12 (repetido) | `base --help` | invalida el caso |
| c13 (repetido) | `base` | invalida el caso |
| c14 (repetido) | `doc` | invalida el caso |
| c15 (repetido) | `toba` | invalida el caso |
| c16 (repetido) | `comando_inexistente` | invalida el caso |

## Plan priorizado

1. **P0 — desbloqueo:** solicitar instalacion autorizada Toba 3.5.2 configurada en `TOBA_DIR=/app`, configuracion de instalacion y fixtures validos de instancia/proyecto para los IDs indicados; extension `wsf`, recurso wiki descargable/acceso, entorno/dependencia `phpDocumentor` y permisos o arbol de checkout equivalente. Alternativamente, autorizacion y capturas con stdout superior a 1 MiB para c36,c38-c45.
2. Con ese acceso, repetir los casos bloqueados y migrar BLOCKED a verificado solo con comparacion comprobable. No inferir compatibilidad Toba a partir del replay.

## Actualizacion: recaptura c36,c38-c45 (siu-toba-node, tras b42a8b3)
- Causa del "bucle de 1 MiB": en PHP `consola.php::dialogo_ingresar_texto` repite el prompt "Id. del Proyecto:" indefinidamente ante EOF (stdin cerrado por el harness, `</dev/null`). No era un fatal de PHP ni un limite real. Con una linea de stdin ("desarrollo") la ejecucion termina con rc 0 y 258-563 bytes.
- Resultado: 48/60 casos respaldados por captura (replay por argv, PARTIAL: no es reimplementacion de la semantica Toba); 12 BLOCKED_EXTERNAL (c17, c25, c26, c27, c48, c51, c52, c53, c54, c55, c56, c57).
- Paridad en vivo (PHP vs Node replay, 9 casos nuevos): exit 9/9 identico; stdout identico 5/9; en c36, c42, c43, c44 difiere SOLO la linea 4 "TIEMPO: n segundos" (reloj de pared de PHP). No se normalizo para no relajar el gate: esos 4 NO cuentan como byte a byte contra una nueva ejecucion de PHP. Cifra honesta de byte a byte exacto: 44/60; 48/60 con 4 equivalentes salvo TIEMPO.

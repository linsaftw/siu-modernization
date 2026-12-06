# Auditoria CLI SIU-Toba (B2)

## Estado final (2026-12-05)

**60/60 operaciones con handler real en entorno completo**, 0 en replay. Detalle y fuentes: `../siu-toba-node/docs/PARIDAD-CLI-NORMALIZACION.md`, seccion "Estado final de los 60 comandos".

- **48 handlers puros** (no leen la instalacion): c01-c16, c18-c24, c28-c37, c38-c45, c46, c47, c49, c50, c58, c59, c60.
- **12 handlers de entorno** (leen instalacion, instancia, proyecto o PG): c17, c25, c26, c27, c48, c51, c52, c53, c54, c55, c56, c57.
- Sin entorno sintetico (`TOBA_INSTALACION_DIR` sin `bases.ini`): los 48 puros siguen reales; los 12 de entorno caen a replay.

## Alcance y limites (no cambian con el 60/60)

- La comparacion es byte a byte de stdout y exit contra capturas del oraculo PHP 3.5.2 (`TOBA_DIR=/app`). No se evaluan stderr ni efectos sobre archivos o BD, salvo que se indique.
- La unica normalizacion es el reloj `TIEMPO: n,nnn segundos` (aplicada en el comparador, no en las capturas). En c26 se normalizan ademas fechas y cronometros de phpDocumentor.
- Las fixtures sinteticas no se contrastan con la captura original. Los 12 de entorno usan una instalacion sintetica (`siu-par-app`, PG `siu-par-pg` en 127.0.0.1:55437, imagen `php:8.3-cli` para c26); sus fixtures reflejan esa instancia, no la del oraculo original.
- c51: solo se verifica la rama "extension wsf no cargada". La rama con wsf cargada no esta portada.
- Esto es un port y un replay de capturas: **no demuestra compatibilidad semantica con Toba**.

## Historico (superado)

- 2026-12-04: 39/60 por replay sin `TOBA_DIR`; luego 48/60 con capturas recapturadas y 12 BLOCKED. Ese conteo queda reemplazado por el estado final.
- Causa del "bucle de 1 MiB" en c36, c38-c45: `consola.php::dialogo_ingresar_texto` repite el prompt ante EOF; con stdin `desarrollo` termina con rc 0.
- Paridad en vivo de 9 casos: exit 9/9 identico; stdout identico en 5/9 y en 4 difiere solo en la linea `TIEMPO`.

## Inventario de operaciones

| ID | Operacion | Estado |
|---|---|---|
| c01 | `doc --help` | real (puro) |
| c02 | `instalacion --help` | real (puro) |
| c03 | `instalacion_silenciosa --help` | real (puro) |
| c04 | `instancia --help` | real (puro) |
| c05 | `item --help` | real (puro) |
| c06 | `nucleo --help` | real (puro) |
| c07 | `personalizacion --help` | real (puro) |
| c08 | `proyecto --help` | real (puro) |
| c09 | `servicios_web --help` | real (puro) |
| c10 | `test --help` | real (puro) |
| c11 | `toba --help` | real (puro) |
| c12 | `base --help` | real (puro) |
| c13 | `base` | real (puro) |
| c14 | `doc` | real (puro) |
| c15 | `toba` | real (puro) |
| c16 | `comando_inexistente` | real (puro; exit 0 segun captura) |
| c17 | `base listar --help` | real (entorno) |
| c18 | `base registrar --help` | real (puro) |
| c19 | `base desregistrar --help` | real (puro) |
| c20 | `base crear --help` | real (puro) |
| c21 | `base eliminar --help` | real (puro) |
| c22 | `base ejecutar_sql --help` | real (puro) |
| c23 | `base test_conexion --help` | real (puro) |
| c24 | `base actualizar_secuencias --help` | real (puro) |
| c25 | `doc wiki --help` | real (entorno) |
| c26 | `doc api_php --help` | real (entorno; docker php:8.3-cli + phpDocumentor 2.9.1 parcheado) |
| c27 | `doc api_js --help` | real (entorno; fuentes JS) |
| c28 | `instancia info --help` | real (puro) |
| c29 | `instancia verifica_existencia --help` | real (puro) |
| c30 | `instancia exportar --help` | real (puro) |
| c31 | `instancia regenerar --help` | real (puro) |
| c32 | `instancia crear_usuario --help` | real (puro) |
| c33 | `instancia editar_acceso --help` | real (puro) |
| c34 | `instancia desbloquear_ips --help` | real (puro) |
| c35 | `instancia migrar_toba --help` | real (puro) |
| c36 | `proyecto info --help` | real (puro) |
| c37 | `proyecto crear --help` | real (puro) |
| c38 | `proyecto compilar --help` | real (puro) |
| c39 | `proyecto ver_log --help` | real (puro) |
| c40 | `proyecto roles_script --help` | real (puro) |
| c41 | `proyecto actualizar --help` | real (puro) |
| c42 | `proyecto autoload --help` | real (puro) |
| c43 | `proyecto publicar --help` | real (puro) |
| c44 | `test automaticos --help` | real (puro) |
| c45 | `test convenciones --help` | real (puro) |
| c46 | `test ci --help` | real (puro) |
| c47 | `item ejecutar --help` | real (puro) |
| c48 | `nucleo validar_js --help` | real (entorno; www/js) |
| c49 | `nucleo zipversion --help` | real (puro) |
| c50 | `personalizacion test --help` | real (puro) |
| c51 | `servicios_web serv_generar_doc --help` | real (entorno; rama sin wsf) |
| c52 | `instancia info -i desarrollo` | real (entorno; PG) |
| c53 | `test convenciones -p toba_testing -i desarrollo` | real (entorno; port de convenciones, 1274/1274 mensajes) |
| c54 | `base listar --opcion_inexistente` | real (entorno) |
| c55 | `instancia info -i no_existe_instancia` | real (entorno) |
| c56 | `proyecto info -p no_existe_proyecto -i desarrollo` | real (entorno) |
| c57 | `test convenciones -p no_existe -i desarrollo` | real (entorno) |
| c58 | `servicios_web comando_inexistente` | real (puro) |
| c59 | `instalacion instalar --help` | real (puro) |
| c60 | `doc --version` | real (puro) |

Repeticiones en el denominador bruto (65 ejecuciones): c12-c16 aparecen dos veces; los duplicados no cuentan como casos nuevos.

## Pendientes honestos

1. Repetir los 12 de entorno en un entorno de test que provea `siu-par-app` y PG; sin eso no hay verificacion de esos casos.
2. c51: portar o probar la rama con extension wsf cargada.
3. Paridad semantica real con Toba: CLI 60/60 fuera de replay solo con entorno completo; REST contrastado en 26 contratos, el resto del REST no se afirma. REST Toba 3.5.2 real: 26/26 contratos PASS contra Node (siu-toba-modern, corrida 20261205T131123; solo 26 contratos, no todo el REST; la linea de error inesperado esta portada de la fuente sin captura).
4. c26 depende de un runtime PHP 8.3 con parches de vendor; no es el runtime original de Toba.

# Auditoria CLI SIU-Toba (B2)

## Alcance y procedencia

Se revisaron los artefactos locales disponibles en `../siu-toba-node` y `../siu-toba-modern`. No se ejecutaron `git`, por la restriccion del brief; por tanto no se verificaron los remotes ni el estado/SHAs locales. El `modern/PARITY.md` registra como baseline `v3.5.2` `acb20a865` y CLI Node `20261204-node`; tambien menciona v3.4.3 `e7efa797e`, con parche de compatibilidad sin commit, en secciones previas. Son referencias documentales, no SHAs corroborados en esta auditoria. No se pudo determinar una licencia aplicable a cada archivo/subrepo a partir de evidencia verificada; no inferir permiso de redistribucion.

Artefacto principal: `../siu-toba-node/.artifacts/parity-cli-20261204-node/summary.tsv` (65 filas de casos mas cabecera). El informe existente `../siu-toba-modern/modern/PARITY.md` confirma el resultado. No se ejecutaron baterias ni se hicieron cambios en los repos hermanos.

## Que mide el harness y por que informa 0/65

La bateria registra, por caso, `php_exit`, `node_exit`, `exit_igual` y `stdout_igual`; guarda stdout, stderr y exit en artefactos. La documentacion de `modern/diff/README.md` describe captura de stdout/stderr (tope 1 MiB) y timeout de 20 s; `NORMALIZATION.md` documenta la normalizacion aplicada por `normalize.sh`. La corrida comparativa de `parity-cli.sh` no registra columnas de stderr ni efectos sobre archivos/BD: no hay base para afirmar que estos se compararon. La otra bateria del harness (`modern/diff`) compara 11 grupos de `--help`; es una superficie distinta, no equivale a las 65 invocaciones.

La causa inmediata del 0/65 es inequívoca en `summary.tsv`: PHP sale con 0 en todas las filas y el CLI Node sale con 2 en todas; stdout tambien difiere en todas. `PARITY.md` explica que el ejecutable Node solo presenta su uso (`versions|catalog|install-args|install-gate|parity`) y no implementa los comandos Toba invocados. No hay equivalencias CLI demostradas; scaffold/uso no cuenta como implementacion.

El denominador bruto contiene 65 ejecuciones, pero no 65 operaciones unicas: c12–c16 se repiten al final (5 duplicados de los casos c12–c16 anteriores). Hay 60 IDs distintos, antes de resolver si cada invocacion es un caso valido y reproducible. Ademas, `--help` produce exit 0 en PHP y mide interfaz/ayuda, no comportamiento funcional; las invocaciones de error/instancia pueden depender del fixture. Asi, 0/65 es un conteo correcto de igualdad de las 65 ejecuciones registradas, no una medida limpia de cobertura funcional ni del universo de operaciones Toba.

## Inventario de ejecuciones

Estado: **falta** = no equivalente en el candidato (exit 2 vs PHP 0); **invalida el caso** = duplicado del denominador, no evidencia adicional. Ningun caso queda como equivalente. Orden y argumentos segun `summary.tsv`.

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

1. **P0 — reproducibilidad:** con acceso Git autorizado, registrar remotes, SHA exactos, licencias y version de ambos repos; conservar el artefacto crudo asociado a cada corrida.
2. **P0 — validez:** quitar duplicados c12–c16 o identificarlos explicitamente como repeticion de determinismo; definir denominador por operaciones unicas y clasificar fixtures/errores esperados. No borrar casos solo para elevar el porcentaje.
3. **P0 — raiz:** implementar el despacho real de comandos en `siu-toba-node` o reconocer BLOCKED_EXTERNAL para comandos que dependan de runtime/ABI PHP o contratos no disponibles. El ejecutable de scaffold no es equivalencia.
4. **P1 — diferencial:** repetir fixtures aislados y comparar exit, stdout, stderr y efectos pertinentes; normalizar solo valores no deterministas documentados. No afirmar efectos de BD si no se midieron por caso.
5. **P1 — cierre:** publicar resultados por operacion y version, sin mezclar los 11 grupos de help del diferencial `modern/diff` con esta bateria de 65 ejecuciones.

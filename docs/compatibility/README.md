# Compatibilidad de UI (Toba drop-in)

Dueño: agente COMPAT-UI. Fecha de corte: 2026-12-03.

Archivos:
- `ui-contracts.yml`: contratos de UI (selectores, rutas, formulas de ids) con estado de evidencia.
- `matrix.yml`: matriz producto x version x PHP x PG x esquema x consumidor x auth x personalizacion.
- Fixture y test de ids: `modern/compat/ef-ids/` en el fork `siu-toba-modern` (rama `modernization/integration`, commit `191fb6547`).

## Estados (ui-contracts.yml)

| Estado | Significado |
|---|---|
| observed-public | visto en portal publico segun el addendum; no re-verificado aqui |
| verified-source | confirmado en codigo de Toba, con paths:linea |
| verified-fixture | confirmado con el fixture sintetico y su test |
| unverified | afirmado sin evidencia propia; no es contrato |
| not-applicable | fuera de alcance |

## Formula de ids html de efs (Toba 3.5.2 y 3.4.3)

Rutas relativas a `php/nucleo/componentes/interface/` del framework. Entre paréntesis, 3.4.3 (worktree `SIU/modern/.worktrees/v3.4.3`).

1. Prefijo de submit: `toba_ei_formulario.php:13` (`$_prefijo = 'form'`).
2. Submit: `toba_ei.php:54` (`:53`): `$this->_submit = $this->_prefijo.'_'.$this->_id[1];`. `_id[1]` es `_info['objeto']` (`toba_componente.php:61`).
3. Id html del ef: `efs/toba_ef.php:73` (`:72`): `"ef_" . $this->padre->get_id_form() . $this->id`. `get_id_form()` del padre devuelve `_submit` (`toba_ei.php:754-757`). `$this->id` es el identificador de la fila de metadatos.
4. Multiplexado ML: `efs/toba_ef.php:547` (`:546`): `$agregado . '_' . $this->id_form_orig`. Llamadas en `toba_ei_formulario_ml.php:331, 356, 651, 848, 960`.
5. Lectura en POST: `efs/toba_ef.php:695` (`:694`): `$_POST[$this->id_form]`.
6. Nombre del `<form>`: `"formulario_toba"` en `toba_ci.php:43`, `toba_ei_pantalla.php:39` (3.5.2) y `toba_ci.php:43` (3.4.3).
7. Clave de diff de metadatos: `componentes/definicion/toba_ei_formulario_def.php:15-16`: `diff_clave = 'identificador'`, `diff_excluir = objeto_ei_formulario_fila`. Tabla `apex_objeto_ei_formulario_ef`.

Consecuencia: el id html depende solo de `objeto` y `identificador`. No depende de la fila, del orden, ni de la personalizacion (siempre que el identificador no cambie). Sin separador entre submit e identificador: `form_940001` + `usuario` = `ef_form_940001usuario`. Esa concatenacion puede colisionar entre objetos (`94000`+`1usuario` contra `940001`+`usuario`); el test lo documenta.

## Cascada de personalizacion

- `php/modelo/personalizacion/toba_personalizacion.php:10` (`dir_personalizacion = 'personalizacion'`); `:79-90` lee `personalizacion.ini` (`iniciada = si`).
- `:386-395` schema de personalizacion; `:424-431` cambia el schema del proyecto; `:140` clona el schema.
- Los metadatos cambian en la base, no en el HTML generado por la formula. Por eso los ids son estables si el identificador se mantiene.

## Fixture y test de ids (modern/compat/ef-ids)

- `fixture/metadata-synthetic.json`: metadatos inventados, objetos 940001 y 940002, incluye `_datosusuario`, variante con filas y orden distintos, prefijos ML y una pagina con colision.
- `EfIdGenerationTest.php`: 16 checks (golden, orden, personalizacion, unicidad, renombrado, ML, colision, deriva de fuente).
- `run.sh`: corre en `php:8.3-cli@sha256:a59cecda6bd7ba9b117d3f1047963fdd6e04f8a87012401831ef3caf44324f9a`, sin red, montajes de solo lectura, serializado con flock sobre `.artifacts/heavy.lock` del fork.
- Resultado: 3.5.2 16/16 y 3.4.3 16/16, exit 0 (sesion 2026-12-03).
- Limite: prueba la formula y la deriva de lineas fuente. No arranca Toba ni genera metadatos reales.

## Araucano

- Ids generados por metadatos. No hardcodear. Los tests derivan ids de `identificador` del objeto.
- El patron del addendum `ef_form_<id>_datosusuario` no coincide con la formula (no hay `_` entre objeto e identificador). Queda `unverified` hasta comparar con metadatos reales del objeto.

## Guarani 3w UNSAM y UNQ

- Inventario DOM y rutas: solo lo indicado en el addendum (`observed-public`). No se navego ningun portal ni se envio formulario. No se hizo login ni fuzz contra produccion.
- `input#login` esta duplicado con `div#login`. Acotar cualquier selector dentro de `form#guarani_form_login`.

## Como se corre

- Test de ids: `modern/compat/ef-ids/run.sh` en el fork. Pesado solo via flock; el helper no modifica `scripts/dev.sh`.
- Diff de baseline: `modern/scripts/baseline.sh` via `scripts/dev.sh toba` (V=3.5.2|3.4.3). No se corrio en esta pasada.

## Desviaciones y pendientes

- Hooks y helpers en bash+jq (ver `docs/adr/0007-hooks-y-helpers-en-bash-jq.md` (ya registra la desviacion; no se creo ADR nueva para no duplicar)).
- `SIU/modern/.worktrees/v3.4.3` tiene VERSION 3.4.1 pese a estar en el tag v3.4.3. Sin resolver.
- Sin corrida de 3.4.3 en `modern/diff/out`. Sin corrida de esquema, auth ni personalizacion. Ver `matrix.yml`.

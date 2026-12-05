# Artefactos trackeados B2

## Builds TypeScript

`backend-node/tsconfig.build.json` define `outDir: "dist"` y compila únicamente `src/**/*.ts`, excluyendo tests, `dist` y `node_modules`. `scripts/diff/nodo.sh` conserva el mismo build y fija `--outDir "dist-$ID"` para sus copias diferenciales. Por lo tanto, `backend-node/dist/` y `backend-node/dist-*` son salidas generadas, no fuentes. `.gitignore` ahora excluye ambas familias.

Hay 1394 paths trackeados bajo `backend-node/dist`, `dist-h2v2`, `dist-pers` y `dist-pt`. El coordinador puede retirarlos del índice sin borrar archivos locales con:

```sh
git rm -r --cached backend-node/dist backend-node/dist-h2v2 backend-node/dist-pers backend-node/dist-pt
```

La inspección de nombres de archivos `.log`, `.dump` y `.txt` no identificó otros artefactos trackeados cuya propiedad generada estuviera probada; no se recomienda retirar ninguno adicional sin evidencia.

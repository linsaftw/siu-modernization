STATUS: DONE

Plan 5 (limpieza). Archivos: .gitignore y informe docs/qa/ARTEFACTOS-TRACKEADOS-B2.md. git ls-files rastrea ~1394 archivos de build en backend-node/dist, dist-h2v2, dist-pers, dist-pt. Prueba propiedad (generados por tsc build, no fuente; compara con tsconfig.build.json outDir y scripts/diff/nodo.sh) y agrega ignores correctos (dist/, dist-*/ en backend-node). NO ejecutes git rm; deja en el informe el comando exacto 'git rm -r --cached ...' para que lo corra el coordinador, mas la lista de cualquier otro artefacto trackeado de propiedad probada (logs, dumps, .txt sueltos).

Resumen final:
- Cambios: .gitignore; docs/qa/ARTEFACTOS-TRACKEADOS-B2.md.
- Evidencia: git ls-files ... | wc -l => 1394; tsconfig.build.json outDir=dist y nodo.sh outDir=dist-$ID.
- Pendiente: coordinador ejecuta el git rm -r --cached documentado.
- Estado: evidencia aportada por el worker; el comando git reportado no se repitió.

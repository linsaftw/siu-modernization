import fs from 'node:fs'
import { request, type FullConfig } from '@playwright/test'
import { CLAVE_DEMO, CUENTA, DIR_SESION, archivoSesion } from './support'

// Inicia sesión UNA vez por rol y guarda el estado (cookies). El backend limita los intentos
// de login por IP (30 / 15 min) y por usuario (20 / 15 min): no iniciar sesión en cada test.

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? process.env.E2E_BASE_URL ?? 'http://localhost:8765'
  fs.mkdirSync(DIR_SESION, { recursive: true })

  for (const rol of ['docente', 'admin'] as const) {
    const contexto = await request.newContext({ baseURL })
    try {
      const csrf = await contexto.get('/api/demo/v1/acceso/csrf')
      if (!csrf.ok()) throw new Error(`csrf HTTP ${csrf.status()}`)
      const token = (await csrf.json()) as { nombreCabecera: string; token: string }

      const login = await contexto.post('/api/demo/v1/acceso/sesiones', {
        headers: { 'Content-Type': 'application/json', [token.nombreCabecera]: token.token },
        data: { usuario: CUENTA[rol], clave: CLAVE_DEMO },
      })
      if (!login.ok()) {
        // Sin sesión: las suites que la necesitan fallan con el archivo ausente; las públicas siguen.
        console.warn(`e2e: login ${CUENTA[rol]} HTTP ${login.status()}`)
        fs.rmSync(archivoSesion(rol), { force: true })
        continue
      }

      await contexto.storageState({ path: archivoSesion(rol) })
    } finally {
      await contexto.dispose()
    }
  }
}

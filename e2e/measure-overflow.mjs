// Uso: node scripts/measure-overflow.mjs <baseURL> <ruta> <usuario> [ancho=360]
// Lista los elementos cuyo borde derecho supera el ancho del viewport (diagnostico de desborde horizontal).
import { chromium } from '@playwright/test'
const [base, ruta, usuario, ancho = '360'] = process.argv.slice(2)
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: Number(ancho), height: 800 }, baseURL: base })
const api = '/api/demo/v1'
const csrf = await (await ctx.request.get(`${api}/acceso/csrf`)).json()
await ctx.request.post(`${api}/acceso/sesiones`, {
  headers: { 'Content-Type': 'application/json', [csrf.nombreCabecera]: csrf.token },
  data: { usuario, clave: process.env.E2E_CLAVE ?? 'Clave-Sintetica-2027!' },
})
const p = await ctx.newPage()
await p.goto(ruta)
await p.waitForLoadState('networkidle')
const r = await p.evaluate((w) => {
  const out = []
  document.querySelectorAll('body *').forEach((e) => {
    const x = e.getBoundingClientRect()
    if (x.right > w + 1) out.push(`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} right=${Math.round(x.right)} w=${Math.round(x.width)}`)
  })
  return { scrollWidth: document.documentElement.scrollWidth, out: out.slice(0, 15) }
}, Number(ancho))
console.log(JSON.stringify(r, null, 1))
await b.close()

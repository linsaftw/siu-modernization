// Sirve frontend/dist (estatico) y hace proxy de /api y /guarani hacia un nodo Node propio.
// Sin dependencias: solo node:http. Uso:
//   PORT=8765 NODO_URL=http://127.0.0.1:18220 node scripts/e2e/servir-stack-node.mjs
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const DIST = process.env.DIST_DIR ?? path.join(RAIZ, 'frontend', 'dist')
const PORT = Number(process.env.PORT ?? 8765)
const NODO = new URL(process.env.NODO_URL ?? 'http://127.0.0.1:18220')
const PROXY = ['/api/', '/guarani/']
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error(`falta ${DIST}/index.html: construir con (cd frontend && npm run build)`)
  process.exit(2)
}

function proxy(req, res) {
  const salida = http.request({ host: NODO.hostname, port: NODO.port, method: req.method, path: req.url, headers: { ...req.headers, host: NODO.host } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  salida.on('error', (e) => { res.writeHead(502, { 'content-type': 'text/plain' }); res.end(`nodo no responde: ${e.message}`) })
  req.pipe(salida)
}

function estatico(req, res) {
  const url = new URL(req.url ?? '/', 'http://x')
  let rel = decodeURIComponent(url.pathname)
  let archivo = path.join(DIST, path.normalize(rel))
  if (!archivo.startsWith(DIST)) { res.writeHead(403); return res.end() }
  if (!fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) archivo = path.join(DIST, 'index.html') // SPA fallback
  res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  fs.createReadStream(archivo).pipe(res)
}

http.createServer((req, res) => {
  if (PROXY.some((p) => (req.url ?? '').startsWith(p))) return proxy(req, res)
  return estatico(req, res)
}).listen(PORT, '127.0.0.1', () => console.log(`stack node en http://127.0.0.1:${PORT} -> ${NODO.origin}`))

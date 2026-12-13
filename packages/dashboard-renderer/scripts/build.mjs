import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// The sandbox and offline thumbnail worker both consume one self-contained document.
const root = new URL('../', import.meta.url)
const result = await build({
  root: fileURLToPath(root), configFile: false, logLevel: 'error',
  resolve: { dedupe: ['react', 'react-dom'] },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false, cssCodeSplit: false, target: 'es2022', minify: true,
    lib: { entry: fileURLToPath(new URL('src/main.tsx', root)), formats: ['iife'], name: 'DashboardRenderer' }
  }
})
const output = [result].flat().flatMap(bundle => bundle.output)
const entry = output.find(file => file.type === 'chunk' && file.isEntry)
const css = output.find(file => file.type === 'asset' && file.fileName.endsWith('.css'))
if (!entry || !css || output.length !== 2) throw new Error('Expected one inline renderer script and stylesheet')
const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"
const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css.source.replace(/<\/style/gi, '<\\/style')}</style></head>
<body><div id="root"></div><script>${entry.code.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
await mkdir(new URL('dist/', root), { recursive: true })
await writeFile(new URL('dist/renderer.html', root), html)

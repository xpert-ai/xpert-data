import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { build } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { readRendererHtml } from './renderer-asset.mjs'
import { createHash } from 'node:crypto'
import { writeDistManifest, verifyDist } from './dist-manifest.mjs'
const root = dirname(dirname(fileURLToPath(import.meta.url)))
await mkdir(join(root, 'dist/remote'), { recursive: true })
const renderer = readRendererHtml()
await writeFile(join(root, 'dist/remote/renderer.html'), renderer)
await writeFile(join(root, 'dist/remote/renderer-source.json'), JSON.stringify({ package: '@xpert-ai/dashboard-renderer', asset: 'renderer.html', sha256: createHash('sha256').update(renderer).digest('hex') }, null, 2))
for (const [name, entry] of [['app', 'library-entry.tsx'], ['document', 'main.tsx'], ['asset', 'asset-entry.tsx']]) {
  const result = await build({ configFile: false, root, plugins: [tailwindcss()], logLevel: 'warn',
    // Workspace UI and its Radix dependencies must share the consumer's React dispatcher.
    resolve: { dedupe: ['react', 'react-dom'] },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, cssCodeSplit: false, target: 'es2022', minify: true,
      lib: { entry: join(root, 'src/remote', entry), name: 'LiveDashboard', formats: ['iife'], fileName: name } } })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) => item.output)
  for (const output of outputs) {
    if (output.type === 'chunk' && output.isEntry) await writeFile(join(root, 'dist/remote', name + '.js'), output.code)
    if (output.type === 'asset' && output.fileName.endsWith('.css')) await writeFile(join(root, 'dist/remote', name + '.css'), output.source)
  }
}
await writeDistManifest(root)
await verifyDist(root)

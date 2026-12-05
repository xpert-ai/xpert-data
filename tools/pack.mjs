import { plugins, root, run } from './packages.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const output = join(root, 'artifacts')
await mkdir(output, { recursive: true })
const packages = []
for (const { directory, manifest } of await plugins()) {
  run('corepack', ['pnpm', 'pack', '--pack-destination', output], directory)
  const file = join(output, `${manifest.name.replace('@', '').replace('/', '-')}-${manifest.version}.tgz`)
  const packed = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], { encoding: 'utf8' }))
  if (packed.name !== manifest.name || packed.version !== manifest.version) throw new Error('Packed metadata mismatch')
  const entries = execFileSync('tar', ['-tf', file], { encoding: 'utf8' }).split('\n')
  if (!entries.includes('package/index.cjs') || !entries.includes('package/dist/index.js')) throw new Error(`Missing runtime: ${manifest.name}`)
  if (entries.some(name => name.includes('node_modules/'))) throw new Error('node_modules must not be packed')
  if (manifest.name === '@xpert-ai/plugin-live-dashboard' && !entries.includes('package/dist/remote/renderer.html')) throw new Error('Missing renderer')
  packages.push({ name: manifest.name, version: manifest.version, file: relative(root, file), sha256: createHash('sha256').update(await readFile(file)).digest('hex') })
}
await writeFile(join(output, 'manifest.json'), JSON.stringify({ packages }, null, 2) + '\n')
console.log(`Packed ${packages.length} plugins; artifacts/manifest.json records exact archive hashes.`)

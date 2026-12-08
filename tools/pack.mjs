import { plugins, root, run } from './packages.mjs'
import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { candidateArchive, verifyPluginArchive } from './plugin-archive.mjs'

const { values } = parseArgs({ options: { package: { type: 'string' }, version: { type: 'string' }, out: { type: 'string' } } })
if (values.version && !values.package) throw Error('--version requires --package')
const selected = (await plugins()).filter(({ manifest }) => !values.package || manifest.name === values.package)
if (!selected.length) throw Error(`Unknown plugin: ${values.package}`)
const output = values.out ? resolve(values.out) : join(root, 'artifacts')
await mkdir(output, { recursive: true })
const packages = []
const temporary = await mkdtemp(join(tmpdir(), 'xpert-data-pack-'))
try {
  for (const { directory, manifest } of selected) {
    run('corepack', ['pnpm', 'pack', '--pack-destination', temporary], directory)
    const stem = manifest.name.replace('@', '').replace('/', '-')
    const original = await readFile(join(temporary, `${stem}-${manifest.version}.tgz`))
    await verifyPluginArchive(original, manifest)
    const version = values.version ?? manifest.version
    const bytes = values.version ? await candidateArchive(original, version) : original
    const verified = await verifyPluginArchive(bytes, { name: manifest.name, version })
    const file = join(output, `${stem}-${version}.tgz`)
    if (values.version) {
      try { await writeFile(file, bytes, { flag: 'wx' }) }
      catch (error) {
        if (error.code !== 'EEXIST' || !(await readFile(file)).equals(bytes)) throw error
      }
    } else await writeFile(file, bytes)
    packages.push({ ...verified, file: relative(root, file), sha256: createHash('sha256').update(bytes).digest('hex') })
  }
} finally {
  await rm(temporary, { recursive: true, force: true })
}
await writeFile(join(output, 'manifest.json'), JSON.stringify({ packages }, null, 2) + '\n')
console.log(`Packed ${packages.length} plugins; ${relative(root, join(output, 'manifest.json'))} records archive and Action hashes.`)

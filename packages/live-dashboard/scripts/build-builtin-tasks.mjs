import { createRequire } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { buildExplorePackage } = require('./explore-package.cjs')
const { encodePackage, reference } = require('../dist/lib/library/archive.js')
const blueprints = require('../src/lib/library/catalog-blueprints.json').filter(item => item.kind === 'example-task')
const archive = buildExplorePackage(), output = new URL('../dist/builtin-tasks/', import.meta.url)
const verify = process.argv.includes('--verify')
if (!verify) await mkdir(output, { recursive: true })
for (const entry of blueprints) {
  const root = archive.resources.find(item => item.kind === 'example-task' && item.catalogKey === entry.key && item.logicalId === entry.logicalId)
  if (!root) throw Error(`Missing built-in task: ${entry.key}`)
  const selected = new Map()
  function visit(document) {
    const ref = reference(document)
    if (selected.has(ref.sha256)) return
    selected.set(ref.sha256, document)
    for (const dependency of document.dependencies) {
      const child = archive.resources.find(item => reference(item).sha256 === dependency.sha256)
      if (!child) throw Error(`Missing built-in dependency: ${dependency.alias}`)
      visit(child)
    }
  }
  visit(root)
  const resources = [...selected.values()]
  const blobs = new Map(resources.flatMap(item => item.assets.map(asset => [asset.sha256, archive.blobs.get(asset.sha256)])))
  const bytes = encodePackage({ roots: [reference(root)], resources, blobs }), path = new URL(`${entry.key}.zip`, output)
  if (verify) {
    if (!(await readFile(path)).equals(bytes)) throw Error(`Stale built-in task: ${entry.key}`)
  } else await writeFile(path, bytes)
}
if ((await readdir(output)).length !== blueprints.length) throw Error('Unexpected built-in task assets')
console.log(`${verify ? 'Verified' : 'Built'} ${blueprints.length} isolated task packages in ${fileURLToPath(output)}`)

import { createRequire } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { readThemeCover } from './theme-covers.mjs'
const require = createRequire(import.meta.url)
const designs = require('../src/lib/library/builtin-theme-designs.json')
const entries = require('../src/lib/library/catalog-blueprints.json')
const { resourceV2Schema } = require('../dist/lib/library/resource-contract.js')
const { encodePackage, reference } = require('../dist/lib/library/archive.js')
const { sha256 } = require('../dist/lib/library/resource-json.js')
const output = new URL('../dist/builtin-themes/', import.meta.url), verify = process.argv.includes('--verify')
if (!verify) await mkdir(output, { recursive: true })
for (const spec of designs) {
  const entry = entries.find(x => x.key === spec.key), license = { identifier: 'MIT', attribution: 'Xpert authored visual themes' }
  const cover = await readThemeCover(spec)
  const asset = { id: 'cover', sha256: sha256(cover), size: cover.length, mimeType: 'image/png', fileName: spec.key + '.png', purpose: 'cover', license }
  const document = resourceV2Schema.parse({ schema: 'xpert.library.resource', formatVersion: 2, kind: 'visual-theme',
    logicalId: entry.logicalId, version: '1.0.0', catalogKey: entry.key, locale: 'zh-Hans', title: entry.translations['zh-Hans'].title, description: entry.translations['zh-Hans'].description,
    translations: Object.fromEntries(Object.entries(entry.translations).map(([locale, { title, description }]) => [locale, { title, description }])),
    categories: entry.categories, tags: [spec.design.treatment, spec.design.density], license,
    provenance: { kind: 'user-provided', description: 'Original Xpert design values and stylesheet. Cover rendered from the same implementation using synthetic analysis data. No third-party artwork or source code included.' },
    presentation: { coverAssetId: 'cover', appearance: spec.design.appearance }, dependencies: [], assets: [asset],
    content: { renderer: 'live-dashboard.html', design: spec.design } })
  const bytes = encodePackage({ roots: [reference(document)], resources: [document], blobs: new Map([[asset.sha256, cover]]) }), path = new URL(spec.key + '.zip', output)
  if (verify) { if (!(await readFile(path)).equals(bytes)) throw Error(`Stale theme ${spec.key}`) } else await writeFile(path, bytes)
}
if ((await readdir(output)).length !== designs.length) throw Error('Unexpected theme assets')
console.log(`${verify ? 'Verified' : 'Built'} ${designs.length} visual theme packages`)

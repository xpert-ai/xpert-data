import { createRequire } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { componentSpec } from './components/specs.mjs'
import { componentSource, readComponentCover } from './component-covers.mjs'
const require = createRequire(import.meta.url),
  entries = require('../src/lib/library/catalog-blueprints.json').filter(
    (x) => x.kind === 'component'
  )
const {
    resourceV2Schema
  } = require('../dist/lib/library/resource-contract.js'),
  { encodePackage, reference } = require('../dist/lib/library/archive.js'),
  { sha256 } = require('../dist/lib/library/resource-json.js')
const output = new URL('../dist/builtin-components/', import.meta.url),
  verify = process.argv.includes('--verify'),
  script = await componentSource(),
  style = await readFile(new URL('./components/style.css', import.meta.url)),
  guide = await readFile(
    new URL(
      '../skills/live-dashboard/references/components.md',
      import.meta.url
    )
  )
if (!verify) await mkdir(output, { recursive: true })
for (const entry of entries) {
  const spec = componentSpec(entry),
    license = {
      identifier: 'MIT',
      attribution: 'Xpert authored component implementation'
    },
    blobs = new Map(),
    assets = []
  function asset(id, fileName, bytes, mimeType, purpose = 'supporting') {
    const value = {
      id,
      fileName,
      sha256: sha256(bytes),
      size: bytes.length,
      mimeType,
      purpose,
      license
    }
    assets.push(value)
    blobs.set(value.sha256, bytes)
    return id
  }
  const cover = await readComponentCover(entry, script)
  const files = {
    script: asset(
      'script',
      'component.js.txt',
      Buffer.from(script),
      'text/plain'
    ),
    style: asset('style', 'component.css.txt', style, 'text/plain'),
    config: asset(
      'config',
      'component-config.json',
      Buffer.from(JSON.stringify(spec.config, null, 2)),
      'application/json'
    ),
    guide: asset('guide', 'component-guide.md', guide, 'text/plain')
  }
  const document = resourceV2Schema.parse({
    schema: 'xpert.library.resource',
    formatVersion: 2,
    kind: 'component',
    logicalId: entry.logicalId,
    version: '1.0.0',
    catalogKey: entry.key,
    locale: 'zh-Hans',
    title: entry.translations['zh-Hans'].title,
    description: entry.translations['zh-Hans'].description,
    translations: Object.fromEntries(
      Object.entries(entry.translations).map(
        ([locale, { title, description }]) => [locale, { title, description }]
      )
    ),
    categories: entry.categories,
    tags: [spec.kind],
    license,
    provenance: {
      kind: 'user-provided',
      description:
        'Original Xpert component code. Cover uses synthetic fixtures through the same runtime; production files contain no sample rows or vendor source.'
    },
    presentation: {
      coverAssetId: asset(
        'cover',
        entry.key + '.png',
        cover,
        'image/png',
        'cover'
      ),
      appearance: 'light'
    },
    dependencies: [],
    assets,
    content: {
      renderer: 'live-dashboard.html',
      rendererVersion: 1,
      componentKey: spec.kind,
      title: entry.translations['zh-Hans'].title,
      fields: spec.fields,
      libraries: spec.requiresLibraries,
      files,
      usage: spec.usage
    }
  })
  const bytes = encodePackage({
      roots: [reference(document)],
      resources: [document],
      blobs
    }),
    path = new URL(entry.key + '.zip', output)
  if (verify) {
    if (!(await readFile(path)).equals(bytes))
      throw Error('Stale component ' + entry.key)
  } else await writeFile(path, bytes)
}
if ((await readdir(output)).length !== entries.length)
  throw Error('Unexpected component packages')
console.log(
  `${verify ? 'Verified' : 'Built'} ${entries.length} component packages`
)

// Index the catalog's canonical PNGs for bundled views and provenance checks.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const entries = JSON.parse(await readFile(new URL('scripts/content/library-catalog.json', root), 'utf8'))
const provenance = {
  origin: 'original-code-authored',
  createdAt: '2026-11-07',
  generator: 'scripts/generate-catalog-art.mjs',
  purpose: 'Original catalog previews. Analysis templates and visual themes depict rendered HTML with synthetic data; components use their production implementation. No third-party screenshots.',
  entries: []
}
const imports = [], map = []
for (const [i, entry] of entries.entries()) {
  const file = entry.preview
  const png = await readFile(new URL(`assets/library/catalog/${file}`, root))
  provenance.entries.push({ id: entry.id, file, origin: provenance.origin, sha256: createHash('sha256').update(png).digest('hex') })
  imports.push(`import preview${i} from '../../assets/library/catalog/${file}'`)
  map.push(`  '${file}': preview${i},`)
}

await writeFile(new URL('src/remote/library-catalog-images.ts', root),
  imports.join('\n') + '\n\nexport const catalogImages: Record<string, string> = {\n' + map.join('\n') + '\n}\n')
await writeFile(new URL('assets/library/catalog/provenance.json', root), JSON.stringify(provenance, null, 2) + '\n')
console.log(`Indexed ${entries.length} catalog PNG previews`)

// Embed locally rendered previews from the maintained template, theme and component implementations.
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
const root = new URL('../', import.meta.url)
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))
const entries = await read('scripts/content/library-catalog.json')
const labels = await read('src/remote/locales/zh-Hans.json')
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const provenance={origin:'original-code-authored',createdAt:'2026-11-07',generator:'scripts/generate-catalog-art.mjs',purpose:'Original catalog previews. Analysis templates and visual themes depict rendered HTML with synthetic data; components use their production implementation. No third-party screenshots.',entries:[]}
const imports=[],map=[]
for(const [i,entry] of entries.entries()){
 entry.preview=`${entry.id}.svg`
 const component=entry.kind==='component',width=component?1160:1440,height=component?720:900
 const source=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>${esc(labels[entry.titleKey])} · 实际演示预览</title><image width="${width}" height="${height}" href="data:image/png;base64,${(await readFile(new URL(`assets/library/catalog/${entry.id}.png`,root))).toString('base64')}"/></svg>\n`

 await writeFile(new URL(`assets/library/catalog/${entry.preview}`,root),source)
 provenance.entries.push({id:entry.id,file:entry.preview,origin:'original-code-authored',sha256:createHash('sha256').update(source).digest('hex')})
 imports.push(`import preview${i} from '../../assets/library/catalog/${entry.preview}'`)
 map.push(`  '${entry.preview}': preview${i},`)
}
await writeFile(new URL('scripts/content/library-catalog.json',root),JSON.stringify(entries,null,2)+'\n')
await writeFile(new URL('src/remote/library-catalog-images.ts',root),imports.join('\n')+'\n\nexport const catalogImages: Record<string, string> = {\n'+map.join('\n')+'\n}\n')
await writeFile(new URL('assets/library/catalog/provenance.json',root),JSON.stringify(provenance,null,2)+'\n')
for(const file of await readdir(new URL('assets/library/catalog/',root)))if(file.endsWith('.webp'))await unlink(new URL(`assets/library/catalog/${file}`,root))
console.log(`Generated ${entries.length} original SVG previews in ${fileURLToPath(new URL('assets/library/catalog/',root))}`)

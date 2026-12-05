import { readdir, readFile, access } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { root } from './packages.mjs'

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', '.nx', 'artifacts'].includes(entry.name)) continue
    const file = join(directory, entry.name)
    if (entry.isDirectory()) await walk(file)
    else if (entry.name === 'docs.json') {
      const config = JSON.parse(await readFile(file, 'utf8'))
      async function visit(value) {
        if (!value || typeof value !== 'object') return
        for (const [key, child] of Object.entries(value)) {
          if (key === 'pages' && Array.isArray(child)) for (const page of child) {
            if (typeof page === 'string' && !page.startsWith('http')) {
              const candidates = [page, `${page}.mdx`, `${page}.md`].map(name => join(dirname(file), name))
              if (!(await Promise.all(candidates.map(path => access(path).then(() => true, () => false)))).some(Boolean)) throw new Error(`Missing navigation page ${page} in ${file}`)
            } else await visit(page)
          }
          else if (Array.isArray(child)) for (const element of child) await visit(element)
          else await visit(child)
        }
      }
      await visit(config)
    }
  }
}
await walk(root)
console.log('All Mintlify navigation pages resolve.')

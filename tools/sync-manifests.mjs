import { plugins } from './packages.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

for (const { directory, manifest } of await plugins()) {
  const file = join(directory, '.xpertai-plugin/plugin.json')
  try {
    const portable = JSON.parse(await readFile(file, 'utf8'))
    portable.version = manifest.version
    await writeFile(file, JSON.stringify(portable, null, 2) + '\n')
  } catch (error) { if (error.code !== 'ENOENT') throw error }
}

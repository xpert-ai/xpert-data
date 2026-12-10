import { plugins, root, run } from './packages.mjs'
import { readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

run('corepack', ['pnpm', '--filter', 'plugin-dev-harness', 'run', 'build'])
for (const { directory, manifest } of await plugins()) {
  run(process.execPath, ['tools/check-plugin-metadata.mjs', '--package', relative(root, directory)])
  run(process.execPath, ['tools/plugin-dev-harness/dist/index.js', '--workspace', directory, '--plugin', manifest.name])
  if (manifest.scripts?.['verify:dist']) run('corepack', ['pnpm', 'run', 'verify:dist'], directory)
  try {
    const portable = JSON.parse(await readFile(join(directory, '.xpertai-plugin/plugin.json'), 'utf8'))
    if (portable.version !== manifest.version || portable.name !== manifest.name) throw new Error(`Manifest mismatch: ${manifest.name}`)
  } catch (error) { if (error.code !== 'ENOENT') throw error }
}
run(process.execPath, [join(root, 'tools/verify-datax-dashboard-schema.mjs')])
run(process.execPath, [join(root, 'tools/check-docs.mjs')])
console.log('All plugin metadata, lifecycles, generated assets and documentation checked.')

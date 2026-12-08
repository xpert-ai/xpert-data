// Reproduce the selected host's production dependency boundary outside all workspaces.
// Supported host peers match plugin-sdk-versioning.ts in Xpert Platform 3.40.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, mkdtemp, symlink, realpath } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { root } from './packages.mjs'
import { verifyPluginArchive } from './plugin-archive.mjs'
const platform = process.argv[2] && resolve(process.argv[2])
assert.ok(platform, 'Usage: corepack pnpm test:archive /absolute/path/to/platform')
const output = await mkdtemp(join(tmpdir(), 'xpert-data-archives-'))
const env = { ...process.env }; delete env.NODE_PATH
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' })
  if (result.status !== 0) throw Error(`${command} failed in ${cwd}\n${result.stderr}\n${result.stdout}`)
}
const { packages } = JSON.parse(await readFile(join(root, 'artifacts/manifest.json'), 'utf8'))
for (const pkg of packages.filter(pkg => !process.argv[3] || pkg.name === process.argv[3])) {
  const archive = join(root, pkg.file)
  const bytes = await readFile(archive)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pkg.sha256)
  await verifyPluginArchive(bytes, pkg)
  const directory = join(output, pkg.name.split('/').at(-1)); await mkdir(directory)
  run('tar', ['-xzf', archive, '-C', directory, '--strip-components=1'], output)
  const path = join(directory, 'package.json'), original = await readFile(path, 'utf8'), manifest = JSON.parse(original)
  // The host deliberately excludes dev and peer requirements from npm resolution.
  const runtime = Object.fromEntries(Object.entries(manifest).filter(([key]) => ['name', 'version', 'type', 'main', 'module', 'exports', 'bin', 'dependencies', 'optionalDependencies', 'overrides', 'engines', 'os', 'cpu'].includes(key)))
  await writeFile(path, JSON.stringify(runtime))
  try { run('npm', ['install', '--omit=dev', '--omit=peer', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund', '--package-lock=false'], directory) }
  finally { await writeFile(path, original) }
  for (const peer of ['@xpert-ai/plugin-sdk', '@xpert-ai/contracts', 'typeorm', '@nestjs/typeorm']) {
    if (!manifest.peerDependencies?.[peer]) continue
    const target = join(directory, 'node_modules', peer); await mkdir(dirname(target), { recursive: true })
    let hostPath
    try { hostPath = await realpath(join(platform, 'node_modules', peer)) }
    catch (error) {
      if (error.code !== 'ENOENT' || !['@xpert-ai/plugin-sdk', '@xpert-ai/contracts'].includes(peer)) throw error
      hostPath = await realpath(join(platform, 'packages', peer.split('/')[1], 'dist'))
    }
    assert.equal(JSON.parse(await readFile(join(hostPath, 'package.json'), 'utf8')).name, peer)
    await symlink(hostPath, target, 'junction')
  }
  run(process.execPath, ['-e', "const p=require('./');const plugin=p.default??p;if(!plugin.meta||typeof plugin.register!=='function')throw Error('Invalid plugin entry')"], directory)
  run(process.execPath, [join(root, 'tools/plugin-dev-harness/dist/index.js'), '--workspace', platform, '--plugin', join(directory, 'index.cjs')], root)
  console.log(JSON.stringify({ name: pkg.name, version: pkg.version, sha256: pkg.sha256, loaded: true }))
}
console.log(`Verified isolated archive imports and lifecycles in ${output}`)

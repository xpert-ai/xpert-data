import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import { packageNames } from './release.mjs'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)
const cli = join(dirname(require.resolve('@changesets/cli/package.json')), 'bin.js')
const config = JSON.parse(await readFile(new URL('../.changeset/config.json', import.meta.url), 'utf8'))
const privatePackages = {
  'shadcn-ui': { name: '@xpert-ai/plugin-shadcn-ui', version: '0.2.1' },
  'dashboard-renderer': { name: '@xpert-ai/dashboard-renderer', version: '0.1.0' }
}

async function fixture(t, versions = {}) {
  const cwd = await mkdtemp(join(tmpdir(), 'xpert-data-version-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, '.changeset'))
  await mkdir(join(cwd, 'tools'))
  await writeFile(join(cwd, '.changeset/config.json'), JSON.stringify(config))
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ name: 'version-fixture', private: true }))
  await writeFile(join(cwd, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n')
  for (const file of ['packages.mjs', 'sync-manifests.mjs']) {
    await copyFile(new URL(file, import.meta.url), join(cwd, 'tools', file))
  }
  const manifests = {
    ...Object.fromEntries(Object.entries(packageNames).map(([directory, name]) => [directory, {
      name, version: versions[directory] ?? '0.9.0', private: false, xpert: { plugin: {} }
    }])),
    ...Object.fromEntries(Object.entries(privatePackages).map(([directory, manifest]) => [directory, { ...manifest, private: true }]))
  }
  for (const [directory, manifest] of Object.entries(manifests)) {
    await mkdir(join(cwd, 'packages', directory), { recursive: true })
    await writeFile(join(cwd, 'packages', directory, 'package.json'), JSON.stringify(manifest))
  }
  const portableFile = join(cwd, 'packages/live-dashboard/.xpertai-plugin/plugin.json')
  const portable = { name: packageNames['live-dashboard'], version: manifests['live-dashboard'].version, description: 'Preserve portable metadata' }
  await mkdir(dirname(portableFile))
  await writeFile(portableFile, JSON.stringify(portable))
  const manifest = async directory => JSON.parse(await readFile(join(cwd, 'packages', directory, 'package.json'), 'utf8'))
  return {
    manifest,
    async release(releases) {
      const entries = Object.entries(releases).map(([directory, type]) => `${JSON.stringify(packageNames[directory])}: ${type}`).join('\n')
      await writeFile(join(cwd, '.changeset/fixture.md'), `---\n${entries}\n---\n\nUpdate fixture packages.\n`)
      await execFileAsync(process.execPath, [cli, 'version'], { cwd })
      await execFileAsync(process.execPath, ['tools/sync-manifests.mjs'], { cwd })
      assert.deepEqual(JSON.parse(await readFile(portableFile, 'utf8')), { ...portable, version: (await manifest('live-dashboard')).version })
      for (const [directory, expected] of Object.entries(privatePackages)) {
        assert.deepEqual(await manifest(directory), { ...expected, private: true })
      }
    },
    async expectVersions(overrides = {}) {
      for (const [directory, name] of Object.entries(packageNames)) {
        const actual = await manifest(directory)
        assert.equal(actual.name, name)
        assert.equal(actual.version, overrides[directory] ?? '0.9.0', directory)
      }
    }
  }
}

test('the linked group contains exactly the eight public plugins and is not fixed', () => {
  assert.deepEqual(config.fixed, [])
  assert.equal(config.linked.length, 1)
  assert.deepEqual([...config.linked[0]].sort(), Object.values(packageNames).sort())
})

test('the first minor release aligns historical versions at 0.9.0 and synchronizes portable metadata', async t => {
  const f = await fixture(t, {
    'live-dashboard': '0.8.1',
    'analytics-data-xpert': '0.4.1',
    'analytics-files': '0.3.1',
    'analytics-mcp': '0.1.3',
    'analytics-mysql': '0.2.1',
    'analytics-postgres': '0.2.1',
    'analytics-rest': '0.1.3',
    'analytics-workspace-script': '0.2.1'
  })
  await f.release(Object.fromEntries(Object.keys(packageNames).map(directory => [directory, 'minor'])))
  await f.expectVersions()
})

test('patch and minor releases align only participating packages and later patches join the highest version', async t => {
  const f = await fixture(t)
  await f.release({ 'analytics-files': 'patch' })
  await f.expectVersions({ 'analytics-files': '0.9.1' })

  await f.release({ 'live-dashboard': 'minor', 'analytics-mysql': 'patch' })
  const versions = { 'analytics-files': '0.9.1', 'live-dashboard': '0.10.0', 'analytics-mysql': '0.10.0' }
  await f.expectVersions(versions)

  await f.release({ 'analytics-rest': 'patch' })
  versions['analytics-rest'] = '0.10.1'
  await f.expectVersions(versions)

  await f.release({ 'analytics-data-xpert': 'patch', 'analytics-files': 'patch' })
  versions['analytics-data-xpert'] = versions['analytics-files'] = '0.10.2'
  await f.expectVersions(versions)
})

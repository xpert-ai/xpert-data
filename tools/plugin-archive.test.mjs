import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import tar from 'tar-stream'
import { candidateArchive, readPluginArchive, verifyPluginArchive } from './plugin-archive.mjs'

const name = '@xpert-ai/plugin-live-dashboard', version = '0.9.0'
const bundle = 'package/dist/sandbox-actions/bundle/'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const source = Buffer.from('console.log("validate")\n')
const action = { name: 'live_dashboard.validate-html', version: '1.0.0', bundle: './bundle', entrypoint: 'runner.mjs',
  bundleSha256: sha(`runner.mjs\0${source.length}\0${sha(source)}\n`) }
const fixture = () => [
  ['package/package.json', JSON.stringify({ name, version })],
  ['package/.xpertai-plugin/plugin.json', JSON.stringify({ name, version, sandboxActions: './dist/sandbox-actions/action.json' })],
  ['package/index.cjs', 'module.exports = {}'],
  ['package/dist/index.js', 'exports.default = {}'],
  ['package/dist/remote/renderer.html', '<html></html>'],
  ['package/dist/sandbox-actions/action.json', JSON.stringify(action)],
  [bundle + 'runner.mjs', source]
]

async function archive(entries) {
  const pack = tar.pack(), chunks = []
  const done = new Promise((resolve, reject) => {
    pack.on('data', chunk => chunks.push(chunk)); pack.on('end', resolve); pack.on('error', reject)
  })
  for (const [name, body, extra = {}] of entries) pack.entry({ name, mtime: new Date(0), ...extra }, body)
  pack.finalize(); await done
  return gzipSync(Buffer.concat(chunks))
}

test('verifies the Action tree from archive bytes on every OS', async () => {
  const result = await verifyPluginArchive(await archive(fixture()), { name, version })
  assert.deepEqual(result.actions, [{ name: action.name, files: 1, bundleSha256: action.bundleSha256 }])
})

test('rejects macOS metadata even if a local tar extraction would consume it', async () => {
  for (const path of ['._package', bundle + '._runner.mjs', 'package/._package.json', 'package/.DS_Store', 'package/__MACOSX/file'])
    await assert.rejects(verifyPluginArchive(await archive([...fixture(), [path, 'AppleDouble']])), /macOS metadata/)
  for (const key of ['LIBARCHIVE.xattr.com.apple.provenance', 'SCHILY.xattr.com.apple.provenance']) {
    const entries = fixture(); entries.at(-1).push({ pax: { [key]: 'value' } })
    await assert.rejects(verifyPluginArchive(await archive(entries)), /extended metadata/)
  }
})

test('rejects changed, extra and missing Action files before deployment', async () => {
  const changed = fixture(); changed.at(-1)[1] = 'tampered'
  for (const entries of [changed, fixture().slice(0, -1), [...fixture(), [bundle + 'unexpected.mjs', 'extra']]])
    await assert.rejects(verifyPluginArchive(await archive(entries)), /bundle hash mismatch/)
})

test('rejects aliases and duplicate archive entries that can change extraction', async () => {
  await assert.rejects(verifyPluginArchive(await archive([...fixture(), [bundle + 'runner.mjs', 'replacement']])), /Duplicate/)
  await assert.rejects(verifyPluginArchive(await archive([...fixture(), [bundle + '../extra', 'extra']])), /Unsafe/)
  const links = fixture(); links[links.length - 1] = [bundle + 'runner.mjs', null, { type: 'symlink', linkname: '/tmp/runner.mjs' }]
  await assert.rejects(verifyPluginArchive(await archive(links)), /Unsupported archive entry/)
})

test('candidate packing only changes version metadata and preserves Action bytes', async () => {
  const original = await archive(fixture()), version = '0.9.1-onboarding.14'
  const packed = await candidateArchive(original, version)
  const result = await verifyPluginArchive(packed, { name, version })
  assert.equal(result.actions[0].bundleSha256, action.bundleSha256)
  assert.deepEqual(await candidateArchive(original, version), packed, 'candidate archives are reproducible')
  const before = await readPluginArchive(original), after = await readPluginArchive(packed)
  assert.deepEqual([...after.keys()], [...before.keys()])
  for (const [path, entry] of before) {
    if (['package/package.json', 'package/.xpertai-plugin/plugin.json'].includes(path))
      assert.equal(JSON.parse(after.get(path).bytes).version, version)
    else assert.deepEqual(after.get(path).bytes, entry.bytes, path)
  }
  await assert.rejects(candidateArchive(original, '0.9.1'), /prerelease/)
  await assert.rejects(candidateArchive(await archive([...fixture(), [bundle + '._runner.mjs', 'metadata']]), version), /macOS metadata/)
})

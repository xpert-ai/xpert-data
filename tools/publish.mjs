import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { plugins, root, run } from './packages.mjs'
import { assertPackageNames, assertNewerVersion, registryMetadata, waitForPublishedArchive, needsPublicationConfirmation } from './release.mjs'
import { verifyPluginArchive } from './plugin-archive.mjs'

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== 'xpert-ai/xpert-data' || process.env.GITHUB_REF !== 'refs/heads/main') {
  throw new Error('Publish from the xpert-ai/xpert-data main-branch release workflow.')
}
if ((await readdir(join(root, '.changeset'))).some(file => file.endsWith('.md') && file !== 'README.md')) {
  throw new Error('Merge the Changesets version PR before publishing.')
}
const workspacePackages = await plugins()
assertPackageNames(workspacePackages)
const { packages: archives } = JSON.parse(await readFile(join(root, 'artifacts/manifest.json'), 'utf8'))
const plan = []
function tagCommit(tag) {
  try { return execFileSync('git', ['rev-parse', '--verify', `refs/tags/${tag}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return null }
}
// Validate every archive and registry version before the first publish.
for (const { manifest } of workspacePackages) {
  const archive = archives.find(item => item.name === manifest.name && item.version === manifest.version)
  if (!archive) throw new Error(`Missing archive: ${manifest.name}@${manifest.version}`)
  const file = join(root, archive.file), bytes = await readFile(file)
  if (createHash('sha256').update(bytes).digest('hex') !== archive.sha256) throw new Error(`Archive changed: ${archive.file}`)
  await verifyPluginArchive(bytes, manifest)
  const packed = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], { encoding: 'utf8' }))
  if (packed.name !== manifest.name || packed.version !== manifest.version || packed.private === true) throw new Error(`Invalid archive identity: ${file}`)
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  const published = await registryMetadata(manifest.name, manifest.version)
  if (!published) {
    const latest = await registryMetadata(manifest.name, 'latest')
    if (!latest) throw new Error(`Existing npm package is missing: ${manifest.name}`)
    assertNewerVersion(manifest.version, latest.version)
  }
  const needsConfirmation = needsPublicationConfirmation(published, integrity, tagCommit(`${manifest.name}@${manifest.version}`))
  plan.push({ ...archive, file, integrity, published, needsConfirmation })
}
const receipt = []
const accepted = []
const saveReceipt = () => writeFile(join(root, 'artifacts/published.json'), JSON.stringify(receipt, null, 2) + '\n')
for (const item of plan) {
  const tag = `${item.name}@${item.version}`
  if (!item.needsConfirmation) {
    console.log(`Already published; leave unchanged: ${tag}`)
    receipt.push({ name: item.name, version: item.version, status: 'already-published' })
    await saveReceipt()
    continue
  }
  if (!item.published) {
    // npm CLI handles OIDC; publish the exact verified pnpm tarball, without repacking.
    run('npm', ['publish', item.file, '--access', 'public', '--tag', 'latest', '--provenance', '--ignore-scripts'])
  }
  accepted.push(item)
  receipt.push({ name: item.name, version: item.version, sha256: item.sha256, integrity: item.integrity, status: item.published ? 'confirmed-on-retry' : 'accepted-processing' })
  await saveReceipt()
}
// npm publish can succeed while malware scanning / registry propagation is pending.
// Submit all packages once, then wait for visibility without issuing another publish.
await Promise.all(accepted.map(item => waitForPublishedArchive(item)))
for (const item of accepted) {
  const tag = `${item.name}@${item.version}`
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const existingTag = tagCommit(tag)
  if (existingTag && existingTag !== head) throw new Error(`Release tag already points to another commit: ${tag}`)
  if (!existingTag) run('git', ['tag', tag])
  // changesets/action v1 recognizes this output and pushes the tag / creates its release.
  console.log(`New tag: ${tag}`)
  receipt.find(entry => entry.name === item.name).status = item.published ? 'confirmed-on-retry' : 'published'
  await saveReceipt()
}

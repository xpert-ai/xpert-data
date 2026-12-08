// Inspect archive bytes, not a macOS extraction (which can hide AppleDouble files).
import { createHash } from 'node:crypto'
import { createGunzip, createGzip } from 'node:zlib'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { posix } from 'node:path'
import tar from 'tar-stream'

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const metadata = name => name.split('/').some(part => part.startsWith('._') || ['__MACOSX', '.DS_Store'].includes(part))

export async function readPluginArchive(bytes) {
  const extract = tar.extract(), entries = new Map()
  extract.on('entry', (header, stream, next) => {
    stream.on('error', error => extract.destroy(error))
    const name = header.name.replace(/\/$/, '')
    try {
      if (metadata(name)) throw Error(`macOS metadata in archive: ${name}`)
      if (!name.startsWith('package/') && name !== 'package') throw Error(`Archive path outside package: ${name}`)
      if (name.includes('\\') || name.split('/').some(part => !part || part === '..' || part === '.')) throw Error(`Unsafe archive path: ${name}`)
      if (Object.keys(header.pax ?? {}).some(key => !['path', 'size', 'mtime', 'atime', 'ctime'].includes(key)))
        throw Error(`Nonportable extended metadata in archive: ${name}`)
      if (!['file', 'directory'].includes(header.type)) throw Error(`Unsupported archive entry: ${name} (${header.type})`)
      if (entries.has(name)) throw Error(`Duplicate archive entry: ${name}`)
      const chunks = []
      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => { entries.set(name, { header: { ...header, name }, bytes: Buffer.concat(chunks) }); next() })
    } catch (error) { extract.destroy(error) }
  })
  await pipeline(Readable.from([bytes]), createGunzip(), extract)
  return entries
}

function file(entries, name) {
  const entry = entries.get(name)
  if (entry?.header.type !== 'file') throw Error(`Missing regular archive file: ${name}`)
  return entry.bytes
}
const json = (entries, name) => JSON.parse(file(entries, name).toString('utf8'))

function relativePath(base, path) {
  if (typeof path !== 'string' || !path || posix.isAbsolute(path) || path.includes('\\') || path.split('/').includes('..'))
    throw Error(`Invalid Action path: ${path}`)
  return posix.join(base, path)
}

export function verifyPluginEntries(entries, expected = {}) {
  const manifest = json(entries, 'package/package.json')
  if (!manifest.name || !manifest.version || manifest.private === true ||
      (expected.name && manifest.name !== expected.name) || (expected.version && manifest.version !== expected.version))
    throw Error('Packed metadata mismatch')
  for (const name of ['package/index.cjs', 'package/dist/index.js']) file(entries, name)
  if ([...entries.keys()].some(name => name.split('/').includes('node_modules'))) throw Error('node_modules must not be packed')
  if (manifest.name === '@xpert-ai/plugin-live-dashboard') file(entries, 'package/dist/remote/renderer.html')
  const descriptorPath = ['package/.xpertai-plugin/plugin.json', 'package/plugin.json'].find(name => entries.has(name))
  const descriptor = descriptorPath ? json(entries, descriptorPath) : undefined
  if (descriptor && (descriptor.name !== manifest.name || descriptor.version !== manifest.version)) throw Error('Plugin descriptor identity mismatch')
  const declarations = descriptor?.sandboxActions, actions = []
  for (const declaration of declarations === undefined ? [] : Array.isArray(declarations) ? declarations : [declarations]) {
    const path = typeof declaration === 'string' ? relativePath('package', declaration) : null
    const action = path ? json(entries, path) : declaration
    const bundle = relativePath(path ? posix.dirname(path) : 'package', action.bundle) + '/'
    const files = [...entries].filter(([name, entry]) => name.startsWith(bundle) && entry.header.type === 'file')
      .map(([name, entry]) => [name.slice(bundle.length), entry.bytes]).sort(([a], [b]) => a.localeCompare(b))
    const hash = createHash('sha256')
    for (const [name, bytes] of files) hash.update(`${name}\0${bytes.length}\0${sha256(bytes)}\n`)
    const actual = hash.digest('hex')
    if (!files.length || actual !== action.bundleSha256) throw Error(`Sandbox Action bundle hash mismatch: ${action.name}`)
    if (!files.some(([name]) => name === action.entrypoint)) throw Error(`Missing Action entrypoint: ${action.name}`)
    actions.push({ name: action.name, files: files.length, bundleSha256: actual })
  }
  return { name: manifest.name, version: manifest.version, actions }
}

export async function verifyPluginArchive(bytes, expected) {
  return verifyPluginEntries(await readPluginArchive(bytes), expected)
}

// Retag the verified pnpm archive in memory. Never extract/re-tar with the OS tar:
// macOS may add xattrs and ._* files that change the Sandbox Action tree on Linux.
export async function candidateArchive(bytes, version) {
  if (!/^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(version)) throw Error('Candidate version must be a prerelease')
  const entries = await readPluginArchive(bytes)
  verifyPluginEntries(entries)
  for (const name of ['package/package.json', 'package/.xpertai-plugin/plugin.json', 'package/plugin.json']) {
    if (!entries.has(name)) continue
    entries.get(name).bytes = Buffer.from(JSON.stringify({ ...json(entries, name), version }, null, 2) + '\n')
  }
  const pack = tar.pack(), chunks = [], gzip = createGzip({ level: 9 })
  gzip.on('data', chunk => chunks.push(chunk))
  const done = pipeline(pack, gzip)
  for (const { header, bytes } of entries.values()) {
    pack.entry({ name: header.name, type: header.type, mode: header.mode & 0o777,
      uid: 0, gid: 0, mtime: new Date(0) }, bytes)
  }
  pack.finalize()
  await done
  const result = Buffer.concat(chunks)
  await verifyPluginArchive(result, { version })
  return result
}

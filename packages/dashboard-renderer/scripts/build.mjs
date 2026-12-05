import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const root = new URL('../', import.meta.url)
const upstream = new URL('upstream/', root)
const metadata = JSON.parse(await readFile(new URL('UPSTREAM.json', root), 'utf8'))
const names = (await readdir(upstream)).filter(name => /^datascience-artifact-widget\.html\.gz\.b64\.part\d+$/.test(name)).sort()
if (!names.length) throw new Error('Missing upstream renderer chunks')
const encoded = (await Promise.all(names.map(name => readFile(new URL(name, upstream), 'utf8')))).map(text => text.trim()).join('')
const bytes = gunzipSync(Buffer.from(encoded, 'base64'))
if (createHash('sha256').update(bytes).digest('hex') !== metadata.sha256) throw new Error('Upstream renderer integrity mismatch')
await mkdir(new URL('dist/', root), { recursive: true })
await writeFile(new URL('dist/renderer.html', root), bytes)
console.log('Preserved upstream renderer verified and built.')

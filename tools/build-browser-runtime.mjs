import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
export const browserRevision = 'bb1c7fb43398110a05c853a9d46c3daf6ec25b5e'
export const browserVersion = '1.3.2'
const runnerHash = '9c8b42ba750fa2d20a22ee7db53744f6f862305cbb9d4cfa5f5ada083418ebec'
function docker(args, capture = false) {
  const result = spawnSync('docker', args, { cwd: root, encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit' })
  if (result.error || result.status !== 0) throw Error('Browser Runtime image build/check failed; the existing environment was not changed.')
  return result.stdout?.trim()
}

export function browserConfiguration(config, image, platform) {
  for (const key of ['XPERT_API_IMAGE', 'NODE_ENV'])
    if (!new RegExp(`^${key}=.+$`, 'm').test(config)) throw Error(`Missing ${key} in local configuration`)
  const updated = config.replace(/^XPERT_API_IMAGE=.*$/m, `XPERT_API_IMAGE=${image}`)
    .replace(/^NODE_ENV=.*$/m, 'NODE_ENV=development')
  if (!platform) return updated
  return /^XPERT_API_PLATFORM=/m.test(updated)
    ? updated.replace(/^XPERT_API_PLATFORM=.*$/m, `XPERT_API_PLATFORM=${platform}`)
    : updated + `${updated.endsWith('\n') ? '' : '\n'}XPERT_API_PLATFORM=${platform}\n`
}

export async function buildBrowserRuntime(baseImage, platform) {
  const inspected = spawnSync('docker', ['image', 'inspect', baseImage], { cwd: root, encoding: 'utf8' })
  if (inspected.error) throw Error('Docker is unavailable. Start Docker Desktop / Docker Engine, then retry.')
  if (inspected.status !== 0) docker(['pull', '--platform', platform, baseImage])
  let [base] = JSON.parse(inspected.status === 0 ? inspected.stdout : docker(['image', 'inspect', baseImage], true))
  if (`linux/${base.Architecture}` !== platform) throw Error('API image architecture does not match XPERT_API_PLATFORM')
  const host = docker(['info', '--format', '{{.Architecture}}'], true)
  const native = ['arm64', 'aarch64'].includes(host) ? 'arm64' : ['amd64', 'x86_64'].includes(host) ? 'amd64' : null
  if (!native) throw Error(`Unsupported Docker architecture: ${host}`)
  const originalBaseImage = baseImage, originalBaseImageId = base.Id
  if (base.Architecture !== native) {
    console.log(`Preparing a native ${native} API from the selected compiled code and frozen dependencies for Browser Runtime.`)
    const image = `openxpertdata-api:native-${base.Id.slice(7, 19)}-${native}`
    docker(['build', '--platform', `linux/${native}`, '--build-arg', `API_IMAGE=${baseImage}`, '--build-arg', `SOURCE_PLATFORM=${platform}`,
      ...(process.env.XPERT_DATA_NATIVE_NODE_IMAGE ? ['--build-arg', `NODE_IMAGE=${process.env.XPERT_DATA_NATIVE_NODE_IMAGE}`] : []),
      '--file', resolve(root, 'docker/native-api.Dockerfile'), '--tag', image, resolve(root, 'docker')])
    baseImage = image; platform = `linux/${native}`
    ;[base] = JSON.parse(docker(['image', 'inspect', baseImage], true))
  }
  if (base.Config.Labels?.['org.openxpertdata.browser-runtime'] === browserVersion) return { image: baseImage, platform }
  const context = resolve(root, '.quickstart/browser-runtime-build')
  const files = {}
  for (const name of ['package.json', 'package-lock.json', 'runtime/runner-host.mjs', 'runtime/manifest.json']) {
    const response = await fetch(`https://raw.githubusercontent.com/xpert-ai/xpert/${browserRevision}/packages/sandbox-runtime/images/browser/${name}`, { signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error(`Could not fetch pinned Browser Runtime asset ${name}: HTTP ${response.status}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    files[name] = createHash('sha256').update(bytes).digest('hex')
    await mkdir(dirname(resolve(context, name)), { recursive: true })
    await writeFile(resolve(context, name), bytes)
  }
  if (files['runtime/runner-host.mjs'] !== runnerHash) throw Error('Browser Runner source does not match the pinned runtime contract')
  const image = `openxpertdata-api:browser-${browserVersion}-${base.Id.slice(7, 19)}-${base.Architecture}`
  docker(['build', '--platform', platform, '--build-arg', `API_IMAGE=${baseImage}`,
    '--file', resolve(root, 'docker/browser-runtime.Dockerfile'), '--tag', image, context])
  await writeFile(resolve(root, '.quickstart/browser-runtime-build.json'), JSON.stringify({
    sourceRevision: browserRevision, originalBaseImage, originalBaseImageId, baseImage, baseImageId: base.Id, image, platform, files,
    mode: 'development-only', smokePassed: true
  }, null, 2), { mode: 0o600 })
  return { image, platform }
}

export async function verifyBrowserRuntime(compose, config) {
  const image = config.match(/^XPERT_API_IMAGE=(.*)$/m)?.[1]
  const [inspected] = JSON.parse(docker(['image', 'inspect', image], true))
  if (inspected.Config.Labels?.['org.openxpertdata.browser-runtime'] !== browserVersion) return false
  if (!/^NODE_ENV=development$/m.test(config)) throw Error('The local Browser Runtime image requires explicit NODE_ENV=development')
  // Probe inside the actual API container on every start, including after a restart.
  docker([...compose, 'exec', '-T', 'api', 'timeout', '60s', 'node',
    'packages/sandbox-runtime/images/browser/runtime/runner-host.mjs', '--browser-smoke'])
  console.log('Local Browser Runtime: Chromium launch, Chinese text and PDF rendering passed (development-only).')
  return true
}

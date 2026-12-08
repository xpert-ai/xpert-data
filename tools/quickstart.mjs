// Local-only evaluation: never overwrite configuration or delete persistent volumes.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { buildNativeSandbox } from './build-native-sandbox.mjs'
import { buildBrowserRuntime, browserConfiguration, verifyBrowserRuntime } from './build-browser-runtime.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const state = resolve(root, '.quickstart')
const envPath = resolve(state, '.env')
const command = process.argv[2] ?? 'help'
const compose = ['compose', '--project-name', 'openxpertdata-local', '--env-file', envPath, '-f', resolve(root, 'docker/compose.yml')]

export function runnerConfiguration(architecture, { image, buildSandbox = false } = {}) {
  const arch = ['arm64', 'aarch64'].includes(architecture) ? 'arm64' : ['amd64', 'x86_64'].includes(architecture) ? 'amd64' : null
  if (!arch) throw new Error(`Unsupported Docker architecture: ${architecture}`)
  return { platform: `linux/${arch}`, image: image ?? (buildSandbox ? `openxpertdata-nsjail:df167359-${arch}` :
    'ghcr.io/xpert-ai/xpert-nsjail-runner@sha256:2ec9d76a00278c7ea64182d8a80592f64a9c3cf0573d605eb6d4fdc32c59b33a'), build: buildSandbox && !image }
}

export function assertRunnerArchitecture(actual, platform) {
  if (`linux/${actual}` !== platform) throw new Error(`The configured NsJail image is ${actual}, but Docker requires ${platform}. Set XPERT_DATA_NSJAIL_IMAGE to a published native image before first start (or XPERT_NSJAIL_IMAGE in .quickstart/.env). For an explicit local source build, use start --build-sandbox. No services were changed.`)
}

function verifyRunnerImage(config, nativePlatform) {
  const image = config.match(/^XPERT_NSJAIL_IMAGE=(.*)$/m)?.[1]
  const platform = config.match(/^XPERT_NSJAIL_PLATFORM=(.*)$/m)?.[1]
  if (platform !== nativePlatform) assertRunnerArchitecture(platform?.split('/')[1], nativePlatform)
  if (!image || !platform) throw new Error('Sandbox image/platform is missing from .quickstart/.env.')
  let inspected = spawnSync('docker', ['image', 'inspect', '--format', '{{.Architecture}}', image], { encoding: 'utf8' })
  if (inspected.status !== 0) {
    run(['pull', '--platform', platform, image])
    inspected = spawnSync('docker', ['image', 'inspect', '--format', '{{.Architecture}}', image], { encoding: 'utf8' })
  }
  assertRunnerArchitecture(inspected.stdout?.trim(), platform)
}

export function setupUrl(web) {
  return `http://localhost:${parsePort(web)}/explore/apps/live-dashboard?plugin=%40xpert-ai%2Fplugin-live-dashboard&setup=1`
}

function run(args, capture = false, input) {
  const result = spawnSync('docker', args, { cwd: root, encoding: 'utf8', input, stdio: input ? ['pipe', 'inherit', 'inherit'] : capture ? 'pipe' : 'inherit' })
  if (result.error || result.status !== 0) throw new Error(capture ? 'Docker is unavailable. Start Docker Desktop / Docker Engine with Compose v2, then retry.' : 'Docker command failed. Run: node tools/quickstart.mjs logs')
  return result.stdout?.trim()
}

export function assertOwnership(containers, expectedConfig) {
  for (const container of containers) {
    if (container.Config?.Labels?.['com.docker.compose.project.config_files'] !== expectedConfig) {
      throw new Error('Compose project openxpertdata-local belongs to another checkout. Use its original startup command; no containers were changed.')
    }
  }
}

function checkOwnership() {
  const ids = run(['ps', '-aq', '--filter', 'label=com.docker.compose.project=openxpertdata-local'], true)
  if (ids) assertOwnership(JSON.parse(run(['inspect', ...ids.split(/\s+/)], true)), resolve(root, 'docker/compose.yml'))
}

export function parsePort(value) {
  if (!/^\d+$/.test(String(value)) || Number(value) < 1024 || Number(value) > 65535) throw new Error('Ports must be integers from 1024 to 65535.')
  return Number(value)
}

async function portAvailable(port) {
  await new Promise((accept, reject) => {
    const server = createServer()
    server.once('error', () => reject(new Error(`Port ${port} is occupied. Set XPERT_DATA_WEB_PORT / XPERT_DATA_API_PORT before the first start, or edit .quickstart/.env.`)))
    server.listen(port, '127.0.0.1', () => server.close(accept))
  })
}

async function configuration(runner) {
  try { return await readFile(envPath, 'utf8') } catch (error) { if (error.code !== 'ENOENT') throw error }
  const web = parsePort(process.env.XPERT_DATA_WEB_PORT ?? 8800)
  const api = parsePort(process.env.XPERT_DATA_API_PORT ?? 8801)
  if (web === api) throw new Error('Web and API ports must differ.')
  await portAvailable(web)
  await portAvailable(api)
  const values = {
    WEB_PORT: web, API_PORT: api,
    XPERT_API_IMAGE: process.env.XPERT_DATA_API_IMAGE ?? 'ghcr.io/xpert-ai/xpert-api@sha256:6c9864700c040efa931a476e60db3012f1f79aca500c6b5639d53aee376ae22f',
    XPERT_WEB_IMAGE: process.env.XPERT_DATA_WEB_IMAGE ?? 'ghcr.io/xpert-ai/xpert-webapp@sha256:6e2ceb9a34090277360b24564d64e45b7efdce67e23c053cc203d18ec1c42bfb',
    XPERT_NSJAIL_IMAGE: runner.image, XPERT_NSJAIL_PLATFORM: runner.platform,
    XPERT_API_PLATFORM: process.env.XPERT_DATA_API_PLATFORM ?? 'linux/amd64', XPERT_WEB_PLATFORM: process.env.XPERT_DATA_WEB_PLATFORM ?? 'linux/amd64',
    NODE_ENV: 'production', NODE_OPTIONS: '--max-old-space-size=4096',
    jwtExpiresIn: '1h', jwtRefreshExpiresIn: '7d',
    API_BASE_URL: `http://localhost:${api}`, CLIENT_BASE_URL: `http://localhost:${web}`,
    DEPLOYMENT_TARGET: 'local', ALLOW_SUPER_ADMIN_ROLE: 'true', DEMO: 'false',
    FILE_PROVIDER: 'LOCAL', VECTOR_STORE: 'pgvector', REDIS_PASSWORD: '',
    LOG_DIR: '/var/lib/xpert/data/logs', XPERT_TEMPLATE_DIR: '/var/lib/xpert/data/xpert-template',
    ORG_ANALYTICS_BOOTSTRAP_MODE: 'semantic-only',
    PLUGINS: '@xpert-ai/plugin-live-dashboard@0.9.0,@xpert-ai/plugin-analytics-files@0.9.0,@xpert-ai/plugin-web-tools@0.0.3,@xpert-ai/plugin-openai-compatible@0.0.10',
    DEFAULT_CURRENCY: 'CNY', DEFAULT_COUNTRY: 'CN'
  }
  for (const name of ['DB_PASS', 'SESSION_SECRET', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'SECRETS_ENCRYPTION_KEY', 'XPERT_MCP_APP_TOKEN_SECRET', 'XPERT_MCP_REQUEST_STATE_SECRET', 'NSJAIL_RUNNER_TOKEN']) values[name] = randomBytes(32).toString('hex')
  await mkdir(state, { recursive: true, mode: 0o700 })
  const content = Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join('')
  await writeFile(envPath, content, { flag: 'wx', mode: 0o600 })
  return content
}

async function status() {
  const content = await readFile(envPath, 'utf8')
  const port = parsePort(content.match(/^API_PORT=(.*)$/m)?.[1])
  const web = parsePort(content.match(/^WEB_PORT=(.*)$/m)?.[1])
  const response = await fetch(`http://localhost:${port}/api/health/ready`, { signal: AbortSignal.timeout(10000) }).catch(() => {
    throw new Error('API is not reachable yet. Run node tools/quickstart.mjs logs; check startup progress and the configured ports.')
  })
  if (!response.ok) throw new Error(`API is not ready (${response.status}). Run: node tools/quickstart.mjs logs`)
  const ui = await fetch(`http://localhost:${web}`, { signal: AbortSignal.timeout(10000) }).catch(() => {
    throw new Error('Web is not reachable yet. Run node tools/quickstart.mjs logs; check Web startup and the configured ports.')
  })
  if (!ui.ok) throw new Error(`Web is not ready (${ui.status}).`)
  console.log(`Platform reachable: http://localhost:${web}\nStart the application guide: ${setupUrl(web)}\nContinue with account setup, model configuration and application preparation.\nReturning users: open your existing dashboard project.\nGuide: docs/getting-started.zh-CN.md\nHealth does not yet verify model execution or the example.`)
}

async function main() {
  if (!['start', 'status', 'stop', 'logs', 'doctor'].includes(command)) {
    console.log('OpenXpertData local evaluation\n  node tools/quickstart.mjs start   Start an isolated platform\n  node tools/quickstart.mjs status  Check API and Web\n  node tools/quickstart.mjs stop    Stop containers; keep data\n  node tools/quickstart.mjs logs    Show recent service logs\n  node tools/quickstart.mjs doctor  Check Docker prerequisites\nFirst start: optional XPERT_DATA_WEB_PORT=8800 XPERT_DATA_API_PORT=8801\nRequires Node.js 22.14+, Docker Engine / Desktop with Compose v2.\nReleased API/Web defaults use amd64; a native sandbox image is required. Set XPERT_DATA_NSJAIL_IMAGE to your published image. Use start --build-sandbox only for an explicit local developer build. For HTML examples, start --build-browser builds pinned Chromium dependencies and enables the development-only Browser Runtime. NsJail runs privileged inside Docker.\nPrivate configuration: .quickstart/.env. This setup is for local evaluation.')
    return
  }
  run(['info'], true)
  run(['compose', 'version'], true)
  checkOwnership()
  const runner = runnerConfiguration(run(['info', '--format', '{{.Architecture}}'], true), { image: process.env.XPERT_DATA_NSJAIL_IMAGE, buildSandbox: process.argv.includes('--build-sandbox') })
  if (command === 'doctor') {
    console.log(`Docker and Compose available. Host: ${process.platform}/${process.arch}; sandbox: ${runner.platform}.\n${runner.build ? 'Explicit local sandbox build selected.' : 'Using the configured published sandbox image; start checks its native architecture.'}\nRequired next: image downloads, free ports, a model API key for AI authoring.\nUse docs/getting-started.zh-CN.md for the full checklist.`)
    return
  }
  if (command === 'start') {
    let config = await configuration(runner)
    if (runner.build) {
      const image = spawnSync('docker', ['image', 'inspect', runner.image], { stdio: 'ignore' })
      if (image.status !== 0) {
        console.log('Building the explicitly requested native sandbox from pinned Xpert source. This first build can take substantially longer than image downloads.')
        await buildNativeSandbox(runner.image, runner.platform)
      }
    }
    if (runner.build) {
      const updated = config.replace(/^XPERT_NSJAIL_IMAGE=.*$/m, `XPERT_NSJAIL_IMAGE=${runner.image}`).replace(/^XPERT_NSJAIL_PLATFORM=.*$/m, `XPERT_NSJAIL_PLATFORM=${runner.platform}`)
      if (updated !== config) await writeFile(envPath, updated, { mode: 0o600 })
      config = updated
    }
    verifyRunnerImage(config, runner.platform)
    if (process.argv.includes('--build-browser')) {
      console.log('Building the local Browser Runtime. This enables the platform development Provider; it is not a production isolation configuration.')
      const { image, platform } = await buildBrowserRuntime(config.match(/^XPERT_API_IMAGE=(.*)$/m)?.[1], config.match(/^XPERT_API_PLATFORM=(.*)$/m)?.[1] ?? 'linux/amd64')
      config = browserConfiguration(config, image, platform)
      await writeFile(envPath, config, { mode: 0o600 })
    }
    console.log('Starting OpenXpertData. First image download and plugin installation can take several minutes. Existing configuration and data are preserved.')
    run([...compose, 'up', '-d', '--wait', '--wait-timeout', '900'])
    run([...compose, 'exec', '-T', 'api', 'node', '--input-type=module', '-'], false, await readFile(resolve(root, 'tools/quickstart-sandbox.mjs'), 'utf8'))
    await verifyBrowserRuntime(compose, config)
    await status()
  } else if (command === 'status') {
    run([...compose, 'ps'])
    await status()
  } else if (command === 'stop') run([...compose, 'stop'])
  else run([...compose, 'logs', '--tail', '80'])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}

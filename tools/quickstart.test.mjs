import assert from 'node:assert/strict'
import { test } from 'node:test'
import childProcess, { spawnSync } from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { assertOwnership, parsePort, runnerConfiguration, assertRunnerArchitecture, setupUrl } from './quickstart.mjs'
import { browserConfiguration, browserVersion, buildBrowserRuntime } from './build-browser-runtime.mjs'

function dockerFixture(t, { cached = false, pullFails = false, architecture = 'arm64' } = {}) {
  const calls = []
  let available = cached
  const mock = t.mock.method(childProcess, 'spawnSync', (command, args) => {
    assert.equal(command, 'docker')
    calls.push(args)
    if (args[0] === 'image' && args[1] === 'inspect') return available
      ? { status: 0, stdout: JSON.stringify([{ Id: 'sha256:fixture', Architecture: architecture,
        Config: { Labels: { 'org.openxpertdata.browser-runtime': browserVersion } } }]) }
      : { status: 1, stdout: '', stderr: 'No such image' }
    if (args[0] === 'pull') { available = !pullFails; return { status: pullFails ? 1 : 0 } }
    if (args[0] === 'info') return { status: 0, stdout: 'aarch64' }
    throw Error(`Unexpected Docker command: ${args.join(' ')}`)
  })
  syncBuiltinESMExports()
  t.after(() => { mock.mock.restore(); syncBuiltinESMExports() })
  return calls
}

test('first browser setup pulls the missing API image for the requested platform before inspecting it again', async t => {
  const calls = dockerFixture(t)
  assert.deepEqual(await buildBrowserRuntime('registry.example/api:browser', 'linux/arm64'), {
    image: 'registry.example/api:browser', platform: 'linux/arm64'
  })
  assert.deepEqual(calls, [
    ['image', 'inspect', 'registry.example/api:browser'],
    ['pull', '--platform', 'linux/arm64', 'registry.example/api:browser'],
    ['image', 'inspect', 'registry.example/api:browser'],
    ['info', '--format', '{{.Architecture}}']
  ])
})

test('cached browser images are reused without downloading or rebuilding', async t => {
  const calls = dockerFixture(t, { cached: true })
  await buildBrowserRuntime('local/browser:ready', 'linux/arm64')
  assert.deepEqual(calls, [['image', 'inspect', 'local/browser:ready'], ['info', '--format', '{{.Architecture}}']])
})

test('failed API pulls stop browser setup before building or starting services', async t => {
  const calls = dockerFixture(t, { pullFails: true })
  await assert.rejects(buildBrowserRuntime('registry.example/api:missing', 'linux/arm64'), /build\/check failed/)
  assert.deepEqual(calls.map(args => args[0]), ['image', 'pull'])
})

test('downloaded API images must still match the requested architecture', async t => {
  const calls = dockerFixture(t, { architecture: 'amd64' })
  await assert.rejects(buildBrowserRuntime('registry.example/api:wrong', 'linux/arm64'), /architecture does not match/)
  assert.deepEqual(calls.map(args => args[0]), ['image', 'pull', 'image'])
})

test('explicit local Browser Runtime configuration preserves unrelated settings and survives later starts', () => {
  const before = 'XPERT_API_IMAGE=existing-api\nNODE_ENV=production\nDB_PASS=unchanged-private-value\nXPERT_NSJAIL_IMAGE=existing-runner\n'
  const after = browserConfiguration(before, 'verified-browser-image')
  assert.equal(after, 'XPERT_API_IMAGE=verified-browser-image\nNODE_ENV=development\nDB_PASS=unchanged-private-value\nXPERT_NSJAIL_IMAGE=existing-runner\n')
  assert.equal(browserConfiguration(after, 'verified-browser-image'), after)
  assert.match(browserConfiguration(before, 'verified-browser-image', 'linux/arm64'), /XPERT_API_PLATFORM=linux\/arm64\n$/)
  assert.equal((browserConfiguration(before + 'XPERT_API_PLATFORM=linux/amd64\n', 'image', 'linux/arm64').match(/XPERT_API_PLATFORM=/g) ?? []).length, 1)
  assert.throws(() => browserConfiguration('NODE_ENV=production\n', 'image'), /Missing XPERT_API_IMAGE/)
})

test('sandbox uses the Docker daemon architecture because emulation cannot run namespaces', () => {
  assert.equal(runnerConfiguration('aarch64').platform, 'linux/arm64')
  assert.equal(runnerConfiguration('arm64').build, false)
  assert.equal(runnerConfiguration('x86_64').build, false)
  assert.throws(() => runnerConfiguration('s390x'), /Unsupported/)
})

test('rejects invalid or privileged port configuration before startup', () => {
  for (const value of ['80', '0', '65536', '8800;echo bad', '8.8', '', undefined]) {
    assert.throws(() => parsePort(value), /Ports must/)
  }
  assert.equal(parsePort('8800'), 8800)
})

test('never adopts another checkout Compose project', () => {
  const container = path => ({ Config: { Labels: { 'com.docker.compose.project.config_files': path } } })
  assert.doesNotThrow(() => assertOwnership([], '/selected/docker/compose.yml'))
  assert.doesNotThrow(() => assertOwnership([container('/selected/docker/compose.yml')], '/selected/docker/compose.yml'))
  assert.throws(() => assertOwnership([container('/other/docker/compose.yml')], '/selected/docker/compose.yml'), /another checkout/)
  assert.throws(() => assertOwnership([{}], '/selected/docker/compose.yml'), /another checkout/)
})

test('help works before Docker or dependencies are installed', () => {
  const result = spawnSync(process.execPath, ['tools/quickstart.mjs', 'help'], {
    cwd: new URL('../', import.meta.url), env: { PATH: '' }, encoding: 'utf8'
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /start/)
  assert.match(result.stdout, /preserve|keep data/)
})


test('native source builds are explicit and published image overrides take precedence', () => {
  assert.equal(runnerConfiguration('arm64', { buildSandbox: true }).build, true)
  assert.deepEqual(runnerConfiguration('arm64', { image: 'registry.example/native@sha256:123', buildSandbox: true }), {
    platform: 'linux/arm64', image: 'registry.example/native@sha256:123', build: false
  })
  assert.doesNotThrow(() => assertRunnerArchitecture('arm64', 'linux/arm64'))
  assert.throws(() => assertRunnerArchitecture('amd64', 'linux/arm64'), /No services were changed/)
  const url = new URL(setupUrl(8800))
  assert.equal(url.pathname, '/explore/apps/live-dashboard')
  assert.equal(url.searchParams.get('setup'), '1')
})

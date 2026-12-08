// Run inside the API container to verify its connection and shared workspace
// with the native runner, not just the runner's own healthcheck.
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, chown, rm } from 'node:fs/promises'

if (process.env.IS_DOCKER !== 'true' || process.env.SANDBOX_VOLUME !== '/sandbox') {
  throw new Error('The API must use the shared Docker sandbox volume.')
}
const runtimeId = randomUUID().replaceAll('-', '')
const workspace = `/sandbox/quickstart-check-${runtimeId}`
const marker = 'openxpertdata-sandbox-ok'

async function request(method, path, body) {
  const response = await fetch(process.env.NSJAIL_RUNNER_URL + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.NSJAIL_RUNNER_TOKEN}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) throw new Error(`Sandbox request failed (${response.status}). Check the runner logs and shared volume.`)
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

let created = false
await mkdir(workspace, { mode: 0o700 })
try {
  await writeFile(`${workspace}/marker.txt`, marker, { mode: 0o644 })
  if (process.getuid() === 0) await chown(workspace, 1000, 1000)
  await request('POST', '/v1/runtimes', { runtimeId, workingDirectory: '/workspace', workspacePath: workspace })
  created = true
  const result = await request('POST', `/v1/runtimes/${runtimeId}/exec`, {
    command: 'cat /workspace/marker.txt', timeoutMs: 5000, maxOutputBytes: 2048
  })
  if (result.exitCode !== 0 || result.output?.trim() !== marker) {
    throw new Error('Sandbox command could not read the API workspace: ' + (result.output ?? '').slice(0, 1000))
  }
  console.log('API → sandbox shared-file execution passed.')
} finally {
  try { if (created) await request('DELETE', `/v1/runtimes/${runtimeId}`) }
  finally { await rm(workspace, { recursive: true, force: true }) }
}

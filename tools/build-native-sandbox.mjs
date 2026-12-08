// Keep upstream source and base digests pinned. Local aliases avoid BuildKit
// re-resolving already pulled digest references through a different proxy path.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const runnerRevision = 'df1673595df872065eb6d7f19f996f13a01b0191'
const root = fileURLToPath(new URL('../', import.meta.url))

function docker(args, input) {
  const result = spawnSync('docker', args, { cwd: root, input, encoding: 'utf8', stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit' })
  if (result.error || result.status !== 0) throw new Error('Native sandbox build failed. Check the preceding Docker/network error; rerunning start preserves downloaded layers.')
}

export async function buildNativeSandbox(image, platform) {
  const response = await fetch(`https://raw.githubusercontent.com/xpert-ai/xpert/${runnerRevision}/.deploy/nsjail-runner/Dockerfile`, { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(`Could not fetch pinned sandbox Dockerfile: HTTP ${response.status}`)
  const upstream = await response.text()
  const references = [...new Set([...upstream.matchAll(/^FROM ([^\s]+@sha256:[0-9a-f]{64})/gm)].map(match => match[1]))]
  if (!references.length) throw new Error('Pinned upstream Dockerfile has no digest references; inspect it before building.')
  let dockerfile = upstream
  for (const reference of references) {
    const digest = reference.split('@sha256:')[1]
    const alias = `openxpertdata-base:${digest}`
    docker(['pull', '--platform', platform, reference])
    docker(['tag', reference, alias])
    dockerfile = dockerfile.replaceAll(`FROM ${reference}`, `FROM ${alias}`)
  }
  docker(['build', '--platform', platform, '--file', '-', '--tag', image, `https://github.com/xpert-ai/xpert.git#${runnerRevision}`], dockerfile)
  await mkdir(resolve(root, '.quickstart'), { recursive: true, mode: 0o700 })
  await writeFile(resolve(root, '.quickstart/native-runner-build.json'), JSON.stringify({
    sourceRevision: runnerRevision, dockerfileSha256: createHash('sha256').update(upstream).digest('hex'),
    baseReferences: references, image, platform
  }, null, 2), { mode: 0o600 })
}

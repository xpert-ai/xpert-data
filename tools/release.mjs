// Existing public npm identities. Repository extraction must not rename them.
export const packageNames = Object.freeze({
  'analytics-data-xpert': '@xpert-ai/plugin-analytics-data-xpert',
  'analytics-files': '@xpert-ai/plugin-analytics-files',
  'analytics-mcp': '@xpert-ai/plugin-analytics-mcp',
  'analytics-mysql': '@xpert-ai/plugin-analytics-mysql',
  'analytics-postgres': '@xpert-ai/plugin-analytics-postgres',
  'analytics-rest': '@xpert-ai/plugin-analytics-rest',
  'analytics-workspace-script': '@xpert-ai/plugin-analytics-workspace-script',
  'live-dashboard': '@xpert-ai/plugin-live-dashboard'
})

export function assertPackageNames(packages) {
  const actual = Object.fromEntries(packages.map(({ directory, manifest }) => [directory.split('/').at(-1), manifest.name]))
  if (JSON.stringify(Object.entries(actual).sort()) !== JSON.stringify(Object.entries(packageNames).sort())) {
    throw new Error('Public package identities changed. Keep the original eight npm package names.')
  }
}

export function assertNewerVersion(version, latest) {
  const parse = value => {
    if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error(`Expected stable release version: ${value}`)
    return value.split('.').map(Number)
  }
  const next = parse(version), previous = parse(latest)
  for (let i = 0; i < 3; i++) {
    if (next[i] > previous[i]) return
    if (next[i] < previous[i]) break
  }
  throw new Error(`Refusing to move latest backwards or reuse it: ${version} <= ${latest}`)
}

export async function registryMetadata(name, version) {
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`, {
    signal: AbortSignal.timeout(30000), headers: { 'Cache-Control': 'no-cache' }
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Registry lookup failed: ${name}@${version}: HTTP ${response.status}`)
  return response.json()
}

export function needsPublicationConfirmation(published, integrity, existingTag) {
  if (!published && existingTag) throw new Error('Release tag exists but the npm version is not readable. Inspect registry processing before retrying.')
  // Published versions with a tag are complete, including on later main commits.
  // An exact archive without a tag can be recovered after an interrupted release.
  return !published || (!existingTag && published.dist?.integrity === integrity)
}

export async function waitForPublishedArchive(item, {
  lookup = registryMetadata,
  wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  attempts = 41,
  interval = 15000,
  report = console.log
} = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const published = await lookup(item.name, item.version)
    if (published) {
      if (published.dist?.integrity !== item.integrity) throw new Error(`Published archive integrity mismatch: ${item.name}@${item.version}`)
      return published
    }
    if (attempt < attempts) {
      report(`npm is processing ${item.name}@${item.version}; checking again in ${interval / 1000}s (${attempt}/${attempts - 1}).`)
      await wait(interval)
    }
  }
  throw new Error(`npm accepted ${item.name}@${item.version}, but registry processing has not completed. Inspect the saved artifacts and registry before retrying; do not bump the version or republish blindly.`)
}

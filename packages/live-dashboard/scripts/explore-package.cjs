const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const catalog = require('../examples/explore.json')
const blueprints = require('../src/lib/library/catalog-blueprints.json')
const { buildExampleDataset } = require('./example-dataset.cjs')
const { resourceV2Schema } = require('../dist/lib/library/resource-contract.js')
const { reference, validatePackage } = require('../dist/lib/library/archive.js')
const { sha256 } = require('../dist/lib/library/resource-json.js')

// Build-time authoring only. Runtime uses validated per-task archives after an explicit Start action.
function buildExplorePackage() {
  const resources = [],
    blobs = new Map(),
    roots = [],
    datasets = new Map()
  const license = {
    identifier: 'MIT',
    attribution: 'Xpert authored demonstration tasks and locally redesigned covers; see repository LICENSE',
  }
  for (const entry of catalog) {
    const blueprint = blueprints.find((item) => item.kind === 'example-task' && item.key === entry.key)
    if (!blueprint) throw Error('Unknown catalog task: ' + entry.key)
    let bundle = datasets.get(entry.dataset)
    if (entry.dataset && !bundle) {
      bundle = buildExampleDataset(join(__dirname, '../examples', entry.dataset))
      datasets.set(entry.dataset, bundle)
      resources.push(bundle.document)
      for (const [hash, bytes] of bundle.blobs) blobs.set(hash, bytes)
    }
    const dataset = bundle?.document
    let task
    if (entry.package) {
      const authored = require(join(__dirname, '../examples', entry.package)).buildPackage(bundle)
      const root = authored.resources.find(
        (item) => item.kind === 'example-task' && item.logicalId === blueprint.logicalId,
      )
      if (!root) throw Error('Missing template task: ' + entry.key)
      task = { ...root, version: entry.version }
      const datasetHash = dataset && reference(dataset).sha256
      resources.push(
        ...authored.resources.filter((item) => item !== root && reference(item).sha256 !== datasetHash),
      )
      for (const [hash, bytes] of authored.blobs) blobs.set(hash, bytes)
    } else {
      task = {
        schema: 'xpert.library.resource',
        formatVersion: 2,
        logicalId: blueprint.logicalId,
        version: entry.version,
        kind: 'example-task',
        title: entry.title,
        description: entry.description,
        locale: 'zh-Hans',
        categories: ['insights'],
        tags: [],
        license,
        provenance: {
          kind: 'user-provided',
          description:
            'Xpert demonstration task. External data/tools must be obtained and verified at execution time.',
        },
        assets: [],
        dependencies: dataset ? [{ ...reference(dataset), kind: dataset.kind, alias: 'data' }] : [],
        content: {
          prompt: entry.prompt,
          execution: { mode: 'agent' },
          dataAliases: dataset ? ['data'] : [],
          requirements: {
            skills: entry.skills.map((name) => ({ name, required: true })),
            plugins: [],
            capabilities: [],
          },
        },
      }
    }
    const bytes = readFileSync(join(__dirname, '../assets/explore', `${entry.key}.webp`))
    const cover = {
      id: 'cover',
      sha256: sha256(bytes),
      size: bytes.length,
      mimeType: 'image/webp',
      fileName: `${entry.key}.webp`,
      purpose: 'cover',
      license,
    }
    task = resourceV2Schema.parse({
      ...task,
      catalogKey: entry.key,
      presentation: { coverAssetId: cover.id },
      assets: [...task.assets, cover],
      content: { ...task.content, dataRequirement: { mode: entry.dataMode, tools: entry.requirements } },
    })
    blobs.set(cover.sha256, bytes)
    resources.push(task)
    roots.push(reference(task))
  }
  const result = { roots, resources, blobs }
  validatePackage(result)
  return result
}
module.exports = { buildExplorePackage }

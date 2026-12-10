const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { buildExampleDataset } = require('../../scripts/example-dataset.cjs')
const { resourceV2Schema } = require('../../dist/lib/library/resource-contract.js')
const { reference, validatePackage } = require('../../dist/lib/library/archive.js')
const { sha256 } = require('../../dist/lib/library/resource-json.js')
/** Offline content authoring only: no runtime seed, automatic installation or public publication. */
function buildHotelPackage(datasetBundle = buildExampleDataset(__dirname)) {
  const { document: dataset, blobs } = datasetBundle
  const license = {
    identifier: 'MIT',
    attribution: 'Xpert authored hotel template; see the repository LICENSE',
  }
  const read = (name) => readFileSync(join(__dirname, name), 'utf8')
  // These exact bytes are part of the immutable template release.
  const html = Buffer.from(
    read('dashboard.html')
      .trimEnd()
      .replace(
        '<link rel="stylesheet" href="dashboard.css">',
        () => '<style>\n' + read('dashboard.css') + '</style>'
      )
      .replace(
        '<script src="dashboard.js"></script>',
        () => '<script>' + read('dashboard.js').trimEnd() + '</script>'
      )
  )
  const documentFile = {
    id: 'document',
    sha256: sha256(html),
    size: html.length,
    mimeType: 'text/html',
    fileName: 'hotel.html',
    purpose: 'document',
    license,
  }
  const columns = dataset.content.columns
  const header = {
    schema: 'xpert.library.resource',
    formatVersion: 2,
    version: '2.0.0',
    locale: 'zh-CN',
    categories: ['hospitality'],
    tags: ['酒店', '经营分析'],
    license,
    provenance: {
      kind: 'synthetic',
      description: '720 条确定性合成预订，用于演示和迁移验证，不代表真实经营。',
    },
    dependencies: [],
    assets: [],
  }
  const template = resourceV2Schema.parse({
    ...header,
    version: '2.2.0',
    logicalId: '0b7ed312-337b-45a7-9e83-d2295ed6e001',
    kind: 'analysis-template',
    title: '酒店经营分析',
    description: '预订趋势、取消风险、渠道结构与房费估算。房费估算并非实际收入。',
    assets: [documentFile],
    content: {
      inputSlots: [
        {
          key: 'bookings',
          grain: ['booking_id'],
          fields: columns.map((column) => ({
            role: column.key,
            label: column.label,
            logicalType: column.logicalType,
            nullable: false,
            required: ['booking_id', 'arrival_date', 'is_cancelled'].includes(column.key),
          })),
        },
      ],
      parameters: [],
      metrics: [
        {
          key: 'cancellationRate',
          label: '取消率',
          unit: '%',
          definition: '取消预订数 / 取消状态已知的预订数；未知状态不进入分母。',
        },
        {
          key: 'roomValue',
          label: '未取消预订房费估算',
          unit: 'EUR',
          definition: '未取消预订 ADR × 预订晚数之和；缺少有效 ADR/晚数时不计算，不代表实际收入。',
        },
      ],
      presentation: { type: 'html', documentAssetId: documentFile.id },
      requirements: {
        skills: [{ name: 'live-dashboard', required: true }],
        plugins: [],
        capabilities: ['platform.analytics'],
      },
    },
  })
  const theme = resourceV2Schema.parse({
    ...header,
    logicalId: '0b7ed312-337b-45a7-9e83-d2295ed6e003',
    kind: 'visual-theme',
    title: '清晰商务',
    description: '跟随系统外观',
    content: { renderer: 'live-dashboard.standard', theme: 'system' },
  })
  const task = resourceV2Schema.parse({
    ...header,
    version: '2.1.2',
    logicalId: '0b7ed312-337b-45a7-9e83-d2295ed6e004',
    kind: 'example-task',
    catalogKey: 'hotel-operations',
    title: '酒店经营分析',
    description: '从预订与取消记录识别渠道、提前预订和押金差异。',
    dependencies: [dataset, template, theme].map((item, index) => ({
      ...reference(item),
      kind: item.kind,
      alias: ['data', 'analysis', 'theme'][index],
    })),
    content: {
      prompt:
        '请根据附带的任务配方生成酒店经营分析看板，展示预订趋势、取消率、渠道、提前预订、押金、国家与房型变更。数据为合成示例，仅用于演示。房费估算不等于实际收入，不将相关性解释为因果。只创建草稿。',
      execution: { mode: 'agent', templateAlias: 'analysis' },
      dataAliases: ['data'],
      themeAlias: 'theme',
      inputBindings: [
        {
          slot: 'bookings',
          dataAlias: 'data',
          mapping: Object.fromEntries(columns.map((column) => [column.key, column.key])),
        },
      ],
      requirements: {
        skills: [{ name: 'live-dashboard', required: true }],
        plugins: [],
        capabilities: ['platform.analytics'],
      },
    },
  })
  const resources = [dataset, template, theme, task]
  const result = {
    roots: [reference(task)],
    resources,
    blobs: new Map([...blobs, [documentFile.sha256, html]]),
  }
  validatePackage(result)
  return result
}
module.exports = { buildPackage: buildHotelPackage }

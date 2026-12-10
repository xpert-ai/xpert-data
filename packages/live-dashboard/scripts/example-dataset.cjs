// Offline authoring. The installed plugin reads only validated V2 resource archives.
const { join } = require('node:path')
const { resourceV2Schema } = require('../dist/lib/library/resource-contract')
const { sha256 } = require('../dist/lib/library/resource-json')
const { z } = require('zod/v3')

const date = z.string().date()
const columnTypes = { string: z.string().max(4096), float64: z.number().finite(), boolean: z.boolean(), date }
function buildExampleDataset(directory) {
  const { id, fileName, columns, ...header } = require(join(directory, 'dataset.json'))
  const row = z
    .object(
      Object.fromEntries(
        columns.map((column) => {
          const type = columnTypes[column.logicalType]
          if (!type) throw Error('Unsupported demo column type: ' + column.logicalType)
          return [column.key, column.nullable ? type.nullable() : type]
        })
      )
    )
    .strict()
  const rows = require(join(directory, 'rows.cjs'))()
  z.array(row).max(50_000).parse(rows)
  const bytes = Buffer.from(JSON.stringify(rows))
  const asset = {
    id,
    fileName,
    size: bytes.length,
    sha256: sha256(bytes),
    purpose: 'data',
    mimeType: 'application/json',
    license: header.license,
  }
  const document = resourceV2Schema.parse({
    schema: 'xpert.library.resource',
    formatVersion: 2,
    ...header,
    kind: 'public-dataset',
    assets: [asset],
    dependencies: [],
    content: {
      dataAssetId: id,
      format: 'json',
      readerOptions: { encoding: 'utf-8', rowsPath: [] },
      columns,
      statistics: { rowCount: rows.length },
    },
  })
  return { document, blobs: new Map([[asset.sha256, bytes]]) }
}
module.exports = { buildExampleDataset }

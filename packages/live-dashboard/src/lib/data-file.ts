import { BadRequestException } from '@nestjs/common'
import type { JSONValue } from '@xpert-ai/contracts'

const fail = () => new BadRequestException('DATA_FILE_INVALID')
/** Bounded, quoted CSV records. Never evaluates formulas or coerces identifiers. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [], row: string[] = []
  let cell = '', quoted = false, closed = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') { quoted = false; closed = true }
      else cell += c
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(cell); cell = ''; closed = false
      if (c !== ',') { if (c === '\r' && text[i + 1] === '\n') i++; rows.push(row.splice(0)); if (rows.length > 50001) throw fail() }
    } else if (c === '"' && !cell && !closed) quoted = true
    else { if (closed || c === '"') throw fail(); cell += c }
    if (cell.length > 4096 || row.length > 80) throw fail()
  }
  if (quoted) throw fail()
  if (cell || row.length || closed) { row.push(cell); rows.push(row) }
  return rows
}
export function inspectDataFile(buffer: Buffer, originalName: string) {
  if (!buffer.length || buffer.length > 4_000_000) throw new BadRequestException('DATA_FILE_SIZE_LIMIT')
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '') } catch { throw fail() }
  const format = originalName.toLowerCase().endsWith('.csv') ? 'csv' : originalName.toLowerCase().endsWith('.json') ? 'json' : null
  let headers: string[], rows: (string | number | boolean | null)[][]
  if (format === 'csv') {
    const [head, ...body] = csvRows(text)
    headers = head ?? []; rows = body
  } else if (format === 'json') {
    let parsed: JSONValue
    try { parsed = JSON.parse(text) } catch { throw fail() }
    if (!Array.isArray(parsed) || !parsed.length || parsed.length > 50000 || !parsed[0] || typeof parsed[0] !== 'object' || Array.isArray(parsed[0])) throw fail()
    headers = Object.keys(parsed[0]); rows = parsed.map(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== headers.length) throw fail()
      return headers.map(header => {
        if (!Object.hasOwn(value, header)) throw fail()
        const cell = value[header]
        if (cell !== null && !['string', 'number', 'boolean'].includes(typeof cell) || typeof cell === 'number' && !Number.isFinite(cell) || typeof cell === 'string' && cell.length > 4096) throw fail()
        return cell as string | number | boolean | null
      })
    })
  } else throw new BadRequestException('DATA_FILE_FORMAT')
  if (!headers.length || headers.length > 80 || !rows.length || rows.length > 50000 || new Set(headers).size !== headers.length ||
    headers.some(header => !header || header.length > 160 || ['__proto__','constructor','prototype'].includes(header)) || rows.some(row => row.length !== headers.length)) throw fail()
  const columns = headers.map((label, index) => {
    const values = rows.map(row => row[index]).filter(value => value !== null)
    // CSV keeps its original strings, including leading zeroes and empty cells.
    const logicalType = format === 'json' && values.length && values.every(value => typeof value === 'number') ? 'float64'
      : format === 'json' && values.length && values.every(value => typeof value === 'boolean') ? 'boolean' : 'string'
    if (format === 'json' && values.some(value => typeof value !== (logicalType === 'float64' ? 'number' : logicalType === 'boolean' ? 'boolean' : 'string'))) throw fail()
    return { key: `column${index + 1}`, path: [label], label, description: label, logicalType, nullable: rows.some(row => row[index] === null), role: 'dimension', nullValues: [] }
  })
  const name = originalName.replace(/\.(csv|json)$/i, '').slice(0, 160)
  return { name, headers, rows: rows.slice(0, 10), totalRows: rows.length, definition: { name, description: name,
    reader: format === 'csv' ? { format: 'csv', delimiter: ',', headerRow: 1 } : { format: 'json', rowsPath: [] }, columns } }
}

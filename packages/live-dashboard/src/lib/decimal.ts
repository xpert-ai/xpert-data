// Decimal and int64 cells cross the analytics boundary as plain strings.
// Align scales before addition. Round the final signed total once, at display time.
type Decimal = string | null
type Parts = { coefficient: bigint; scale: number }

function parts(value: string): Parts {
  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value))
    throw Error('DASHBOARD_DECIMAL_EXPECTED_STRING')
  const dot = value.indexOf('.')
  return { coefficient: BigInt(value.replace('.', '')), scale: dot < 0 ? 0 : value.length - dot - 1 }
}

function plain(value: bigint, scale: number) {
  const sign = value < 0n ? '-' : ''
  const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, '0')
  return sign + (scale ? digits.slice(0, -scale) + '.' + digits.slice(-scale) : digits)
}

/** SQL SUM semantics: skip null, retain zero, return null if no values were present. */
export function sum(rows: readonly Record<string, unknown>[], fieldId: string): Decimal
export function sum(values: readonly Decimal[], fieldId?: ''): Decimal
export function sum(rows: readonly (Record<string, unknown> | Decimal)[], fieldId?: string): Decimal {
  if (!Array.isArray(rows))
    throw Error('DASHBOARD_DECIMAL_EXPECTED_ROWS: pass dataset.rows to sum. Use live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness))')
  // An empty selector denotes the scalar itself. Never ignore a nonempty
  // selector on projected values or silently accept a missing field on a row.
  const projected = fieldId === undefined || fieldId === ''
  let total = 0n, scale = 0, present = false
  for (const row of rows) {
    let value: unknown = row
    if (!projected) {
      if (!row || typeof row !== 'object')
        throw Error('DASHBOARD_DECIMAL_EXPECTED_ROW_OBJECT: use sum(rows, fieldId) or sum(values) for decimal strings')
      value = row[fieldId]
    }
    if (value === null) continue
    if (typeof value !== 'string') throw Error('DASHBOARD_DECIMAL_EXPECTED_STRING')
    const term = parts(value)
    if (term.scale > scale) {
      total *= 10n ** BigInt(term.scale - scale)
      scale = term.scale
    }
    total += term.coefficient * 10n ** BigInt(scale - term.scale)
    present = true
  }
  return present ? plain(total, scale) : null
}

export function add(left: Decimal, right: Decimal): Decimal {
  return sum([left, right])
}

/** Fixed precision with half ties away from zero, including large and negative totals. */
export function format(value: Decimal, places = 2): string {
  if (value === null) return '—'
  if (!Number.isInteger(places) || places < 0 || places > 100) throw Error('DASHBOARD_DECIMAL_INVALID_PLACES')
  const { coefficient, scale } = parts(value)
  const magnitude = coefficient < 0n ? -coefficient : coefficient
  const divisor = 10n ** BigInt(Math.max(0, scale - places))
  const rounded = (magnitude * 10n ** BigInt(Math.max(0, places - scale)) + divisor / 2n) / divisor
  const [whole, fraction] = plain(rounded, places).split('.')
  const grouped = BigInt(whole).toLocaleString('en-US')
  return (coefficient < 0n && rounded ? '-' : '') + grouped + (places ? '.' + fraction : '')
}

export function usd(value: Decimal): string {
  if (value === null) return '—'
  const text = format(value)
  return text.startsWith('-') ? '-$' + text.slice(1) : '$' + text
}

// Statistics over the complete returned result. Missing values are never coerced to zero.
export function numeric(value) {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && !value.trim()) ||
    typeof value === 'boolean'
  )
    return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
export const sum = (values) => values.reduce((s, v) => s + (numeric(v) ?? 0), 0)
export const unique = (values) => [
  ...new Set(values.map((v) => String(v ?? '')))
]
export function quantile(sorted, p) {
  if (!sorted.length) return null
  const i = (sorted.length - 1) * p,
    lo = Math.floor(i)
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo)
}
export function distribution(values) {
  const a = values
    .map(numeric)
    .filter((v) => v !== null)
    .sort((a, b) => a - b)
  if (!a.length) return { box: [], outliers: [], count: 0 }
  const q1 = quantile(a, 0.25),
    mid = quantile(a, 0.5),
    q3 = quantile(a, 0.75),
    fence = (q3 - q1) * 1.5
  const inside = a.filter((v) => v >= q1 - fence && v <= q3 + fence)
  return {
    box: [inside[0], q1, mid, q3, inside.at(-1)],
    outliers: a.filter((v) => v < q1 - fence || v > q3 + fence),
    count: a.length
  }
}
export function histogram(values, count = 8) {
  const a = values.map(numeric).filter((v) => v !== null)
  if (!a.length) return []
  const min = Math.min(...a),
    max = Math.max(...a),
    n = min === max ? 1 : Math.max(1, Math.min(40, Math.trunc(count)))
  const width = (max - min) / n || 1
  const bins = Array.from({ length: n }, (_, i) => ({
    min: min + i * width,
    max: i === n - 1 ? max : min + (i + 1) * width,
    count: 0
  }))
  a.forEach((v) => bins[Math.min(n - 1, Math.floor((v - min) / width))].count++)
  return bins
}
export function waterfall(rows, start = 0) {
  let cursor = start
  const result = [{ name: 'Start', from: 0, to: start, total: true }]
  for (const r of rows) {
    const from = cursor
    cursor += numeric(r.value) ?? 0
    result.push({ name: r.name, from, to: cursor, total: false })
  }
  result.push({ name: 'Total', from: 0, to: cursor, total: true })
  return result
}
export function grouped(rows, key, value) {
  const map = new Map()
  for (const row of rows) {
    const label = String(row[key] ?? '')
    const n = numeric(row[value])
    if (n !== null) map.set(label, (map.get(label) ?? 0) + n)
  }
  return [...map].map(([name, value]) => ({ name, value }))
}
export function percentMatrix(rows, category, series, value) {
  const categories = unique(rows.map((r) => r[category])),
    names = unique(rows.map((r) => r[series]))
  const raw = names.map((name) =>
    categories.map((c) =>
      sum(
        rows
          .filter(
            (r) =>
              String(r[category] ?? '') === c &&
              String(r[series] ?? '') === name
          )
          .map((r) => r[value])
      )
    )
  )
  if (raw.some((a) => a.some((n) => n < 0)))
    throw Error('Percentage composition requires non-negative values')
  const totals = categories.map((_, i) => sum(raw.map((a) => a[i])))
  return {
    categories,
    names,
    raw,
    totals,
    values: raw.map((a) =>
      a.map((v, i) => (totals[i] === 0 ? null : (v / totals[i]) * 100))
    )
  }
}
export function validateFlow(rows) {
  const edges = new Map()
  for (const r of rows) {
    if (numeric(r.value) === null || r.value < 0)
      throw Error('Flow values must be non-negative')
    const a = String(r.source),
      b = String(r.target)
    if (a === b) throw Error('Flow cannot link a node to itself')
    if (!edges.has(a)) edges.set(a, [])
    edges.get(a).push(b)
  }
  const done = new Set(),
    visiting = new Set()
  function visit(n) {
    if (visiting.has(n)) throw Error('Sankey flow requires an acyclic graph')
    if (done.has(n)) return
    visiting.add(n)
    for (const next of edges.get(n) ?? []) visit(next)
    visiting.delete(n)
    done.add(n)
  }
  for (const n of edges.keys()) visit(n)
}

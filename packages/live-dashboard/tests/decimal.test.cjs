const { test } = require('node:test')
const assert = require('node:assert/strict')
const { runInNewContext } = require('node:vm')
const { unsafeDecimalFields } = require('../dist/validation/decimal-check.js')
const asset = require('../dist/libraries/catalog.json').find(item => item.id === 'decimal')
const D = runInNewContext(asset.source + '\nDashboardDecimal')
const total = (...values) => D.sum(values.map(amount => ({ amount })), 'amount')

test('the packaged decimal library sums unrounded strings, then rounds half ties away from zero', () => {
  const south = total('117298.684', '125651.313', '148771.908')
  assert.equal(south, '391721.905')
  assert.equal(D.usd(south), '$391,721.91')
  assert.equal(D.usd(total('1.004', '2.001')), '$3.01')
  assert.equal(D.usd(total('-2.005', '1')), '-$1.01')
  assert.equal(D.usd('-0.0049'), '$0.00')
  assert.equal(D.format(total('9007199254740993', '-4.50', '1.5'), 0), '9,007,199,254,740,990')
  assert.equal(D.format('0.000000005', 8), '0.00000001')
})

test('preserves null and zero and rejects already lossy values and malformed decimals', () => {
  assert.equal(total(null, '0', null), '0')
  assert.equal(D.usd(total(null)), '—')
  assert.equal(total(), null)
  for (const v of [1.01, undefined, '1.20junk', '1,234.56', '1e+3']) assert.throws(() => total(v), /EXPECTED_STRING/)
  assert.throws(() => D.format('1', -1), /INVALID_PLACES/)
  assert.throws(() => D.format('1', 0.1), /INVALID_PLACES/)
})

const risks = code => unsafeDecimalFields(code, new Set(['Sales']))
test('decimal diagnostics follow declared measures into unsafe arithmetic and rounding', () => {
  for (const code of [
    'let total = 0; for (const row of rows) { const n = parseFloat(row.Sales) || 0; total += n }',
    'rows.reduce((sum,r) => sum + Number(r["Sales"] ?? 0), 0)',
    'rows.reduce((sum,{Sales:s}) => sum + +s, 0)',
    'let n; n = row.Sales; Math.round(Number.parseFloat(n) * 100)',
    'Number(D.sum(rows, "Sales")).toFixed(2)',
    'const v = r.Sales == null ? 0 : Number(r.Sales); v.toFixed(2)'
  ]) assert.deepEqual(risks(code), ['Sales'], code)
})
test('allow plot coordinates, exact arithmetic, shadowed names and unrelated float fields', () => {
  assert.deepEqual(risks(`
    const value = Number(row.Sales)
    const coords = rows.map(r => Number(r.Sales))
    const tooltip = D.usd(D.sum(rows, 'Sales'))
    const s = 'Number(row.Sales).toFixed(2)' // sum += parseFloat(row.Sales)
    rows.reduce((sum,r) => sum + Number(r.temperature),0).toFixed(2)
    function formatFloat(value) { return value.toFixed(2) }
    const accurate = BigInt(row.Sales.replace('.', '')) + prev
  `), [])
})

test('incremental and projected sums remain exact and wrong Dataset callbacks give a repair', () => {
  const values = ['117298.684', '125651.313', null, '148771.908']
  assert.equal(D.sum(values), '391721.905')
  assert.equal(D.sum(values, ''), '391721.905')
  assert.throws(() => D.sum(values, 'Sales'), /EXPECTED_ROW_OBJECT/)
  assert.throws(() => D.sum([{ Sales: '1' }], 'bad'), /EXPECTED_STRING/)
  assert.throws(() => D.sum([{ Sales: '1' }], ''), /EXPECTED_STRING/)
  assert.equal(D.usd(values.reduce(D.add, null)), '$391,721.91')
  assert.equal(D.add(null, null), null)
  assert.throws(() => D.add(0.1, '0.2'), /EXPECTED_STRING/)
  assert.throws(() => D.sum({ rows: [] }, 'Sales'), /EXPECTED_ROWS: pass dataset.rows/)
})

test('flow width switches aggregate exact values before conversion to coordinates', () => {
  assert.deepEqual(risks(`
    const raw = metric === "sales" ? row.Sales || "0" : row.Quantity || "0"
    const value = parseFloat(raw) || 0
    edges.set(key, edges.get(key) + value)
  `), ['Sales'])
  assert.deepEqual(risks(`
    const exact = D.sum(group, 'Sales')
    links.push({ value:Number(exact), exact })
    const share = new Intl.NumberFormat('en-US', {style:'percent'}).format(Number(exact)/Number(total))
  `), [])
})

test('direct ordering of exact totals is distinct from computing a monetary difference', () => {
  for (const code of [
    "groups.sort((a,b)=>{ const sa=D.sum(a,'Sales'),sb=D.sum(b,'Sales'); return Number(sb)-Number(sa) })",
    'rows.toSorted((a,b)=>Number(b.Sales)-Number(a.Sales))',
    'rows.sort(function(a,b){ return +a.Sales - +b.Sales })'
  ]) assert.deepEqual(risks(code), [], code)
  for (const code of [
    'const diff = Number(b.Sales)-Number(a.Sales)',
    'rows.sort((a,b)=>{const diff=Number(a.Sales)-Number(b.Sales); return diff})',
    'rows.sort((a,b)=>Number(a.Sales)+Number(b.Sales))',
    'rows.sort((a,b)=>{sum+=Number(a.Sales); return Number(a.Sales)-Number(b.Sales)})',
    'rows.sort((a,b)=>Number(a.Sales).toFixed(2)-Number(b.Sales))'
  ]) assert.deepEqual(risks(code), ['Sales'], code)
})

test('static USD check distinguishes a signed prefix from safe display and magnitude formatting', () => {
  const flagged = script => {
    let prefix = false
    unsafeDecimalFields(script, new Set(['Sales']), false, undefined, () => { prefix = true })
    return prefix
  }
  for (const snippet of [
    "const money = v => '$' + D.format(v, 2)",
    'const money = v => `$${v.toLocaleString()}`',
    "function usd(v){if(v===null||v===undefined)return '—';const n=Number(v);if(isNaN(n))return '—';return '$'+new Intl.NumberFormat('en-US').format(n)}"
  ]) assert.equal(flagged(snippet), true, snippet)
  for (const snippet of [
    'const money = value => D.usd(value)',
    "const money = v => '$' + Math.abs(v).toLocaleString()",
    "function usd(v){if(v<0)return '-$'+Math.abs(v).toLocaleString();return '$'+v.toLocaleString()}",
    "const money = v => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v)",
    "const money = v => '$' + custom.format(v)",
    "const note = \"v => '$'+D.format(v,2)\""
  ]) assert.equal(flagged(snippet), false, snippet)
})

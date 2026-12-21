import { parse, type AnyNode } from 'acorn'
import { prefixesSignedUsd } from './usd-check'
import { hasLegacyGuard } from './subscription-check'

// Inspect inline author code only. Follow local decimal reads into binary-float
// aggregation/rounding. Plot coordinates and direct sort comparisons are not totals.
type Origin = { field: string; numeric: boolean }
function isNode(value: unknown): value is AnyNode {
  return !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string' && 'start' in value
}

export function unsafeDecimalFields(script: string, fields: ReadonlySet<string>, module = false, onRisk?: (offset: number) => void, onUsdPrefix?: () => void) {
  const risks = new Set<string>()
  const comparisons = new WeakSet<AnyNode>()
  function flag(field: string, node: AnyNode) {
    if (!risks.size) onRisk?.(node.start)
    risks.add(field)
  }
  const scopes: Map<string, Origin | undefined>[] = [new Map()]
  function read(name: string) {
    for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return scopes[i].get(name)
  }
  function declare(pattern: AnyNode, value?: Origin) {
    const scope = scopes[scopes.length - 1]
    if (pattern.type === 'Identifier') scope.set(pattern.name, value)
    if (pattern.type === 'ObjectPattern') for (const entry of pattern.properties) {
      if (entry.type !== 'Property' || entry.key.type !== 'Identifier' || entry.computed) continue
      const field = entry.key.name
      declare(entry.value, fields.has(field) ? { field, numeric: false } : undefined)
    }
  }
  function visit(node: AnyNode | null | undefined): Origin | undefined {
    if (!node) return
    if (onUsdPrefix && prefixesSignedUsd(node)) onUsdPrefix()
    switch (node.type) {
      case 'Identifier': return read(node.name)
      case 'MemberExpression': {
        const property = node.property
        const field = !node.computed && property.type === 'Identifier' ? property.name :
          node.computed && property.type === 'Literal' && typeof property.value === 'string' ? property.value : null
        const owner = visit(node.object)
        return field && fields.has(field) ? { field, numeric: false } : owner
      }
      case 'ChainExpression': return visit(node.expression)
      case 'VariableDeclarator': {
        declare(node.id, visit(node.init))
        break
      }
      case 'UnaryExpression': {
        const value = visit(node.argument)
        if (value && (node.operator === '+' || node.operator === '-')) return { ...value, numeric: true }
        break
      }
      case 'ConditionalExpression':
      case 'LogicalExpression': {
        if (node.type === 'ConditionalExpression') visit(node.test)
        const left = visit(node.type === 'ConditionalExpression' ? node.consequent : node.left)
        const right = visit(node.type === 'ConditionalExpression' ? node.alternate : node.right)
        return left?.numeric ? left : right ?? left
      }
      case 'AssignmentExpression':
      case 'BinaryExpression': {
        const left = visit(node.left), right = visit(node.right)
        if (node.operator === '=' && node.left.type === 'Identifier') {
          const name = node.left.name
          const scope = [...scopes].reverse().find(s => s.has(name)) ?? scopes[scopes.length - 1]
          scope.set(name, right)
        }
        // Only a direct sort result consumed as a sign is exempt. Still visit
        // both operands, assignments, helpers and intermediate arithmetic.
        if (node.operator === '-' && comparisons.has(node) && left?.numeric && right?.numeric && left.field === right.field)
          return
        if (['+', '-', '+=', '-='].includes(node.operator)) {
          if (left?.numeric && node.right.type !== 'Literal') flag(left.field, node)
          if (right?.numeric && node.left.type !== 'Literal') flag(right.field, node)
        }
        if (['*', '/', '**'].includes(node.operator)) {
          const value = left ?? right
          if (value) return { ...value, numeric: true }
        }
        return right ?? left
      }
      case 'CallExpression': {
        const fn = node.callee
        if (fn.type === 'MemberExpression' && !fn.computed && fn.property.type === 'Identifier' &&
            ['sort', 'toSorted'].includes(fn.property.name)) {
          const compare = node.arguments[0]
          if (compare?.type === 'ArrowFunctionExpression' || compare?.type === 'FunctionExpression') {
            if (compare.body.type === 'BlockStatement') {
              for (const stmt of compare.body.body)
                if (stmt.type === 'ReturnStatement' && stmt.argument) comparisons.add(stmt.argument)
            } else comparisons.add(compare.body)
          }
        }
        const arg = node.arguments.map(visit)[0]
        if (fn.type === 'Identifier' && ['Number', 'parseFloat', 'parseInt'].includes(fn.name) && arg)
          return { field: arg.field, numeric: true }
        if (fn.type === 'MemberExpression' && fn.property.type === 'Identifier') {
          const owner = visit(fn.object)
          const method = fn.property.name
          const key = node.arguments[1]
          if (method === 'sum' && key?.type === 'Literal' && typeof key.value === 'string' && fields.has(key.value))
            return { field: key.value, numeric: false }
          if (method === 'toFixed' && owner?.numeric) flag(owner.field, node)
          if (fn.object.type === 'Identifier' && fn.object.name === 'Math' && method === 'round' && arg?.numeric)
            flag(arg.field, node)
          if (fn.object.type === 'Identifier' && fn.object.name === 'Number' &&
              ['parseFloat', 'parseInt'].includes(method) && arg) return { ...arg, numeric: true }
        } else visit(fn)
        break
      }
      default: {
        const block = node.type === 'BlockStatement' || node.type === 'FunctionDeclaration' ||
          node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression'
        if (block) {
          scopes.push(new Map())
          if (node.type !== 'BlockStatement') for (const param of node.params) declare(param)
        }
        for (const child of Object.values(node)) {
          if (isNode(child)) visit(child)
          else if (Array.isArray(child)) for (const entry of child) if (isNode(entry)) visit(entry)
        }
        if (block) scopes.pop()
      }
    }
  }
  visit(parse(script, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script' }))
  return [...risks]
}

export function inlineDiagnostics(html: string, ids: string[], newDocument = false) {
  const errors = new Set<string>()
  const fields = new Set(ids)
  const template = document.createElement('template')
  template.innerHTML = html
  const risks = new Set<string>()
  let location = ''
  const scripts = Array.from(template.content.querySelectorAll<HTMLScriptElement>('script:not([src])'))
  for (const [index, node] of scripts.entries()) {
    const type = node.type.toLowerCase().split(';')[0].trim()
    if (type && !['module', 'application/javascript', 'text/javascript'].includes(type)) continue
    try {
      const script = node.textContent ?? ''
      if (script.includes('subscribe') && script.includes('ok') && hasLegacyGuard(script, type === 'module'))
        errors.add('DOCUMENT_SUBSCRIPTION_DATASET: A live.subscribe callback receives a Dataset directly. Remove the early return on !update.ok and render dataset.rows and dataset.completeness.')
      if (fields.size) for (const field of unsafeDecimalFields(script, fields, type === 'module', offset => {
        if (!location) location = ' Inline script ' + (index + 1) + ', line ' + script.slice(0, offset).split('\n').length + '.'
      }, newDocument ? () => errors.add('DOCUMENT_USD_SIGN: A formatter prefixes signed values with $. Use DashboardDecimal.usd(exact) so losses render as -$1.23 even when the default preview is positive.') : undefined)) risks.add(field)
    } catch (error) {
      // Chromium reports invalid page JavaScript. Do not reject valid newer JS on parser version alone.
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  if (risks.size) errors.add('DOCUMENT_DECIMAL_PRECISION:' + location + ' Sum original strings with DashboardDecimal.sum(rows, fieldId) from libraries:["decimal"], then format once. No parseFloat/Number before addition or rounding. Fields: ' + [...risks].join(', ').slice(0, 60))
  return [...errors]
}

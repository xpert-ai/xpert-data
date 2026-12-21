import type { AnyNode } from 'acorn'

// A positive preview cannot exercise the loss branch. Recognize simple
// one-argument formatters that always prepend "$" to a signed number.
// Keep sign-aware branches, absolute magnitudes and custom formatters out
// of this static check. The browser checks their actual visible result.
export function prefixesSignedUsd(node: AnyNode): boolean {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression' && node.type !== 'FunctionDeclaration') return false
  const [arg] = node.params
  if (node.params.length !== 1 || arg.type !== 'Identifier') return false
  const signed = new Set([arg.name])
  function signedInput(expr: AnyNode | undefined): boolean {
    if (expr?.type === 'Identifier') return signed.has(expr.name)
    return expr?.type === 'CallExpression' && expr.callee.type === 'Identifier' &&
      expr.callee.name === 'Number' && expr.arguments[0]?.type === 'Identifier' && signed.has(expr.arguments[0].name)
  }
  function placeholderGuard(test: AnyNode): boolean {
    if (test.type === 'LogicalExpression' && test.operator === '||') return placeholderGuard(test.left) && placeholderGuard(test.right)
    if (test.type === 'CallExpression') return test.callee.type === 'Identifier' && test.callee.name === 'isNaN'
    return test.type === 'BinaryExpression' && ['==', '==='].includes(test.operator) &&
      ((test.right.type === 'Literal' && test.right.value === null) || (test.right.type === 'Identifier' && test.right.name === 'undefined'))
  }
  let result: AnyNode | null = node.body
  if (node.body.type === 'BlockStatement') {
    for (const stmt of node.body.body.slice(0, -1)) {
      if (stmt.type === 'VariableDeclaration' && stmt.kind === 'const') {
        for (const d of stmt.declarations) if (d.id.type === 'Identifier' && d.init && signedInput(d.init)) signed.add(d.id.name)
        continue
      }
      // An early placeholder for null or NaN cannot normalize a negative sign.
      if (stmt.type === 'IfStatement' && !stmt.alternate && stmt.consequent.type === 'ReturnStatement' &&
          placeholderGuard(stmt.test)) continue
      return false
    }
    const last = node.body.body.at(-1)
    result = last?.type === 'ReturnStatement' ? last.argument ?? null : null
  }
  const value = result?.type === 'BinaryExpression' && result.operator === '+' &&
    result.left.type === 'Literal' && result.left.value === '$' ? result.right :
    result?.type === 'TemplateLiteral' && result.quasis[0].value.cooked === '$' ? result.expressions[0] : null
  if (value?.type !== 'CallExpression' || value.callee.type !== 'MemberExpression' || value.callee.property.type !== 'Identifier') return false
  const { object, property } = value.callee
  if (property.name === 'toLocaleString') return signedInput(object)
  if (property.name !== 'format' || !signedInput(value.arguments[0])) return false
  if (object.type === 'Identifier') return object.name === 'D' || object.name === 'DashboardDecimal'
  return object.type === 'NewExpression' && object.callee.type === 'MemberExpression' &&
    object.callee.object.type === 'Identifier' && object.callee.object.name === 'Intl' &&
    object.callee.property.type === 'Identifier' && object.callee.property.name === 'NumberFormat'
}

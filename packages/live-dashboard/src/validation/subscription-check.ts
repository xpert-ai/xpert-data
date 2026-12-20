import { parse, type AnyNode } from 'acorn'

function member(node: AnyNode, key: string) {
  if (node.type === 'ChainExpression') node = node.expression
  if (node.type !== 'MemberExpression') return
  const prop = node.property
  if (node.computed ? prop.type === 'Literal' && prop.value === key : prop.type === 'Identifier' && prop.name === key)
    return node.object
}

// An inline listener that returns on !update.ok silently discards every Dataset.
// Check the actual listener parameter. Unrelated HTTP responses also have an ok flag.
export function hasLegacyGuard(script: string, module = false) {
  const scopes: Map<string, boolean>[] = [new Map()]
  function isLive(node: AnyNode) {
    const owner = member(node, 'xpertLiveArtifact')
    if (owner?.type === 'Identifier' && ['window', 'globalThis'].includes(owner.name)) return true
    if (node.type !== 'Identifier') return false
    for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(node.name)) return scopes[i].get(node.name)
    return node.name === 'xpertLiveArtifact'
  }
  function visit(node: AnyNode): boolean {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier')
      scopes.at(-1)!.set(node.id.name, !!node.init && !!isLive(node.init))
    if (node.type === 'CallExpression') {
      const owner = member(node.callee, 'subscribe'), fn = node.arguments[1]
      if (owner && isLive(owner) && (fn?.type === 'ArrowFunctionExpression' || fn?.type === 'FunctionExpression')) {
        const arg = fn.params[0], first = fn.body.type === 'BlockStatement' && fn.body.body[0]
        if (arg?.type === 'Identifier' && first && first.type === 'IfStatement' &&
            first.test.type === 'UnaryExpression' && first.test.operator === '!') {
          const target = member(first.test.argument, 'ok')
          const branch = first.consequent
          const exit = branch.type === 'BlockStatement' ? branch.body[0] : branch
          if (target?.type === 'Identifier' && target.name === arg.name && exit?.type === 'ReturnStatement' && !exit.argument)
            return true
        }
      }
    }
    const fn = node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression'
    const local = fn || node.type === 'BlockStatement'
    if (local) scopes.push(new Map())
    if (fn) for (const arg of node.params) if (arg.type === 'Identifier') scopes.at(-1)!.set(arg.name, false)
    for (const child of Object.values(node)) {
      for (const item of Array.isArray(child) ? child : [child])
        if (item && typeof item.type === 'string' && visit(item)) return true
    }
    if (local) scopes.pop()
    return false
  }
  return visit(parse(script, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script' }))
}

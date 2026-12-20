// A native parameter can be named differently from the column exposed as a control.
export function parameterColumnAliases(payload: unknown) {
  const aliases = new Map<string, string>()
  const parameterByColumn = new Map<string, string>()
  const ambiguous = new Set<string>()
  const visit = (value: unknown, column?: string): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, column)
      return
    }
    if (!value || typeof value !== 'object') return
    const record = value as Record<string, unknown>
    const nextColumn = typeof record.column === 'string' ? record.column : column
    if (record.type === 'parameter' && typeof record.name === 'string' && nextColumn) {
      if (aliases.has(record.name) && aliases.get(record.name) !== nextColumn) ambiguous.add(record.name)
      const previous = parameterByColumn.get(nextColumn)
      if (previous !== undefined && previous !== record.name) {
        ambiguous.add(previous)
        ambiguous.add(record.name)
      }
      parameterByColumn.set(nextColumn, record.name)
      aliases.set(record.name, nextColumn)
    }
    for (const item of Object.values(record)) visit(item, nextColumn)
  }
  visit(payload)
  // Only one-to-one aliases are safe. Range bounds on one column need separate controls.
  for (const name of ambiguous) aliases.delete(name)
  return aliases
}

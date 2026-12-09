import * as React from 'react'
import type { JSONValue } from '@xpert-ai/contracts'
import { Button, Input, Label, Textarea, Checkbox, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Plus, Trash2 } from '@xpert-ai/plugin-shadcn-ui'
import type { messages } from './i18n'

type ObjectValue = { [key: string]: JSONValue }
export const objectValue = (value: JSONValue | undefined): ObjectValue => value && typeof value === 'object' && !Array.isArray(value) ? value : {}
function resolve(original: ObjectValue, root: ObjectValue): ObjectValue {
  let schema = original
  const visited = new Set<string>()
  for (let depth = 0; depth < 16 && typeof schema.$ref === 'string' && schema.$ref.startsWith('#/'); depth++) {
    const reference = schema.$ref
    if (visited.has(reference)) return {}
    visited.add(reference)
    schema = reference.slice(2).split('/').reduce((value, key) => objectValue(value[key.replace(/~1/g, '/').replace(/~0/g, '~')]), root)
  }
  return schema
}
export function schemaDefaults(original: ObjectValue, root = original, depth = 0): JSONValue {
  if (depth > 8) return null
  const schema = resolve(original, root)
  if (schema.default !== undefined) return schema.default
  if (schema.const !== undefined) return schema.const
  if (Array.isArray(schema.enum)) return schema.enum[0]
  const union = schema.anyOf ?? schema.oneOf
  if (Array.isArray(union)) return schemaDefaults(objectValue(union[0]), root, depth + 1)
  if (schema.type === 'object') return Object.fromEntries(Object.entries(objectValue(schema.properties)).filter(([key]) => Array.isArray(schema.required) && schema.required.includes(key)).map(([key, child]) => [key, schemaDefaults(objectValue(child), root, depth + 1)]))
  if (schema.type === 'array') return []
  return schema.type === 'boolean' ? false : schema.type === 'integer' || schema.type === 'number' ? 0 : ''
}
/** Provider-owned schemas drive forms; advanced JSON remains available for open-ended objects. */
export function DataConfigForm({ schema: original, root = original, value, onChange, t, path = 'config', depth = 0 }: {
  schema: ObjectValue; root?: ObjectValue; value: JSONValue; onChange(value: JSONValue): void; t: ReturnType<typeof messages>; path?: string; depth?: number
}) {
  const schema = resolve(original, root), object = objectValue(value)
  const names: Record<string, string> = { name: t.libDatasetName, description: t.libDescription, path: path.includes('.columns.') ? t.dataFieldPath : t.dataFilePath, unit: t.dataUnit, reader: t.dataReader, format: t.dataFormat,
    columns: t.libFields, label: t.libFieldLabel, logicalType: t.libFieldType, role: t.libFieldRole, nullable: t.dataNullable, key: t.dataColumnKey,
    delimiter: t.dataDelimiter, headerRow: t.dataHeaderRow, sheet: t.dataSheet, nullValues: t.dataNullValues, rowsPath: t.dataRowsPath }
  if (depth > 8) return null
  const union = schema.anyOf ?? schema.oneOf
  if (Array.isArray(union)) {
    const options = union.map(item => resolve(objectValue(item), root)), discriminator = options.every(item => objectValue(item.properties).format) ? 'format' : undefined
    const index = discriminator ? Math.max(0, options.findIndex(item => {
      const property = objectValue(objectValue(item.properties)[discriminator]); return property.const === object[discriminator] || Array.isArray(property.enum) && property.enum.includes(object[discriminator])
    })) : Math.max(0, options.findIndex(item => item.type === (value === null ? 'null' : typeof value)))
    return <div className="space-y-3">{discriminator && <Select value={String(index)} onValueChange={next => onChange(schemaDefaults(options[Number(next)], root))}><SelectTrigger aria-label={t.dataFormat}><SelectValue/></SelectTrigger><SelectContent>{options.map((item, i) => <SelectItem value={String(i)} key={i}>{String(schemaDefaults(objectValue(objectValue(item.properties)[discriminator]), root))}</SelectItem>)}</SelectContent></Select>}<DataConfigForm schema={options[index]} {...{ root, value, onChange, t, path }} depth={depth + 1}/></div>
  }
  if (schema.type === 'object' && Object.keys(objectValue(schema.properties)).length) return <div className="grid min-w-0 gap-4 sm:grid-cols-2">{Object.entries(objectValue(schema.properties)).map(([key, child]) => {
    const property = resolve(objectValue(child), root), structured = property.type === 'array' || property.type === 'object' || property.anyOf || property.oneOf
    const required = Array.isArray(schema.required) && schema.required.includes(key)
    if (['__proto__','prototype','constructor'].includes(key)) return null
    return <div key={key} className={structured ? 'min-w-0 space-y-2 sm:col-span-2' : 'min-w-0 space-y-2'}><Label htmlFor={`${path}.${key}`}>{names[key] ?? key}{required ? ' *' : ''}</Label><DataConfigForm schema={property} root={root} value={object[key] ?? schemaDefaults(property, root)} onChange={next => onChange({ ...object, [key]: next })} t={t} path={`${path}.${key}`} depth={depth + 1}/></div>
  })}</div>
  if (schema.type === 'array') {
    const items = Array.isArray(value) ? value : [], itemSchema = objectValue(schema.items)
    return <div className="space-y-3">{items.map((item, index) => <div key={index} className="flex min-w-0 items-start gap-2 border-b pb-3"><div className="min-w-0 flex-1">{resolve(itemSchema, root).type === 'object' ? <details className="space-y-3"><summary className="cursor-pointer py-2 text-sm font-medium">{String(objectValue(item).label ?? objectValue(item).name ?? `${t.dataAddItem} ${index + 1}`)}{typeof objectValue(item).logicalType === 'string' && <span className="ml-3 font-normal text-muted-foreground">{String(objectValue(item).logicalType)}</span>}</summary><DataConfigForm schema={itemSchema} root={root} value={item} onChange={next => onChange(items.map((old, i) => i === index ? next : old))} t={t} path={`${path}.${index}`} depth={depth + 1}/></details> : <DataConfigForm schema={itemSchema} root={root} value={item} onChange={next => onChange(items.map((old, i) => i === index ? next : old))} t={t} path={`${path}.${index}`} depth={depth + 1}/>}</div><Button variant="ghost" size="icon" aria-label={`${t.libRemoveField} ${index + 1}`} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2/></Button></div>)}<Button variant="outline" size="sm" disabled={items.length >= (typeof schema.maxItems === 'number' ? schema.maxItems : 80)} onClick={() => onChange([...items, schemaDefaults(itemSchema, root)])}><Plus/>{t.dataAddItem}</Button></div>
  }
  const choiceLabels: Record<string, string> = { dimension: t.libDimension, measure: t.libMeasure, time: t.libTime, identifier: t.libIdentifier }
  const choices = schema.enum
  if (Array.isArray(choices)) return <Select value={String(value ?? '')} onValueChange={next => onChange(choices.find(item => String(item) === next) ?? next)}><SelectTrigger id={path} aria-label={names[path.split('.').at(-1)!] ?? path}><SelectValue/></SelectTrigger><SelectContent>{choices.filter(item => item !== '').map(item => <SelectItem key={String(item)} value={String(item)}>{choiceLabels[String(item)] ?? String(item)}</SelectItem>)}</SelectContent></Select>
  if (schema.type === 'boolean') return <Checkbox id={path} checked={value === true} onCheckedChange={next => onChange(next === true)}/>
  if (schema.type === 'string' || schema.type === 'number' || schema.type === 'integer') return <Input id={path} type={schema.type === 'string' ? 'text' : 'number'} value={typeof value === 'string' || typeof value === 'number' ? value : ''} onChange={event => onChange(schema.type === 'string' ? event.target.value : event.target.value === '' ? '' : Number(event.target.value))} maxLength={typeof schema.maxLength === 'number' ? schema.maxLength : 4000}/>
  return <JsonConfig value={value} onChange={onChange} label={path} t={t}/>
}
export function JsonConfig({ value, onChange, label, t }: { value: JSONValue; onChange(value: JSONValue): void; label: string; t: ReturnType<typeof messages> }) {
  const [text, setText] = React.useState(JSON.stringify(value, null, 2)), [error, setError] = React.useState(false)
  React.useEffect(() => { setText(JSON.stringify(value, null, 2)); setError(false) }, [value])
  return <div className="space-y-2"><Textarea aria-label={label} className="min-h-28 font-mono text-xs" value={text} onChange={event => { setText(event.target.value); setError(false) }}/><Button size="sm" variant="outline" onClick={() => { try { onChange(JSON.parse(text)); setError(false) } catch { setError(true) } }}>{t.dataApplyConfig}</Button>{error && <p role="alert" className="text-sm text-destructive">{t.libInvalidQuery}</p>}</div>
}

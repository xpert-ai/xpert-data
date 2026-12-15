import { createRemoteI18n } from '@xpert-ai/plugin-shadcn-ui/i18n'
import en from './locales/en.json'
import zh from './locales/zh-Hans.json'
import hant from './locales/zh-Hant.json'
import type { Field, Value } from './protocol'

export const i18n = createRemoteI18n({ en, 'zh-Hans': zh, 'zh-Hant': hant }, document.documentElement.lang || 'en')
export const t = i18n.t
export const fieldName = ({ label, unit }: Field) => unit ? `${label} (${unit})` : label
const numbers = new Map<string, Intl.NumberFormat>()
export function display(value: Value) {
  if (value == null) return '—'
  if (typeof value === 'boolean') return t(value ? 'yes' : 'no')
  // Decimal and int64 values arrive as exact strings in the source dataset.
  if (typeof value !== 'number') return value
  const locale = i18n.getLocale()
  if (!numbers.has(locale)) numbers.set(locale, new Intl.NumberFormat(locale, { maximumSignificantDigits: 17 }))
  return numbers.get(locale)!.format(value)
}

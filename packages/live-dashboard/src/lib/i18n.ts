import type { I18nObject } from '@xpert-ai/contracts'
import en from '../locales/en.json'
import zhHans from '../locales/zh-Hans.json'
import zhHant from '../locales/zh-Hant.json'

export const dashboardLocales = ['en', 'zh-Hans', 'zh-Hant'] as const
export type DashboardLocale = typeof dashboardLocales[number]
type MessageKey = keyof typeof en
const catalogs = { en, 'zh-Hans': zhHans, 'zh-Hant': zhHant } satisfies Record<DashboardLocale, Record<MessageKey, string>>

/** Resolve host locale aliases without storing the current language on the shared plugin instance. */
export function dashboardLocale(language?: string | null): DashboardLocale {
  if (!language || language === 'en') return 'en'
  if (language === 'zh-Hans' || language === 'zh-Hant') return language
  try {
    const locale = new Intl.Locale(language.replaceAll('_', '-'))
    if (locale.language !== 'zh') return 'en'
    return locale.maximize().script === 'Hant' ? 'zh-Hant' : 'zh-Hans'
  } catch {
    return 'en'
  }
}

/** String fields such as draft titles are materialized for one installation or request. */
export function dashboardMessages(language?: string | null) {
  return catalogs[dashboardLocale(language)]
}

/** Host labels stay multilingual so each viewer sees their own UI language. */
export function copy(key: MessageKey) {
  return { en_US: en[key], zh_Hans: zhHans[key], zh_Hant: zhHant[key] } satisfies I18nObject
}

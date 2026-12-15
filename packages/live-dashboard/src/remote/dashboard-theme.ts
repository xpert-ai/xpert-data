import type { DashboardManifest } from '../lib/dashboard.schema'

type Theme = DashboardManifest['visualTheme']
const tokens = ['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground',
  'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground',
  'accent', 'accent-foreground', 'destructive', 'border', 'input', 'ring', 'radius', 'font-sans',
  'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'xui-density-root-font-size']

function themeRules(theme: Theme) {
  const style = getComputedStyle(document.documentElement)
  const properties = tokens.flatMap(name => {
    const source = theme === 'contrast' && name === 'border' ? 'foreground'
      : theme === 'slate' && name === 'card' ? 'muted' : name
    const value = style.getPropertyValue('--' + source).trim()
    return value && !/[<>{};]/.test(value) ? [`--${name}:${value}`] : []
  })
  return `:root[data-theme]{${properties.join(';')}}`
}

export function standardThemeStyle(theme: Theme) {
  return `<style data-dashboard-theme="${theme ?? 'system'}">${themeRules(theme)}</style>`
}

export function standardAppearance(theme: Theme) {
  const root = document.documentElement
  return { type: 'live-dashboard.appearance', locale: root.lang || 'en', dark: root.classList.contains('dark'),
    compact: root.dataset.xuiDensity === 'compact', rules: themeRules(theme) }
}

/** Parse the document so a </head> string inside bundled JavaScript cannot become an insertion point. */
export function standardDashboardDocument(html: string, inspectorPrefix: string, theme: Theme, editor?: { session: string; reset: boolean }) {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const root = parsed.documentElement
  const { dark, locale, compact } = standardAppearance(theme)
  if (editor) {
    root.dataset.layoutSession = editor.session
    if (editor.reset) root.dataset.layoutReset = 'true'
  }
  root.lang = locale
  root.dataset.theme = dark ? 'dark' : 'light'
  root.classList.toggle('dark', dark)
  if (compact) root.dataset.xuiDensity = 'compact'
  parsed.head.insertAdjacentHTML('afterbegin', inspectorPrefix)
  parsed.head.insertAdjacentHTML('beforeend', standardThemeStyle(theme))
  return '<!doctype html>' + root.outerHTML
}

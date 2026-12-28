import * as React from 'react'
import { startBridge } from './bridge'
import { messages } from './i18n'
import { catalogImages } from './library-catalog-images'
import type { messages as messagesFactory } from './i18n'

type T = ReturnType<typeof messagesFactory>

// Read-only mode uses the same LibraryApp and ExploreView. This gallery keeps
// the public project from requesting project resources or exposing edit actions.
const examples = ['analysis_template_regional_flow', 'analysis_template_growth_attribution',
  'analysis_template_conversion_diagnosis', 'analysis_template_risk_monitoring',
  'analysis_template_customer_lifecycle', 'analysis_template_multi_criteria'] as const
const themes = ['visual_theme_clarity_blue', 'visual_theme_tdesign_enterprise',
  'visual_theme_minimal_modern', 'visual_theme_dark_tech'] as const

export function ReadOnlyExamples({ templates = false, t: supplied }: { templates?: boolean; t?: T }) {
  const [t, setT] = React.useState<T>(() => supplied ?? messages('en'))
  const [preview, setPreview] = React.useState<string>()
  React.useEffect(() => {
    if (supplied) {
      setT(supplied)
      return
    }
    return startBridge(locale => setT(messages(locale)), () => undefined, () => setPreview(undefined))
  }, [supplied])
  const items = templates ? [...themes, ...examples] : examples
  return <main className="mx-auto max-w-5xl space-y-4 p-4">
    <h1 className="text-xl font-semibold">{templates ? t.libTemplates : t.libExplore}</h1>
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map(key => {
        const image = catalogImages[key.replaceAll('_', '-') + '.png']
        const title = t[`shell_${key}_title`]
        return <button type="button" key={key} aria-expanded={preview === key}
          className={'rounded-xl border bg-card p-3 text-left hover:border-primary' + (preview === key ? ' sm:col-span-2' : '')}
          onClick={() => setPreview(preview === key ? undefined : key)}>
          <img className={'w-full rounded-lg object-contain' + (preview === key ? '' : ' max-h-44')} alt={title} src={image}/>
          <h2 className="mt-3 font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{t[`shell_${key}_description`]}</p>
        </button>
      })}
    </div>
  </main>
}

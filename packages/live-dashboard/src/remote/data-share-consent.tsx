import * as React from 'react'
import { Checkbox } from '@xpert-ai/plugin-shadcn-ui'
import type { messages } from './i18n'

export type DataShareDefinition = { definitionId: string; name: string; bindingIds: string[] }

type Props = {
  definitions: DataShareDefinition[]
  checked: boolean
  disabled: boolean
  onCheckedChange(checked: boolean): void
  t: ReturnType<typeof messages>
}

/** Consent is collected here; the enclosing share action performs the mutation. */
export function DataShareConsent({ definitions, checked, disabled, onCheckedChange, t }: Props) {
  const labelId = React.useId(), detailId = React.useId(), controlId = React.useId()
  return <section className="grid gap-3 rounded-xl border bg-muted/40 p-4" aria-labelledby={labelId}>
    <div className="flex items-start gap-3">
      <Checkbox id={controlId} className="mt-0.5 shrink-0" checked={checked} disabled={disabled}
        aria-labelledby={labelId} aria-describedby={detailId} onCheckedChange={value => onCheckedChange(value === true)}/>
      <div className="min-w-0 flex-1">
        <label id={labelId} htmlFor={controlId} className="cursor-pointer text-sm font-medium">
          {t.shareDataConsent}
        </label>
        <p id={detailId} className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.shareDataScope}</p>
      </div>
    </div>
    <details className="rounded-lg border bg-background/70 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">{t.shareDataList.replace('{count}', String(definitions.length))}</summary>
      <ul className="mt-2 grid max-h-40 gap-1.5 overflow-y-auto text-xs text-muted-foreground">
        {definitions.map(definition => <li key={definition.definitionId} className="break-words">{definition.name}</li>)}
      </ul>
    </details>
    <p className="text-xs leading-relaxed text-muted-foreground">{t.shareDataRetained}</p>
  </section>
}

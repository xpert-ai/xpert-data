import * as React from 'react'
import { Button, Check, RefreshCw } from '@xpert-ai/plugin-shadcn-ui'
import type { z } from 'zod/v3'
import { dashboardSavedSchema, dashboardViewDataSchema } from '../lib/dashboard-view.schema'
import { renderDatasetSchema } from '../lib/source-executions'
import { captureViewScope, requestHost } from './bridge'
import { libraryAction } from './library-gateway'
import { verifyRegionalExample, regionalChecks, type RegionalCheck } from '../lib/example-verification'
import type { messages } from './i18n'

/** The App owns its example journey; the host supplies scoped data/actions and ChatKit. */
export function ExampleOnboarding({ saved, t, onUseData }: {
  saved: z.infer<typeof dashboardSavedSchema>; t: ReturnType<typeof messages>; onUseData(): Promise<void>
}) {
  const [busy, setBusy] = React.useState(false)
  const [completed, setCompleted] = React.useState<RegionalCheck[]>([])
  const [error, setError] = React.useState('')
  const active = React.useRef(true)
  React.useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  const labels: Record<RegionalCheck, string> = { all: t.exampleCheckAll, east: t.exampleCheckEast,
    west: t.exampleCheckWest, refresh: t.exampleCheckRefresh, reopen: t.exampleCheckReopen }
  async function verify() {
    if (busy) return
    setBusy(true); setError(''); setCompleted([])
    const assertCurrent = captureViewScope()
    const assertActive = () => { assertCurrent(); if (!active.current) throw new Error('EXAMPLE_VIEW_CHANGED') }
    const read = async () => {
      const data = dashboardViewDataSchema.parse(await requestHost('requestData', { query: {
        parameters: { artifactId: saved.artifactId, mode: 'draft', draftRevision: saved.draftRevision }
      } })).meta.saved
      assertActive()
      return dashboardSavedSchema.parse(data)
    }
    try {
      await verifyRegionalExample(saved, read, async (bindingId, controls) => {
        assertActive()
        const data = await libraryAction('query-binding', { artifactId: saved.artifactId,
          draftRevision: saved.draftRevision, bindingId, controls }, renderDatasetSchema)
        assertActive()
        return data
      }, step => setCompleted(previous => [...previous, step]))
    } catch (e) {
      if (active.current) setError(`${t.exampleCheckFailed} ${e instanceof Error ? e.message : t.error}`)
    } finally { if (active.current) setBusy(false) }
  }
  const passed = completed.length === regionalChecks.length && !error
  return <section className="space-y-3 border-b bg-muted/30 p-4" aria-label={t.exampleGuideTitle}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{t.exampleGuideTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{passed ? t.exampleCheckPassed : t.exampleCheckHint}</p></div>
      <Button variant="outline" disabled={busy} onClick={() => void verify()}><RefreshCw/>{busy ? t.exampleChecking : t.exampleVerify}</Button></div>
    <ol className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-live="polite">{regionalChecks.map(step =>
      <li key={step} className="flex items-center gap-1.5">{completed.includes(step) && <Check aria-hidden="true"/>}{labels[step]}</li>)}</ol>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {passed && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{t.exampleDraftOnly} · r{saved.draftRevision}</p>
      <Button onClick={() => void onUseData().catch(e => setError(e instanceof Error ? e.message : t.error))}>{t.exampleUseData}</Button></div>}
  </section>
}

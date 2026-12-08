import type { z } from 'zod/v3'
import type { dashboardSavedSchema } from './dashboard-view.schema'
import type { SourceDataset } from './source-executions'

type Saved = z.infer<typeof dashboardSavedSchema>
const expected = { East: 12000, North: 9000, South: 11000, West: 18000 }
export const regionalChecks = ['all', 'east', 'west', 'refresh', 'reopen'] as const
export type RegionalCheck = typeof regionalChecks[number]

/** Plugin-owned checks execute the saved definition. Text replies and recipe metadata are not evidence. */
export async function verifyRegionalExample(target: Saved, read: () => Promise<Saved>,
  query: (bindingId: string, controls: { region: string | null }) => Promise<SourceDataset>,
  progress: (step: RegionalCheck) => void) {
  if (target.manifest.example?.id !== 'regional-sales' || target.manifest.example.version !== 1 || !target.isDraft ||
    !target.draftRevision || target.manifest.bindings.length !== 1 || target.manifest.presentation ||
    !target.manifest.controls.some(control => control.controlId === 'region' && control.type === 'string') ||
    !target.manifest.charts.length || !target.manifest.tables.length) throw new Error('EXAMPLE_DEFINITION_MISMATCH')
  const assertSame = (current: Saved) => {
    if (current.artifactId !== target.artifactId || !current.isDraft || current.draftRevision !== target.draftRevision ||
      JSON.stringify(current.manifest) !== JSON.stringify(target.manifest)) throw new Error('EXAMPLE_DRAFT_CHANGED')
  }
  assertSame(await read())
  const bindingId = target.manifest.bindings[0].id
  for (const [step, region] of [['all', null], ['east', 'East'], ['west', 'West'], ['refresh', 'West']] as const) {
    const data = await query(bindingId, { region })
    const rows = region ? [[region, expected[region]]] : Object.entries(expected)
    if (data.completeness.truncated || data.completeness.scope !== 'full_query_result' ||
      data.completeness.totalAccuracy !== 'exact' || data.completeness.returnedRows !== rows.length ||
      data.rows.length !== rows.length || !data.provenance.executionId || data.provenance.bindingId !== bindingId ||
      // Analytics preserves int64 precision with decimal strings; compare the exact expected whole-CNY value.
      !rows.every(([key, amount]) => data.rows.some(row => row.region === key &&
        (row.amount === amount || row.amount === String(amount))))) {
      throw new Error(`EXAMPLE_RESULT_MISMATCH:${step}`)
    }
    progress(step)
  }
  assertSame(await read())
  progress('reopen')
  return { artifactId: target.artifactId, draftRevision: target.draftRevision, checkedAt: new Date().toISOString() }
}

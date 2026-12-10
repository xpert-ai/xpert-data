import type { z } from 'zod/v3'
import type { dashboardSavedSchema } from './dashboard-view.schema'
import type { SourceDataset } from './source-executions'
import { exampleRecipe } from './example-recipes'

type Saved = z.infer<typeof dashboardSavedSchema>
/** Plugin-owned checks execute the saved definition. Text replies and recipe metadata are not evidence. */
export async function verifySavedExample(target: Saved, read: () => Promise<Saved>,
  query: (bindingId: string, controls: Record<string, string | null>) => Promise<SourceDataset>,
  progress: (step: string) => void) {
  const recipe = exampleRecipe(target.manifest.example)
  if (!recipe || !target.isDraft ||
    !target.draftRevision || target.manifest.bindings.length !== 1 ||
    (recipe.presentation === 'html' ? target.manifest.presentation?.type !== 'html' :
      Boolean(target.manifest.presentation) || !target.manifest.charts.length || !target.manifest.tables.length) ||
    !target.manifest.controls.some(control => control.controlId === recipe.control && control.type === 'string')) throw new Error('EXAMPLE_DEFINITION_MISMATCH')
  const assertSame = (current: Saved) => {
    if (current.artifactId !== target.artifactId || !current.isDraft || current.draftRevision !== target.draftRevision ||
      JSON.stringify(current.manifest) !== JSON.stringify(target.manifest)) throw new Error('EXAMPLE_DRAFT_CHANGED')
  }
  assertSame(await read())
  const bindingId = target.manifest.bindings[0].id
  for (const { step, value } of recipe.queries) {
    const data = await query(bindingId, { [recipe.control]: value })
    const rows = Object.entries(recipe.expected).filter(([key]) => value === null || key === value)
    if (!rows.length || data.completeness.truncated || data.completeness.scope !== 'full_query_result' ||
      data.completeness.totalAccuracy !== 'exact' || data.completeness.returnedRows !== rows.length ||
      data.rows.length !== rows.length || !data.provenance.executionId || data.provenance.bindingId !== bindingId ||
      // Analytics preserves int64 precision with decimal strings; compare the exact expected integer.
      !rows.every(([key, amount]) => data.rows.some(row => row[recipe.dimension] === key &&
        (row[recipe.measure] === amount || row[recipe.measure] === String(amount))))) {
      throw new Error(`EXAMPLE_RESULT_MISMATCH:${step}`)
    }
    progress(step)
  }
  assertSame(await read())
  progress('reopen')
  return { artifactId: target.artifactId, draftRevision: target.draftRevision, checkedAt: new Date().toISOString() }
}

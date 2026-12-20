import { parameterColumnAliases } from './binding-parameters'
import { copy } from './i18n'
import { tool } from '@langchain/core/tools'
import { z } from 'zod/v3'
import { jsonEncodedSchema } from '@xpert-ai/plugin-sdk'
import type { AnalyticsBinding, AnalyticsValue, XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import type { DashboardService } from './dashboard.service'

const scalar = z.union([z.string().max(4000), z.number().finite(), z.boolean(), z.null()])
export const filterTestSchema = z.object({ previewId: z.string().min(1),
  controls: jsonEncodedSchema(z.record(scalar)),
  expectations: jsonEncodedSchema(z.array(z.object({ fieldId: z.string().min(1), oneOf: z.array(scalar).min(1).max(100) }).strict()).min(1).max(24))
}).strict()

/** Model quality evidence, not authorization: every query still goes through Analytics. */
export function createFilterEvidence(service: DashboardService, scope: XpertResolvedViewHostContext,
  previews: Map<string, AnalyticsBinding>) {
  const checked = new Map<string, Set<string>>()
  const required = (binding: AnalyticsBinding, previewId: string) => binding.parameters.filter(parameter =>
    parameter.defaultValue == null && binding.output.fields.some(field => field.id === parameter.controlId && field.role === 'dimension') &&
    !checked.get(previewId)?.has(parameter.controlId))
  const requirements = (binding: AnalyticsBinding, previewId: string, rows: Record<string, AnalyticsValue>[]) => {
    const checks = required(binding, previewId).map(parameter => {
      const value = rows.map(row => row[parameter.controlId]).find(value => value !== null && value !== undefined && scalar.safeParse(value).success &&
        (!parameter.allowedValues || parameter.allowedValues.includes(value)))
      return { controlId: parameter.controlId, fieldId: parameter.controlId,
        ...(value !== undefined ? { suggestedCall: { tool: 'dashboard_test_filter', arguments: {
          previewId, controls: { [parameter.controlId]: value }, expectations: [{ fieldId: parameter.controlId, oneOf: [value] }]
        } } } : { next: 'Choose a real non-null value from the source and test this selector before saving.' }) }
    })
    const missingOptions = binding.parameters.filter(parameter => parameter.defaultValue == null &&
      !parameter.allowedValues?.some(value => value !== null) &&
      !binding.output.fields.some(field => field.id === parameter.controlId && field.role === 'dimension'))
      .map(parameter => parameter.controlId)
    return { status: checks.length ? 'filter_tests_required' : missingOptions.length ? 'options_source_required' : 'filter_tests_complete', checks,
      ...(missingOptions.length ? { missingOptions, optionsGuidance: 'This result cannot supply these dropdowns. Include their dimensions or save a verified options Binding too.' } : {}),
      next: checks.length ? 'Run these filter tests before writing HTML or saving. Suggestions come from actual preview rows, not proof of filter correctness.' : missingOptions.length ? 'Verify the options source for each dimension dropdown before HTML.' : 'Verify business semantics, then author and save the dashboard.' }
  }
  const verify = async (input: z.infer<typeof filterTestSchema>) => {
    const binding = previews.get(input.previewId)
    if (!binding) throw new Error('DASHBOARD_PREVIEW_REQUIRED')
    const aliases = parameterColumnAliases(binding.payload)
    const controls = Object.fromEntries(Object.entries(input.controls).map(([id, value]) => {
      if (binding.parameters.some(parameter => parameter.controlId === id)) return [id, value]
      const parameter = binding.parameters.find(item => item.name === id || aliases.get(item.name) === id)
      return [parameter?.controlId ?? id, value]
    }))
    if (Object.keys(controls).some(id => !binding.parameters.some(parameter => parameter.controlId === id)))
      throw new Error('DASHBOARD_UNKNOWN_CONTROL')
    if (input.expectations.some(expected => !binding.output.fields.some(field => field.id === expected.fieldId)))
      throw new Error('DASHBOARD_UNKNOWN_FIELD')
    const dataset = await service.preview(scope, { binding, controls: {
      ...Object.fromEntries(binding.parameters.map(parameter => [parameter.controlId, parameter.defaultValue ?? null])), ...controls
    } })
    if (dataset.completeness.truncated || !dataset.rows.length)
      throw new Error('DASHBOARD_FILTER_TEST_INCONCLUSIVE: choose an existing value with a complete, nonempty result')
    for (const expected of input.expectations) if (dataset.rows.some(row => !expected.oneOf.includes(row[expected.fieldId])))
      throw new Error(`DASHBOARD_FILTER_TEST_FAILED: ${expected.fieldId} contains rows outside the expected values; repair the native query or script and preview again`)
    const checkedControls = checked.get(input.previewId) ?? new Set<string>()
    const verifiedHere: string[] = []
    for (const [controlId, value] of Object.entries(controls)) if (value !== null &&
      input.expectations.some(expected => expected.fieldId === controlId && expected.oneOf.length === 1 && expected.oneOf[0] === value)) {
      verifiedHere.push(controlId)
      checkedControls.add(controlId)
    }
    checked.set(input.previewId, checkedControls)
    return { previewId: input.previewId, passed: true,
      verifiedHere, selectorEvidence: verifiedHere.length ? 'verified' : 'no_selector_verified',
      checkedControls: [...checkedControls], remainingControls: required(binding, input.previewId).map(parameter => parameter.controlId), rows: dataset.rows.slice(0, 20), completeness: dataset.completeness }
  }
  return {
    requirements,
    async verifySelectors(binding: AnalyticsBinding, previewId: string, rows: Record<string, AnalyticsValue>[]) {
      // A new preparation needs fresh evidence even when the same query was prepared earlier.
      checked.delete(previewId)
      const tests = requirements(binding, previewId, rows).checks
      for (const test of tests) {
        if ('suggestedCall' in test) await verify(test.suggestedCall.arguments)
      }
      return [...(checked.get(previewId) ?? [])]
    },
    assert(binding: AnalyticsBinding, previewId: string) {
      for (const parameter of required(binding, previewId))
        throw new Error(`DASHBOARD_FILTER_TEST_REQUIRED: test ${parameter.controlId} with a real non-null value using dashboard_test_filter before saving`)
    },
    tool: tool(async (input: z.infer<typeof filterTestSchema>) => JSON.stringify(await verify(input)), { name: 'dashboard_test_filter', description: 'Verify a previewed Binding with concrete filter values and expected field values. For a nullable dimension selector, test a real non-null value and expect every row of the matching field to equal it before saving. Does not change defaults. A failed check must be repaired before create/update.',
      schema: filterTestSchema, verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_test_filter', activity: { kind: 'data', action: 'validate' } }, toolName: copy('tool.filter') } })
  }
}

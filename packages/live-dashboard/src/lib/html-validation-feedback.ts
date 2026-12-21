import { BadRequestException } from '@nestjs/common'
import type { DashboardManifest } from './dashboard.schema'

/** Report only binding identities observed by validation, never query payloads or returned rows. */
export function htmlPreflightFailure(manifest: DashboardManifest, report: { errors: string[]; requestedBindings: string[] }) {
  const expectedBindingIds = manifest.bindings.map(binding => binding.id)
  const requestedBindingIds = [...new Set(report.requestedBindings)]
  const expected = new Set(expectedBindingIds), requested = new Set(requestedBindingIds)
  const bindingDiagnostics = {
    expectedBindingIds, requestedBindingIds,
    missingQueryBindingIds: expectedBindingIds.filter(id => !requested.has(id)),
    unexpectedQueryBindingIds: requestedBindingIds.filter(id => !expected.has(id))
  }
  const mismatch = bindingDiagnostics.missingQueryBindingIds.length || bindingDiagnostics.unexpectedQueryBindingIds.length
  const errors = report.errors.join('\n')
  const hints = [
    /DOCUMENT_DECIMAL_PRECISION/.test(errors) && 'See references/patterns/decimal-aggregation.md. Sum whole rows per group and per link with D.sum(rows, fieldId). Convert only the final total for chart geometry or ratios.',
    /DASHBOARD_DECIMAL_EXPECTED_STRING/.test(errors) && 'D.format and D.usd require an exact plain decimal string or null. Use Intl.NumberFormat for percentage ratios and keep exact tooltip amounts separate from numeric chart values.',
    /DOCUMENT_CHART_RESIZE/.test(errors) && 'Check ancestor min-width, toolbar wrapping, border-box sizing, minmax(0,1fr) and a separate scroll wrapper for tables at 640px.',
    /DOCUMENT_USD_SIGN/.test(errors) && 'Use DashboardDecimal.usd on the signed decimal string. See references/patterns/decimal-aggregation.md.',
    /DOCUMENT_SANKEY_TOOLTIP_ID/.test(errors) && 'Read references/charts/sankey.md. Use p.data.caption for nodes and links, with the link caption built from both display values.',
    /DOCUMENT_SANKEY_GRADIENT/.test(errors) && 'See references/charts/sankey.md. Set series.lineStyle.color to gradient and use levels only for node colors. Highlight links by opacity.',
    /DOCUMENT_SANKEY_(?!TOOLTIP_ID|GRADIENT)/.test(errors) && 'Read references/charts/sankey.md for the metric switch. Preserve all requested metrics through refresh.'
  ].filter(Boolean).join(' ')
  const repair = !mismatch && hints ? hints + ' Keep the verified Bindings and requested interactions. No dashboard was saved.' : 'Compare the candidate manifest Binding IDs with the HTML query/subscribe IDs. Requested IDs are observed calls, not a static list of every HTML reference. For an existing Binding, preserve dashboard_open.bindings[].id and preview its complete edited Binding with dashboard_preview_binding. Include all intended current-run previewIds, controls and htmlPath together in dashboard_update; omitted components remain saved. Add new Bindings only for new data needs; remove existing ones only for explicitly requested deletions. Repair other reported page errors before retrying. No dashboard was saved.'
  // Some tool hosts retain only Error.message, so keep the bounded identity diagnostics there too.
  return new BadRequestException({ code: 'DASHBOARD_HTML_PREFLIGHT_FAILED', errors: report.errors,
    bindingDiagnostics, message: `DASHBOARD_HTML_PREFLIGHT_FAILED: ${JSON.stringify(report.errors)}. Binding diagnostics: ${JSON.stringify(bindingDiagnostics)}. ${repair}` })
}

# First dashboard / 第一个看板

## Prerequisites

Use an initialized Xpert Platform with Analytics, Artifact drafts/content/presentation, Workspace Files and View Host capabilities. An administrator installs system plugins in the Default tenant; dashboard authors need an authorable workspace/project. Configure an available Assistant model and its authoring sandbox.

Install `@xpert-ai/plugin-live-dashboard` and `@xpert-ai/plugin-analytics-files`. Other providers are optional. SDK npm availability alone does not establish host compatibility; see [deployment](deployment.md).

## Synthetic sales example

Use the [sales-overview recipe](../packages/live-dashboard/skills/live-dashboard/examples/sales-overview/README.md). The [catalog](../packages/live-dashboard/skills/live-dashboard/examples/README.md) explains registration, previews and expected values.

1. Initialize **Live Dashboard Assistant** through the platform plugin contents/setup flow. This is separate from native plugin installation.
2. Open its dashboard project and ask: “Use the bundled sales overview example to create a standard dashboard with a region filter. Keep the synthetic-data label and verify the totals.”
3. Open the saved draft's resource card; compare charts/tables with the recipe's expected values.
4. Select two regions, then return to all regions. All relevant panels should follow the filter.
5. Request a title/layout change and verify that the same dashboard is updated. Publish after reviewing the draft.
6. For your own authorized file source, change one value and refresh; verify the new value with the filter retained.

Expected: visible correct charts/tables, working filters, stable identity across edits and a formal version after explicit publication. Do not copy demonstration IDs or old preview receipts. A successful tool response is not proof of correct visible rendering.

## Other sources and troubleshooting

HTML authoring requires Browser Runtime and its job queue. Workspace-script data additionally requires compute runtime. SQL sources need their database driver and matching analytics provider. See [provider configuration](analytics-providers.md).

If sources are absent, check user/workspace access and loaded providers. If tools are absent, check required LiveDashboard middleware; a visible view alone does not enable tools. For HTML preflight failures, inspect the runtime diagnostic. Dashboard access and source access are separate; do not broaden permissions just to hide a query error.

Sharing uses published versions. “Live” means fresh authorized queries on filtering/refresh, not default streaming or scheduled refresh.

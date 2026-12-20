// Keep the shared model, slash-command and tool contract independent of chart types.
// The installed skill index owns scenario selection and runnable examples.
export const HTML_REFERENCE_GUIDANCE = `Before writing HTML use read_skill_file on the installed live-dashboard skill's references/index.md and references/html-runtime.md, relative to its SKILL.md catalog path. Follow the index to read only matching chart and calculation references. Adapt the matching example to the verified fields. If none matches, author custom HTML using the runtime contract.`

export const HTML_SAVE_GUIDANCE = `Save the complete Workspace HTML file with dashboard_create_html or dashboard_update, verified previewIds, controls and libraries. These tools run browser preflight. Skip the separate native Data X Live Artifact reviewer. Repair reported issues in the same file and preserve all requested interactions.`

export const HTML_FILTER_OPTIONS = `A filter parameter is not an output field. For one Binding dimension include it in the full default Dataset. Call live.bindSelect once on an empty data-dashboard-control select. bindSelect alone owns All, unique options, selection and changes. For shared filters or fixed enums use custom typed selects, deduplicate options and query all affected Bindings. Use allowedValues for enums and data-dashboard-presentation only for visual selects.`

export const HTML_DECIMAL_GUIDANCE = `For decimal and int64 strings use the "decimal" library (window.DashboardDecimal). Sum only additive measures at full precision. Round once for display and derive ratios from totals.`

export const HTML_GROUPING_GUIDANCE = `For exact grouped totals and ratios read references/patterns/decimal-aggregation.md via read_skill_file. Use actual preview field IDs.`

export const HTML_CHART_RESIZE = `Use width:100%, min-width:0 and positive chart height inside flexible cards. The host resizes ECharts automatically. Use ResizeObserver for custom charts without requerying or resetting controls.`

export const HTML_SUBSCRIPTION_CONTRACT = `${HTML_REFERENCE_GUIDANCE}
Declare const live = window.xpertLiveArtifact. Before the first query register live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness)). Each success delivers one Dataset directly, including on refresh. Never pass a rows function directly or check update.ok or update.result.effect. Render KPI, charts and details together, including empty results. Await live.ready() and live.query(bindingId, typedControls). Handle errors outside the listener.
${HTML_FILTER_OPTIONS}
${HTML_DECIMAL_GUIDANCE}
${HTML_CHART_RESIZE}
Use dashboard_libraries for packaged echarts and other libraries. Trace a preview row to visible values and verify each requested control changes the intended output.
${HTML_SAVE_GUIDANCE}`

export const HTML_DASHBOARD_GUIDANCE = `For free-layout HTML use SandboxFile and the Live dashboards Workbench, never present_files. Use saved Binding queries for platform business data. Never embed credentials. Online resources including Tailwind CDN are supported subject to browser policy. Reuse a complete Dataset for panels sharing the same filters. Avoid competing writers for a KPI.
${HTML_SUBSCRIPTION_CONTRACT}`

export const HTML_QUERY_ROUNDS = 'For shared controls use live.queryMany(affectedBindingIds, typedControls). Only the promise returns {datasets, failures}. Show per-panel failures and pass the declared all-value explicitly on reset.'

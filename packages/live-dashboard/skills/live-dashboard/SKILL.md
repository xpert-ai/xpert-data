---
name: live-dashboard
description: Create and continuously edit saved live dashboards, including free-layout HTML/JavaScript pages and standard charts, using real data, declarative Bindings and Artifact drafts. Use for dashboard creation, styling, filters and refresh; not for ordinary static HTML delivery.
---

# Live dashboards

Use the platform SandboxFile tools to author source files. Use the dashboard tools to validate and save the business document. This skill belongs to the Live Dashboard plugin; data-source-specific query formats remain owned by each provider.

## Provider-prepared queries

For a new dashboard first discover the exact source and provider. When a dataset advertises
`metadata.queryPreparation`, use `dashboard_prepare_query` with the discovered source,
providerId, metadata.queryPreparation.datasetId (otherwise item.id) and the Provider's intent encoded as intentJson.
It prepares the Binding, runs the default preview and checks real non-null selector values.
A ready result is already a preview receipt. Reuse its previewId, bindingId, controls and
optionsSources directly. Never re-declare the query fields, parameters or aliases by hand.

For a semantic model, first check the dashboard_discover result for prepareArguments.
If available, pass these directly to dashboard_prepare_query and add intentJson.
Otherwise call dashboard_discover again with the same source and providerId and
the returned inspectRequest as requestJson. Stay in this data source throughout.
Do not query uose tools for this workflow. Ontology MCP has separate grants and
cannot provide a Binding target for the selected dashboard source. When
`sql.query_cube_slice` advertises preparation, copy its queryPreparation.datasetId (the
cube reference). Use exact analysisContract names, for example
`{"id":"summary","dimensions":["Category"],"measures":["Sales"],"filters":[{"column":"Region"}]}`.
Measures are strings. Use only published filterable dimensions. For sums, one complete
result grouped by display and filter dimensions supplies totals, options and details.
Keep decimal and int64 strings exact when aggregating. Never sum distinct counts or
ratios across groups. Query those at the requested grain. Do not repeat query-schema
or dashboard_preview after a ready preparation.

For a file.table dashboard with additive measures use one complete result. For example,
`{"id":"orders","dimensions":["channel"],"measures":[{"id":"orders_n","operation":"count"},{"id":"sales_sum","operation":"sum","column":"sales"}],"filters":[{"column":"region"}]}`
returns rows per channel AND region. Replace every example key from discovery. Let bindSelect collect
options on the initial unfiltered delivery for a single Binding. On each delivery combine rows by channel for
the chart/table and sum across rows for totals. Use sums divided by matching non-null counts
for means. No extra totals or options query is needed for this grain.

If the result is incomplete, resolve missing selector evidence or truncation before authoring.
For needs_input supply missing fields. For unsupported capabilities, custom expressions or
editing, keep using `dashboard_preview` or `dashboard_preview_binding` and test real filters.
A passing expectation with no verified selector is not proof that a dropdown works.

## HTML reference selection

Before writing HTML, read the [reference index](references/index.md) with
`read_skill_file`. Resolve paths relative to this installed SKILL.md. Read only
the applicable examples and calculation patterns. Map every requested interaction
to a control, state and visible effect. Keep this list through repairs.

## HTML chart sizing

The Workbench can expand, collapse and resize a panel without a new Dataset.
Use flexible chart containers with width:100%, min-width:0 and a positive height.
Set min-width:0 on flex/grid cards and minmax(0,1fr) on flexible grid columns.
Initialize ECharts once. The host observes the container and resizes the same instance.
Never requery, rebuild a chart or reset filters to respond to a size change.

## HTML subscription contract

For `dashboard_create_html` and HTML `dashboard_update`, the page uses `window.xpertLiveArtifact`.
Each success delivers **one Dataset directly** on initial query, filter changes and toolbar refresh.
Use `live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness))`.
Keep the arrow function. Passing renderRows directly would pass the whole Dataset as rows.
Implement the renderer for the KPI, chart and table using the preview field IDs.
Never test `update.ok` or extract `update.result.effect` here. Those belong to the separate
`window.dataxLiveArtifact` bridge and would silently skip a successful Dataset.
For a single Binding dimension start with an empty select. Call `live.bindSelect` once.
It owns All, options, selection and change. Never also populate or listen to that select.
For a shared or fixed-enum selector own the options and change handler without bindSelect.
For decimal and int64 amounts use the decimal library. Preserve full precision
and aggregate only additive measures. Handle errors outside the listener.
For Xpert pages use the browser preflight built into `dashboard_create_html` or `dashboard_update`.
Skip the separate native Data X Live Artifact reviewer and manifest checklist. They target the other SDK.
Once verified, save the same source file directly and repair only reported issues in place.

Populate dimension selects from verified output fields. A filter parameter alone never adds a
field to the result. Prefer one complete query grouped by both the filter and display dimensions
for additive metrics. Use the unfiltered rows for choices and combine by display category for
the chart and table. Check a real option beyond All. Use the packaged echarts library without
an additional CDN script.

## Quick start and examples

When the user selects one of the three bundled CSV demos, call `analytics_definition_register` with only its exact `exampleId` and bind its returned immutable source version. For a first dashboard or a request for examples, read [examples/catalog.json](examples/catalog.json), [the shared workflow](examples/README.md), and only the selected recipe. Offer regional-sales (HTML regional comparison), sales-overview (HTML/ECharts), or production-quality (HTML/ECharts). Keep all files and drafts in the currently selected ChatKit Project. Explicit demo requests use labeled synthetic fixtures through a real registered file.table source; otherwise establish demo versus real data before writing. Never silently fill real-data gaps with sample values. Reuse existing authoring and draft tools; sample updates never overwrite existing dashboards.

For enterprise BI, offer [Superstore](examples/superstore/README.md): three full dashboards over the authorized **published Data Xpert SuperstoreOrders model**. This recipe uses `data-xpert.ontology`, not the file workflow above. Keep its fictional teaching-data label. Do not read the entire orders.csv into model context; follow its administrator setup and source discovery. Missing authorization/model is a setup gap, never permission to substitute another sample. Preserve its independent backend totals for distinct orders/customers.

When `dashboard_open` or `dashboard_history` returns `selection_required`, display its message and wait for the user to select a dashboard. This is a normal empty-selection state: do not retry, restore a target from conversation history, or create a replacement.

## Avoid preventable retries

For a mean, confirm the aggregation and units in the source. An alias such as `avg_price` cannot change a sum into an average. For `file.table` divide the sum by the non-null count of that field at the same grain, handle zero count and retain the documented units. Do not assume prices are in cents.

Build queries from the fields returned by discovery. Use declared aggregate aliases for outputs. Derive display metrics from complete results at the correct grain when the provider cannot compute them directly. On a preview error, correct the indicated field and preserve the requested filters.

- On explicit independent creation, pass `creationIntent: "new"` on the first save even with no active target. Keep the requested title and use a fresh HTML path with a unique suffix. Use `"copy"` only for an explicit copy.
- On `DASHBOARD_DRAFT_CONFLICT` during independent creation, never open or update a prior draft. If the save definitely failed and intent was omitted, retry the same candidate with `creationIntent: "new"`. If the outcome is unknown, verify the receipt before retrying.
- For edits continue the selected or checkpointed Artifact across turns. Explicit Workbench selection and New override the checkpoint. Never infer identity from title or recency.
- A successful save receipt already confirms persistence. Opening or reading the saved dashboard only prepares an unchanged copy; it does not require another save. Update only for an actual requested change or an observed defect. Never save an unchanged copy merely to verify that the previous save worked.

- After preview, execute every `validation.checks[].suggestedCall` before writing HTML. These suggestions use observed rows; only a successful `dashboard_test_filter` is evidence. If no value is suggested, inspect the source for a real value. A changed Binding needs fresh evidence.
- `dashboard_open.editingFile.exists` means the editing copy already exists. Read `editingFile.read`, then use `sandbox_edit_file` or a small `sandbox_multi_edit_file` batch; do not call the create-only `sandbox_write_file` on that path.
- Batch edits are sequential, not atomic. On failure, read the current file, inspect reported progress, and apply only changes still missing. Do not replay completed edits or use ambiguous short CSS fragments.
- Copy `dashboard_open.saveArguments` as the save envelope. `expectedCurrentVersionId` is the returned UUID or actual JSON `null`, never the string `None` or `null`. When repairing an invalid argument, keep every requested change in the corrected call, including the new title.
- `dashboard_update.title` is required: use the requested new name or copy the current name if unchanged. The platform partial-update API stays unchanged; this is the Agent authoring contract.
- For a rename plus visual change, update the HTML heading and pass the new `title` together with `htmlPath` in one `dashboard_update`. Use the returned revision for further saves. Do not make a second metadata-only save just to catch up with the heading.
- Stop only with a successful draft receipt matching the intended file bytes and title. Never turn a tool error into a claim of success.

## Show one analysis result in chat

For intermediate analysis, use `dashboard_present_analysis` after a successful
`dashboard_preview` or `dashboard_preview_binding` in the same run. Pass its
`previewId`, a title, exact field IDs, and `bar`, `line`, `table` or `metrics`.
The tool reauthorizes and reruns that Binding, then emits a read-only Widget in
this conversation (including groups). It does not create an Artifact or file.
No Sandbox authoring or dashboard save is needed for this route.

Charts need a declared dimension/time/identifier plus a numeric measure, with
unique categories. The tool does not guess aggregates or sort order. For top/bottom N, explicitly set
`orderBy: { field: "<measure ID>", direction: "desc" }` (or `asc`) before
truncating with `maxRows`; first rows are not highest values. Rankings cover only
returned rows, so check completeness. Set `language` to the conversation language. Use a table
for exact high-precision values; metrics requires one already-aggregated row.
At most 20 rows and 6 fields are displayed. Check completeness and timestamps;
never describe a partial preview as the entire business dataset. Only say it was
shown after `display.status` is `emitted`. Continue analyzing afterward; a Widget
is not a final reply. In groups use `replyStage: "progress"` for interim conclusions.

A preview receipt is run-local. A shared resource grant does not authorize this
source-project query route: use governed resource analysis tools for such data.
Never switch projects or copy another member's credentials to obtain a preview.

## Prerequisites

The Assistant needs LiveDashboard, SandboxFile and skillsMiddleware; Sandbox must be enabled. For Python/JavaScript data preparation it also needs WorkspaceScriptDataset and its `workspace-script-dataset` skill. If a required tool is absent, report that exact missing capability; do not invent an equivalent tool name.

For public-data research, the author template also connects WebTools (`web_search` and `web_fetch`). Read [public-data.md](references/public-data.md) when a task asks for internet research or publicly available data. Retrieve it yourself before requesting uploads. An empty project or a missing registered source is normal before acquisition. Save verified observations as a project dataset and use the existing Binding workflow. Missing optional dimensions do not block a useful, clearly scoped draft; disclose gaps without inventing values. Private sources and restricted MCP services still require their own authorization.

Use the installed SKILL.md path shown in the skill catalog with `read_skill_file({"path":"<catalog path>"})`; resolve references relative to that file, not the sandbox working directory.

Read [data-validation.md](references/data-validation.md) when creating a dashboard or changing its data/Binding. Read [html-runtime.md](references/html-runtime.md) and select matching references from the index when authoring or changing HTML/JavaScript. Style-only edits preserve the saved Bindings and do not need to reconstruct upstream queries.

## Reusable components

When a component is selected from the library, read its attached recipe and [component integration guide](references/components.md). Use the supplied implementation with the current dashboard and real mapped fields, preserving its theme and existing content.

## Reusable visual themes

Read the [style selection guide](themes/README.md) before choosing a visual system.
Trend Workspace is the pale-blue trend overview; Profit Atlas is the dark
profitability desk; Customer Brief is the warm editorial customer report. They
have different layouts and chart emphasis, not just different colors. Honor the
user's choice and preserve an existing theme unless redesign is requested.
Read the selected theme's guide and complete example, then author and save the
business page yourself using its installed components and exactly one pinned theme
library with ECharts. Do not depend on a developer, repository checkout, screenshot
or an already-created Artifact.
Use the complete Superstore pages as worked examples, not as a substitute for
discovering another dataset's fields and validating its metrics. For style-only
upgrades, follow the theme's existing-Artifact procedure and keep saved bindings.

## One file editing interface

- Create a new file with `sandbox_write_file({"file_path":"dashboards/sales.html","content":"<!doctype html>..."})`.
- Read an existing file with `sandbox_read_file({"file_path":"..."})`. If a long HTML line is truncated, use `dashboard_read_html` with the opened `editId` and follow `nextOffset` until `null` to inspect the saved source; do not repeat the same truncated read or overwrite the editing file with its preview. Apply exact replacements to the existing `htmlPath`.
- Change existing text with `sandbox_edit_file({"file_path":"...","old_string":"exact old text","new_string":"replacement"})`; use `sandbox_multi_edit_file` for multiple changes.
- `sandbox_write_file` does not overwrite existing files. Repair the current candidate with edits. If replacing an unsaved creation candidate with a new named file, include the earlier exact path in `supersedesPaths` on `dashboard_create_html` (or `dashboard_create` when choosing standard charts instead); only a successful save abandons that candidate, and files remain in Workspace. Do not abandon editing copies from `dashboard_open`. For a long new document, append subsequent complete segments with `sandbox_append_file` before saving the dashboard.
- Paths are relative to the current sandbox working directory. Use a real filename (`dashboards/sales.html`), never `.html`, whitespace-only names, absolute paths or guessed host paths. Copy returned paths exactly.
- The file content key is `content`, not `html`. The removed `dashboard_write_html` and `workspace_dataset_write_file` tools must not be used.

## Create a new dashboard

1. Call `dashboard_list_sources` before searching raw files, reading old scripts or creating transformations. For a named governed source, inspect that source/provider contract first; file-backed sources do not automatically require a script. Discover the authorized source and business schema. Validate the metric, period, grain, units and filters through real preview results; follow the data-validation reference.
2. For HTML mode, read the HTML runtime reference and call `dashboard_libraries` before using ECharts, Three.js or online dependencies such as Tailwind CDN. Network access is temporarily unrestricted for functional acceptance, including CDN scripts/styles/fonts, images and fetch/XHR. Browser CORS and mixed-content rules still apply. Online URLs are not entries in the packaged `libraries` array; business data must still use saved Bindings and credentials must never be embedded in HTML. Write a complete HTML page using SandboxFile. First declare `const live = window.xpertLiveArtifact` inside the page script; `live` is not a host global. Register the Dataset listener above before the first query, await `live.ready()`, then call `live.query(bindingId, typedControls)` or `live.queryMany(bindingIds, typedControls)` for shared filters. There is no `window.subscribe` or `window.__datasets`. Shared filters must query every affected Binding, not just call `bindSelect` for the first one.
3. Declare readable `sourceMetadata` for each Binding and `components` for each HTML KPI/chart/table/filter. Read [source inspection](references/source-inspection.md); preserve the mapping when updating HTML. Call `dashboard_create_html` with `title`, the relative `path`, verified `previewIds`, matching `controls` and the complete required `libraries` list. Standard charts instead use `dashboard_create`.
4. Before saving, trace a preview row through each listener to the visible KPI, series or table. A successful query alone can leave placeholders on screen. Correct validation errors and retry the domain save. A file write, screenshot or `present_files` receipt does not save a live dashboard. Do not present the HTML as a static deliverable.
5. Check the returned `dashboard.artifactId`, `dashboard.status: "draft"` and `dashboard.draftRevision`. The successful domain receipt opens/refreshes the Workbench preview.

### Standard dashboard layout

For specific sizing or positioning, pass `layout` to `dashboard_create` or `dashboard_update`. Use the chart or table ID and zero-based coordinates on a 12-column grid. For example, `[{"id":"sales","x":0,"y":0,"w":8,"h":6},{"id":"details","x":8,"y":0,"w":4,"h":6}]` places two views side by side. Width is 2–12 columns and height is 3–40 rows. Keep rectangles within 2,000 rows and avoid overlaps. Unplaced views follow below.

Read the existing layout before editing. Send the full desired layout to replace it, omit it to preserve manual adjustments, or send `[]` to restore automatic layout. For layout-only requests, keep the existing title and send just the edit identity, revision fields, title and layout. Skip discovery, preview and data queries. HTML dashboards own their layout.

## Continue editing the same dashboard

1. Call `dashboard_open({})` for the selected Workbench dashboard, or provide an exact Artifact ID from `dashboard_list`. Do not choose the most recent dashboard by guesswork or create a replacement Artifact.
2. Inspect `presentation.type`. For a standard dashboard, update definition fields directly; a rename needs only `title`, `editId`, `expectedRevision` and `expectedCurrentVersionId`. No HTML file exists: omit `htmlPath` and `libraries`. For a current HTML dashboard, the result includes a new `htmlPath` editing copy of the latest saved draft, plus `editId`, `expectedRevision` and `expectedCurrentVersionId`. Read this copy with SandboxFile before editing. Each open prepares a separate copy, preserving any uncommitted earlier files.
3. For HTML pages, apply requested changes with SandboxFile edits. Preserve data semantics, controls, query/subscription lifecycle, existing element IDs and library locks unless the request changes them. Assign stable IDs to new KPI/chart/table/filter components. Standard arrays and preview Bindings upsert by stable ID: omitted components remain. Use `removals` with exact binding/control/view/HTML element IDs only for user-requested deletions. HTML ID preservation checks deletion, not arbitrary semantic equivalence.
4. To add filters or change a saved query, copy the complete `dashboard_open.bindings[]` entry, preserve its `id` and existing `parameters[].controlId`, then preview the edited Binding using `dashboard_preview_binding({"bindingJson":"<complete canonical Binding JSON>"})`. Binding `id` and `output.datasetId` are separate identities. The simplified `dashboard_preview` derives the Binding ID from `datasetId`; using a new probe dataset name can add a Binding instead of replacing the intended one. HTML `query`/`subscribe` calls use Binding IDs. Preview changes to query parameters/defaults again and perform any filter tests required by the preview receipt.
5. Automatically call `dashboard_update({"editId":"<returned ID>","expectedRevision":<returned revision>,"expectedCurrentVersionId":<returned UUID or null>,"title":"<new title if requested>"})` with the changed definition fields. Include **all intended changed/new Binding `previewIds` from this run**, matching `controls`, and the exact edited `htmlPath` together. Unchanged bindings remain saved. Updating the visible heading does not rename the saved dashboard; pass `title` as well when renaming.
6. Check the saved draft receipt; for HTML file updates also check its `sourceFile` path/hash. For another batch, reopen the latest draft and use its new revisions. On `DASHBOARD_HTML_PREFLIGHT_FAILED`, inspect the reported expected/requested Binding IDs and page errors. Observed requests are not a static inventory of every reference; a page error can prevent a query from reaching the host. Repair the file or binding previews, retaining every intended `previewId`, control, title and `htmlPath` in the retry. Omitting previews does not adopt new queries from HTML. Never remove saved bindings merely to bypass validation, and do not claim success without a save receipt. On a `dashboard_update` revision conflict, keep the edited file, open/read the latest state and reconcile before saving.
7. Historical `versionId` reads do not prepare an editable copy. Use `dashboard_read_html` to inspect historical source, then open the current draft to apply an intentional change.

## Save, preview and human publication

Agent saves are automatic working-draft saves; do not ask the user to confirm each edit. They preserve Artifact identity and published history. Only human confirmation in Workbench publishes a formal version. Never invent a v-number or equate file creation with a saved dashboard.

A successful save performs HTML/data validation and preserves the declaration-only Binding query boundary. On a failed save, the editing file remains available for correction while the last valid dashboard stays unchanged. Report the actual blocker when you cannot obtain a saved receipt.

## Show a dashboard in chat

Successful `dashboard_create`, `dashboard_create_html`, `dashboard_update` and `dashboard_open` calls emit a platform resource card automatically. Use `dashboard_list` to find an existing dashboard, then `dashboard_open` with its exact Artifact ID to present it. Do not invent Markdown links, emit raw HTML, or call `present_files` to represent the dashboard.

The card is a compact receipt with an Open button. It opens the registered Workbench view and exact Artifact. Draft cards open the latest saved content; an explicitly requested historical `versionId` stays pinned. The message snapshot is not proof of a later save or publication. Refer to the tool receipt when describing the result; do not claim a card was delivered if the host reports a presentation failure.

## Verify the result

Confirm the requested layout/title, change a real filter, refresh the data and verify that charts and totals update through `subscribe`. If reopening to inspect, confirm the same Artifact and revision without calling update on an unchanged copy. Report data limitations and partial results explicitly. A syntactically valid page alone does not prove correct business metrics.

### Explore example handoff

After the user sends a library example or analysis template, read this skill, the selected example files and relevant guides in the [reference index](references/index.md). The composer may include a reference HTML document, a description of fields and metrics, a stylesheet and data. Treat files as design and data references. Follow the user's requested changes.

Use the supplied data for a demo. Register bundled project files through the authorized file provider, or discover the explicitly selected existing dataset and verify its revision. Preview the real binding and check filters. Write a fresh workspace HTML file with SandboxFile. Adapt the layout, controls, rendering code and field names to the task. Reference pages that read `xpert-template-context` illustrate template roles: use the actual SDK binding IDs and fields in the new page. Save using `dashboard_create_html` and follow its save receipt. See the [handoff guide](../../docs/template-agent-handoff.mdx).

## Explore analysis methods

For category contribution tasks, read [Pareto analysis](references/pareto-analysis.md). For cancellation attribution tasks, read [Attribution analysis](references/attribution-analysis.md). These methods use this same skill and require no separately enabled assistant skill.

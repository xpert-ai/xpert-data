# Analytics Provider configuration and release

This implementation uses one Analytics contract. It does not decode or migrate historical Bindings or saved dashboards. `contractVersion` identifies the provider operation contract; DefinitionVersion and ArtifactVersion identify immutable resource content. They are not parallel versions of the Analytics protocol.

| Provider | Configuration entry | Source |
| --- | --- | --- |
| `file.table` | Agent selects a runtime file; system registers its reader and columns | Definition + version |
| `rest.json` | Configure an OpenAPI toolset in its workspace; Agent inspects and registers an approved dataset | Definition + version |
| `mcp.tool` | Configure an MCP toolset in its workspace; Agent inspects and registers an approved tool mapping | Definition + version |
| `data-xpert.ontology` | Settings → Integrations → data-xpert Analytics stores API URL/audience; Agent registers that Integration with the current Assistant identity | Definition + version |
| `workspace_script.query` | `workspace_dataset_register` creates the script Artifact; Settings → Analytics lists accessible registered sources | Artifact + version |
| PostgreSQL, MySQL, Doris | Existing database connection entry, backed by an actual registered database driver | DataSource |

The five native Providers register no DataSource Type. Plugin installation is system-level; configuration and execution retain the current tenant, organization and viewer. Definition visibility does not grant file/toolset/upstream access. Provider configuration contains server-side connection references; Bindings contain only `source`, query payload, parameters and output contract. Management validation normalizes schema/defaults. Automatic registration additionally previews real input and rechecks access; discovery and dashboard preview still run before saving.

A Binding uses one source reference: `{kind:"data-source",dataSourceId}`, `{kind:"definition",definitionId,versionId}` or `{kind:"artifact",artifactId,versionId}`. Source IDs are UUIDs. Never place source identity in payload. Publishing appends a version; existing canonical Bindings remain pinned until explicitly edited. Archiving a Definition prevents its versions from executing. Live Dashboard preview receipts, saved documents, HTML rendering and sharing use the same source identity.

## User setup on an existing platform

Start with [manual production setup](../packages/live-dashboard/docs/manual-setup.mdx) (Chinese). In the authoring Assistant, select the intended Project and open **Add data**. Use the file/table wizard to upload and validate a file dataset; use **Data sources** to configure an authorized database connection and create a query dataset. Source administration requires the corresponding platform permissions.

For REST, MCP and Data Xpert, configure and verify the upstream toolset or Integration first, then use the authorized connection in Add data or ask the Assistant to inspect and register the dataset. Connection credentials stay in the platform. Users should not copy internal workspace, toolset or Assistant IDs from examples into a new Definition as their first setup step. The provider-specific catalog fields below and in package docs are advanced references for reviewing or maintaining saved definitions.

Installing an analytics adapter does not install a database driver, create upstream grants, publish ontology resources or configure a script runtime. See the [administrator dependency checklist](../packages/live-dashboard/docs/production-admin.mdx#6-按业务需要追加数据能力).

## Published dependencies and verification

Live Dashboard and the Files, PostgreSQL and MySQL/Doris providers require published `@xpert-ai/contracts` and `@xpert-ai/plugin-sdk` 3.40.0 or later in the 3.x series for token sharing. The workspace lockfile records the selected versions for each plugin. No companion platform checkout or temporary dependency links are required.

```sh
# From this plugin repository, install the public dependencies with the pinned pnpm.
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

These commands build and test the eight plugins through pnpm workspace scripts, run dist-first lifecycle loading, verify generated outputs and inspect packed metadata. Builds run serially because consumers regenerate shared UI output. It does not replace installed dependencies, deploy plugins or publish packages.

Optional database-driver tests require their documented database fixture; lifecycle mocks do not establish live SSO, upstream API, Docker script execution or browser acceptance. Historical acceptance records describe their original releases only.

## Automatic definition generation

Live Dashboard now exposes `analytics_definition_connections`, `analytics_definition_inspect` and `analytics_definition_register`. Start by listing existing sources, reuse one if appropriate, otherwise inspect authorized input metadata and the returned authoring schema. The Agent generates business mappings; the system supplies workspace/Assistant/connection/file scope and dataset identity. Users can also use the Add data forms for supported sources. Settings → Analytics is for viewing, correction and version management; it is not the first-use path for entering internal IDs.

- Files: existing SandboxFile listing/reading supplies the path and evidence. Registration resolves the runtime path, validates its scope and size, parses the actual CSV/JSON/XLSX and checks columns, then rechecks access.
- REST: inspect approved operations and optionally sample one; register a semantic mapping and pagination definition. Registration previews actual results and rechecks the live operation contract.
- MCP: inspect approved read-only tools and optionally sample one; register result mapping and default arguments. Defaults are preserved in the returned Binding payload. Registration validates actual results and rechecks the tool contract.
- data-xpert: select an existing scoped Integration, inspect authorized ontology, then register `{}`. The host runtime supplies the current Assistant/workspace; the Assistant UUID is the code, consistent with `x-assistant-code`. Registration verifies ontology access using the current actor.
- Workspace Script retains `workspace_dataset_register` and its Artifact lifecycle.

Use a stable requestId for each intended definition, including retries. Changed content with the same requestId conflicts. The host persists privately, returns the exact immutable source and discoveryRequest, and never rewrites a published dashboard. Refresh `dashboard_list_sources`, discover and preview the generated source before saving. Definitions confer no upstream permissions. No additional protocol versions or migrations are introduced; all release requests remain patch.

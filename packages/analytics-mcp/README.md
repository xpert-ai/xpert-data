# MCP analytics provider

The Live Dashboard Agent generates this provider’s Definition through `analytics_definition_connections` → `analytics_definition_inspect` → `analytics_definition_register`. Existing toolset/Integration credentials stay in their original configuration entries. Settings → Analytics is for viewing, correction and version management; users do not fill internal IDs. See [the authoring guide](../../docs/analytics-providers.md#automatic-definition-generation).
`@xpert-ai/plugin-analytics-mcp` registers `mcp.tool` for platform Analytics Definitions. It reuses an existing platform MCP toolset and the current viewer's connection
authentication. It does not create another MCP client or store MCP URLs/tokens.

The platform must expose `McpClientRuntimeCapability` (`platform.mcp.client`).
The adapter uses `client.tools.list/call`; the host currently enforces read-only calls.
This source change requires the paired canonical Analytics Contracts/SDK release; see the repository Analytics release guide.
The host must also implement the corresponding runtime capability.

1. Configure an MCP connection in an authorized authoring workspace and verify its tools normally.
2. Enable approved read-only, model-visible tools. Select the connection in Live Dashboard Add data or ask the Assistant to inspect it and confirm metric/field mappings.
3. Register the dataset and preview real results before creating a dashboard. The platform supplies connection identity; users do not manually copy workspace/toolset IDs.

The [configuration example](examples/data-source-options.json) and revision/`toolContractHash` fields are advanced protocol references, not first-use input requirements.

The viewer needs both platform source access and read access to the connection's workspace.
Only enabled, model-visible tools with `readOnlyHint: true` are eligible. The configuration
catalog is an additional allowlist; an annotation is not an authorization grant or proof of
side-effect-free implementation. Use appropriately restricted upstream credentials.

See [configuration and limits](docs/configuration.mdx) and [verification](docs/verification.mdx).

For a public analytics fixture, the community-maintained
[Open-Meteo MCP server](https://github.com/cyanheads/open-meteo-mcp-server) exposes
`https://open-meteo.caseyjhand.com/mcp` over Streamable HTTP. Configure it in the
platform with server name `openmeteo`, enable only `openmeteo_get_forecast`, then use
[the daily forecast mapping](examples/open-meteo-options.json) with your workspace
and toolset IDs. The public endpoint was reachable without credentials on 2026-10-18
and advertised `readOnlyHint: true`; inspect its live schema before previewing.
Use numeric forecast-day choices such as 3/7/14 to test filters, and compare execution
IDs/fetch times to test refresh. Upstream forecasts need not change on every refresh.
Disabling the platform tool must reject the same saved Binding; this tests platform
authorization revocation, not OAuth revocation at the public service.

```sh
# Run from the xpert-data repository root, using the published SDK pinned in the lockfile.
corepack pnpm --filter @xpert-ai/plugin-analytics-mcp run test
```

No dashboard renderer changes are required. Saving, filtering, refreshing and reopening
continue to use the same Dataset/Binding and Artifacts interfaces. MCP Apps are not dashboard
data sources; this first adapter covers `tools/call`, not Resource retrieval or subscriptions.

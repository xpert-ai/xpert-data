# Architecture and code tour / 架构与代码导读

Xpert Data owns dashboard behavior and provider adaptation. Xpert Platform owns identity, authorization, canonical Dataset/Binding, execution, files and Artifact storage. This migration adds no separate backend or database service.

| Operation | Read this code |
| --- | --- |
| Plugin registration | [index.ts](../packages/live-dashboard/src/index.ts), [plugin.ts](../packages/live-dashboard/src/lib/plugin.ts) |
| Discover, preview, save, publish | [dashboard.service.ts](../packages/live-dashboard/src/lib/dashboard.service.ts) |
| Generate data definitions | [definition-tools.ts](../packages/live-dashboard/src/lib/definition-tools.ts) |
| Dataset to standard charts | [renderer.ts](../packages/live-dashboard/src/lib/renderer.ts) |
| Standard dashboard iframe | [standard-dashboard.tsx](../packages/live-dashboard/src/remote/standard-dashboard.tsx) |
| Agent-authored HTML | [html-dashboard.tsx](../packages/live-dashboard/src/remote/html-dashboard.tsx), [preflight](../packages/live-dashboard/src/lib/html-validation.ts) |
| Sharing | [dashboard-sharing.ts](../packages/live-dashboard/src/lib/dashboard-sharing.ts), [presentation.provider.ts](../packages/live-dashboard/src/lib/presentation.provider.ts) |
| Add a provider | [analytics-files](../packages/analytics-files/README.md), [analytics-postgres](../packages/analytics-postgres/README.md) |

1. The Assistant discovers an authorized source and its provider-owned query contract.
2. A successful query creates a run-local preview receipt; definitions and bindings use stable platform identities.
3. Save rechecks access and writes a working draft. HTML also runs browser preflight.
4. Workbench shows the draft; human publication creates an immutable version.
5. Filtering/refresh executes saved Bindings under viewer/share authorization. The browser cannot replace them with arbitrary SQL or sources.

Standard mode translates datasets to the preserved renderer. HTML mode uses the platform document host. The [source limitation](../packages/dashboard-renderer/README.md) concerns the standard mode's upstream bundle.

UI is independently maintained in `packages/shadcn-ui`. Preserve host theme tokens, accessible controls and localization. Detailed protocols remain in the [plugin docs](../packages/live-dashboard/docs/index.mdx); dated acceptance records remain historical evidence.

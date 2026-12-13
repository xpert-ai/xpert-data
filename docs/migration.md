# Migration provenance

Source: https://github.com/xpert-ai/xpert-plugins

Source commit: `1abd8f81e5af2b816de364e91a515e8b7b83e54d`

Filtered history tip: `cd58f6e80117aaf756c5bdad5dfb19f27210c7aa`

The initial xpert-data history is retained. Relevant history was imported through a filtered history branch; filtered commit hashes differ from upstream.

- `xpertai/apps/live-dashboard` → `packages/live-dashboard`
- Seven `xpertai/tools/analytics-*` providers → `packages/analytics-*`
- `packages/shadcn-ui` → independently maintained copy at the same path
- Standard artifact-widget resources and MIT license → `packages/dashboard-renderer`

The initial migration preserved the compiled widget. The [standard renderer](../packages/dashboard-renderer/README.md) now builds from React and ECharts source in this repository. The earlier vendor bundle has been removed.

Npm names, Provider IDs, system level, namespaces and stored data identities are unchanged. Platform source and drivers remain external. Repository relocation requires no data conversion.

Pending HANA/Office Editor cross-package changesets are split by ownership. New source URLs and release workflow use xpert-ai/xpert-data. Only the new repository should publish migrated packages after cutover.

Before the first GitHub push, published baselines and changelogs were reconciled with xpert-plugins `main` at `a44192fa` and the public npm registry. Those upstream changes only updated release metadata in the migrated packages; no implementation changes were missing. Already released changesets were removed here, leaving one patch changeset for the extraction and isolated-install fixes. Package names remain unchanged.

Generated distributions, tarballs, secrets and local acceptance receipts are excluded from Git. Dated acceptance records remain historical.

## OpenXpertData licensing

Xpert Data is presented as **OpenXpertData** and its application, providers, UI and development harness use the [MIT license](../LICENSE). The license change updates the repository text, package metadata and first-party template metadata together. Existing third-party notices remain intact. Xpert Platform and xpert-plugins keep their own licenses; this change applies to the independently maintained code in this repository. Previously published npm archives remain unchanged; the pending license changeset applies to the next release.

## Installation boundary fixes

Independent archive installation exposed runtime dependencies previously supplied by ancestor workspaces. Each plugin now declares its runtime libraries explicitly. Data Xpert uses the existing `IntegrationPermissionService.readForConnector` interface, resolved lazily from its host-bound PluginContext, instead of importing a second CQRS module. Connector identity/scope checks and configuration revalidation remain in place; no platform API or schema contract was added.

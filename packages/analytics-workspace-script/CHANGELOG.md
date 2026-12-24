# @xpert-ai/plugin-analytics-workspace-script

## 0.12.1

### Patch Changes

- 0cec31d: Add optional Agent display summaries to the tool schemas while keeping `changeSummary` out of business handlers and enforcing the SDK length limit.

## 0.9.1

### Patch Changes

- bde8cb3: License Xpert Data (OpenXpertData) under MIT, include the MIT license in each plugin package, and align first-party example/template license metadata. Preserve existing third-party license notices and all npm package names.

## 0.9.0

### Minor Changes

- c8ec333: Align all eight Xpert Data plugins at 0.9.0 and adopt the same linked release policy as ChatKit. Future releases version only changed packages and affected dependents, using the group's highest current version and highest requested bump. Existing package names, plugin identifiers and runtime behavior remain unchanged.

## 0.2.1

### Patch Changes

- Move maintenance and source links to xpert-ai/xpert-data. Declare the runtime dependencies required by isolated archive installation; preserve package identities, provider contracts and stored dashboard data.

  Use the existing host-bound Integration permission reader for Data Xpert instead of registering a second CQRS module. Keep connector scope checks and post-query revalidation, and fail closed on hosts without the reader.

## 0.2.0

### Minor Changes

- 0ce88a1: Add an explicit preparation tool for immutable Analytics Definitions containing pinned script code and declared file snapshots. Prepared definitions remain private until their owner grants organization visibility in platform settings.

  Execute published script datasets with the current viewer's permissions for every declared upstream source, rechecking access after execution and denying undeclared file access. Existing workspace-backed datasets remain owner-only; sharing never grants access to the author's workspace or database credentials.

  Publishing and revoking the audience require the companion platform changes for xpert-ai/xpert#1280.

## 0.1.3

### Patch Changes

- c457932: Preserve typed Sandbox Runtime dependency failures so the host Analytics boundary can explain missing bindings and temporary runtime failures without misdiagnosing them as script errors. Requires the host Analytics dependency-error mapping for the improved public diagnostic.

  Classify a nonzero script interpreter exit as `EXPORT_INPUT_INVALID`, preserving that typed error for safe host diagnostics instead of reporting an unavailable runtime.

## 0.1.2

### Patch Changes

- 3afcd71: Use canonical Analytics sources: database connections, immutable Definitions and script Artifacts. Move the five native Providers out of DataSource Types, expose their configuration entries and update Live Dashboard authoring, rendering and sharing. Requires published platform Contracts/SDK 3.26.1 containing the canonical Analytics API; no historical Binding decoder or migration is included.

  Generate Files/REST/MCP/data-xpert Definitions through the Live Dashboard Agent using authorized input discovery, actual-data validation and immutable registration receipts.

  Fix dashboard viewer parsing of canonical Definition and Artifact source references so Agent-generated drafts can be opened, filtered and published.

- f1b700d: Require published SDK and Contracts 3.26.1 and pin development builds to the same release. Use the canonical Analytics, integration permission, Connector scope and connection command contracts instead of local SDK type extensions or platform dependency overlays. Preserve authorization checks for optional host capabilities and existing configuration migration behavior.

## 0.1.1

### Patch Changes

- 19ac008: Publish the first patch release of Live Dashboard and the analytics providers through the GitHub Actions `release-plugin.yml` trusted publisher after the manual npm 0.1.0 bootstrap release.

  Ship the packages from the xpertai workspace with repository metadata for trusted publishing, published SDK/contracts 3.25.0, and the published Data Analytics renderer. Clean builds resolve the required runtime capabilities without local platform or cross-workspace links.

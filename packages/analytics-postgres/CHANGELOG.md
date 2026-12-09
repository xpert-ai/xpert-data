# @xpert-ai/plugin-analytics-postgres

## 0.10.0

### Patch Changes

- 6cfb7c1: Add guided dataset setup with CSV/JSON preview, source inspection, query reuse, and permission-aware platform database connection forms. Include six analysis templates, 43 visual themes, and 37 reusable components with previews and composer handoff.

  Provide PostgreSQL dataset bindings from inspected table metadata, with quoted identifiers, explicit fields, primary-key grain, and preserved numeric types.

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

- 48f9271: Add explicit token-sharing authorization for PostgreSQL, MySQL, Doris, and HANA analytics queries. Validate each provider's binding before using the shared `authorizeDataSourceTokenSharing` SDK helper to require management permission on the exact organization data source.

  Include the source connection configuration revision in the authorization result so configuration changes or lost permissions invalidate an existing delegation, while business-row updates remain available to live queries. Keep provider-specific query validation and the shared MySQL/Doris protocol implementation intact.

  Requires a matching plugin SDK exposing `authorizeDataSourceTokenSharing` and a platform implementing `DataSourceRuntimeApi.assertManage`. Older hosts without this management contract cannot authorize SQL token sharing.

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

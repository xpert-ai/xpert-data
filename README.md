# Xpert Data · Live Dashboard

[简体中文](README.zh-CN.md) · [Quick start](docs/getting-started.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Contributing](CONTRIBUTING.md)

Create and continuously edit interactive, data-backed dashboards with an AI assistant on **Xpert Platform**. Connect authorized data, preview real results, save a working draft, then publish a version people can filter, refresh and share.

![Live Dashboard](packages/live-dashboard/assets/branding/cover-v1.webp)

This is the focused home for Live Dashboard, seven analytics providers, UI components, examples and documentation. It has its own development and release workflow. Xpert Platform supplies authentication, authorization, files, version storage and execution runtimes as an external dependency.

## What you can build

- **Standard dashboards:** charts and tables bound to typed datasets, with filters and refresh.
- **HTML dashboards:** Agent-authored HTML/CSS/JavaScript using declared, server-authorized bindings.
- **Continuous editing:** keep the same dashboard identity and working draft; publish immutable versions after review.
- **Sharing:** published-version links, account permissions and scoped token sharing on supported providers. Sharing does not grant arbitrary source access.
- **Reusable content:** examples, themes, dataset definitions and a beta resource library with ZIP import/export.

“Live” means querying the current authorized source when filtering or refreshing. It does not promise default push updates or automatic refresh scheduling.

## Try your first dashboard

1. Use a compatible [Xpert Platform](https://github.com/xpert-ai/xpert) instance.
2. Install `@xpert-ai/plugin-live-dashboard` and `@xpert-ai/plugin-analytics-files` as system plugins through the platform's tenant-scoped installation flow.
3. Initialize **Live Dashboard Assistant**, select an available model and configure the platform sandbox required by its authoring tools.
4. Start with the bundled [sales overview recipe](packages/live-dashboard/skills/live-dashboard/examples/sales-overview/README.md), explicitly labeled synthetic data.
5. Preview the draft, change a filter and check the values; publish when ready. Update an authorized source file and refresh to verify fresh values.

See [getting started](docs/getting-started.md) for prerequisites and expected results. HTML creation additionally requires Browser Runtime; standard rendering does not require an HTML browser job. The file example needs no business database or Data Xpert service.

## Repository map

| Package | Responsibility | Provider ID |
| --- | --- | --- |
| [live-dashboard](packages/live-dashboard) | Agent tools, definitions, Workbench, drafts, publishing, sharing | — |
| [analytics-files](packages/analytics-files) | CSV / JSON / XLSX datasets | `file.table` |
| [analytics-postgres](packages/analytics-postgres) | PostgreSQL read-only query adaptation | `postgres.sql` |
| [analytics-mysql](packages/analytics-mysql) | MySQL and Apache Doris adaptation | `mysql.sql`, `doris.sql` |
| [analytics-rest](packages/analytics-rest) | Approved existing OpenAPI operations | `rest.json` |
| [analytics-mcp](packages/analytics-mcp) | Approved read-only MCP tool results | `mcp.tool` |
| [analytics-data-xpert](packages/analytics-data-xpert) | Data Xpert ontology access | `data-xpert.ontology` |
| [analytics-workspace-script](packages/analytics-workspace-script) | Authorized script-backed datasets | `workspace_script.query` |
| [shadcn-ui](packages/shadcn-ui) | Independently maintained UI, theme and i18n components | internal |
| [dashboard-renderer](packages/dashboard-renderer) | Standard-dashboard browser renderer | internal |

Eight plugins retain their existing npm names and persistent identifiers. Providers remain reusable by other platform applications. SQL drivers are separate dependencies; install only the providers you need.

The eight public plugins use the same linked release policy as ChatKit: align at **0.9.0**, then version participating packages together from the group's highest version. Unchanged packages retain their published versions. See the [release policy](.changeset/README.md) for minor and patch examples.

## How it works

```mermaid
flowchart LR
  A[Assistant / Workbench] --> B[Live Dashboard]
  B --> C[Xpert Analytics and authorization]
  C --> D[Analytics provider]
  D --> E[Authorized source]
  C --> F[Dataset]
  F --> G[Standard renderer / HTML document]
  B --> H[Platform drafts and published Artifacts]
```

The browser receives datasets, not database credentials. Authorization and execution stay on the server. The [code tour](docs/architecture.md) follows a complete request through the repository.

## Develop

Use Node.js 22.14+ and the exact pnpm version declared in `package.json`:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`test` builds packages and runs contract tests. `verify` checks compiled plugin lifecycles, metadata, generated assets and documentation navigation. `pack:plugins` produces eight tarballs and a SHA-256 manifest under ignored `artifacts/`. These commands require no sibling platform or plugin checkout.

See [development](docs/development.md) for browser tests and [deployment](docs/deployment.md) for actual host acceptance. Mocks and historical records do not establish current deployment success.

## Compatibility and limits

- Live Dashboard pins public SDK/Contracts **3.40.0** for development. A compatible host must implement the required capabilities; installing an SDK does not upgrade a server.
- Token sharing is provider-specific. Account sharing retains the viewer's source permissions.
- The resource library and content package format are beta.
- **Renderer source gap:** upstream supplied compressed browser assets without the original editable widget sources/build project. We preserve those bytes and provenance, and do not claim to have recovered that source. Application, provider and UI sources are included. See [renderer source status](packages/dashboard-renderer/README.md).

## Contribute

Read [CONTRIBUTING.md](CONTRIBUTING.md). Use this repository's [Issues](https://github.com/xpert-ai/xpert-data/issues) for Live Dashboard work; generic platform problems belong in [Xpert](https://github.com/xpert-ai/xpert/issues).

Next priorities: recover the original renderer source/build, maintain documented host compatibility, and expand reproducible provider examples. See [migration provenance](docs/migration.md) and [security reporting](SECURITY.md).

## License

The application, providers and UI retain **AGPL-3.0**. The preserved upstream renderer retains its package-level **MIT** license. Third-party component licenses remain applicable.

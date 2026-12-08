# OpenXpertData

[![OpenXpertData](https://img.shields.io/badge/OpenXpertData-Open_Source_AI_Analytics-2563EB)](#compared-with-claude-data-and-tencent-beacon-ai) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**An open-source alternative to Claude Data and Tencent Beacon AI, connecting data, business semantics and team collaboration.**

[简体中文](README.zh-CN.md) · [Quick start](docs/getting-started.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Contributing](CONTRIBUTING.md) · [Brand assets](assets/branding/README.md)

Create and continuously edit interactive, data-backed dashboards with an AI assistant on **Xpert Platform**. Connect authorized data, preview real results, save a working draft, then publish a version people can filter, refresh and share.

## Copy a prompt, let your Coding Agent set it up

Copy this sentence into **Codex, Claude Code, or another Coding Agent with terminal access**:

```text
Set up OpenXpertData on this computer following https://github.com/xpert-ai/xpert-data/blob/main/docs/getting-started.md, complete initialization, and verify the first dashboard example.
```

Prefer to run the commands yourself? Follow [Try your first dashboard](#try-your-first-dashboard) or the [full walkthrough](docs/getting-started.md).

![OpenXpertData: open-source AI analytics connecting data, ontology and Spaces](assets/branding/readme-en.png)

This is the focused home for Live Dashboard, seven analytics providers, UI components, examples and documentation. It has its own development and release workflow. Xpert Platform supplies authentication, authorization, files, version storage and execution runtimes as an external dependency.

## Try your first dashboard

With Node.js 22.14+ and Docker running, use this from the repository root (no source dependency installation required):

```sh
node tools/quickstart.mjs start
```

Open **http://localhost:8800**, create an administrator, configure a model and initialize Live Dashboard in Explore. Start with the [regional sales standard example](docs/getting-started.md): all regions **CNY 50,000**, East **CNY 12,000**, West **CNY 18,000**.

The [beginner walkthrough](docs/getting-started.md) includes prerequisites, model setup, a copyable prompt, expected results and troubleshooting. This example needs no business database or HTML Browser Runtime. Initial downloads take time; native ARM images can be selected explicitly. A local sandbox source build is available with `start --build-sandbox`.

## What you can build

- **Standard dashboards:** charts and tables bound to typed datasets, with filters and refresh.
- **HTML dashboards:** Agent-authored HTML/CSS/JavaScript using declared, server-authorized bindings.
- **Continuous editing:** keep the same dashboard identity and working draft; publish immutable versions after review.
- **Sharing:** published-version links, account permissions and scoped token sharing on supported providers. Sharing does not grant arbitrary source access.
- **Reusable content:** examples, themes, dataset definitions and a beta resource library with ZIP import/export.

“Live” means querying the current authorized source when filtering or refreshing. It does not promise default push updates or automatic refresh scheduling.

## Compared with Claude Data and Tencent Beacon AI

OpenXpertData shares the conversational analytics goal of **Claude Data** and **Tencent Beacon AI (腾讯灯塔 AI)**: turn a business question into an interactive dashboard and keep refining it. It is built for teams that want to study, self-host and extend this workflow on Xpert Platform.

| Dimension | OpenXpertData · Live Dashboard | [Claude Data](https://support.claude.com/en/articles/17454700-get-started-with-claude-data) | [Tencent Beacon AI](https://beacon.qq.com/) |
| --- | --- | --- | --- |
| Delivery and ownership | [MIT-licensed](LICENSE) plugins on a self-hostable Xpert Platform; application, provider and UI code maintained here | Feature in paid Claude plans | Hosted product; commercial private deployment available through [enterprise procurement](https://beacon.qq.com/pricing) |
| Data connections | CSV/JSON/XLSX, PostgreSQL, MySQL/Doris, REST, MCP, Data Xpert ontology and workspace scripts | Data warehouses and connected apps | Databases, warehouses, files and online documents |
| Creation and editing | Agent-authored standard or HTML dashboards; previews, working drafts and explicit version publication | Chat, direct edits and version history; dashboards, data stories and videos | Conversational analysis and attribution; editable charts and dashboard layouts |
| Query controls | Authorized source discovery, query previews and saved bindings; access rechecked by the platform | Inspectable chart queries; certified queries (beta) | Traceable analysis and role-based access |
| Refresh and sharing | Filters/refresh re-query authorized data; published-version links, account access and scoped token sharing on supported providers | Refreshes when opened and due; viewer connections or delegated live sharing (beta) | Online sharing and metric monitoring |

## Why OpenXpertData on Xpert

- **Extend through plugins.** Add [analytics providers](docs/analytics-providers.md), customize Agent tools, Workbench views and templates, and release them independently. The [architecture guide](docs/architecture.md) maps these extension points to their source code; the shared platform supplies identity, authorization and execution.
- **Bring dashboards into Spaces.** Combine Live Dashboard with [Xpert Spaces](https://github.com/xpert-ai/xpert-plugins/blob/main/xpertai/apps/spaces/README.md) to organize dashboards alongside project documents, files and other work. The [dashboard content provider and editor](packages/live-dashboard/src/lib/content.provider.ts) expose the dashboard through the platform's shared content interface, retaining project membership and permissions.
- **Connect business semantics to analysis.** Use the [Data Xpert ontology provider](packages/analytics-data-xpert/README.md) to discover published resources and invoke authorized read-only Actions, reusing business objects and metric definitions. Explore how those definitions are modeled and published in [Ontology Studio](https://docs.xpertai.cn/en/data/ontology/ontology-studio).
- **Compose with the wider Xpert ecosystem.** Combine dashboard tools with other [Xpert applications](https://github.com/xpert-ai/xpert#official-apps) and [plugins](https://github.com/xpert-ai/xpert-plugins) in Assistants and projects. Keep source data, analysis and supporting documents in the same team workflow, with the platform's existing permission boundaries.

Start with a compatible [Xpert host](docs/getting-started.md) and install the applications/providers you need. The standard renderer still has an [editable-source gap](packages/dashboard-renderer/README.md#source-availability); see [compatibility and limits](#compatibility-and-limits) for the current scope.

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

The Xpert Data application, analytics providers and UI are licensed under [MIT](LICENSE). Bundled third-party components and assets retain their own licenses and notices, including the [renderer](packages/dashboard-renderer/LICENSE), [icons](packages/live-dashboard/skills/live-dashboard/themes/trend-workspace/ICON_LICENSE.txt) and [Superstore example](packages/live-dashboard/skills/live-dashboard/examples/superstore/THIRD_PARTY_LICENSE.txt). [Xpert Platform](https://github.com/xpert-ai/xpert/blob/develop/LICENSES.md) is a separate project with its own license terms.

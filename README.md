# OpenXpertData

[![OpenXpertData](https://img.shields.io/badge/OpenXpertData-Open_Source_AI_Analytics-2563EB)](#compared-with-claude-data-and-tencent-beacon-ai) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**An open-source alternative to Claude Data and Tencent Beacon AI, connecting data, business semantics and team collaboration.**

[简体中文](README.zh-CN.md) · [Quick start](docs/getting-started.md) · [FAQ](#faq) · [Community](#community) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Contributing](CONTRIBUTING.md) · [Brand assets](assets/branding/README.md)

Create and continuously edit interactive, data-backed dashboards with an AI assistant on **Xpert Platform**. Connect authorized data, preview real results, save a working draft, then publish a version people can filter, refresh and share.

## Copy a prompt, let your Coding Agent set it up

Copy this sentence into **Codex, Claude Code, or another Coding Agent with terminal access**:

```text
Set up OpenXpertData following https://github.com/xpert-ai/xpert-data/blob/main/docs/getting-started.md, reusing an existing Xpert Platform when available, installing the latest compatible plugins, and verifying the first dashboard example.
```

For manual setup on an existing production platform, follow the Chinese guides: [administrator preparation](packages/live-dashboard/docs/production-admin.mdx), [user setup](packages/live-dashboard/docs/manual-setup.mdx), and [upgrades and troubleshooting](packages/live-dashboard/docs/upgrade-troubleshooting.mdx). For a new local evaluation environment, follow [Try your first dashboard](#try-your-first-dashboard).

![OpenXpertData: open-source AI analytics connecting data, ontology and Spaces](assets/branding/readme-en.png)

This is the focused home for Live Dashboard, seven analytics providers, UI components, examples and documentation. It has its own development and release workflow. Xpert Platform supplies authentication, authorization, files, version storage and execution runtimes as an external dependency.

## Try your first dashboard

Already have Xpert Platform running or configured? [Reuse it and install or update the required plugins](docs/getting-started.md#reuse-an-existing-platform).

For a new local platform, with Node.js 22.14+ and Docker running, use this from the repository root (no source dependency installation required):

```sh
node tools/quickstart.mjs start --build-browser
```

Open **http://localhost:8800**, create an administrator, then follow the [walkthrough](docs/getting-started.md) to check plugin updates, configure a model and initialize Live Dashboard in Explore. Start **Hotel operations** in **Explore examples → Analysis & insights** to create an HTML dashboard from 720 bundled synthetic bookings.

The [beginner walkthrough](docs/getting-started.md) includes prerequisites, model setup, the example task, expected results and troubleshooting. The task supplies its dataset and HTML template. Initial downloads take time; native ARM images can be selected explicitly. A local sandbox source build is available with `start --build-sandbox`.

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

Start with a compatible [Xpert host](docs/getting-started.md) and install the applications/providers you need. Host requirements are covered in the [deployment guide](docs/deployment.md#compatibility).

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
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`test` builds packages and runs contract tests. `verify` checks compiled plugin lifecycles, metadata, generated assets and documentation navigation. `pack:plugins` produces eight tarballs and a SHA-256 manifest under ignored `artifacts/`. These commands require no sibling platform or plugin checkout.

See [development](docs/development.md) for browser tests and [deployment](docs/deployment.md) for actual host acceptance. Mocks and historical records do not establish current deployment success.

## FAQ

**I already have Xpert Platform. Do I need another installation?**

No. [Reuse your platform](docs/getting-started.md#reuse-an-existing-platform), install or update the Live Dashboard, Files and WebTools plugins to compatible published versions, and keep your existing models, sandbox and projects.

**Do I need a model API key?**

AI authoring needs a configured model that supports tool calling. Reuse an authorized model on your platform, or configure your own provider and its required credentials. Model usage is not included.

**Do I need a business database or Data Xpert to try it?**

No. The first example uses 720 bundled synthetic bookings. Connect your own files, databases or Data Xpert resources later through the [providers you need](docs/analytics-providers.md).

**Do I have to use Codex or another coding agent?**

No. The README prompt is a setup shortcut; you can follow the [manual walkthrough](docs/getting-started.md). Once configured, create and edit dashboards with the Live Dashboard Assistant in Xpert.

**Should I start with a standard or HTML dashboard?**

Start with the Hotel operations HTML template in Explore examples. HTML dashboards offer custom layouts and require a compatible [Browser Runtime](docs/deployment.md#local-html-browser-runtime).

**Does “live” mean the dashboard updates continuously?**

It means filtering or refreshing queries the current authorized data source. Continuous streaming and automatic refresh are not enabled by default.

**Can I expose the Quickstart environment on the internet?**

Quickstart is for trusted local evaluation. For a public deployment, configure HTTPS, access control, backups and isolated execution runtimes; see [deployment](docs/deployment.md). Report vulnerabilities through the [security policy](SECURITY.md).

## Community

Scan the QR code with WeChat to add the XpertAI support account, then ask to be invited to the community group.

<img src="assets/wechat_xpertai.jpg" alt="XpertAI WeChat support account QR code" width="240" />

## Contribute

Issues and PRs are welcome: share a use case, report a bug, or improve dashboards, providers and documentation. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Use this repository's [Issues](https://github.com/xpert-ai/xpert-data/issues) for Live Dashboard work; generic platform problems belong in [Xpert](https://github.com/xpert-ai/xpert/issues).

Next priorities include maintaining host compatibility and expanding reproducible provider examples. See [migration provenance](docs/migration.md) and [security reporting](SECURITY.md).

If OpenXpertData is useful to you, a star helps others discover it.

<a href="https://star-history.com/#xpert-ai/xpert-data&Date">
  <img src="https://api.star-history.com/svg?repos=xpert-ai/xpert-data&type=Date" alt="OpenXpertData Star History" width="600" />
</a>

## License

The Xpert Data application, analytics providers and UI are licensed under [MIT](LICENSE). Bundled third-party components and assets retain their own licenses and notices, including the [icons](packages/live-dashboard/skills/live-dashboard/themes/trend-workspace/ICON_LICENSE.txt) and [Superstore example](packages/live-dashboard/skills/live-dashboard/examples/superstore/THIRD_PARTY_LICENSE.txt). [Xpert Platform](https://github.com/xpert-ai/xpert/blob/develop/LICENSES.md) is a separate project with its own license terms.

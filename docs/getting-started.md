# Run your first dashboard

In the authoring Assistant, click **Open views** to open **Explore examples**, the default view. The view menu also includes **My dashboards**, **Template library**, and **Add data**. Open an existing dashboard from My dashboards; its draft stays in a separate document tab.

[简体中文：从零开始](getting-started.zh-CN.md) · [Deployment](deployment.md) · [Development](development.md)

Start with **regional-sales**, a standard dashboard backed by four synthetic CSV rows. It needs no business database, ontology service or HTML Browser Runtime. AI authoring still requires a model with tool calling and a configured sandbox.

## Instructions for Coding Agents

- **Start with read-only checks.** Read the applicable `AGENTS.md` and identify existing Xpert Platform instances, including configured instances that are stopped. Check which services and data they share. Before changing an organization or project resource, identify its destination from the user’s instructions and the information the current account can access.
- **Carry authorized work through verification.** Once the target and scope are clear, make routine setup decisions, resolve recoverable errors, and verify the result without asking for confirmation at each step. Preserve existing data and configuration.
- **Group decisions that need the user.** If the checks leave a choice only the user can make, ask about all known outstanding decisions in one message and explain the options and their effects. Examples include choosing between two plausible destinations for a draft or stopping a service outside the agreed scope. Continue authorized work that is independent of the answer.

1. Follow [Reuse an existing platform](#reuse-an-existing-platform); only [start a new platform](#start-a-local-platform) when none exists or a separate instance is requested. Investigate an unavailable or incompatible instance before replacing it.
2. Install the latest compatible published plugins, verify their loaded versions, and reuse working accounts, models, sandbox and App setup. Complete only missing setup; use the platform UI for credentials.
3. Create the bundled `regional-sales` standard dashboard and perform the [example checks](#create-and-check-the-example). Save a labeled demo draft without publishing.
4. Report the platform URL, whether it was reused or created, installed plugin versions and actual verification results. For unfinished steps, give the specific blocker and next action.

## Reuse an existing platform

Use the existing deployment and Web/API address; start stopped services through their original deployment procedure. No second platform, repository build or local Docker installation is required. `quickstart.mjs` manages only its own `openxpertdata-local` stack.

### Install or update the required plugins

The first example needs:

- `@xpert-ai/plugin-live-dashboard`
- `@xpert-ai/plugin-analytics-files`

Check current installations, resolve each package's latest published stable version, and verify compatibility with the actual host. Versions may differ between packages; SDK version ranges alone do not prove compatibility. Record the selected exact versions and explain any older-version choice.

Use the host's supported system-plugin installation/update flow as a Super Admin in the Default tenant. Install missing packages or update older versions, preserve configuration, and skip already-current packages. Follow required activation/restart steps and confirm the versions actually loaded. Let the Coding Agent research the commands and APIs appropriate to that deployment.

Continue with [assistant setup](#configure-the-assistant), reusing existing models, sandbox, application and project. Update application resources/templates when needed while preserving customizations. Install other [data providers](analytics-providers.md) only as required.

## Start a local platform

Use this path when no platform is already configured, or when a separate evaluation instance was explicitly requested. Install Git, Node.js 22.14+ and Docker Desktop (or Docker Engine with Compose v2). Start Docker, then run:

```sh
git clone https://github.com/xpert-ai/xpert-data.git
cd xpert-data
node tools/quickstart.mjs doctor
node tools/quickstart.mjs start
```

No pnpm install or source build is needed. This starts released images/plugins, not locally edited source. Initial image downloads and plugin installation can take several minutes. Default released API/Web images are amd64. Set `XPERT_DATA_API_IMAGE`, `XPERT_DATA_WEB_IMAGE` and `XPERT_DATA_NSJAIL_IMAGE` before first start to use other published images. Set `XPERT_DATA_API_PLATFORM=linux/arm64` and `XPERT_DATA_WEB_PLATFORM=linux/arm64` for native ARM64 API/Web images. NsJail follows the Docker architecture and is checked before services change. For an explicit local developer build, run `node tools/quickstart.mjs start --build-sandbox`; this builds pinned official source and reuses the result while preserving secrets and data. NsJail uses privileged Docker mode. Use this setup only for local evaluation on a trusted machine.

Quickstart starts pinned versions and does not upgrade plugins automatically. Once ready, follow the same [plugin update steps](#install-or-update-the-required-plugins), keeping the corresponding `PLUGINS` entries in `.quickstart/.env` aligned while preserving other configuration.

Open the **application guide URL** printed after startup succeeds. Updated Xpert builds preserve the App destination through account creation, select a sole available organization or ask you to choose, then continue application setup. On older platform builds, select your organization in the sidebar and reopen the same guide URL. Random service secrets are stored in ignored `.quickstart/.env`; data uses the `openxpertdata-local` Compose project's named volumes. Database/Redis ports are not exposed. Repeated starts preserve configuration and data.

Before the first start, use `XPERT_DATA_WEB_PORT=8900 XPERT_DATA_API_PORT=8901 node tools/quickstart.mjs start` to avoid occupied ports. On PowerShell, set these via `$env:XPERT_DATA_WEB_PORT="8900"` and `$env:XPERT_DATA_API_PORT="8901"`. Existing `.quickstart/.env` takes precedence; when changing ports, also update its `API_BASE_URL` and `CLIENT_BASE_URL`.

```sh
node tools/quickstart.mjs status
node tools/quickstart.mjs logs
node tools/quickstart.mjs stop  # preserve data
node tools/quickstart.mjs start
```

## Configure the assistant

1. Reuse an authorized model that supports tool calling and verify it works. If none is configured, add one inline in application setup (use platform model settings on older builds). Quickstart includes the OpenAI Compatible provider; install another provider only if needed. Enter new credentials in the platform UI.
2. Open **Explore → Live Dashboard**. Reuse completed setup; for a missing installation, choose **Initialize**, select the model and complete setup. No embedding model or knowledge base is required.
3. Open **Live Dashboard Assistant** and select an existing suitable project, or create “My first dashboard” when needed. If the composer says a new project will be created on send, send the example prompt below directly. Resolve missing resource or sandbox checks before authoring; retain the host's configured sandbox provider and verify tool execution and workspace file access.

The start command writes a temporary file from the API and reads it through an actual sandbox command, verifying the connection and shared volume before reporting success. Native plugin loading and Assistant initialization/publication are separate steps. API/Web health does not verify model execution or application acceptance.

## Create and check the example

The welcome screen offers the self-contained regional sales demo and a real-data entry. Sales overview and production quality are HTML examples that require Browser Runtime. Superstore additionally requires an authorized published Data Xpert SuperstoreOrders model. These prerequisites are not included in the one-click starter environment; read the corresponding recipe before using those examples.

Send:

> Read the complete regional-sales recipe in the live-dashboard skill. Create a new regional sales dashboard in the current Project using its bundled demo file and standard chart definition. Verify region filters, sales amounts and detail rows; do not substitute another example or unrelated existing project data. Execute real queries and two filter checks, then save a labeled demo draft without publishing.

You can also choose the regional sales starter on the assistant welcome screen and send the filled prompt, or use **Start with a working example → Try demo** in the workbench. These use the same recipe prompt.

Open the draft resource card. After deploying this plugin candidate or its subsequent release, new regional-sales drafts show **Verify saved example**. This executes all/East/West/refresh queries and reopens the exact draft revision; a mismatch or changed revision prevents success. Reopening the page requires a fresh check. **Continue with my data** inserts an editable prompt without starting another run. Existing 0.9.0 drafts can use the manual checks below. Also inspect the rendered chart and detail rows:

| Action | Expected result |
| --- | --- |
| All regions | Four detail rows, CNY **50,000** total |
| East | CNY **12,000**, chart and details agree |
| West | CNY **18,000**, chart and details agree |
| Refresh | West remains selected; CNY **18,000** |
| Return to all | CNY **50,000** |
| Close and reopen | The same dashboard remains in the same project |

Ask the assistant to rename the current dashboard while preserving its data and filter. Verify it updates the same dashboard. Publish through the UI after reviewing the draft. These are synthetic data, not business results. See the [recipe and expected values](../packages/live-dashboard/skills/live-dashboard/examples/regional-sales/README.md).

`sales-overview` is a separate **HTML** example and requires Browser Runtime. Once the standard example works, connect your own authorized CSV/JSON/XLSX or follow [provider configuration](analytics-providers.md).

For HTML examples in the Quickstart evaluation stack, run `node tools/quickstart.mjs start --build-browser`. It builds and checks the browser dependencies, then persists the API image and explicit development mode. On an existing platform, use its Browser Runtime configuration instead. The Quickstart option uses the platform's development-only Local Browser Runtime; production needs an isolated Runtime Provider. See [local HTML setup](deployment.md#local-html-browser-runtime).

## Troubleshooting

For the Quickstart stack, run `doctor` for Docker prerequisites, `status` for API/Web reachability and `logs` for recent service errors. For a reused platform, use its existing health checks and service logs. On download failure, check networking/proxy settings; retrying Docker downloads reuses downloaded layers. On timeout, distinguish downloads, plugin installation and schema initialization before retrying.

If Explore has no Live Dashboard entry, verify both plugins loaded and host compatibility. Missing models need provider setup. File/tool failures need a healthy sandbox and a fresh conversation after repair. Missing sources may indicate the wrong organization/project or missing access; do not broaden permissions to hide query failures.

Do not share `.quickstart/.env`, API keys or customer data in issue reports. Include OS/architecture, image versions, reproduction steps and redacted errors. Production deployment needs separate TLS, backup and isolation configuration.

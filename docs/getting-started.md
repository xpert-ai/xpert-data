# Run your first dashboard

In the authoring Assistant, click **Open views** to open **Explore examples**, the default view. The view menu also includes **My dashboards**, **Template library**, and **Add data**. Open an existing dashboard from My dashboards; its draft stays in a separate document tab.

[简体中文：从零开始](getting-started.zh-CN.md) · [Deployment](deployment.md) · [Development](development.md)

Start with **regional-sales**, a standard dashboard backed by four synthetic CSV rows. It needs no business database, ontology service or HTML Browser Runtime. AI authoring still requires a model with tool calling and a configured sandbox.

## Instructions for Coding Agents

When asked to set up OpenXpertData, carry out the installation and verification below:

1. Clone [xpert-ai/xpert-data](https://github.com/xpert-ai/xpert-data) or reuse an existing checkout, then read its `AGENTS.md`. Preserve existing configuration and data, and leave unrelated services running.
2. Check Node.js 22.14+, Docker with Compose v2, available ports and CPU architecture. Run `node tools/quickstart.mjs doctor`, then `node tools/quickstart.mjs start`. Use a native NsJail image matching Docker's architecture; if unavailable, use the documented `start --build-sandbox` option.
3. Verify the API, Web, sandbox execution and shared files. Complete account/organization setup, model configuration and Live Dashboard initialization. When credentials are needed, show the user where to enter them locally; do not ask for API keys in chat.
4. Use the Live Dashboard Assistant to create the bundled `regional-sales` standard example. Verify actual queries and the saved draft: all regions total **CNY 50,000**, East **CNY 12,000**, West **CNY 18,000**. Check filtering, refresh and reopening; keep the demo label and leave the draft unpublished.
5. Return the access URL, login/setup instructions, verification results, and commands to start, check status, view logs and stop the environment. If blocked, report the exact error and next action needed, distinguishing completed checks from unfinished steps.

## Start a local platform

Install Git, Node.js 22.14+ and Docker Desktop (or Docker Engine with Compose v2). Start Docker, then run:

```sh
git clone https://github.com/xpert-ai/xpert-data.git
cd xpert-data
node tools/quickstart.mjs doctor
node tools/quickstart.mjs start
```

No pnpm install or source build is needed. This starts released images/plugins, not locally edited source. Initial image downloads and plugin installation can take several minutes. Default released API/Web images are amd64. Set `XPERT_DATA_API_IMAGE`, `XPERT_DATA_WEB_IMAGE` and `XPERT_DATA_NSJAIL_IMAGE` before first start to use other published images. Set `XPERT_DATA_API_PLATFORM=linux/arm64` and `XPERT_DATA_WEB_PLATFORM=linux/arm64` for native ARM64 API/Web images. NsJail follows the Docker architecture and is checked before services change. For an explicit local developer build, run `node tools/quickstart.mjs start --build-sandbox`; this builds pinned official source and reuses the result while preserving secrets and data. NsJail uses privileged Docker mode. Use this setup only for local evaluation on a trusted machine.

Open the **application guide URL** printed after startup succeeds. Updated Xpert builds preserve the App destination through account creation, select a sole available organization or ask you to choose, then continue application setup. On older platform builds, select your organization in the sidebar and reopen the same guide URL. Random service secrets are stored in ignored `.quickstart/.env`; data uses the `openxpertdata-local` Compose project's named volumes. Database/Redis ports are not exposed. Repeated starts preserve configuration and data.

Before the first start, use `XPERT_DATA_WEB_PORT=8900 XPERT_DATA_API_PORT=8901 node tools/quickstart.mjs start` to avoid occupied ports. On PowerShell, set these via `$env:XPERT_DATA_WEB_PORT="8900"` and `$env:XPERT_DATA_API_PORT="8901"`. Existing `.quickstart/.env` takes precedence; when changing ports, also update its `API_BASE_URL` and `CLIENT_BASE_URL`.

```sh
node tools/quickstart.mjs status
node tools/quickstart.mjs logs
node tools/quickstart.mjs stop  # preserve data
node tools/quickstart.mjs start
```

Already have a compatible platform? Install `@xpert-ai/plugin-live-dashboard@0.9.0` and `@xpert-ai/plugin-analytics-files@0.9.0` through its administrator flow in the Default tenant, then continue below. See [deployment](deployment.md) for runtime compatibility; SDK availability alone does not prove host compatibility.

## Configure the assistant

1. Configure a working model inline in application setup (use platform model settings on older builds). The local configuration includes the OpenAI Compatible provider; install another provider plugin if needed. Enter your service URL, model name and API key in the platform UI and verify the connection.
2. Open **Explore → Live Dashboard → Initialize**, select the model and complete setup. No embedding model or knowledge base is required.
3. Open **Live Dashboard Assistant** and create/select a dashboard project, such as “My first dashboard”. If the composer says a new project will be created on send, send the example prompt below directly. Resolve missing plugin or sandbox checks before authoring.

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

For HTML examples in this local evaluation environment, run `node tools/quickstart.mjs start --build-browser`. It builds and checks the browser dependencies, then persists the API image and explicit development mode. This uses the platform's development-only Local Browser Runtime; production needs an isolated Runtime Provider. See [local HTML setup](deployment.md#local-html-browser-runtime).

## Troubleshooting

Run `doctor` for Docker prerequisites, `status` for API/Web reachability and `logs` for recent service errors. On download failure, check Docker networking/proxy settings; retrying reuses downloaded layers. On timeout, distinguish downloads, plugin installation and schema initialization before retrying.

If Explore has no Live Dashboard entry, verify both plugins loaded and host compatibility. Missing models need provider setup. File/tool failures need a healthy sandbox and a fresh conversation after repair. Missing sources may indicate the wrong organization/project or missing access; do not broaden permissions to hide query failures.

Do not share `.quickstart/.env`, API keys or customer data in issue reports. Include OS/architecture, image versions, reproduction steps and redacted errors. Production deployment needs separate TLS, backup and isolation configuration.

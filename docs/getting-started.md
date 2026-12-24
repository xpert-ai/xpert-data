# Run your first dashboard

In the authoring Assistant, click **Open views** to open **Explore examples**, the default view. The view menu also includes **Asset library**, **Template library**, and **Add data** (older builds may say “My dashboards”). Open an existing dashboard from Asset library; its draft stays in a separate document tab.

[简体中文：从零开始](getting-started.zh-CN.md) · [Deployment](deployment.md) · [Development](development.md)

Use **Hotel operations** (酒店经营分析, `hotel-operations`) in **Explore examples → Analysis & insights** for the first demo. The task includes an HTML dashboard template and 720 synthetic hotel bookings from 2024. It shows booking trends, cancellations and estimated room charges. The data ships with the plugin and requires no user upload or business database.

## Manual production setup

For an existing platform, use [administrator preparation](../packages/live-dashboard/docs/production-admin.mdx), [user setup](../packages/live-dashboard/docs/manual-setup.mdx), and [upgrades and troubleshooting](../packages/live-dashboard/docs/upgrade-troubleshooting.mdx) (Chinese). No local Docker or second platform is needed. The local startup instructions below are for a separate evaluation environment.

## Instructions for Coding Agents

- **Start with read-only checks.** Read the applicable `AGENTS.md` and identify existing Xpert Platform instances, including configured instances that are stopped. Check which services and data they share. Before changing an organization or project resource, identify its destination from the user’s instructions and the information the current account can access.
- **Carry authorized work through verification.** Once the target and scope are clear, make routine setup decisions, resolve recoverable errors, and verify the result without asking for confirmation at each step. Preserve existing data and configuration.
- **Group decisions that need the user.** If the checks leave a choice only the user can make, ask about all known outstanding decisions in one message and explain the options and their effects. Examples include choosing between two plausible destinations for a draft or stopping a service outside the agreed scope. Continue authorized work that is independent of the answer.

1. Follow [Reuse an existing platform](#reuse-an-existing-platform); only [start a new platform](#start-a-local-platform) when none exists or a separate instance is requested. Investigate an unavailable or incompatible instance before replacing it.
2. Install the latest compatible published plugins, verify their loaded versions, and reuse working accounts, models, sandbox and App setup. Complete only missing setup; use the platform UI for credentials.
3. Start the **Hotel operations** task from its Explore card and send the prepared request with its attachments. The demo request authorizes use of the bundled data. Open the saved HTML draft, [demonstrate the filters and refresh](#create-and-check-the-example), and leave it unpublished.
4. Report the platform URL, whether it was reused or created, installed plugin versions and actual verification results. For unfinished steps, give the specific blocker and next action.

## Reuse an existing platform

Use the existing deployment and Web/API address; start stopped services through their original deployment procedure. No second platform, repository build or local Docker installation is required. `quickstart.mjs` manages only its own `openxpertdata-local` stack.

### Install or update the required plugins

The current default authoring template requires all three plugins, including WebTools even when starting with the file-based example:

- `@xpert-ai/plugin-live-dashboard`
- `@xpert-ai/plugin-analytics-files`
- `@xpert-ai/plugin-web-tools`

Check current installations, resolve each package's latest published stable version, and verify compatibility with the actual host. Versions may differ between packages; SDK version ranges alone do not prove compatibility. Record the selected exact versions and explain any older-version choice.

Use the host's supported system-plugin installation/update flow as a Super Admin in the Default tenant. Install missing packages or update older versions, preserve configuration, and skip already-current packages. Follow required activation/restart steps and confirm the versions actually loaded. For manual installation, open Settings → Plugins and use the marketplace or Install Plugin → NPM with the package name and an explicit version. See [administrator preparation](../packages/live-dashboard/docs/production-admin.mdx).

Check that the host has a healthy Linux Browser Runtime binding for HTML validation. A native macOS API needs a compatible Linux runtime provider. See [production Browser Runtime setup](../packages/live-dashboard/docs/production-admin.mdx#5-准备生产-html-browser-runtime); [local HTML runtime setup](deployment.md#local-html-browser-runtime) applies only to evaluation environments. Continue with [assistant setup](#configure-the-assistant), reusing existing models, sandbox, application and project. Update application resources/templates when needed while preserving customizations. Install other [data providers](analytics-providers.md) only as required.

## Start a local platform

Use this path when no platform is already configured, or when a separate evaluation instance was explicitly requested. Install Git, Node.js 22.14+ and Docker Desktop (or Docker Engine with Compose v2). Start Docker, then run:

```sh
git clone https://github.com/xpert-ai/xpert-data.git
cd xpert-data
node tools/quickstart.mjs doctor
node tools/quickstart.mjs start --build-browser
```

Quickstart uses released platform images and plugins. The flag builds the development Browser Runtime into the Linux API image for HTML validation. Initial image downloads and plugin installation can take several minutes. Default released API/Web images are amd64. Set `XPERT_DATA_API_IMAGE`, `XPERT_DATA_WEB_IMAGE` and `XPERT_DATA_NSJAIL_IMAGE` before first start to use other published images. Set `XPERT_DATA_API_PLATFORM=linux/arm64` and `XPERT_DATA_WEB_PLATFORM=linux/arm64` for native ARM64 API/Web images. NsJail follows the Docker architecture and is checked before services change. For an explicit local developer build, run `node tools/quickstart.mjs start --build-sandbox`; this builds pinned official source and reuses the result while preserving secrets and data. NsJail uses privileged Docker mode. Use this setup only for local evaluation on a trusted machine.

Quickstart starts pinned versions and does not upgrade plugins automatically. Once ready, follow the same [plugin update steps](#install-or-update-the-required-plugins), keeping the corresponding `PLUGINS` entries in `.quickstart/.env` aligned while preserving other configuration.

Open the **application guide URL** printed after startup succeeds. Updated Xpert builds preserve the App destination through account creation, select a sole available organization or ask you to choose, then continue application setup. On older platform builds, select your organization in the sidebar and reopen the same guide URL. Random service secrets are stored in ignored `.quickstart/.env`; data uses the `openxpertdata-local` Compose project's named volumes. Database/Redis ports are not exposed. Repeated starts preserve configuration and data.

Before the first start, use `XPERT_DATA_WEB_PORT=8900 XPERT_DATA_API_PORT=8901 node tools/quickstart.mjs start --build-browser` to avoid occupied ports. On PowerShell, set these via `$env:XPERT_DATA_WEB_PORT="8900"` and `$env:XPERT_DATA_API_PORT="8901"`. Existing `.quickstart/.env` takes precedence; when changing ports, also update its `API_BASE_URL` and `CLIENT_BASE_URL`.

```sh
node tools/quickstart.mjs status
node tools/quickstart.mjs logs
node tools/quickstart.mjs stop  # preserve data
node tools/quickstart.mjs start
```

## Configure the assistant

1. Reuse an authorized model that supports tool calling and verify it works. If none is configured, add one inline in application setup (use platform model settings on older builds). Quickstart includes the OpenAI Compatible provider; install another provider only if needed. Enter new credentials in the platform UI.
2. Open **Explore → Live Dashboard**. Reuse completed setup; for a missing installation, choose **Initialize**, select the model and complete setup. No embedding model or knowledge base is required.
3. Open **Live Dashboard Assistant** and select an existing suitable project, or create “My first dashboard” when needed. If the composer says a new project will be created on send, use the project picker to establish the project for the Explore task. Resolve missing resource or sandbox checks before authoring; retain the host's configured sandbox provider and verify tool execution and workspace file access.

The start command writes a temporary file from the API and reads it through an actual sandbox command, verifying the connection and shared volume before reporting success. Native plugin loading and Assistant initialization/publication are separate steps. API/Web health does not verify model execution or application acceptance.

## Create and check the example

1. In the authoring Assistant, select **Open views → Explore examples → Analysis & insights**. On **酒店经营分析** (Hotel operations), choose **Start this task**. Its catalog key is `hotel-operations`. The first click prepares the bundled fixed version and dependencies on demand; no manual ZIP import is required. The user still sends the prepared message.
2. Send the prepared request with the bundled booking data, `reference.html` and `authoring-reference.json`. The Agent uses the live-dashboard skill, verifies the actual data binding and writes a new HTML dashboard based on the reference and your request.
3. Wait for the draft save to succeed, then open its dashboard card. Show the rendered booking KPIs, monthly trend, channel breakdown and booking details. Exercise the controls in the saved dashboard:

| Action | Expected result |
| --- | --- |
| Show all bookings | 720 bookings, 561 retained, 22.1% cancellation rate |
| Select **City Hotel** | 360 bookings, 281 retained |
| Also select **Direct** in the channel filter | 120 bookings, 94 retained, EUR 57,085 in estimated room charges |
| Refresh | Both filters stay selected and the figures still match |
| Clear both filters | The original 720 bookings return |
| Close and reopen the saved draft | The same HTML dashboard opens in the same project and remains unpublished |

Leave the draft open for the user and report the values observed. Totals include every matching booking. The detail table displays up to 100 rows. The room-charge metric estimates charges on retained reservations in this synthetic dataset. See the [bundled dataset and template](../packages/live-dashboard/examples/hotel-operations).

## Troubleshooting

For the Quickstart stack, run `doctor` for Docker prerequisites, `status` for API/Web reachability and `logs` for recent service errors. For a reused platform, use its existing health checks and service logs. On download failure, check networking/proxy settings; retrying Docker downloads reuses downloaded layers. On timeout, distinguish downloads, plugin installation and schema initialization before retrying.

If the save fails at the HTML stage with `DASHBOARD_HTML_VALIDATION_UNAVAILABLE`, verify the Browser Runtime binding before retrying. Keep the prepared task and its bundled data.

If Explore has no Live Dashboard entry, verify all three required plugins loaded and host compatibility. Missing models need provider setup. File/tool failures need a healthy sandbox and a fresh conversation after repair. Missing sources may indicate the wrong organization/project or missing access; do not broaden permissions to hide query failures.

Do not share `.quickstart/.env`, API keys or customer data in issue reports. Include OS/architecture, image versions, reproduction steps and redacted errors. Production deployment needs separate TLS, backup and isolation configuration.

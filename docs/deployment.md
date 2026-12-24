# Deployment and acceptance

Eight native plugins retain their npm names and system level. Install or update them through the Super Admin system-plugin flow in the platform's Default tenant; the host assigns their system scope. Assistant initialization/publication is separate from native installation.

## Manual production setup

For a screen-by-screen Chinese workflow, use [administrator preparation](../packages/live-dashboard/docs/production-admin.mdx), [user setup](../packages/live-dashboard/docs/manual-setup.mdx), and [upgrades and troubleshooting](../packages/live-dashboard/docs/upgrade-troubleshooting.mdx). The default authoring template requires Live Dashboard, Analytics Files and WebTools. Native plugin installation, application/Assistant publication, and business dashboard publication are separate operations.

## Existing platform: released packages

Prefer an existing Xpert instance. Follow [Reuse an existing platform](getting-started.md#reuse-an-existing-platform) or [复用现有平台](getting-started.zh-CN.md#复用现有平台) to select the latest compatible published packages, update them through the host, verify activation and reuse App setup. Keep deployment-managed package pins aligned; a source build or second platform is unnecessary.

## Local first-use environment

For a new user, follow the [English](getting-started.md) or [Chinese walkthrough](getting-started.zh-CN.md). `node tools/quickstart.mjs start` uses `docker/compose.yml`, pinned public platform/runner image digests, Live Dashboard/Files 0.9.0 and OpenAI Compatible 0.0.10. It does not build local plugin changes. The selected API image contains SDK/Contracts 3.41.0; application compatibility must still be checked through the walkthrough.

The launcher manages only `openxpertdata-local` and preserves `.quickstart/.env` on later starts. After startup, follow the [plugin update procedure](getting-started.md#install-or-update-the-required-plugins); its pinned baseline is not an automatic latest-release policy.

The local stack has independent named volumes and loopback-only Web/API ports (8800/8801 by default), with no host database/Redis ports. The API uses Docker volume mode, sharing `/sandbox` with the runner for persistent projects and workspace skills. The gateway accepts uploads up to 50 MB. `.quickstart/.env` is generated once with random secrets and restrictive file permissions. `stop` preserves data. The runner is privileged, and cgroup limits are disabled for Docker Desktop compatibility; this is a local evaluation configuration, not a production isolation profile. Never point this stack at production data.

Image updates require checking both schema initialization and application behavior. Record tested digests and results outside Git; replacing a digest is not itself a compatibility test. The pinned API/Web defaults are amd64; image/platform overrides support existing native releases. NsJail must match the Docker architecture. Default startup does not build source; explicit `start --build-sandbox` builds upstream revision `df1673595df872065eb6d7f19f996f13a01b0191` locally and retains the build receipt. The launcher verifies actual interactive execution, because an emulated runner can pass its healthcheck and still fail namespace creation.

## Compatibility

Live Dashboard, Files, PostgreSQL and MySQL develop against SDK/Contracts 3.40.0. Other providers retain their declared ranges. The host must implement consumed capabilities; HTML requires Browser Runtime, scripts require compute runtime. SQL drivers remain external. Do not patch platform source for this repository migration.

- Token sharing is provider-specific; account sharing retains the viewer's source permissions.
- The resource library and content package format are beta.
- The Live Dashboard build bundles the [standard renderer](../packages/dashboard-renderer/README.md) for both the live view and the thumbnail worker. No separate renderer install is required.

## Package and install

Use this path when validating source changes. For published npm packages on an existing host, use the [released-package workflow](#existing-platform-released-packages) above.

```sh
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`artifacts/manifest.json` records exact archives and SHA-256 hashes. Use the host's supported archive deployment flow. If using local-code deployment, extract the verified tarball to an allowed directory with production dependencies and only documented host-peer links. Do not deploy a different source checkout by accident.

For a local candidate, give the selected plugin a unique prerelease version without editing the source manifests:

```sh
corepack pnpm pack:plugins --package @xpert-ai/plugin-live-dashboard --version 0.9.1-local.1 --out .quickstart/candidate-artifacts
```

This retags the verified pnpm archive in memory and records its hash. It refuses to replace an existing candidate version with different bytes. Do not extract and repack candidates with system `tar`: macOS extended attributes can become `._*` files on Linux and invalidate Sandbox Action bundle hashes. Packing, archive acceptance and publication inspect actual archive entries before extraction, reject AppleDouble/extended metadata, and verify every declared Action's file-tree hash and entrypoint. Keep the emitted archive unchanged through deployment.

The Ubuntu `verify` job runs archive regression tests through `corepack pnpm test:release`. They cover archives containing macOS metadata, changed or missing Action files and clean candidate retagging. When diagnosing `DASHBOARD_HTML_VALIDATION_UNAVAILABLE: ACTION_INVALID`, repair and redeploy the plugin archive; rewriting the generated HTML cannot fix a failed Action identity check. Do not bypass preflight or silently replace a requested HTML dashboard with a standard one.

To verify the exact archives against a local host peer boundary, run `corepack pnpm test:archive /absolute/path/to/platform`. This uses temporary directories, production dependencies and only the four documented host peer links; it does not install into the running host.

Use configured credentials via the platform helper; never put tokens in Git or issues. Observe `pending_restart`/`restartRequired`, restart the selected host when necessary, then verify the loaded candidate and a real runtime capability.

## Acceptance

- Resolve runtime imports in a clean install without sibling repositories or undeclared host dependencies.
- Verify loaded descriptors and archive hashes identify the tested candidate.
- Reopen existing dashboards with unchanged IDs/bindings after upgrade.
- Check chart/table values, filtering, source changes and refresh.
- Verify HTML preflight when Browser Runtime is available.
- Edit the same dashboard and publish a new immutable version.
- Check account permissions and supported token-sharing denial/revocation paths.
- Confirm persistence after reload/restart.

Store host identity, hashes, actual checks, failures and limitations outside Git. Unit tests, harness mocks, historical records and live application acceptance are distinct evidence.


## First-use ownership

Xpert owns generic App setup, scope selection, model configuration and installation recovery. The launch URL supplies the plugin and App identifiers; no dashboard recipe or validation rule belongs in platform code. The Live Dashboard plugin owns recipe provenance (`manifest.example`), the regional-sales checks and the transition to a user-authored data request. Recipe provenance is not an acceptance receipt. Verification re-queries the scoped saved draft and refuses partial data or revision changes; it does not publish.

The launcher uses released images/plugins by default. Uncommitted platform UI and plugin improvements require a local development deployment or a subsequent release; cloning this repository does not replace those images automatically.

## Local HTML Browser Runtime

The standard starter does not configure a Browser Runtime. For local HTML authoring, use `node tools/quickstart.mjs start --build-browser`. This derives an API image from the configured image with the pinned platform Browser Runtime 1.3.2, Playwright 1.61.0, Chromium and CJK fonts. On Apple Silicon, an AMD64 API is rebuilt for the Docker host architecture using the same compiled application and frozen production dependencies; Chromium must not run through architecture emulation. Native module checks, the platform runtime contract and a real Chromium/PDF smoke check must pass before changing the local configuration. Existing credentials, plugins, projects and volumes are preserved.

This explicit option persists the derived API image and `NODE_ENV=development` in `.quickstart/.env`, enabling Xpert's existing development-only Local Browser Runtime. It does not provide production isolation. Production deployments must supply a compatible isolated Browser Runtime Provider; follow the [production operator steps](../packages/live-dashboard/docs/production-admin.mdx#5-准备生产-html-browser-runtime), not this development-only switch. Ordinary later starts retain the configured image and rerun the browser smoke check inside the API container. Private build provenance is written to `.quickstart/browser-runtime-build.json`.

When Docker Hub cannot resolve an already cached Node base image, `XPERT_DATA_NATIVE_NODE_IMAGE` can select a local alias for the pinned Node 20.20.2 image. Runtime version and rendering checks still apply.

`ACTION_INVALID` identifies a plugin Action package problem; `RUNTIME_UNBOUND` identifies a missing compatible Browser Runtime binding. Neither is an HTML syntax failure. The plugin reports these as nonretryable environment failures before uploading or rendering the page. After repair, resume the task using its existing data and HTML source, then verify the saved HTML draft in the browser.

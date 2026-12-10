# Development

Use Node.js 22.14+ and Corepack with the pinned root `packageManager`. SDK/contracts come from public npm; do not link another checkout.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`pnpm-workspace.yaml` declares the packages and shared build settings. Root build, test and typecheck scripts run package scripts serially in dependency order with `pnpm -r --workspace-concurrency=1`. The root package is excluded from recursive execution. Plugin tests include builds; Live Dashboard's build and typecheck scripts explicitly build its private UI and renderer dependencies, so focused commands also work after a fresh install. There is no task-result cache.

The harness under `tools/plugin-dev-harness` loads compiled entries with capability/ORM mocks. It does not prove real authorization or Sandbox execution.

For focused work:

```sh
corepack pnpm --filter @xpert-ai/plugin-live-dashboard run test
corepack pnpm --filter @xpert-ai/plugin-live-dashboard run typecheck
corepack pnpm --filter @xpert-ai/plugin-live-dashboard run verify:dist
corepack pnpm --filter @xpert-ai/plugin-analytics-files run test
```

To build a package and its workspace dependencies, use `corepack pnpm --filter "<package>..." --workspace-concurrency=1 run build`. To run a tool in one package directory, use `corepack pnpm --filter <package> exec <command>`. See the [pnpm filtering reference](https://pnpm.io/11.x/filtering).

Generated `dist/` and packed `artifacts/` are ignored. Upstream renderer bundles are tracked vendor inputs with provenance, not reconstructed source.

## Browser tests

Install matching Chromium, then test production bundles in the in-memory View Host:

```sh
corepack pnpm exec playwright-core install chromium
corepack pnpm test:browser
```

This covers visible dashboard interactions. Tests that explicitly take a platform runtime path are separate integration checks, not required for ordinary builds.

## Releases

The eight public plugins share one Changesets `linked` group, matching ChatKit. The first coordinated release aligns all eight at **0.9.0**. Later, only changed packages and affected dependents are released; they receive the same new version based on the group's highest current version and highest requested bump. Unchanged packages keep their existing versions. A Files patch after alignment produces Files `0.9.1`; a later Live Dashboard minor produces Live Dashboard `0.10.0`; a subsequent REST patch joins at `0.10.1`. See the [version policy and examples](../.changeset/README.md).

Add a changeset for public-package changes. UI/renderer output changes need a Live Dashboard changeset. Inspect the plan with `corepack pnpm changeset status`; keep pending changesets for the workflow's version PR to consume. `release:version` synchronizes package and portable manifest versions.

1. Push changes and their changeset to `main`. **Release Xpert Data** opens or updates the Changesets version PR. Review its versions and changelogs.
2. Merge the version PR. The same workflow tests, verifies and packs the plugins, then publishes the exact tarballs with npm OIDC. It creates package version tags and GitHub releases. The workflow can also be rerun manually from Actions.
3. Inspect **Verify Xpert Data**, the release run, the `published-plugins` artifact and npm versions. A version PR or successful build alone does not prove publication.

Enable **Allow GitHub Actions to create and approve pull requests** in this repository's Actions settings. For each of the eight public packages, configure [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) with organization **xpert-ai**, repository **xpert-data**, workflow filename **release.yml**, no environment, and permission to publish directly with **npm publish**. No npm token is needed. Existing xpert-plugins authorization does not authorize the new repository. Complete the first publish within npm's configuration activation window.

Stop old-repository publication at cutover. Stable names, namespaces and Provider IDs stay unchanged. The private UI and renderer are outside the linked group, bundled into Live Dashboard and not published separately. `test:release` exercises the real Changesets CLI to verify initial alignment, subsequent selective patch/minor releases and portable manifest synchronization; it also protects package names and rejects version regressions. The publisher checks the registry before publishing, skips already published versions and records archive integrity; after a partial failure, inspect the run and registry before rerunning.

No npm publication is implied by local deployment. Maintainers need npm package permissions to configure trusted publishing; GitHub repository access alone is insufficient.

npm may accept a publish before the new version becomes readable. The release submits each archive once, saves its receipt, and waits up to ten minutes for matching registry integrity. Artifacts are uploaded even on failure. If npm processing takes longer, inspect the recorded package versions and hashes before retrying; an accepted version must not be republished or bumped just to work around processing delay.

The default browser suite uses the current Workbench menus and project picker. It covers filtering, explicit publication, edits, reopening, responsive layout and resource selection using synthetic host capabilities. Older scenario scripts are retained as historical/manual fixtures and may require updating before use.

# Deployment and acceptance

Eight native plugins retain their npm names and system level; install them with tenant scope in the platform's Default tenant. Assistant initialization/publication is separate from native installation.

## Compatibility

Live Dashboard, Files, PostgreSQL and MySQL develop against SDK/Contracts 3.40.0. Other providers retain their declared ranges. The host must implement consumed capabilities; HTML requires Browser Runtime, scripts require compute runtime. SQL drivers remain external. Do not patch platform source for this repository migration.

## Package and install

```sh
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`artifacts/manifest.json` records exact archives and SHA-256 hashes. Use the host's supported archive deployment flow. If using local-code deployment, extract the verified tarball to an allowed directory with production dependencies and only documented host-peer links. Do not deploy a different source checkout by accident.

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

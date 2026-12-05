# Contributing

Start with [development](docs/development.md) and the [code tour](docs/architecture.md).

| Contribution | Start here |
| --- | --- |
| Dashboard UI | `packages/live-dashboard/src/remote`, locales and browser fixtures |
| Query/data behavior | Relevant `packages/analytics-*` package and tests |
| UI primitives | `packages/shadcn-ui`; verify dashboard consumers |
| Example/theme | `packages/live-dashboard/skills/live-dashboard`; label synthetic data and include expected values |
| Documentation | Root READMEs and `docs/`; align English/Chinese entry points |
| Standard renderer | Read `packages/dashboard-renderer/README.md` first |

Use public SDK/contracts and existing capabilities. Keep authorization on the server. Preserve stable plugin names, namespaces, Provider IDs and persisted identities unless an explicit migration is designed.

Explain the problem, resulting behavior and validation in PRs. Add changesets for shipped changes. Never include credentials, customer data, private contexts or local logs. Issues should contain package/host versions and a minimal reproduction.

The eight public plugins share a [linked version group](.changeset/README.md). Add a changeset only for changed packages; the release workflow computes their coordinated versions. Keep changesets pending until the version PR and preserve all existing npm package names.

UI is independently maintained here, with no mandatory xpert-plugins synchronization. Preserve licenses and provenance when importing code.

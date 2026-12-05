# Changesets

The eight public Xpert Data plugins form one Changesets `linked` group, following
ChatKit's release policy. Packages participating in a release receive the same
new version, based on the group's highest current version and highest requested
bump. Unchanged packages retain their versions and are not published again.

The first coordinated release aligns all eight packages at **0.9.0**. Afterwards,
add changesets only for packages whose shipped behavior or public API changes.
Changesets also versions affected dependents when dependency ranges require it.
For example:

| Change | Versions after release |
| --- | --- |
| All eight packages aligned | All eight at `0.9.0` |
| Files patch | Files `0.9.1`; the other seven stay at `0.9.0` |
| Live Dashboard minor and MySQL patch together | Both `0.10.0`; others unchanged |
| REST patch later | REST `0.10.1`; others unchanged |

This is a linked release group, not a requirement to publish all eight on every
minor or patch release. Do not assume an unchanged package has been published at
another package's version. Package names and existing npm versions are preserved.

The root, UI, renderer and test harness remain private and outside this group.
UI/renderer output changes require a Live Dashboard changeset because those
outputs ship in that plugin.

Use `corepack pnpm changeset` to record changes and
`corepack pnpm changeset status` to inspect the plan. Keep changesets pending in
the implementation commit. GitHub's version PR runs `release:version`, updates
changelogs and synchronizes portable plugin manifests. Merging that PR triggers
tested, verified tarball publication through the existing npm trusted publisher.

See [development and release verification](../docs/development.md#releases).

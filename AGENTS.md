# Xpert Data

- Use Corepack pnpm and the pinned package manager. Manage packages with pnpm workspaces; run root scripts for all packages and `corepack pnpm --filter <package> run <script>` for focused tasks.
- Xpert Platform remains external. Use public SDK/contracts and existing Runtime Capabilities.
- Keep plugin names, namespaces, Provider IDs and persisted entity identifiers stable.
- UI is maintained in this repository at packages/shadcn-ui; do not link another checkout.
- Use createSecureUuid from the SDK browser entry for iframe-compatible secure IDs.
- Preserve host theme tokens and localized UI catalogs.
- Build and verify generated assets; test dist-first plugin lifecycles and actual packed archives.
- Keep credentials and acceptance receipts outside Git. Historical acceptance is not a new deployment result.
- Preserve package documentation and its Mintlify navigation.

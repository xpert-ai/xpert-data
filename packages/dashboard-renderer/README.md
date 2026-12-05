# Dashboard renderer

This private workspace package owns the standard-dashboard renderer used by Live Dashboard. It does not load the Data Analytics Assistant, skills, or MCP server, and has no dependency on `@xpert-ai/community-data-analytics`.

`src/index.mjs` is the editable loading boundary. `scripts/build.mjs` reproduces the exact upstream HTML and verifies its SHA-256 against `UPSTREAM.json`. Live Dashboard owns Dataset translation, query authorization, iframe isolation, filters and refresh.

## Source availability

The imported upstream repository contains compressed browser bundles, not the original editable widget component sources or frontend build project. The original development HTML referred to an absent `src/datascience-artifact-widget.html`. `upstream/` therefore preserves a **vendor build artifact**, not reconstructed source. Importing this package does not resolve that source gap. Keep this limitation visible until the original source project is recovered and its output verified against the existing renderer.

Do not silently replace this renderer during a repository migration. The integrity test protects the existing display behavior. The separate Agent-authored HTML mode does not depend on this renderer.

```sh
corepack pnpm --filter @xpert-ai/dashboard-renderer build
corepack pnpm --filter @xpert-ai/dashboard-renderer test
```

The original MIT license is retained in `LICENSE`.

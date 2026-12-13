# Standard dashboard renderer

This private package builds the standard Live Dashboard view from React, the workspace shadcn UI components and ECharts. It runs entirely inside the sandboxed frame. Live Dashboard still owns provider access, queries, filters, refresh and saved revisions. Agent-authored HTML uses a separate document host.

## Data and interaction

- [The adapter](../live-dashboard/src/lib/renderer.ts) supplies a [v1 snapshot](src/protocol.d.ts). Only the authorized rows and presentation metadata enter the frame, through an inert JSON script. The chart uses numeric plot values and the table uses original values, including exact decimals.
- The renderer follows manifest block order and exposes stable chart and table IDs to the inspection host. It never queries a provider or writes a definition.
- Appearance updates follow the host locale, density and theme. Chart adjustments are local to the current snapshot. When clipboard access is unavailable, the image can be saved as PNG.
- The same self-contained HTML runs in the live view and the offline thumbnail worker. The CSP disables network connections.

## Development

From the repository root, build the plugin and its dependencies before running the browser tests.

```sh
corepack pnpm --filter @xpert-ai/plugin-live-dashboard run build
corepack pnpm --filter @xpert-ai/dashboard-renderer run test
node packages/live-dashboard/tests/standard-renderer-browser.mjs
```

The browser test uses Playwright Chromium. Generated HTML stays in the ignored dist directory.

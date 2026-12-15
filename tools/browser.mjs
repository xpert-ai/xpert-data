import { root, run } from './packages.mjs'
// The collection entry is now Asset Library; documents have their own view.
for (const script of ['workbench-smoke-browser.mjs', 'asset-library-browser.mjs', 'header-density-browser.mjs', 'standard-renderer-browser.mjs', 'standard-theme-browser.mjs']) {
  run(process.execPath, [`packages/live-dashboard/tests/${script}`, root])
}

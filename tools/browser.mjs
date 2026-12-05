import { root, run } from './packages.mjs'
for (const script of ['workbench-smoke-browser.mjs', 'picker-browser.mjs']) {
  run(process.execPath, [`packages/live-dashboard/tests/${script}`, root])
}

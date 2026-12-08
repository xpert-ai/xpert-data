// Exercise the actual production CSS: pointer-down transforms can change stretched hit targets.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { verifyDist } from '../scripts/dist-manifest.mjs'

await verifyDist(fileURLToPath(new URL('..', import.meta.url)))
const require = createRequire(import.meta.url)
const { chromium } = createRequire(`${process.argv[2]}/package.json`)('playwright-core')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider')
const { html } = await new DashboardLibraryViewProvider().getRemoteComponentEntry({}, 'explore')
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))

async function mount(dark = false) {
  await page.setContent('<style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style><iframe title="Explore" sandbox="allow-scripts allow-forms"></iframe>')
  await page.evaluate(({ html, dark }) => {
    const frame = document.querySelector('iframe')
    const base = { channel: 'xpertai.remote_component', protocolVersion: 1, instanceId: 'explore-hit-test', scopeRevision: 1 }
    window.commands = []
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow || event.data.channel !== base.channel) return
      const message = event.data
      const send = value => frame.contentWindow.postMessage({ ...base, ...value }, '*')
      if (message.type === 'ready') send({ type: 'init', locale: 'zh-Hans', initialQuery: {}, theme: { mode: dark ? 'dark' : 'light', tokens: { 'color.background': dark ? '#09090b' : '#fff', 'color.foreground': dark ? '#fafafa' : '#18181b', 'color.muted': dark ? '#27272a' : '#f4f4f5', 'color.muted-foreground': dark ? '#a1a1aa' : '#71717a', 'color.ring': '#0f766e' } } })
      if (message.type === 'requestData') send({ type: 'data', requestId: message.requestId, data: { meta: { canEdit: true, sources: [], datasets: [], page: 1, hasMore: false } } })
      if (message.type === 'invokeClientCommand') {
        window.commands.push(message)
        send({ type: 'clientCommandResult', requestId: message.requestId, data: { success: true } })
      }
    })
    frame.srcdoc = html
  }, { html, dark })
  const view = page.frameLocator('iframe')
  await view.locator('.explore-entry').last().waitFor()
  return view
}

async function activated(view, name, perform) {
  const before = await page.evaluate(() => window.commands.length)
  await perform()
  if (name === 'insights' || name === 'knowledge') {
    await page.waitForFunction(count => window.commands.length === count + 1, before, { timeout: 2500 })
    const command = await page.evaluate(() => window.commands.at(-1))
    if (name === 'insights') assert.equal(command.payload.parameters.section, 'insights')
    else assert.equal(command.payload.viewKey, 'live-dashboard-library__data')
  } else {
    await view.getByRole('dialog').waitFor({ timeout: 2500 })
    await page.keyboard.press('Escape')
    await view.getByRole('dialog').waitFor({ state: 'hidden' })
  }
}

try {
  let clicks = 0
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const view = await mount()
    for (const name of ['insights', 'knowledge', 'schedule', 'extensions']) {
      const card = view.locator(`.explore-entry-${name}`)
      for (const area of ['blank', 'title', 'description', 'art', 'arrow']) {
        await card.scrollIntoViewIfNeeded()
        const point = await card.evaluate((element, area) => {
          const box = element.getBoundingClientRect()
          if (area === 'blank') return { x: 12, y: box.height - 12 }
          const selector = { title: 'h2', description: '.text-sm', art: '.explore-entry-art', arrow: '.explore-entry-arrow' }[area]
          const target = element.querySelector(selector).getBoundingClientRect()
          return { x: target.left - box.left + target.width / 2, y: target.top - box.top + target.height / 2 }
        }, area)
        await activated(view, name, () => card.click({ position: point }))
        clicks++
      }
      await card.locator('button').focus()
      for (const key of ['Enter', 'Space']) await activated(view, name, () => card.locator('button').press(key))
    }
  }
  for (const dark of [false, true]) {
    const view = await mount(dark)
    for (const card of await view.locator('.explore-entry').all()) {
      await card.hover()
      assert.equal(await card.locator('button').evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)')
      assert.equal(await card.locator('.explore-entry-arrow').evaluate(e => e.closest('button')), null)
    }
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: true, clicks, keyboard: 'Enter + Space on all cards at both widths', transparentAction: 'light + dark', errors }))
} finally {
  await browser.close()
}

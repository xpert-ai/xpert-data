import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { validateDocument } from '../sandbox-actions/validate.mjs'
import { componentSource } from '../scripts/component-covers.mjs'
import { componentSpec } from '../scripts/components/specs.mjs'
import { fixture } from '../scripts/components/fixtures.mjs'
const require = createRequire(import.meta.url),
  entries = require('../src/lib/library/catalog-blueprints.json')
const source = await componentSource(),
  css = await readFile(
    new URL('../scripts/components/style.css', import.meta.url),
    'utf8'
  )
const hostPath = fileURLToPath(
  new URL('../dist/sandbox-actions/bundle/host.js', import.meta.url)
)
const libraries = JSON.parse(
  await readFile(new URL('../dist/libraries/catalog.json', import.meta.url))
)
const browser = await chromium.launch({ headless: true })
try {
  for (const kind of ['percent-stacked', 'detail-table', 'ranking']) {
    const spec = componentSpec(
        entries.find((x) => x.key === 'component-' + kind)
      ),
      config = {
        ...spec.config,
        fields: Object.fromEntries(
          Object.entries(spec.config.fields).map(([role, field]) => [
            role,
            'mapped_' + field
          ])
        )
      }
    const rows = fixture(kind).map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, value]) => ['mapped_' + key, value])
      )
    )
    const parameters = {
      data: [
        { controlId: 'min', type: 'number', required: false },
        { controlId: 'max', type: 'number', required: false }
      ]
    }
    const context = {
      bindingIds: ['data'],
      defaults: { min: null, max: null },
      theme: 'light',
      locale: 'zh-Hans'
    }
    const html = `<!doctype html><html><head><style>body{padding:24px;font-family:system-ui}${css}</style></head><body><div id="filter"></div><div id="layout"></div><script>${source}</script><script>
 (async()=>{const live=xpertLiveArtifact,controls={min:null,max:null},root=document.createElement('div');root.id='display';const view=XpertComponents.mount(root,${JSON.stringify(
   config
 )});
 const extra=document.createElement('p');extra.textContent='Preserved panel';const layout=XpertComponents.mount(document.querySelector('#layout'),{kind:'tabbed-panel',title:'Tabs',slots:[{title:'Data',element:root},{title:'Notes',element:extra}],onResize:()=>view.resize()});
 const filter=XpertComponents.mount(document.querySelector('#filter'),{kind:'number-range',title:'Filter',locale:'en',onFilter:event=>{controls.min=event.value?.[0]??null;controls.max=event.value?.[1]??null;live.query('data',{...controls})}});
 live.subscribe('data',d=>{view.update(d.rows,{complete:!d.completeness?.truncated});if(view.getState().state==='error')throw Error(root.innerText);document.body.dataset.state='ready';document.body.dataset.renders=String(Number(document.body.dataset.renders??0)+1)});
 addEventListener('pagehide',()=>{view.destroy();filter.destroy();layout.destroy()});await live.ready();await live.query('data',{...controls});})();</script></body></html>`
    const dependencies = spec.requiresLibraries.map((id) =>
        libraries.find((x) => x.id === id)
      ),
      dataset = {
        rows,
        completeness: { scope: 'full_query_result', truncated: false }
      }
    const result = await validateDocument(
      { html, context, parameters, datasets: { data: dataset }, dependencies },
      browser,
      hostPath
    )
    assert.equal(
      result.ok,
      true,
      JSON.stringify({ kind, errors: result.errors })
    )
    const page = await browser.newPage({
        viewport: { width: 1200, height: 900 }
      }),
      calls = []
    await page.exposeFunction('queryFixture', (request) => {
      calls.push(request)
      return dataset
    })
    await page.setContent(
      '<iframe style="width:100%;height:850px;border:0"></iframe>'
    )
    await page.addScriptTag({ path: hostPath })
    await page.evaluate(
      ({ html, context, dependencies }) => {
        DocumentHost.installArtifactDocumentFramePolicy(document)
        window.host = DocumentHost.mountArtifactDocument(
          document.querySelector('iframe'),
          {
            html,
            context,
            dependencies,
            query: (request) => window.queryFixture(request)
          }
        )
      },
      { html, context, dependencies }
    )
    const frame = page.frameLocator('iframe')
    await frame.locator('body[data-state="ready"]').waitFor()
    await frame.getByRole('spinbutton', { name: 'From', exact: true }).fill('0')
    await frame.getByRole('spinbutton', { name: 'To', exact: true }).fill('25')
    await frame.getByRole('button', { name: 'Apply', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('iframe') !== null)
    assert.equal(calls.at(-1).controls.min, 0)
    assert.equal(calls.at(-1).controls.max, 25)
    await frame.getByRole('tab', { name: 'Notes', exact: true }).click()
    assert.equal(await frame.locator('#display').isVisible(), false)
    await frame.getByRole('tab', { name: 'Data', exact: true }).click()
    assert.equal(
      await frame.locator('#display').getAttribute('data-state'),
      'ready'
    )
    const count = calls.length,
      renders = await frame.locator('body').getAttribute('data-renders')
    await page.evaluate(() => host.refresh())
    await frame.locator('body').evaluate(
      (el, before) =>
        new Promise((resolve) => {
          if (Number(el.dataset.renders) > Number(before)) return resolve()
          const observer = new MutationObserver(() => {
            if (Number(el.dataset.renders) > Number(before)) {
              observer.disconnect()
              resolve()
            }
          })
          observer.observe(el, { attributes: true })
        }),
      renders
    )
    assert.ok(calls.length > count)
    await page.close()
    console.log(
      kind +
        ': HTML Runtime preflight, mapped fields, filter query, tabs and host refresh passed'
    )
  }
} finally {
  await browser.close()
}

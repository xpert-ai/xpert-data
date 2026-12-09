import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import {
  componentSource,
  componentPreview
} from '../scripts/component-covers.mjs'
const require = createRequire(import.meta.url),
  entries = require('../src/lib/library/catalog-blueprints.json').filter(
    (x) => x.kind === 'component'
  ),
  script = await componentSource()
const browser = await chromium.launch({ headless: true }),
  page = await browser.newPage({ viewport: { width: 1160, height: 720 } }),
  errors = []
page.on('pageerror', (e) => errors.push(e.message))
async function load(kind) {
  await page.setViewportSize({ width: 1160, height: 720 })
  await page.setContent(
    await componentPreview(
      entries.find((e) => e.key === 'component-' + kind),
      script
    )
  )
  await page.locator('#component[data-state="ready"]').waitFor()
}
try {
  for (const entry of entries) {
    const kind = entry.key.slice(10)
    await load(kind)
    assert.equal(
      await page.locator('#component h2').innerText(),
      entry.translations['zh-Hans'].title
    )
    if (['charts', 'data'].includes(entry.categories[0])) {
      assert.ok(
        (await page
          .locator(
            '#component svg, #component tbody tr, #component .xp-metric, #component .xp-rank, #component .xp-progress, #component .xp-timeline details, #component table'
          )
          .count()) > 0,
        kind
      )
      await page.evaluate(() => component.update([]))
      assert.equal(
        await page.locator('#component').getAttribute('data-state'),
        'empty'
      )
      await page.evaluate(() => component.setState('error', 'test failure'))
      assert.equal(await page.locator('#component svg').count(), 0)
      await page.evaluate(() => component.update(previewRows))
      assert.equal(
        await page.locator('#component').getAttribute('data-state'),
        'ready'
      )
      await page.evaluate(() =>
        component.update(previewRows, { complete: false })
      )
      assert.equal(
        await page.locator('#component').getAttribute('data-state'),
        'error'
      )
      await page.evaluate(() => component.update(previewRows))
    }
    await page.setViewportSize({ width: 390, height: 760 })
    await page.addStyleTag({
      content: 'body{padding:12px}.xp-component{min-height:0}'
    })
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        )
    )
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      ),
      true,
      kind + ' narrow overflow'
    )
    await page.evaluate(() => component.destroy())
    assert.equal(await page.locator('#component').innerText(), '')
  }
  await load('detail-table')
  await page
    .getByRole('searchbox', { name: '搜索已返回数据', exact: true })
    .fill('华东')
  assert.equal(await page.locator('tbody tr').count(), 7)
  await page.getByRole('button', { name: '销售额 ↕', exact: true }).click()
  const first = await page.locator('tbody tr').first().innerText()
  await page.getByRole('button', { name: '销售额 ↑', exact: true }).click()
  assert.notEqual(await page.locator('tbody tr').first().innerText(), first)
  await page
    .getByRole('combobox', { name: '冻结列数', exact: true })
    .selectOption('2')
  assert.equal(
    await page
      .locator('thead tr')
      .first()
      .evaluate(
        (row) =>
          Math.round(parseFloat(row.cells[1].style.left)) ===
          Math.round(row.cells[0].getBoundingClientRect().width)
      ),
    true
  )
  await page
    .getByRole('searchbox', { name: '搜索已返回数据', exact: true })
    .fill('')
  await page.getByRole('button', { name: '下一页' }).click()
  assert.match(await page.locator('#component').innerText(), /2\/4/)
  await load('number-range')
  await page.getByRole('spinbutton', { name: '开始', exact: true }).fill('0')
  await page.getByRole('spinbutton', { name: '结束', exact: true }).fill('-1')
  await page.getByRole('button', { name: '应用', exact: true }).click()
  assert.equal(await page.evaluate(() => events.length), 0)
  await page.getByRole('spinbutton', { name: '结束', exact: true }).fill('25')
  await page.getByRole('button', { name: '应用', exact: true }).click()
  assert.deepEqual(await page.evaluate(() => events.at(-1).value), [0, 25])
  await page.getByRole('button', { name: '清空', exact: true }).click()
  assert.equal(await page.evaluate(() => events.at(-1).value), null)
  await load('date-range')
  await page.getByRole('button', { name: '近 7 天', exact: true }).click()
  assert.deepEqual(await page.evaluate(() => events.at(-1).value), [
    '2026-12-02',
    '2026-12-08'
  ])
  await load('option-filter')
  await page.getByRole('checkbox', { name: '线上商城', exact: true }).check()
  await page.getByRole('checkbox', { name: '线下门店', exact: true }).check()
  assert.deepEqual(await page.evaluate(() => events.at(-1).value), [
    'online',
    'store'
  ])
  await load('keyword-filter')
  await page.getByRole('searchbox').fill('growth')
  await page.getByRole('searchbox').press('Enter')
  assert.equal(await page.evaluate(() => events.at(-1).value), 'growth')
  await load('segmented-filter')
  await page.getByRole('button', { name: '合作伙伴', exact: true }).focus()
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => events.at(-1).value), 'partner')
  await load('toggle-filter')
  await page.getByRole('switch').check()
  assert.equal(await page.evaluate(() => events.at(-1).value), true)
  await load('target-progress')
  assert.match(await page.locator('#component').innerText(), /114.4%/)
  await load('tabbed-panel')
  await page.evaluate(() => {
    const p = document.querySelector('[role=tabpanel]'),
      i = document.createElement('input')
    i.id = 'retain'
    i.value = 'keep'
    p.append(i)
  })
  await page.getByRole('tab', { name: '渠道明细', exact: true }).click()
  await page.getByRole('tab', { name: '经营概览', exact: true }).click()
  assert.equal(await page.locator('#retain').inputValue(), 'keep')
  await page.keyboard.press('ArrowRight')
  assert.equal(
    await page
      .getByRole('tab', { name: '渠道明细' })
      .getAttribute('aria-selected'),
    'true'
  )
  await load('analysis-note')
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  assert.equal(await page.locator('aside').isVisible(), false)
  await load('percent-stacked')
  const percentages = await page.evaluate(() => {
    const chart = echarts.getInstanceByDom(document.querySelector('.xp-chart'))
    chart.dispatchAction({ type: 'legendUnSelect', name: '线上' })
    return chart.getOption().series.map((s) => s.data[0].value)
  })
  assert.ok(Math.abs(percentages.reduce((a, b) => a + b, 0) - 100) < 0.0001)
  // Text values remain text through both DOM controls and ECharts rich-text tooltips.
  await load('ranking')
  await page.evaluate(() =>
    component.update([{ category: '<img src=x onerror=alert(1)>', value: 1 }])
  )
  assert.equal(await page.locator('#component img').count(), 0)
  assert.match(await page.locator('#component').innerText(), /<img/)
  assert.deepEqual(errors, [])
  console.log(
    '37 components: real render, empty/error recovery, completeness, narrow layouts, cleanup and representative interactions passed'
  )
} finally {
  await browser.close()
}

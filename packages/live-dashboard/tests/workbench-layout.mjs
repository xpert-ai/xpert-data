import assert from 'node:assert/strict'

// Uses the real renderer nested inside the sandboxed Workbench and an isolated draft.
export async function exerciseLayout({ page, view, renderer, state }) {
  const button = name => view.getByRole('button', { name, exact: true })
  const edit = button('编辑布局')
  const save = button('保存布局')
  const chart = renderer.locator('.react-grid-item').filter({ has: renderer.locator('[data-layout-block-id="chart:sales"]') })
  const placed = renderer.locator('.placed-view').first()
  await view.getByLabel('区域', { exact: true }).click()
  await view.getByRole('option', { name: 'west', exact: true }).click()
  await button('应用筛选').click()
  await renderer.getByRole('cell', { name: 'east', exact: true }).waitFor({ state: 'hidden' })
  await renderer.getByRole('cell', { name: 'west', exact: true }).waitFor()
  const before = await state()
  await edit.click()
  await chart.waitFor()
  const guides = renderer.locator('.layout-surface')
  const guideStyle = () => guides.evaluate(node => {
    const style = getComputedStyle(node, '::before')
    return { dots: style.backgroundImage, events: style.pointerEvents }
  })
  const idle = await guideStyle()
  assert.match(idle.dots, /radial-gradient/)
  assert.equal(idle.events, 'none')
  assert.equal(await save.isDisabled(), true)
  // Outside senders cannot stage changes, even with a copy of the active session.
  const session = await renderer.locator('html').getAttribute('data-layout-session')
  assert.ok(session)
  await page.locator('#view').evaluate((frame, session) => frame.contentWindow.postMessage({
    type: 'live-dashboard.layout', session,
    items: [{ id: 'sales', x: 0, y: 0, w: 5, h: 5 }, { id: 'details', x: 0, y: 6, w: 12, h: 6 }]
  }, '*'), session)
  await renderer.locator('html').evaluate(root => parent.postMessage({
    type: 'live-dashboard.layout', session: root.dataset.layoutSession,
    items: [{ id: 'sales', x: 0, y: 0, w: 5, h: 5 }, { id: 'unknown', x: 0, y: 6, w: 12, h: 6 }]
  }, '*'))
  assert.equal(await save.isDisabled(), true)
  const drag = async (target, dx, dy) => {
    const box = await target.boundingBox()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 12 })
    assert.notEqual((await guideStyle()).dots, idle.dots, 'Snap points highlight during drag and resize')
    await page.mouse.up()
  }
  const col = ((await chart.boundingBox()).width + 12) / 12
  await drag(chart.locator('.react-resizable-handle-se'), -4 * col, -60)
  await chart.getByText('8 × 5').waitFor()
  await drag(chart.locator('header'), 3 * col, 0)
  await renderer.getByRole('group', { name: /第 4 列/ }).waitFor()
  await chart.press('ArrowRight')
  await chart.press('Shift+ArrowDown')
  await renderer.getByRole('group', { name: /第 5 列，第 1 行，宽 8 列，高 6 行/ }).waitFor()
  await chart.press('ArrowDown') // blocked by table
  assert.equal((await state()).queries, before.queries, 'Layout editing must use the existing snapshot')
  await save.click()
  await placed.waitFor()
  assert.equal(await guides.count(), 0, 'Canvas guides are editor-only')
  const saved = await state()
  assert.equal(saved.queries, before.queries, 'Saving layout must not rerun queries or filter probes')
  assert.equal(await view.getByLabel('区域', { exact: true }).innerText(), 'west')
  assert.equal(await renderer.getByRole('cell', { name: 'east', exact: true }).count(), 0)
  assert.equal(await renderer.getByRole('cell', { name: 'west', exact: true }).count(), 1)
  assert.equal(saved.saves, before.saves + 1)
  assert.equal(saved.versions, before.versions)
  assert.deepEqual(saved.storedManifests.at(-1).layout, [
    { id: 'sales', x: 4, y: 0, w: 8, h: 6 }, { id: 'details', x: 0, y: 6, w: 12, h: 6 }
  ])
  await page.reload()
  await placed.waitFor()
  assert.equal(await placed.evaluate(node => node.style.gridColumn), '5 / span 8')
  await page.setViewportSize({ width: 375, height: 900 })
  const small = await renderer.locator('.placed-view').evaluateAll(nodes => nodes.map(node => {
    const { x, width, y, bottom } = node.getBoundingClientRect()
    return { x, width, y, bottom }
  }))
  assert.equal(small[0].x, small[1].x)
  assert.ok(small[0].width > 300 && small[0].width < 375 && small[1].y > small[0].bottom)
  await page.setViewportSize({ width: 1280, height: 900 })
  await edit.click()
  await button('恢复自动布局').click()
  await renderer.getByRole('group', { name: /区域销售额.*宽 12 列/ }).waitFor()
  await button('取消').click()
  await placed.waitFor()
  assert.equal(await placed.evaluate(node => node.style.gridColumn), '5 / span 8')
  assert.equal((await state()).saves, saved.saves)
}

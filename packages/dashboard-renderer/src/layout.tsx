import * as React from 'react'
import { GridLayout, getCompactor, getFirstCollision, useContainerWidth, type Layout } from 'react-grid-layout'
import { GripVertical } from '@xpert-ai/plugin-shadcn-ui'
import 'react-grid-layout/css/styles.css'
import { t } from './i18n'
import type { DashboardPayload, DashboardPlacement } from './protocol'

type Manifest = DashboardPayload['manifest']
type Block = Manifest['blocks'][number]
type Props = { manifest: Manifest; render: (block: Block) => React.ReactNode }
const viewId = (block: Block) => block.type === 'chart' ? block.chartId : block.tableId
const grid = { cols: 12, rowHeight: 48, margin: [12, 12], containerPadding: [0, 0], maxRows: 2000 } as const
const compactor = getCompactor(null, false, true)

// Retain deliberate whitespace. New views follow the last placed row in manifest order.
function placements(manifest: Manifest, reset: boolean) {
  const items = new Map((reset ? [] : manifest.layout ?? []).map(item => [item.id, item]))
  const pending = manifest.blocks.filter(block => !items.has(viewId(block)))
  let y = Math.max(0, ...Array.from(items.values(), item => item.y + item.h))
  for (let i = 0; i < pending.length; i++) {
    const id = viewId(pending[i])
    const pair = pending[i].type === 'chart' && pending[i + 1]?.type === 'chart'
    items.set(id, { id, x: 0, y, w: pair ? 6 : 12, h: 6 })
    if (pair) {
      const next = viewId(pending[++i])
      items.set(next, { id: next, x: 6, y, w: 6, h: 6 })
    }
    y += 6
  }
  return manifest.blocks.map(block => ({ block, ...items.get(viewId(block))! }))
}

export function DashboardLayout({ manifest, render }: Props) {
  const { layoutSession, layoutReset } = document.documentElement.dataset
  if (layoutSession) return <LayoutEditor manifest={manifest} render={render} session={layoutSession} reset={!!layoutReset}/>
  if (!manifest.layout?.length) return <main aria-label={manifest.title}>{manifest.blocks.map(render)}</main>
  // DOM order doubles as the narrow-screen reading order. No drag runtime on the read path.
  return <main aria-label={manifest.title} className="placed-grid">
    {placements(manifest, false).sort((a, b) => a.y - b.y || a.x - b.x).map(({ block, id, x, y, w, h }) =>
      <div className="placed-view" key={id} style={{ gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` }}>
        {render(block)}
      </div>)}
  </main>
}

function LayoutEditor({ manifest, render, session, reset }: Props & { session: string; reset: boolean }) {
  const { containerRef, width, mounted } = useContainerWidth()
  const [layout, setLayout] = React.useState<Layout>(() => placements(manifest, reset).map(({ id, x, y, w, h }) =>
    ({ i: id, x, y, w, h, minW: 2, minH: 3, maxH: 40 })))

  function commit(next: Layout) {
    const items: DashboardPlacement[] = next.map(({ i, x, y, w, h }) => ({ id: i, x, y, w, h }))
    if (items.every(({ id, x, y, w, h }) => layout.some(item =>
      item.i === id && item.x === x && item.y === y && item.w === w && item.h === h))) return
    setLayout(next)
    parent.postMessage({ type: 'live-dashboard.layout', session, items }, '*')
  }

  function move(event: React.KeyboardEvent, id: string) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy) return
    event.preventDefault()
    const item = layout.find(item => item.i === id)!
    const next = event.shiftKey ? { ...item, w: item.w + dx, h: item.h + dy } : { ...item, x: item.x + dx, y: item.y + dy }
    if (next.x < 0 || next.y < 0 || next.w < 2 || next.h < 3 || next.h > 40 ||
        next.x + next.w > grid.cols || next.y + next.h > grid.maxRows || getFirstCollision(layout, next)) return
    commit(layout.map(value => value.i === id ? next : value))
  }

  const titles = new Map([...manifest.charts, ...manifest.tables].map(view => [view.id, view.title]))
  return <main className="layout-editor" aria-label={manifest.title}>
    <div className="layout-surface" ref={containerRef as React.RefObject<HTMLDivElement>}>
      {mounted && <GridLayout width={width} layout={layout} gridConfig={grid} compactor={compactor}
        dragConfig={{ handle: 'header, .layout-grip' }} resizeConfig={{ handles: ['se'] }} onLayoutChange={commit}>
        {manifest.blocks.map(block => {
          const id = viewId(block)
          const item = layout.find(item => item.i === id)!
          const title = titles.get(id) ?? id
          return <div key={id} tabIndex={0} role="group" aria-label={t('placement', { title, x: item.x + 1, y: item.y + 1, w: item.w, h: item.h })}
            onKeyDown={event => move(event, id)}>
            <GripVertical className="layout-grip" aria-hidden="true"/>
            <span className="layout-size" aria-hidden="true">{item.w} × {item.h}</span>
            {render(block)}
          </div>
        })}
      </GridLayout>}
    </div>
  </main>
}

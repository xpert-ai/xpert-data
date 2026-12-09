import * as React from 'react'
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@xpert-ai/plugin-shadcn-ui'

export function DataLibraryLayout({ sidebar, children, resizeLabel }: { sidebar: React.ReactNode; children: React.ReactNode; resizeLabel: string }) {
  const root = React.useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = React.useState(window.innerWidth <= 700)
  React.useEffect(() => {
    if (!root.current) return
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width <= 700))
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  return <div ref={root} className="data-library-body">
    <ResizablePanelGroup orientation={narrow ? 'vertical' : 'horizontal'} disabled={narrow}>
      <ResizablePanel id="data-sidebar" defaultSize={narrow ? 180 : 260} minSize={narrow ? 140 : 180} maxSize={narrow ? 230 : 480} groupResizeBehavior="preserve-pixel-size">{sidebar}</ResizablePanel>
      <ResizableHandle aria-label={resizeLabel} className={narrow ? 'hidden' : 'data-library-resize'} withHandle/>
      <ResizablePanel id="data-content" minSize={narrow ? 180 : 280}>{children}</ResizablePanel>
    </ResizablePanelGroup>
  </div>
}

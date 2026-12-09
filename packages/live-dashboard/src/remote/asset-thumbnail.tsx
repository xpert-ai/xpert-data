import * as React from 'react'
import { ChartNoAxesCombined } from '@xpert-ai/plugin-shadcn-ui'
import { thumbnailResultSchema, type ThumbnailInput, type ThumbnailResult } from '../lib/thumbnail.schema'
import { captureViewScope } from './bridge'
import { libraryAction } from './library-gateway'
import { pickerCacheRevision, readPickerCache, requestPickerPage, subscribePickerCache } from './picker-cache'

// Bound screenshot requests separately from normal metadata reads. Hidden/list cards do no work.
let active = 0
const waiting: Array<() => void> = []
async function loadPreview(input: ThumbnailInput) {
  const assertCurrent = captureViewScope(), revision = pickerCacheRevision()
  if (active >= 2) await new Promise<void>(resolve => waiting.push(resolve))
  else ++active
  try {
    const deadline = Date.now() + 125000
    while (Date.now() < deadline) {
      assertCurrent()
      if (revision !== pickerCacheRevision()) throw Error('Preview context changed')
      const result = await libraryAction('dashboard-thumbnail', input, thumbnailResultSchema)
      if (result.status !== 'pending') return result
      await new Promise(resolve => window.setTimeout(resolve, 1500))
    }
    return { status: 'unavailable' as const }
  } finally { const next = waiting.shift(); if (next) next(); else --active }
}

export function AssetThumbnail({ input, label, pending, unavailable }: { input: ThumbnailInput; label: string; pending: string; unavailable: string }) {
  const element = React.useRef<HTMLSpanElement>(null)
  const revision = React.useSyncExternalStore(subscribePickerCache, pickerCacheRevision, pickerCacheRevision)
  const key = `asset-preview:${JSON.stringify(input)}`
  const [result, setResult] = React.useState<ThumbnailResult>({ status: 'pending' })
  React.useEffect(() => {
    let disposed = false
    const cached = readPickerCache<ThumbnailResult>(key)?.value
    setResult(cached ?? { status: 'pending' })
    if (cached) return
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      void requestPickerPage(key, () => loadPreview(input)).then(value => { if (!disposed) setResult(value) })
        .catch(() => { if (!disposed) setResult({ status: 'unavailable' }) })
    }, { rootMargin: '80px' })
    if (element.current) observer.observe(element.current)
    return () => { disposed = true; observer.disconnect() }
  }, [key, revision])
  return <span ref={element} className="asset-thumbnail" data-status={result.status} title={result.status === 'ready' ? label : result.status === 'pending' ? pending : unavailable}>
    {result.status === 'ready' ? <img src={result.image} alt={label} loading="lazy" decoding="async" onError={() => setResult({ status: 'unavailable' })}/>
      : <><ChartNoAxesCombined aria-hidden="true"/><span>{result.status === 'pending' ? pending : unavailable}</span></>}
  </span>
}

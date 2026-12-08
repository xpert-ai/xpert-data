import * as React from 'react'
import { z } from 'zod/v3'
import { requestHost } from './bridge'
import { readPickerCache, writePickerCache, requestPickerPage, subscribePickerCache, pickerCacheRevision } from './picker-cache'

/** Search has its own cached server query. Later pages append, with stale replies discarded. */
export function usePickerItems<T extends { items: object[]; page: number; hasMore: boolean }>(
  actionKey: string, schema: z.ZodType<T>, itemKey: (item: T['items'][number]) => string, projectId?: string
) {
  type Item = T['items'][number]
  const [search, setSearch] = React.useState('')
  const key = JSON.stringify([actionKey, projectId, search])
  const cacheRevision = React.useSyncExternalStore(subscribePickerCache, pickerCacheRevision, pickerCacheRevision)
  const cacheKey = `items:${key}`
  const empty = { key, items: [] as Item[], page: 0, hasMore: true, data: null as T | null, loading: true, failed: false }
  const [state, setState] = React.useState(() => readPickerCache<typeof empty>(cacheKey)?.value ?? empty)
  const epoch = React.useRef(0), pending = React.useRef(false), sentinel = React.useRef<HTMLDivElement>(null)
  const fetchPage = React.useCallback(async (page: number, generation: number) => {
    try {
      const requestRevision = pickerCacheRevision()
      const data = await requestPickerPage(`page:${key}:${page}`, async () => {
        const response = await requestHost('executeAction', { actionKey, input: { search, page, ...(projectId ? { projectId } : {}) } })
        return schema.parse(z.object({ success: z.literal(true), data: z.unknown() }).parse(response).data)
      })
      if (generation !== epoch.current || requestRevision !== pickerCacheRevision()) return
      setState(previous => {
        if (requestRevision !== pickerCacheRevision()) return previous
        const items = page === 1 ? [] : previous.items
        const seen = new Set(items.map(itemKey))
        const next = { key, items: [...items, ...data.items.filter(item => !seen.has(itemKey(item)))], page: data.page,
          hasMore: data.hasMore, data, loading: false, failed: false }
        writePickerCache(cacheKey, next)
        return next
      })
    } catch {
      if (generation === epoch.current) setState(previous => ({ ...previous, ...(page === 1 ? { items: [], data: null, page: 0 } : {}), loading: false, failed: true }))
    } finally { if (generation === epoch.current) pending.current = false }
  }, [actionKey, schema, itemKey, projectId, search, key, cacheKey])
  React.useEffect(() => {
    const generation = ++epoch.current
    const cached = readPickerCache<typeof empty>(cacheKey)
    pending.current = !cached
    setState(cached?.value ?? empty)
    if (cached) return () => { ++epoch.current }
    const timer = window.setTimeout(() => void fetchPage(1, generation), search ? 200 : 80)
    return () => { ++epoch.current; window.clearTimeout(timer) }
  }, [key, fetchPage, cacheRevision])
  const loadMore = React.useCallback((retry = false) => {
    if (state.key !== key || pending.current || !state.hasMore || state.failed && !retry) return
    pending.current = true
    setState(previous => ({ ...previous, loading: true, failed: false }))
    void fetchPage(state.page + 1, epoch.current)
  }, [state.key, state.page, state.hasMore, state.failed, key, fetchPage])
  React.useEffect(() => {
    if (!sentinel.current || !state.hasMore || state.loading || state.failed || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) loadMore() }, { rootMargin: '0px 0px 24px 0px' })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [state.hasMore, state.loading, state.failed, loadMore])
  return { ...state, items: state.key === key ? state.items : [], search, setSearch, sentinel, retry: () => loadMore(true),
    onScroll: (event: React.UIEvent<HTMLDivElement>) => {
      const list = event.currentTarget
      if (list.scrollHeight - list.scrollTop - list.clientHeight < 24) loadMore()
    } }
}

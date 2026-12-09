import * as React from 'react'
import { z } from 'zod/v3'
import { requestHost } from './bridge'
import { pickerCacheRevision, readPickerCache, requestPickerPage, subscribePickerCache, writePickerCache } from './picker-cache'

/** Per-scope memory cache. Layout changes and opening documents never reload an unchanged page. */
export function useAssetPage<T extends { items: object[]; page: number; hasMore: boolean }>(
  actionKey: string, schema: z.ZodType<T>, input: { search: string; path?: string }, enabled = true
) {
  const revision = React.useSyncExternalStore(subscribePickerCache, pickerCacheRevision, pickerCacheRevision)
  const key = JSON.stringify([actionKey, input]), generation = React.useRef(0), pending = React.useRef(false)
  const empty = { key, items: [] as T['items'], page: 0, hasMore: false, loading: enabled, failed: false }
  const [state, setState] = React.useState(empty)
  const fetchPage = React.useCallback(async (page: number, epoch: number) => {
    const cacheRevision = pickerCacheRevision()
    pending.current = true
    setState(old => ({ ...old, loading: true, failed: false }))
    try {
      const response = await requestPickerPage(`asset-page:${key}:${page}`, async () => {
        const result = await requestHost('executeAction', { actionKey, input: { ...input, page } })
        return schema.parse(z.object({ success: z.literal(true), data: z.unknown() }).parse(result).data)
      })
      if (epoch !== generation.current || cacheRevision !== pickerCacheRevision()) return
      setState(old => {
        const next = { key, items: (page === 1 ? response.items : [...old.items, ...response.items]) as T['items'], page, hasMore: response.hasMore, loading: false, failed: false }
        writePickerCache(`asset-list:${key}`, next)
        return next
      })
    } catch {
      if (epoch === generation.current) setState(old => ({ ...old, loading: false, failed: true }))
    } finally { if (epoch === generation.current) pending.current = false }
  }, [key, schema])
  React.useEffect(() => {
    const epoch = ++generation.current
    pending.current = false
    const cached = enabled ? readPickerCache<typeof empty>(`asset-list:${key}`) : undefined
    setState(cached?.value ?? empty)
    const timer = enabled && !cached ? window.setTimeout(() => void fetchPage(1, epoch), input.search ? 200 : 0) : undefined
    return () => { ++generation.current; window.clearTimeout(timer) }
  }, [key, enabled, revision, fetchPage])
  return { ...(enabled && state.key === key ? state : empty), loadMore: () => {
    if (!pending.current && enabled) void fetchPage(state.page + 1, generation.current)
  } }
}

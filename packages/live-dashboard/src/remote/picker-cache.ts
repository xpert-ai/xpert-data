// Each remote iframe owns its cache. The bridge clears it before changing actor/Project scope.
const LIMIT = 64
const entries = new Map<string, { value: unknown }>()
const pending = new Map<string, Promise<unknown>>()
const listeners = new Set<() => void>()
let revision = 0

export function readPickerCache<T>(key: string): { value: T } | undefined {
  const entry = entries.get(key)
  if (!entry) return
  entries.delete(key); entries.set(key, entry)
  return { value: entry.value as T }
}
export function writePickerCache<T>(key: string, value: T) {
  entries.delete(key); entries.set(key, { value })
  while (entries.size > LIMIT) entries.delete(entries.keys().next().value!)
}
export function invalidatePickerCache() {
  ++revision; entries.clear(); pending.clear()
  listeners.forEach(listener => listener())
}
export const subscribePickerCache = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const pickerCacheRevision = () => revision

/** Share an in-flight request across a close/reopen, without accepting late replies from an invalidated scope. */
export function requestPickerPage<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = readPickerCache<T>(key)
  if (cached) return Promise.resolve(cached.value)
  const existing = pending.get(key)
  if (existing) return existing as Promise<T>
  const generation = revision
  const request = load().then(value => {
    if (generation !== revision) throw new Error('Picker context changed')
    writePickerCache(key, value)
    return value
  }).finally(() => { if (pending.get(key) === request) pending.delete(key) })
  pending.set(key, request)
  return request
}

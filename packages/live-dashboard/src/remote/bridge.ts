import { z } from 'zod/v3'
import { invalidatePickerCache } from './picker-cache'
import { installShadcnThemeVars } from '@xpert-ai/plugin-shadcn-ui/theme'
import { dashboardNavigationTargetSchema, type DashboardNavigationTarget } from '../lib/dashboard-navigation'
import type { WorkbenchNavigationOpenPayload } from '@xpert-ai/contracts'
import { createdDashboard, DASHBOARD_MUTATION_TOOLS } from '../lib/dashboard-receipt'

const runtimeScopeSchema = z.object({ projectId: z.string().nullable().optional(), conversationId: z.string().nullable().optional() })
export type ViewScopeChange = { previous?: z.infer<typeof runtimeScopeSchema>; current?: z.infer<typeof runtimeScopeSchema> }
const envelope = z.object({ channel: z.literal('xpertai.remote_component'), protocolVersion: z.literal(1),
  type: z.string(), surface: z.literal('workbench').optional(), visible: z.boolean().optional(), scopeRevision: z.number().optional(), kind: z.string().optional(), resourceId: z.string().optional(), instanceId: z.string().optional(), requestId: z.string().optional(), locale: z.string().optional(),
  initialQuery: z.unknown(), data: z.unknown(), result: z.unknown(), message: z.string().optional(), runtimeScope: runtimeScopeSchema.optional(),
  event: z.object({ type: z.string(), toolName: z.string().optional(), data: z.object({ output: z.unknown(), revision: z.number().int().nonnegative().optional(), runtimeScope: runtimeScopeSchema.optional() }).optional() }).optional(),
  theme: z.object({ mode: z.string().optional(), density: z.enum(['default', 'compact']).optional(), tokens: z.record(z.union([z.string(), z.number()])).optional() }).optional()
})
let instanceId: string | undefined
let scopeRevision: number | undefined
/** Capture before a multi-request handoff so a late result cannot write into a new conversation. */
export function captureViewScope() {
  const capturedInstance = instanceId, capturedRevision = scopeRevision
  return () => {
    if (capturedInstance !== instanceId || capturedRevision !== scopeRevision) throw new Error('Context changed')
  }
}
let initialQuery: unknown
let workbenchPresentation = false
export const isWorkbenchPresentation = () => workbenchPresentation
let hostVisible = true
// A hidden Workbench tab may keep its iframe mounted. Page Visibility alone
// cannot detect that state; the scoped host visibility message is authoritative.
export const isViewVisible = () => hostVisible && !document.hidden
const editors = new Set<(resourceId: string) => boolean>()
export const onPrepareClose = (listener: (resourceId: string) => boolean) => { editors.add(listener); return () => { editors.delete(listener) } }
function clearPending() { invalidatePickerCache(); for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Context changed')) }; pending.clear() }
let sequence = 0
const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer?: number }>()
function post(type: string, body: object = {}) { window.parent.postMessage({ channel: 'xpertai.remote_component', protocolVersion: 1, instanceId, scopeRevision, type, ...body }, '*') }
/** Public navigation is reflected in every init; tool receipts separately invalidate saved content. */
export function startBridge(onReady: (locale: string, initialQuery: unknown) => void, onCreated: (artifactId: string) => void, onScopeReset: (change?: ViewScopeChange) => void = () => undefined, onVisible: () => void = () => undefined) {
  let lastCreatedVersion: string | undefined
  let runtimeScope: ViewScopeChange['current']
  function resetScope(current: ViewScopeChange['current']) {
    const previous = runtimeScope
    runtimeScope = current
    onScopeReset({ previous, current })
  }
  const listener = (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent) return
    const parsed = envelope.safeParse(event.data); if (!parsed.success) return
    const message = parsed.data
    if (message.type === 'init') {
      if (instanceId && message.instanceId !== instanceId) return
      if (scopeRevision !== undefined && message.scopeRevision !== undefined && message.scopeRevision < scopeRevision) return
      if (scopeRevision !== message.scopeRevision) { clearPending(); lastCreatedVersion = undefined; resetScope(message.runtimeScope) }
      runtimeScope = message.runtimeScope
      instanceId = message.instanceId; scopeRevision = message.scopeRevision; initialQuery = message.initialQuery
      workbenchPresentation = message.surface === 'workbench'
      hostVisible = message.visible ?? true
      document.documentElement.classList.toggle('dark', message.theme?.mode === 'dark')
      for (const [key, value] of Object.entries(message.theme?.tokens ?? {})) {
        const property = key.startsWith('--') ? key : `--xui-${key.replace(/[._]/g, '-').replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)}`
        document.documentElement.style.setProperty(property, String(value))
      }
      installShadcnThemeVars({ density: message.theme?.density ?? 'compact' })
      onReady(message.locale ?? 'en-US', message.initialQuery); return
    }
    if (message.type === 'hostEvent' && instanceId && message.instanceId === instanceId && message.event?.type === 'view.context.changed') {
      const revision = message.event.data?.revision
      if (revision !== undefined && revision > (scopeRevision ?? -1)) {
        clearPending(); scopeRevision = revision; lastCreatedVersion = undefined; resetScope(message.event.data?.runtimeScope)
        // The host invalidates a mounted view with a context event, not another
        // init. Re-handshake to load the current project/query after resetting.
        post('ready')
      }
      return
    }
    if (!instanceId || message.instanceId !== instanceId || message.scopeRevision !== scopeRevision && message.type !== 'error') return
    if (message.type === 'visibility') {
      const wasVisible = hostVisible
      hostVisible = message.visible === true
      // Returning to a mounted tab does not change its data. Keep cached pages
      // and in-flight reads; mutations, explicit refresh and scope changes invalidate them.
      if (hostVisible && !wasVisible) onVisible()
      return
    }
    if (message.type === 'editorEvent' && message.kind === 'prepareClose' && message.resourceId && message.requestId) { post('closePrepared', { requestId: message.requestId, ready: [...editors].every(listener => listener(message.resourceId!)) }); return }
    if (message.type === 'hostEvent' && message.event?.type === 'assistant.tool.completed' && DASHBOARD_MUTATION_TOOLS.includes(message.event.toolName ?? '')) {
      const receipt = createdDashboard(message.event.data?.output)
      if (receipt && `${receipt.artifactId}:${receipt.draftRevision}` !== lastCreatedVersion) {
        invalidatePickerCache()
        lastCreatedVersion = `${receipt.artifactId}:${receipt.draftRevision}`
        onCreated(receipt.artifactId)
      }
      return
    }
    if (!message.requestId) return
    const request = pending.get(message.requestId); if (!request) return
    pending.delete(message.requestId); clearTimeout(request.timer)
    if (message.type === 'error') request.reject(new Error(message.message ?? 'Request failed'))
    else request.resolve(message.data ?? message.result)
  }
  window.addEventListener('message', listener); post('ready')
  return () => { window.removeEventListener('message', listener); for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('View closed')) }; pending.clear() }
}
const pickerMutations = new Set(['save', 'save-status', 'save-wait', 'publish', 'restore-version', 'delete', 'import-commit', 'share', 'revoke-share'])
export function requestHost(type: 'requestData' | 'executeAction' | 'invokeClientCommand' | 'executeFileAction' | 'requestFileAccess', body: object, options: { timeoutMs?: number } = {}): Promise<unknown> {
  if (!instanceId) return Promise.reject(new Error('View is not connected'))
  const requestId = `dashboard-${++sequence}`
  return new Promise<unknown>((resolve, reject) => {
    const timeoutMs = options.timeoutMs ?? 270000
    const timer = timeoutMs === 0 ? undefined : window.setTimeout(() => { pending.delete(requestId); reject(new Error('Request timed out')) }, timeoutMs)
    pending.set(requestId, { resolve, reject, timer }); post(type, { requestId, ...body })
  }).then(result => {
    if (type === 'executeAction' && 'actionKey' in body && pickerMutations.has(String(body.actionKey)) &&
      z.object({ success: z.literal(true) }).safeParse(result).success) invalidatePickerCache()
    return result
  })
}
export function selectDashboard(target: { artifactId: string; versionId?: string; draftRevision?: number } | null) {
  if (!isViewVisible()) return Promise.resolve({ success: true })
  return requestHost('invokeClientCommand', { commandKey: 'assistant.context.set',
    payload: { key: 'live_dashboard', context: target ? { schemaVersion: 1, ...target } : { schemaVersion: 1, mode: 'new' } } })
}

export async function navigateDashboard(target: DashboardNavigationTarget | undefined, artifactId?: string, versionId?: string, mode?: 'published' | 'draft') {
  const destination = dashboardNavigationTargetSchema.parse(target)
  const current = z.object({ selectionId: z.string().optional(), parameters: z.object({ contentId: z.string().uuid().optional(), contentProvider: z.string().optional(), contentTitle: z.string().optional(), contentEditor: z.string().optional() }).optional() }).safeParse(initialQuery)
  let parameters: Record<string, unknown> = {}
  if (artifactId && current.success && current.data.parameters?.contentId) {
    if (current.data.selectionId === artifactId) parameters = { ...current.data.parameters }
    else {
      const resolved = await requestHost('invokeClientCommand', { commandKey: 'workbench.content.resolve', payload: { providerKey: 'live-dashboard.content', resourceId: artifactId } })
      parameters = z.object({ success: z.literal(true), navigation: z.object({ parameters: z.record(z.unknown()).optional() }) }).parse(resolved).navigation.parameters ?? {}
    }
  }
  return requestHost('invokeClientCommand', { commandKey: 'workbench.navigation.open', payload: {
    ...destination, ...(artifactId ? { selectionId: artifactId } : {}), parameters: { ...parameters, ...(mode ? { mode } : {}), ...(versionId ? { versionId } : {}), ...(!artifactId ? { newDashboard: true } : {}) }
  } satisfies WorkbenchNavigationOpenPayload })
}

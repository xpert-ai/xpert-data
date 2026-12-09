import { z } from 'zod/v3'
import { WORKBENCH_NAVIGATION_OPEN_COMMAND, type WorkbenchNavigationOpenPayload } from '@xpert-ai/contracts'
import type { LibraryPage } from '../lib/library.schema'
import { requestHost, captureViewScope } from './bridge'
import { taskDraftV2Schema } from '../lib/library/execution-contract'
import { resourceV2Schema } from '../lib/library/resource-contract'
import type { DirectoryItem } from '../lib/library/directory-contract'
import type { messages } from './i18n'
import { databaseTypesSchema } from '../lib/data-source.schema'

export async function libraryAction<T>(actionKey: string, input: object, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T> {
  const result = z.object({ success: z.literal(true), data: z.unknown() }).parse(await requestHost('executeAction', { actionKey, input }))
  return schema.parse(result.data)
}

export async function libraryCommand(commandKey: string, payload: object) {
  const result = z.object({ success: z.boolean(), message: z.string().optional(), code: z.string().optional() }).parse(await requestHost('invokeClientCommand', { commandKey, payload }))
  if (!result.success) throw new Error(result.message ?? result.code ?? 'DASHBOARD_NAVIGATION_FAILED')
}

export function openLibrary(page: LibraryPage, parameters: NonNullable<WorkbenchNavigationOpenPayload & { target: 'workbench.view' }>['parameters'] = {}) {
  return libraryCommand(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: 'workbench.view', viewKey: `live-dashboard-library__${page}`, parameters } satisfies WorkbenchNavigationOpenPayload)
}

export async function useResourceTask(target: string | { builtinKey: string }, requestId: string) {
  const assertCurrent = captureViewScope()
  const draft = typeof target === 'string'
    ? await libraryAction('resource-prepare-task', { releaseId: target, requestId }, taskDraftV2Schema)
    : await libraryAction('resource-prepare-builtin-task', { key: target.builtinKey, requestId }, taskDraftV2Schema)
  assertCurrent()
  await libraryCommand('assistant.composer.insert', draft)
}

/** Prepare the selected template directly in the composer; never send or choose private data implicitly. */
export async function useResourceTemplate(item: DirectoryItem, requestId: string, t: ReturnType<typeof messages>) {
  const assertCurrent = captureViewScope()
  let draft: z.infer<typeof taskDraftV2Schema>
  if (item.builtinKey) {
    draft = await libraryAction('resource-prepare-builtin-template', { key: item.builtinKey, requestId, title: item.title }, taskDraftV2Schema)
    draft.text = t.v2TemplatePrompt.replace('{title}', item.title) + '\n' + t.templateDemoHint
  } else {
    const { document } = await libraryAction('resource-open', { releaseId: item.releaseId }, z.object({ document: resourceV2Schema }))
    if (document.kind !== 'analysis-template') throw new Error('LIBRARY_TEMPLATE_REQUIRED')
    // Imported templates have no default data binding. Give the assistant their exact input contract;
    // data selection stays in the conversation instead of a second configuration dialog.
    draft = { text: t.templateCustomPrompt.replace('{title}', item.title) + '\n\n' + JSON.stringify({
      tool: 'dashboard_instantiate_template', releaseId: item.releaseId, requestId, title: item.title,
      inputSlots: document.content.inputSlots, parameters: document.content.parameters, requirements: document.content.requirements
    }, null, 2), workspaceFiles: [], skillNames: ['live-dashboard'] }
  }
  assertCurrent()
  await libraryCommand('assistant.composer.insert', draft)
}

export async function useResourceTheme(item: DirectoryItem, requestId: string, t: ReturnType<typeof messages>) {
  const assertCurrent = captureViewScope()
  const draft = await libraryAction('resource-prepare-theme', {
    ...(item.builtinKey ? { key: item.builtinKey } : { releaseId: item.releaseId }), requestId
  }, taskDraftV2Schema)
  draft.text = t.themeUsePrompt.replace('{title}', item.title)
  assertCurrent()
  await libraryCommand('assistant.composer.insert', draft)
}

export async function useResourceComponent(item: DirectoryItem, requestId: string, t: ReturnType<typeof messages>) {
  const assertCurrent = captureViewScope()
  const draft = await libraryAction('resource-prepare-component', {
    ...(item.builtinKey ? { key: item.builtinKey } : { releaseId: item.releaseId }), requestId
  }, taskDraftV2Schema)
  draft.text = t.componentUsePrompt.replace('{title}', item.title)
  assertCurrent()
  await libraryCommand('assistant.composer.insert', draft)
}

/** Host-owned forms handle credentials, testing and persistence; the iframe receives only a receipt. */
export async function databaseConnectionTypes() {
  const current = captureViewScope()
  const result = z.discriminatedUnion('success', [z.object({ success: z.literal(true), items: databaseTypesSchema }), z.object({ success: z.literal(false), message: z.string().optional(), code: z.string().optional() })]).parse(await requestHost('invokeClientCommand', { commandKey: 'platform.data-source.types', payload: {} }))
  current()
  if (!result.success) throw new Error(result.message ?? result.code ?? 'DATA_CONNECTION_TYPES_UNAVAILABLE')
  return result.items
}

export async function manageDatabaseConnection(dataSourceId?: string, typeId?: string) {
  const assertCurrent = captureViewScope()
  const result = z.discriminatedUnion('success', [
    z.object({ success: z.literal(false), code: z.string().optional(), message: z.string().optional() }),
    z.object({ success: z.literal(true), status: z.enum(['created', 'updated', 'cancelled']), dataSourceId: z.string().uuid().optional() })
  ]).parse(await requestHost('invokeClientCommand', {
    commandKey: dataSourceId ? 'platform.data-source.edit' : 'platform.data-source.create',
    payload: dataSourceId ? { dataSourceId } : typeId ? { typeId } : {}
  }, { timeoutMs: 0 }))
  assertCurrent()
  if (!result.success) throw new Error(result.message ?? result.code ?? 'DATA_CONNECTION_FAILED')
  if (result.status !== 'cancelled' && !result.dataSourceId) throw new Error('DATA_CONNECTION_RECEIPT_INVALID')
  return result
}

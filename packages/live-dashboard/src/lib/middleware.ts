import { copy, dashboardLocale } from './i18n'
import { EXAMPLE_SOURCE_GUIDANCE, exampleSummaryQuery } from './bundled-example-source'
import { AnalysisEvidenceService, captureEvidenceSchema } from './evidence/evidence.service'
import { AnalysisEvidenceTransfers } from './evidence/evidence-transfers'
import { evidenceConvertSchema } from './evidence/evidence-view.provider'
import { createAnalysisSceneTool, ANALYSIS_SCENE_GUIDANCE } from './analysis-scene-tool'
import { Optional } from '@nestjs/common'
import { DashboardSaveRequests, saveRequestSchema, waitSaveRequestSchema } from './save-requests'
import { boundedMap } from './bounded-map'
import { dashboardProjectTools, dashboardRuntimeContext } from './runtime-context'
import { createDefinitionTools, DEFINITION_GUIDANCE } from './definition-tools'
import { sameAnalyticsResource } from './analytics-source'
import { analyticsSourceKey } from '@xpert-ai/plugin-sdk/analytics'
import { Command } from '@langchain/langgraph'
import { AIMessage, SystemMessage } from '@langchain/core/messages'
import { tool } from '@langchain/core/tools'
import type { RunnableConfig } from '@langchain/core/runnables'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod/v3'
import type { AnalyticsBinding, AnalyticsDiscoveryResult, AnalyticsValue, JsonSchemaObjectType, TAgentMiddlewareMeta, XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { AgentMiddlewareStrategy, RequestContext, validateAnalyticsPayload, workspaceFileMutationPath, WorkspaceFilesRuntimeCapability, analyticsBindingSchema, type AgentMiddleware, type IAgentMiddlewareStrategy, type IAgentMiddlewareContext } from '@xpert-ai/plugin-sdk'
import { artifactDocumentHtml, type ArtifactDocumentDependencyLock } from '@xpert-ai/plugin-sdk/artifact-document'
import { bundledLibraries, libraryLocks } from './document-libraries'
import { DASHBOARD_NETWORK_POLICY } from './document-network'
import { discoverToolSchema, previewToolSchema, createToolSchema, createHtmlToolSchema, htmlPathSchema, fromAgentBinding, parseObjectJson } from './agent.schema'
import { HTML_CHART_RESIZE, HTML_DASHBOARD_GUIDANCE, HTML_DECIMAL_GUIDANCE, HTML_FILTER_OPTIONS, HTML_QUERY_ROUNDS, HTML_SAVE_GUIDANCE, HTML_SUBSCRIPTION_CONTRACT } from './html-guidance'
import { DashboardService } from './dashboard.service'
import { dashboardSchema, type DashboardManifest } from './dashboard.schema'
import { FEATURE } from './view.provider'
import { createEditingTools, dashboardContextSchema, EDITING_GUIDANCE } from './editing'
import { dashboardStateSchema, editingSession, selectionFromConfig } from './editing-session'
import { createdDashboard, DASHBOARD_MUTATION_TOOLS } from './dashboard-receipt'
import { createFilterEvidence, filterTestSchema } from './filter-evidence'
import { dashboardSaveEvidence } from './save-evidence'
import { dashboardDelivery } from './dashboard-delivery'
import { emitDashboardCard } from './resource-card'
import { dashboardIcon } from './dashboard-icon'
import { createPreviewRetryGuard } from './preview-retry'
import { PREPARE_GUIDANCE, preparationReceipt, queryPreparation } from './query-preparation'
import { dashboardPromptWorkflows } from './prompt-workflows'
import { parseJsonInput } from './json-input'

const middlewareOptionsSchema = z.object({ allowedFinalProviders: z.array(z.string().min(1)).min(1).max(20).optional(),
  maxModelCalls: z.number().int().min(1).max(64).default(24) }).strict().default({})
const providerOptionSchema = {
  type: 'string',
  'x-ui': { component: 'remoteSelect', selectUrl: '/api/live-dashboard/provider-options' }
} satisfies JsonSchemaObjectType['properties'][string]

export const DASHBOARD_GUIDANCE = `When asked which dashboards are available, use platform resource_search with typeId "xpert.live-dashboard" and omit query to enumerate this conversation's Project content and accepted group shares. Follow nextCursor until null; dashboard_list only lists dashboards authored in the current Project and an empty result does not mean there are no shared dashboards. ResourceAssistant must be enabled for discovery and navigation; if absent, explain that capability is unavailable rather than declaring the shared directory empty. When the user asks to open, show or display an existing dashboard, prefer the platform resource_open tool with the requested title. It opens the authorized Workbench resource or asks the user to select a match. In groups it uses accepted shared references; never switch to the source Project or use dashboard_open merely to show a shared dashboard. dashboard_open reads source content for editing and may prepare an editing file; it is not the UI navigation tool. For library examples and analysis templates, read the live-dashboard skill and the attached reference files. Author a new HTML file based on the request and verified fields, then save it with dashboard_create_html. For a new independent dashboard, use a new unused HTML file path. An existing filename or matching title is not authorization to edit another Artifact; do not switch from creation to dashboard_open/update because a file already exists. For a new dashboard using an existing governed source, call dashboard_list_sources before searching raw files, reading old scripts or creating transformations. Named governed sources may already provide the required query; inspect their provider contracts first. File-backed sources do not imply that a script must be written. For creating or editing live dashboards, read live-dashboard using the exact SKILL.md path in the Available Skills list. Read relevant references relative to that entry. If the skill is absent, report it as unavailable; never construct a path from the skill name. Use SandboxFile tools for all source-file authoring; HTML alone is not a saved dashboard. Follow preview.validation.checks immediately before authoring HTML; each suggestedCall must actually succeed. Business definitions, real data previews and nullable-filter tests are required before saving new or changed Bindings. Do not invent business data or substitute a different metric without agreement. Report completion only from a successful dashboard_create/dashboard_create_html/dashboard_update draft receipt. Human publication is separate. Successful create, update and open tools emit a chat resource card automatically; resourceCard.status reports emission. Its Open button selects the exact dashboard in Workbench. Never fabricate a link, call present_files for dashboard HTML, or output card JSON as text. If card delivery is unavailable, report the saved receipt and use the Workbench picker.`

@AgentMiddlewareStrategy('LiveDashboard')
export class DashboardMiddleware implements IAgentMiddlewareStrategy {
  readonly meta: TAgentMiddlewareMeta = {
    name: 'LiveDashboard', label: copy('capability.label'),
    description: copy('middleware.description'),
    get slashCommands() { return dashboardPromptWorkflows(dashboardLocale(RequestContext.getLanguageCode())) },
    // Tools inherit this self-contained icon through the platform middleware metadata.
    icon: dashboardIcon, features: [FEATURE], configSchema: { type: 'object', properties: {
      maxModelCalls: { type: 'integer', minimum: 1, maximum: 64, default: 24,
        title: copy('middleware.limit'),
        description: copy('middleware.limitHelp') },
      allowedFinalProviders: { type: 'array', minItems: 1, maxItems: 20, items: providerOptionSchema, title: copy('middleware.providers'),
        description: copy('middleware.providersHelp') }
    }, additionalProperties: false }
  }
  constructor(private readonly service: DashboardService, @Optional() private readonly saveRequests?: DashboardSaveRequests,
    @Optional() private readonly evidenceSnapshots?: AnalysisEvidenceService, @Optional() private readonly evidenceTransfers?: AnalysisEvidenceTransfers) {}
  createMiddleware(_options: unknown, context: IAgentMiddlewareContext): AgentMiddleware {
    const runId = randomUUID()
    const options = middlewareOptionsSchema.parse(_options)
    if (!context.xpertId) throw new Error('DASHBOARD_ASSISTANT_REQUIRED')
    const scope = dashboardRuntimeContext(context)
    const editing = editingSession({ ...context, tenantId: scope.tenantId, organizationId: scope.organizationId, userId: scope.userId })
    // Evidence belongs to this run and actor, never a process-wide cache of business data.
    const discovered = new Map<string, AnalyticsDiscoveryResult['queryContract']>(), previews = new Map<string, AnalyticsBinding>()
    const discovering = new Map<string, Promise<AnalyticsDiscoveryResult['queryContract']>>()
    const exampleSources = new Map<string, string | undefined>()
    const exampleQueries = new Map<string, AnalyticsBinding>()
    let listedSources: Awaited<ReturnType<DashboardService['sources']>> | undefined
    const assertSourceSelection = (input: Pick<AnalyticsBinding, 'source' | 'providerId'>) => {
      if (listedSources && !listedSources.some(source => sameAnalyticsResource(source.source, input.source) && source.providers.some(provider => provider.id === input.providerId)))
        throw new Error(`DASHBOARD_SOURCE_SELECTION_INVALID: copy an exact source/providerId pair from dashboard_list_sources; do not invent or combine IDs. Known pairs: ${JSON.stringify(listedSources.map(source => ({ source: source.source, name: source.name, providerIds: source.providers.map(provider => provider.id) })))}. Refresh the list if the source changed. Initial requestJson is "{}"; then follow inspectRequest/nextRequest.`)
    }
    const preparation = queryPreparation()
    const discover = async (input: Parameters<DashboardService['discover']>[1]) => {
      assertSourceSelection(input)
      const result = await this.service.discover(scope, input)
      preparation.observe(input, result)
      discovered.set(`${analyticsSourceKey(input.source)}/${input.providerId}`, result.queryContract)
      return result
    }
    const ensureContract = async (input: Pick<AnalyticsBinding, 'source' | 'providerId'>) => {
      assertSourceSelection(input)
      const key = `${analyticsSourceKey(input.source)}/${input.providerId}`
      const cached = discovered.get(key)
      if (cached) return cached
      // Parallel previews share discovery, but failures are retryable and never become evidence.
      let pending = discovering.get(key)
      if (!pending) {
        pending = discover({ source: input.source, providerId: input.providerId, request: {} })
          .then(result => result.queryContract).finally(() => discovering.delete(key))
        discovering.set(key, pending)
      }
      return pending
    }
    const filterEvidence = createFilterEvidence(this.service, scope, previews)
    const created = new Map<string, { manifest: DashboardManifest; requestId: string; receipt: Awaited<ReturnType<DashboardService['save']>> }>()
    // Keep distinct creation intents separate even when their contents match.
    const candidates = new Map<string, { id: string; requestId: string }>()
    const creating = new Map<string, { key: string; result: Promise<string> }>()
    const preview = async (binding: AnalyticsBinding, prepare = false) => {
      const contract = await ensureContract(binding)
      validateAnalyticsPayload(binding.payload, contract.payloadSchema)
      const controls = Object.fromEntries(binding.parameters.map((parameter) => [parameter.controlId, parameter.defaultValue ?? null]))
      const dataset = await this.service.preview(scope, { binding, controls })
      const previewId = previewKey(binding, controls)
      if (previews.size >= 256 && !previews.has(previewId)) throw new Error('DASHBOARD_PREVIEW_LIMIT')
      previews.set(previewId, binding)
      const rows = dataset.rows.slice(0, 20)
      while (Buffer.byteLength(JSON.stringify(rows)) > 32000) rows.pop()
      const receipt = prepare ? preparationReceipt(binding,
        await filterEvidence.verifySelectors(binding, previewId, dataset.completeness.truncated ? [] : dataset.rows),
        dataset.completeness.truncated) : {}
      return JSON.stringify({ ...dataset, previewId, bindingJson: JSON.stringify(binding), rows,
        validation: filterEvidence.requirements(binding, previewId, rows), ...receipt,
        preview: {
          displayedRows: rows.length, omittedRows: dataset.rows.length - rows.length,
          note: 'Display sample only; completeness describes the full bounded query. Verify business semantics before create.',
          ...(binding.providerId === 'file.table' ? { metrics: 'Check the aggregate operation, not its alias. A sum is a total even when named avg. For a mean divide the sum by the count of non-null values of that column at the same grain, with an empty state for zero count. Keep source units unless an explicit scale is documented. Never assume monetary amounts are cents.' } : {})
        }
      })
    }
    const resolvePreviews = (previewIds: string[]) => previewIds.map(id => {
        const binding = previews.get(id)
        if (!binding) throw new Error('DASHBOARD_PREVIEW_REQUIRED: use a previewId returned in this run')
        return binding
      })
    const validateFinal = (manifest: DashboardManifest, requirePreviews: boolean, changedBindingIds?: string[]) => {
      if (exampleSources.size) {
        const used = new Set(manifest.bindings.map(binding => analyticsSourceKey(binding.source)))
        for (const source of exampleSources.values()) {
          if (!source || !used.has(source)) throw new Error('DASHBOARD_EXAMPLE_SOURCE_REQUIRED: use the exact source and version returned by analytics_definition_register for the selected example.')
        }
      }
      const allowedProviders = options.allowedFinalProviders
      if (allowedProviders && manifest.bindings.some(binding => !allowedProviders.includes(binding.providerId)))
        throw new Error(`DASHBOARD_PROVIDER_REQUIRED: final bindings must use ${allowedProviders.join(', ')}`)
      if (requirePreviews) {
        const controls = Object.fromEntries(manifest.controls.filter(item => item.defaultValue !== undefined).map(item => [item.controlId, item.defaultValue ?? null]))
        for (const binding of manifest.bindings.filter(binding => !changedBindingIds || changedBindingIds.includes(binding.id))) {
          const previewId = previewKey(binding, controls)
          if (!previews.has(previewId)) throw new Error('DASHBOARD_PREVIEW_REQUIRED: preview the exact binding and default controls before saving')
          filterEvidence.assert(binding, previewId)
        }
      }
    }
    const save = async (input: z.infer<typeof createToolSchema>, config?: RunnableConfig, html?: string, dependencies: ArtifactDocumentDependencyLock[] = [], sourceFile?: { path: string; sha256: string }) => {
      const { previewIds, supersedesPaths, creationIntent, ...definition } = input
      const bindings = resolvePreviews(previewIds)
      const key = hash({ input: { ...definition, previewIds }, html, dependencies, path: sourceFile?.path, creationIntent })
      const candidateKey = sourceFile ? hash({ path: sourceFile.path, title: definition.title, creationIntent }) : key
      const candidate = candidates.get(candidateKey) ?? (sourceFile && !creationIntent && scope.runtimeScope?.projectId
        ? projectFileCandidate(scope, candidateKey) : { id: randomUUID(), requestId: randomUUID() })
      const manifest = dashboardSchema.parse({ ...definition, bindings, schema: 'xpert.live-dashboard', id: candidate.id,
        ...(html ? { presentation: { type: 'html', html, ...(dependencies.length ? { dependencies } : {}) } } : {}) })
      validateFinal(manifest, true)
      const previous = created.get(key)
      const active = editing.resolve(config)
      if (active && !creationIntent && (!previous || previous.receipt.artifactId !== active.artifactId))
        throw new Error('DASHBOARD_EDIT_TARGET_ACTIVE: use dashboard_open/update for the active dashboard. Creating a new Artifact requires an explicit user request and creationIntent=new or copy.')
      if (previous) {
        const receipt = await this.service.save(scope, previous.manifest, previous.receipt.baseVersionId, previous.receipt.draftRevision,
          undefined, { requestId: previous.requestId })
        created.set(key, { ...previous, receipt })
        const resourceCard = await emitDashboardCard(scope, { ...receipt, state: 'draft', revision: receipt.draftRevision }, config, this.service)
        return JSON.stringify({ dashboard: receipt, resourceCard })
      }
      const sameTitle = [...created.values()].find(item => item.manifest.title === manifest.title)
      if (sameTitle && !creationIntent) throw new Error(`DASHBOARD_ALREADY_CREATED: this run already saved this dashboard. Use dashboard_open with artifactId ${sameTitle.receipt.artifactId}, then dashboard_update with fresh previewIds for data changes; preserve the Artifact instead of creating another one.`)
      const pending = creating.get(candidateKey)
      if (pending) {
        if (pending.key !== key) throw new Error('DASHBOARD_CREATE_IN_PROGRESS: this file has a pending save. Check its result before submitting changes.')
        return pending.result
      }
      candidates.set(candidateKey, candidate)
      const persist = async () => {
        if (this.saveRequests && bindings.length > 8) return JSON.stringify(await this.saveRequests.submit(scope, manifest, null, 0, `${runId}/${key}`, sourceFile))
        const result = await this.service.save(scope, manifest, null, 0, undefined, { requestId: candidate.requestId })
        created.set(key, { manifest, requestId: candidate.requestId, receipt: result })
        candidates.delete(candidateKey)
        const resourceCard = await emitDashboardCard(scope, { ...result, state: 'draft', revision: result.draftRevision }, config, this.service)
        return JSON.stringify({ dashboard: result, resourceCard })
      }
      const result = persist()
      creating.set(candidateKey, { key, result })
      try { return await result } finally { creating.delete(candidateKey) }
    }
    const evidence = dashboardSaveEvidence(() => {
      const files = context.runtime?.capabilities?.require(WorkspaceFilesRuntimeCapability)
      if (!files) throw new Error('DASHBOARD_WORKSPACE_REQUIRED')
      return files
    })
    const pendingRequests = new Map<string, ReturnType<typeof evidence.beginSave>>()
    const activeRequests = new Set<string>(), delivered = new Set<string>()
    const observeRequest = async (result: Awaited<ReturnType<DashboardSaveRequests['get']>>, config: RunnableConfig) => {
      if (!result.terminal) activeRequests.add(result.requestId)
      else activeRequests.delete(result.requestId)
      if (!result.dashboard || delivered.has(result.requestId)) return JSON.stringify(result)
      delivered.add(result.requestId)
      const resourceCard = await emitDashboardCard(scope, { ...result.dashboard, state: 'draft', revision: result.dashboard.draftRevision }, config, this.service)
      return JSON.stringify({ ...result, resourceCard })
    }
    let observing = false, waits = 0
    const previewRetries = createPreviewRetryGuard()
    let modelCalls = 0
    return { name: 'LiveDashboard', contextSchema: dashboardContextSchema, stateSchema: dashboardStateSchema,
      // Platform execution scope and request context occupy different runtime fields.
      beforeAgent: (state, runtime) => editing.restore(state, { live_dashboard: selectionFromConfig(runtime) }),
      wrapToolCall: async (request, handler) => {
        if (!context.projectId) return handler(request)
        const name = request.toolCall.name
        const args = request.toolCall.args
        observing = name === 'dashboard_wait_request'
        if (observing && ++waits > 40) throw new Error('DASHBOARD_WAIT_BUDGET: resume with dashboard_get_request using the existing requestId; do not resubmit.')
        const path = workspaceFileMutationPath(request.tool && 'metadata' in request.tool ? request.tool.metadata : undefined, args)
        const creation = name === 'dashboard_create_html' ? createHtmlToolSchema.safeParse(args)
          : name === 'dashboard_create' ? createToolSchema.safeParse(args) : undefined
        const priorAttempt = (name === 'dashboard_wait_request' || name === 'dashboard_get_request') && typeof args.requestId === 'string' ? pendingRequests.get(args.requestId) : undefined
        const save = priorAttempt ?? (DASHBOARD_MUTATION_TOOLS.includes(name) ? evidence.beginSave(creation?.success ? creation.data.supersedesPaths : undefined, name === 'dashboard_create' ? 'draft' : 'source') : undefined)
        const result = path && (evidence.has(path) || previews.size > 0 && htmlPathSchema.safeParse(path).success)
          ? await evidence.trackWrite(path, async () => handler(request)) : await previewRetries.run(request, handler)
        if (save && 'content' in result && typeof result.content === 'string') {
          try { const pending = saveRequestSchema.extend({ terminal: z.boolean() }).passthrough().parse(JSON.parse(result.content)); if (pending.terminal) activeRequests.delete(pending.requestId); else { pendingRequests.set(pending.requestId, save); activeRequests.add(pending.requestId) } } catch { /* normal synchronous result */ }
        }
        if (save && 'content' in result && (!('status' in result) || result.status !== 'error')) await evidence.accept(save, result.content)
        if ('content' in result && (!('status' in result) || result.status !== 'error')) {
          const receipt = createdDashboard(result.content)
          if (receipt) return new Command({ update: { messages: [result], ...editing.select({ schemaVersion: 1, artifactId: receipt.artifactId, draftRevision: receipt.draftRevision }) } })
          if (name === 'dashboard_open' && typeof result.content === 'string') {
            const opened = z.object({ artifactId: z.string().uuid(), readVersionId: z.string().uuid().optional(), expectedRevision: z.number() }).safeParse(JSON.parse(result.content))
            if (opened.success && !opened.data.readVersionId) return new Command({ update: { messages: [result], ...editing.select({ schemaVersion: 1, artifactId: opened.data.artifactId, ...(opened.data.expectedRevision > 0 ? { draftRevision: opened.data.expectedRevision } : {}) }) } })
          }
        }
        return result
      }, wrapModelCall: async (request, handler) => {
      if (!context.projectId) {
        const content = request.systemMessage?.content ?? ''
        const guidance = 'Dashboard operations require a Project. For a request to discuss or explain metrics, answer directly and stop after the discussion; do not prepare samples, run previews or request a Project for a future dashboard. Naming a dashboard or mentioning an example is context, not a request to create it now. When the user asks to start making or editing the dashboard, select a Project before starting that work.'
        return handler({ ...request, systemMessage: new SystemMessage({ content: typeof content === 'string'
          ? content + '\n\n' + guidance : [...content, { type: 'text', text: guidance }] }) })
      }
      if (previewRetries.exhausted) {
        const summary = previewRetries.summary + (evidence.pending ? ` Unsaved Workspace files: ${JSON.stringify(evidence.pendingPaths)}.` : '')
        const result = await handler({ ...request, tools: [], toolChoice: 'none', systemMessage: new SystemMessage({ content: [
          ...(typeof request.systemMessage?.content === 'string' ? [{ type: 'text' as const, text: request.systemMessage.content }] : request.systemMessage?.content ?? []),
          { type: 'text', text: summary }
        ] }) })
        // A noncompliant model must not restart the failed loop even after tools were removed.
        return result?.tool_calls?.length ? new AIMessage(summary) : result
      }
      const exhausted = (observing ? modelCalls : ++modelCalls) > options.maxModelCalls
      if (exhausted && evidence.pending) throw new Error('DASHBOARD_SAVE_NOT_CONFIRMED: no successful draft save receipt; Workspace changes have not been saved to the dashboard.')
      const delivery = dashboardDelivery(request.messages)
      const result = await handler({ ...request, ...(evidence.pending || activeRequests.size ? { toolChoice: 'required' as const } : {}), ...(exhausted ? { tools: [] } : {}), systemMessage: new SystemMessage({ content: [
        ...(typeof request.systemMessage?.content === 'string' ? [{ type: 'text' as const, text: request.systemMessage.content }] : request.systemMessage?.content ?? []),
        { type: 'text', text: `Current dashboard authoring limit: ${this.service.maxBindings} Bindings (storage maximum 64). Shared charts may reuse one Binding; independent filter-option queries count too. Preview in batches, preserving each receipt and filter check.\n` + PREPARE_GUIDANCE + '\n' + EXAMPLE_SOURCE_GUIDANCE + '\n' + DASHBOARD_GUIDANCE + '\n' + ANALYSIS_SCENE_GUIDANCE + (editing.current() ? `\nCurrent editing target: ${JSON.stringify(editing.current())}. Use this identity for requested edits. A selected dashboard alone requires no tool call.` : '') + (delivery ? '\n' + delivery.guidance : '') + '\n' + DEFINITION_GUIDANCE + '\n' + HTML_DASHBOARD_GUIDANCE + '\n' + HTML_QUERY_ROUNDS + '\n' + EDITING_GUIDANCE + (activeRequests.size ? `\nDurable save requests pending: ${JSON.stringify([...activeRequests])}. Keep calling dashboard_wait_request with the returned requestId and cursor until terminal. Do not resubmit or claim saved before a dashboard receipt. On a later conversation use dashboard_get_request to recover.` : '') + (evidence.pending ? `\nDashboard changes are pending without a matching draft save receipt. Unsaved files: ${JSON.stringify(evidence.pendingPaths)}. Continue reading/repairing and call dashboard_create_html or dashboard_update with the exact file path; do not finish or claim it was saved. When abandoning earlier unsaved HTML creation candidates, explicitly pass their exact paths as supersedesPaths to dashboard_create or dashboard_create_html, matching the requested presentation mode. If a standard dashboard is already saved, repeat dashboard_create with the same definition/previewIds and supersedesPaths; do not create an unwanted HTML dashboard. This only abandons those candidates after a successful save; it never discards another Artifact editing copy.\n${HTML_SAVE_GUIDANCE}` : '') + (options.allowedFinalProviders ? `\nThis Assistant requires every saved dashboard binding to use one of these providers: ${options.allowedFinalProviders.join(', ')}. Other providers may be previewed only as upstream inputs. Do not save a direct-source substitute.` : '') + (exhausted ? '\nThe dashboard tool budget is exhausted. Stop calls; report only saved receipts or explain the concrete blocker truthfully.' : '') }
      ] }) })
      if ((evidence.pending || activeRequests.size) && result && !result.tool_calls?.length) throw new Error('DASHBOARD_SAVE_NOT_CONFIRMED: the model stopped without a successful draft save receipt.')
      const verified = delivery?.verifiedDraft
      if (verified && !evidence.pending && !activeRequests.size && result?.tool_calls?.length &&
          result.tool_calls.every(({ name, args }) => name === 'dashboard_open' && !args.versionId &&
            (args.artifactId ?? editing.current()?.artifactId) === verified.artifactId &&
            (args.artifactId || !editing.current()?.versionId))) {
        // Some models request the same read even after seeing its result. The card and revision are already verified.
        const content = typeof result.content === 'string' ? result.content :
          result.content.map(part => part.type === 'text' && typeof part.text === 'string' ? part.text : '').join('')
        return new AIMessage({ content: content.trim() || [verified.title, `Draft r${verified.draftRevision}`].filter(Boolean).join(' · '),
          id: result.id, usage_metadata: result.usage_metadata, response_metadata: result.response_metadata })
      }
      return result
    }, tools: dashboardProjectTools(context.projectId, [
      ...(this.evidenceSnapshots ? [tool(async input => JSON.stringify(await this.evidenceSnapshots!.capture(scope, input)), {
        name: 'dashboard_capture_evidence', metadata: { toolDisplay: { tool: 'dashboard_capture_evidence', activity: { kind: 'content', action: 'create' } }, toolName: copy('tool.capture') }, schema: captureEvidenceSchema,
        description: 'Capture immutable evidence from an explicitly selected published dashboard version and exact controls. Preserves data types, units, completeness, certification and cell citations. Use a UUID requestId; retry unknown outcomes with the same request. Changed sources require a new snapshot; never overwrite existing reports.'
      })] : []),
      ...(this.evidenceTransfers ? [tool(async input => JSON.stringify(await this.evidenceTransfers!.convert(scope, input)), {
        name: 'dashboard_convert_evidence', metadata: { toolDisplay: { tool: 'dashboard_convert_evidence', activity: { kind: 'content', action: 'create' } }, toolName: copy('tool.convert') }, schema: evidenceConvertSchema,
        description: 'Create an independent native document or Motion video draft from saved evidence, only when the user requests it. Rechecks current source access. Reuse requestId on retry; existing manual edits are preserved. Motion includes fixed timed captions but no generated voiceover. Return the native resource receipt, never claim publication or video rendering.'
      })] : []),
      ...(this.saveRequests ? [
        tool(async ({ requestId, cursor }, config) => observeRequest(await this.saveRequests!.wait(scope, requestId, cursor, config.signal), config), {
          name: 'dashboard_wait_request', metadata: { toolDisplay: { tool: 'dashboard_wait_request', activity: { kind: 'task', action: 'read' } }, toolName: copy('tool.wait') }, description: 'Wait up to 20 seconds for a durable save to change. Repeat with its returned cursor while nextAction=wait. A pending request is not a saved dashboard.', schema: waitSaveRequestSchema }),
        tool(async ({ requestId }, config) => observeRequest(await this.saveRequests!.get(scope, requestId), config), {
          name: 'dashboard_get_request', metadata: { toolDisplay: { tool: 'dashboard_get_request', activity: { kind: 'task', action: 'read' } }, toolName: copy('tool.status') }, description: 'Recover a prior durable save by its requestId. Do not submit duplicate work after reconnecting.', schema: saveRequestSchema })
      ] : []),
      preparation.createTool(discover, binding => preview(binding, true)),
      filterEvidence.tool,
      tool(async ({ items }: { items: Array<z.infer<typeof filterTestSchema>> }) => JSON.stringify({ results: await boundedMap(items, async (item, index) => {
        try { return { index, status: 'succeeded', result: await previewRetries.attempt('dashboard_test_filter', item, () => filterEvidence.tool.invoke(item)) } }
        catch (error) { return { index, status: 'failed', message: error instanceof Error ? error.message : 'DASHBOARD_FILTER_TEST_FAILED' } }
      }) }), { name: 'dashboard_test_filter_batch', metadata: { toolDisplay: { tool: 'dashboard_test_filter_batch', activity: { kind: 'data', action: 'validate' } }, toolName: copy('tool.filters') }, description: 'Run up to eight required filter checks with four workers. Preserves the exact per-preview filter evidence and retry limits.',
        schema: z.object({ items: z.array(filterTestSchema).min(1).max(8) }).strict(), verboseParsingErrors: true }),
      tool(async ({ items }: { items: Array<{ bindingJson: string }> }) => {
        const results = await boundedMap(items, async (item, index) => {
          try {
            const value = await previewRetries.attempt('dashboard_preview_binding', item,
              () => preview(analyticsBindingSchema.parse(parseJsonInput(item.bindingJson, 'bindingJson'))))
            const result = JSON.parse(value), rows = result.rows.slice(0, 5)
            while (Buffer.byteLength(JSON.stringify(rows)) > 8000) rows.pop()
            return { index, status: 'succeeded', preview: { previewId: result.previewId, datasetId: result.datasetId, rows,
              completeness: result.completeness, freshness: result.freshness, validation: result.validation,
              preview: { displayedRows: rows.length, omittedRows: result.completeness.returnedRows - rows.length, note: 'Bounded display sample. Binding definition is unchanged from this batch item.' } } }
          } catch (error) {
            return { index, status: 'failed', message: error instanceof Error ? error.message : 'DASHBOARD_PREVIEW_FAILED' }
          }
        })
        return JSON.stringify({ results, next: 'Keep every successful previewId. Complete each preview.validation.checks using dashboard_test_filter or dashboard_test_filter_batch. Repair only failed items; never invent a receipt.' })
      }, { name: 'dashboard_preview_batch', description: 'Preview up to eight complete canonical Bindings with at most four concurrent queries. Returns independent receipts and diagnostics; preserves retry and filter-evidence requirements.',
        schema: z.object({ items: z.array(z.object({ bindingJson: z.string().min(2).max(200000) }).strict()).min(1).max(8) }).strict(),
        verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_preview_batch', activity: { kind: 'data', action: 'query' } }, toolName: copy('tool.previewBatch') } }),
      createAnalysisSceneTool(async previewId => {
        const [binding] = resolvePreviews([previewId])
        const controls = Object.fromEntries(binding.parameters.map(parameter => [parameter.controlId, parameter.defaultValue ?? null]))
        return this.service.preview(scope, { binding, controls })
      }, runId, () => RequestContext.getLanguageCode() ?? 'en'),
      ...createDefinitionTools(context, () => { listedSources = undefined }, async (id, receipt) => {
        exampleSources.set(id, receipt && analyticsSourceKey(receipt.source))
        if (!receipt) {
          for (const key of exampleQueries.keys()) if (key.startsWith(id + '/')) exampleQueries.delete(key)
          return
        }
        const input = { source: receipt.source, providerId: receipt.providerId }
        const listing = await discover({ ...input, request: {} })
        const [dataset] = listing.items
        if (listing.items.length !== 1) throw new Error('DASHBOARD_EXAMPLE_DATASET_UNAVAILABLE')
        const metadataSchema = z.object({ binding: analyticsBindingSchema })
        let parsed = metadataSchema.safeParse(dataset.metadata)
        if (!parsed.success && dataset.inspectRequest) {
          const inspected = await discover({ ...input, request: dataset.inspectRequest })
          parsed = metadataSchema.safeParse(inspected.items.find(item => item.id === dataset.id)?.metadata)
        }
        if (!parsed.success || !sameAnalyticsResource(parsed.data.binding.source, receipt.source) || parsed.data.binding.providerId !== receipt.providerId)
          throw new Error('DASHBOARD_EXAMPLE_BINDING_UNAVAILABLE')
        const binding = parsed.data.binding
        const query = await exampleSummaryQuery(id, binding)
        if (!query) return { binding }
        exampleQueries.set(query.key, query.binding)
        return { binding, preparedQuery: { description: query.description, previewRequest: { exampleQuery: query.key } } }
      }),
      tool(async () => JSON.stringify({ libraries: (await bundledLibraries()).map(({ source, ...lock }) => lock),
        online: { enabled: true, ...DASHBOARD_NETWORK_POLICY,
          usage: 'Network access is temporarily unrestricted for functional acceptance: CDN scripts/styles/fonts, external images, CSS imports and fetch/XHR are available, subject to browser CORS and mixed-content rules. Tailwind CDN is supported. Use exact versions when possible. Business data from platform sources must still use window.xpertLiveArtifact and saved Bindings; never embed credentials.' },
        pageRuntime: {
          global: 'window.xpertLiveArtifact',
          bindingIds: [...new Set([...previews.values()].map(binding => binding.id))],
          subscription: HTML_SUBSCRIPTION_CONTRACT,
          startup: 'const live = window.xpertLiveArtifact; live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness)); const { defaults } = await live.ready(); await live.query(bindingId, defaults);',
          rendering: 'Keep the dataset => renderRows(dataset.rows, dataset.completeness) adapter exactly as written. A direct renderRows callback receives the whole Dataset instead of an array. Run startup inside an async function. Use the exact preview binding.id. Implement renderRows using preview field IDs, clear stale panels on empty or incomplete results, and show query errors outside the listener.',
          refresh: 'live.refresh(bindingId) requires a Binding ID. live.refresh() without an ID is invalid. For a page refresh button or timer, call Promise.all(bindingIds.map(id => live.refresh(id))). Each subscription redraws its KPI, chart and details.',
          grouping: 'For each additive decimal measure use const D=window.DashboardDecimal; const groups=new Map(); for(const row of rows){const k=row.Category; if(!groups.has(k))groups.set(k,[]); groups.get(k).push(row)} const totals=Array.from(groups,([k,group])=>({k,sales:D.sum(group,"Sales")})); Replace Category and Sales with actual field IDs. Use D.usd for USD labels, and Number only for chart coordinates.',
          resize: HTML_CHART_RESIZE,
          batch: HTML_QUERY_ROUNDS,
          filters: HTML_FILTER_OPTIONS + ' Mark native data selects with data-dashboard-control="<exact controlId>". Mark purely visual selects with data-dashboard-presentation instead. Changing a data select must query every affected Binding (live.queryMany for shared controls). bindSelect updates one Binding only. Read references/html-lifecycle.md before writing the page.'
        },
        usage: { decimal: HTML_DECIMAL_GUIDANCE,
          'trend-workspace': 'window.TrendWorkspace: pale-blue KPI rail and aligned trends. Read themes/trend-workspace/README.md.',
          'profit-atlas': 'window.ProfitAtlas: dark profitability workbench, horizontal KPIs, scatter-first analysis and signed rankings. Read themes/profit-atlas/README.md.',
          'customer-brief': 'window.CustomerBrief: warm editorial customer brief, serif hierarchy, grouped return metrics and segment comparisons. Read themes/customer-brief/README.md.',
          themes: 'Select exactly one theme with echarts. Each provides enhanceSelect(nativeSelect) and charts.line/horizontal/scatter with isolated CSS and pinned bytes. Read themes/README.md; preserve an existing dashboard theme unless the user requests a change.',
          echarts: 'window.echarts: init(element, null, {renderer:"svg"}) then setOption(completeOption, {notMerge:true}). Canvas is also available. Derive active series/legend dimensions from each received Dataset, including filtered results; never retain excluded groups as zero-valued series. Aggregate repeated categories using all grain dimensions, clear empty results, and redraw KPI, chart and details together in subscribe. Reuse the instance on filter/refresh. ' + HTML_CHART_RESIZE,
          three: 'window.THREE: bundled core including WebGLRenderer. Requires WebGL2; catch unavailable GPU contexts and show a clear fallback. External textures/models, loaders/addons, WebGPU and workers are not bundled.' },
        lifecycle: 'Pass packaged library IDs to dashboard_create_html or dashboard_update. Actual version and bytes are pinned on save; omitted libraries on update preserves saved locks. Online resources must load successfully during preflight and viewing; they are not frozen with the Artifact.' }),
      { name: 'dashboard_libraries', description: 'Discover packaged libraries, themes, exact versions and the current unrestricted network policy. Tailwind CDN and other online dependencies are supported. Returns metadata, never library source.',
        schema: z.object({}).strict(), verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_libraries', activity: { kind: 'content', action: 'list' } }, toolName: copy('tool.libraries') } }),
      ...createEditingTools(this.service, scope, context, resolvePreviews, validateFinal, (path, artifactId) => evidence.opened(path, artifactId), editing.resolve, this.saveRequests),
      tool(async () => {
        listedSources = await this.service.sources(scope)
        return JSON.stringify(listedSources)
      }, {
        name: 'dashboard_list_sources', description: 'List registered analytics sources and versioned providers. For an explicitly named bundled demo, call analytics_definition_register with exampleId first; these names do not identify skill recipes.',
        schema: z.object({}).strict(), verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_list_sources', activity: { kind: 'data', action: 'discover' } }, toolName: copy('tool.sources') }
      }),
      tool(async (input: z.infer<typeof discoverToolSchema>) => {
        const parsed = { source: input.source, providerId: input.providerId, request: parseObjectJson(input.requestJson) }
        const result = await discover(parsed)
        return JSON.stringify({ ...preparation.guidance(parsed, result), ...result })
      }, { name: 'dashboard_discover', description: 'Discover provider-owned business metadata. Start requestJson="{}" then serialize inspectRequest/nextRequest. Inspect dataset fields, comments, measures and native query format before preview.',
        schema: discoverToolSchema, verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_discover', activity: { kind: 'data', action: 'discover' } }, toolName: copy('tool.discover') } }),
      tool(async (input: z.infer<typeof previewToolSchema>) => {
        const contract = await ensureContract(input.binding)
        const binding = fromAgentBinding(input.binding, contract)
        return preview(binding)
      }, { name: 'dashboard_preview', description: 'Advanced custom query. For new queries prefer dashboard_prepare_query if advertised. Run one read-only binding using parameters[].defaultValue. Automatically discovers the source/provider query contract when absent in this run; use dashboard_discover to inspect business metadata or repair invalid queries. Returns validated Dataset fields, first 20 rows, full query completeness and audit. Reuse the previewId from a ready dashboard_prepare_query result. Preview again only if the binding or defaults change. For file.table outputs, count is non-null int64, sum is nullable with the input type (int64 sums become decimal). Use the aggregate alias as sourceField. Keep dropdown dimensions in groupBy, select and output if deriving options from those rows.',
        schema: previewToolSchema, verboseParsingErrors: true, metadata: { toolDisplay: { tool: 'dashboard_preview', activity: { kind: 'data', action: 'query' } }, toolName: copy('tool.preview') } }),
      tool(async ({ bindingJson, exampleQuery }) => {
        if (bindingJson !== undefined && exampleQuery === undefined)
          return preview(analyticsBindingSchema.parse(parseJsonInput(bindingJson, 'bindingJson')))
        if (exampleQuery !== undefined && bindingJson === undefined) {
          const binding = exampleQueries.get(exampleQuery)
          if (binding) return preview(binding)
          throw new Error('DASHBOARD_EXAMPLE_QUERY_UNAVAILABLE: register the named example in this run and use its returned previewRequest.')
        }
        throw new Error('Supply exactly one of bindingJson or exampleQuery.')
      }, {
        name: 'dashboard_preview_binding', description: 'For a matching registered bundled sample query, use its exact previewRequest (exampleQuery only). Otherwise preview a complete canonical AnalyticsBinding returned by another tool. When editing an existing dashboard, copy dashboard_open.bindings[], preserve binding.id and existing parameters[].controlId, and change only the requested query/parameters. Binding ID is independent of output.datasetId. Serialize the complete Binding (also supported: discovery items[].metadata.binding), including parameters[].controlId. bindingPayload is only the payload, not a Binding. If adding a parameter, include name, controlId, type, required and defaultValue. Do not convert it to the simplified dashboard_preview input, which derives binding.id from output.datasetId. Automatically discovers the source/provider query contract when absent in this run. Returns a current-run previewId for dashboard_create or dashboard_update; include every intended changed/new Binding receipt and matching controls in the same save.',
        schema: z.object({ bindingJson: z.string().min(2).max(200000).optional(), exampleQuery: z.string().min(1).max(128).optional() }).strict(), verboseParsingErrors: true,
        metadata: { toolDisplay: { tool: 'dashboard_preview_binding', activity: { kind: 'data', action: 'query' } }, toolName: copy('tool.verifyDataset') }
      }),
      tool(async (input: z.infer<typeof createToolSchema>, config) => save(input, config), { name: 'dashboard_create', description: 'Save a standard chart/table dashboard from previewId receipts. Use layout for custom grid positions and sizes. For custom HTML use dashboard_create_html. Fields and defaults must match previewed parameters. Returns a saved Artifact receipt after current access/data revalidation.',
        schema: createToolSchema, verboseParsingErrors: true,
        metadata: { toolDisplay: { tool: 'dashboard_create', activity: { kind: 'content', action: 'save' } }, toolName: copy('tool.create') } }),
      tool(async (input: z.infer<typeof createHtmlToolSchema>, config) => {
        if (input.supersedesPaths?.includes(input.path)) throw new Error('DASHBOARD_SUPERSEDE_INVALID: the saved path cannot supersede itself')
        const files = context.runtime?.capabilities?.require(WorkspaceFilesRuntimeCapability)
        if (!files) throw new Error('DASHBOARD_WORKSPACE_REQUIRED')
        const file = await files.readRuntimeBuffer(input.path)
        if (file.buffer.byteLength > 300000) throw new Error('DASHBOARD_HTML_TOO_LARGE')
        const html = artifactDocumentHtml.parse(new TextDecoder('utf-8', { fatal: true }).decode(file.buffer))
        const { path, libraries, supersedesPaths, ...definition } = input
        const result = JSON.parse(await save({ ...definition, charts: [], tables: [] }, config, html, await libraryLocks(libraries ?? []), { path, sha256: createHash('sha256').update(file.buffer).digest('hex') }))
        return JSON.stringify({ ...result, sourceFile: { path, sha256: createHash('sha256').update(file.buffer).digest('hex') } })
      }, { name: 'dashboard_create_html', description: 'Save custom HTML from a Workspace path together with run-local preview receipts and controls in one persistent draft (human publication is separate). Requires real data preview; does not accept query payloads or cached rows. Verify each live.subscribe callback renders dataset.rows directly.',
        schema: createHtmlToolSchema, verboseParsingErrors: true,
        metadata: { toolDisplay: { tool: 'dashboard_create_html', activity: { kind: 'content', action: 'save' } }, toolName: copy('tool.createHtml') } })
    ]) }
  }
}
// Retrying a project file in a fresh conversation must find the original reservation.
// The path and title only identify the candidate. DashboardService checks the actor,
// draft revision, version and exact package digest before returning a saved receipt.
function projectFileCandidate(scope: XpertResolvedViewHostContext, candidateKey: string) {
  const bytes = createHash('sha256').update(JSON.stringify([
    'xpert.live-dashboard/project-file', scope.tenantId, scope.organizationId, scope.runtimeScope?.projectId,
    scope.userId, scope.hostId, candidateKey
  ])).digest()
  const uuid = (part: Buffer) => {
    // RFC 9562 UUIDv8 for application-defined, deterministic identifiers.
    part[6] = (part[6] & 0x0f) | 0x80
    part[8] = (part[8] & 0x3f) | 0x80
    const hex = part.toString('hex')
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
  }
  return { id: uuid(bytes.subarray(0, 16)), requestId: uuid(bytes.subarray(16)) }
}
function previewKey(binding: AnalyticsBinding, controls: Record<string, AnalyticsValue>) {
  return hash({ binding, controls: Object.fromEntries(binding.parameters.map((parameter) => [parameter.controlId, Object.hasOwn(controls, parameter.controlId) ? controls[parameter.controlId] : parameter.defaultValue ?? null])) })
}
function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)).digest('hex')
}

import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod/v3'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { MANAGED_QUEUE_SERVICE_TOKEN, PluginJobProcessor, SandboxJobsRuntimeCapability, WorkspaceFilesRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN, type ManagedQueueJob, type ManagedQueueJobContext, type ManagedQueueService,
  type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { DashboardService, projectId } from './dashboard.service'
import { queryDashboard, validateControls } from './dashboard-queries'
import { toDataAnalyticsPayload } from './renderer'
import { thumbnailInputSchema, thumbnailResultSchema, type ThumbnailInput, type ThumbnailResult } from './thumbnail.schema'

const PLUGIN = '@xpert-ai/plugin-live-dashboard', ACTION = 'live_dashboard.thumbnail', VERSION = '1.0.0', POOL = 'sandbox-browser'
const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
const keyFor = (id: string) => `live_dashboard:thumbnail:${id}`
const recordSchema = z.object({ jobId: z.string().uuid(), tenantId: z.string(), organizationId: z.string(), userId: z.string(),
  hostType: z.enum(['agent', 'project']), hostId: z.string(), projectId: z.string().optional(), contentHash: z.string(),
  input: thumbnailInputSchema, deadline: z.number(), result: thumbnailResultSchema })

/** Actor-scoped, versioned static images. Chromium runs only in the managed Browser Runtime. */
@Injectable()
@PluginJobProcessor({ pluginName: PLUGIN, queueName: 'thumbnails', jobName: 'render', concurrency: 1 })
export class DashboardThumbnailService {
  private readonly logger = new Logger(DashboardThumbnailService.name)
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry,
    @Inject(MANAGED_QUEUE_SERVICE_TOKEN) private readonly queue: ManagedQueueService, private readonly dashboards: DashboardService) {}

  async request(context: XpertResolvedViewHostContext, input: ThumbnailInput): Promise<ThumbnailResult> {
    if (!context.tenantId || !context.organizationId || !context.userId || !['agent', 'project'].includes(context.hostType))
      throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    // Always authorize and verify the exact document, including when an image is cached.
    const saved = await this.dashboards.openDocument(context, input.artifactId, input.versionId, input.draftRevision)
    const identity = { tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId,
      hostType: context.hostType as 'agent' | 'project', hostId: context.hostId, projectId: projectId(context) ?? undefined }
    const id = digest(JSON.stringify([identity, input, saved.contentHash, VERSION])), key = keyFor(id), redis = await this.queue.getRedis()
    const cached = await redis.get(key)
    if (cached) {
      const record = recordSchema.parse(JSON.parse(cached))
      if (record.result.status === 'ready') {
        // Listing an Artifact does not authorize its data. Recheck each binding through
        // Analytics before releasing cached pixels; never leak revoked/private sources.
        await queryDashboard(this.runtime, identity, saved.manifest, {})
        await this.dashboards.authorizeProject(context)
      }
      return record.result.status === 'pending' && record.deadline < Date.now() ? { status: 'unavailable' } : record.result
    }
    const jobs = this.runtime.require(SandboxJobsRuntimeCapability)
    const [action, pool] = await Promise.all([jobs.getActionHealth({ pluginName: PLUGIN, action: ACTION, actionVersion: VERSION }),
      this.queue.getExecutionPoolHealth({ executionPool: POOL })])
    if (!action.available || !pool.available) return { status: 'unavailable' }
    const record = { ...identity, input, contentHash: saved.contentHash, jobId: randomUUID(), deadline: Date.now() + 120000,
      result: { status: 'pending' as const } }
    if (await redis.set(key, JSON.stringify(record), 'EX', 180, 'NX')) {
      try {
        await this.queue.enqueue({ pluginName: PLUGIN, queueName: 'thumbnails', jobName: 'render', payload: { thumbnailId: id },
          ...identity, scopeKey: 'system:global', jobId: record.jobId, attempts: 1, executionPool: POOL,
          removeOnComplete: { age: 3600, count: 100 }, removeOnFail: { age: 86400, count: 100 } })
      } catch {
        await redis.set(key, JSON.stringify({ ...record, result: { status: 'unavailable' } }), 'EX', 60)
        return { status: 'unavailable' }
      }
    }
    return { status: 'pending' }
  }

  async handle(job: ManagedQueueJob<{ thumbnailId: string }>, context: ManagedQueueJobContext) {
    const id = z.string().regex(/^[a-f0-9]{64}$/).parse(job.data.thumbnailId), key = keyFor(id), redis = await this.queue.getRedis()
    const record = recordSchema.parse(JSON.parse(await redis.get(key) ?? 'null'))
    if (job.id !== record.jobId || record.deadline <= Date.now() || record.tenantId !== context.tenantId || record.organizationId !== context.organizationId || record.userId !== context.userId)
      throw new Error('DASHBOARD_THUMBNAIL_EXPIRED_OR_DENIED')
    const target: XpertResolvedViewHostContext = { ...record, slots: [], ...(record.projectId ? { runtimeScope: {
      projectId: record.projectId, conversationId: null, dataScopeKey: record.projectId,
      workspaceFiles: { catalog: 'projects', scopeId: record.projectId }
    } } : {}) }
    const files = this.runtime.require(WorkspaceFilesRuntimeCapability), jobs = this.runtime.require(SandboxJobsRuntimeCapability)
    const scope = { tenantId: record.tenantId, userId: record.userId, catalog: 'users' as const }
    const temporary: Parameters<typeof files.deleteFile>[0][] = []
    try {
      const saved = await this.dashboards.openDocument(target, record.input.artifactId, record.input.versionId, record.input.draftRevision)
      if (saved.contentHash !== record.contentHash) throw new Error('DASHBOARD_THUMBNAIL_CONTENT_CHANGED')
      const datasets = await queryDashboard(this.runtime, record, saved.manifest, {})
      const manifest = saved.manifest
      const buffer = Buffer.from(JSON.stringify(manifest.presentation ? {
        html: manifest.presentation.html, dependencies: saved.dependencies,
        context: { bindingIds: manifest.bindings.map(binding => binding.id), defaults: validateControls(manifest, {}), theme: 'light', locale: 'en' },
        datasets: Object.fromEntries(manifest.bindings.map(binding => [binding.id, datasets.find(dataset => dataset.datasetId === binding.output.datasetId)]))
      } : { payload: toDataAnalyticsPayload(manifest, datasets), visualTheme: manifest.visualTheme }))
      const stored = await files.uploadBuffer({ ...scope, buffer, originalName: 'document.json', fileName: 'document.json', folder: `live-dashboard-thumbnails/${record.jobId}`, mimeType: 'application/json' })
      const reference = { source: 'platform.workspace.files' as const, ...scope, filePath: stored.filePath, workspacePath: stored.workspacePath }
      temporary.push(reference)
      const result = await jobs.run({ jobId: record.jobId, action: ACTION, actionVersion: VERSION, idempotencyKey: `live_dashboard/thumbnail/${record.jobId}`,
        scope: { ...scope, organizationId: record.organizationId, pluginName: PLUGIN, businessResourceType: 'thumbnail', businessResourceId: record.input.artifactId },
        payload: {}, files: [{ reference, targetPath: 'document.json', size: buffer.length, sha256: digest(buffer) }],
        timeoutMs: Math.max(1, Math.min(60000, record.deadline - Date.now())),
        outputs: [{ path: 'preview.jpg', originalName: 'preview.jpg', mimeType: 'image/jpeg', destination: { ...scope, folder: `live-dashboard-thumbnails/${record.jobId}` } }] })
      temporary.push(...result.outputs.map(output => output.reference))
      const output = result.outputs.find(output => output.path === 'preview.jpg')
      if (!output) throw new Error('DASHBOARD_THUMBNAIL_MISSING')
      const bytes = (await files.readBuffer(output.reference)).buffer
      if (bytes.length > 250000 || bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9 || digest(bytes) !== output.sha256)
        throw new Error('DASHBOARD_THUMBNAIL_INVALID')
      const ready = thumbnailResultSchema.parse({ status: 'ready', image: `data:image/jpeg;base64,${bytes.toString('base64')}`, capturedAt: new Date().toISOString() })
      // A timed-out/replaced queue attempt cannot overwrite a newer request.
      if (record.deadline > Date.now() && JSON.parse(await redis.get(key) ?? 'null')?.jobId === record.jobId)
        await redis.set(key, JSON.stringify({ ...record, result: ready }), 'EX', 86400)
    } catch (error) {
      const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'RENDER_FAILED'
      this.logger.warn(`Dashboard thumbnail ${record.jobId}: ${code}`)
      if (JSON.parse(await redis.get(key) ?? 'null')?.jobId === record.jobId)
        await redis.set(key, JSON.stringify({ ...record, result: { status: 'unavailable' } }), 'EX', 60)
    } finally {
      await Promise.allSettled(temporary.map(reference => files.deleteFile(reference)))
    }
  }
}

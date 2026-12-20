import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { WorkspaceFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { LibraryExecutionResolution, type LibraryDataset } from './execution-resolution'
import { LibraryDatasetBindingService, workspaceScope } from './dataset-binding.service'
import { prepareTemplateSchema, taskDraftV2Schema, type TaskDraftV2, type TemplatePreparation } from './execution-contract'
import { reference } from './archive'
import { sha256 } from './resource-json'
import { themeStyles } from './theme-design'
import { templateParameters } from './template-parameters'

@Injectable()
export class LibraryTaskPreparationService {
  constructor(private readonly resolution: LibraryExecutionResolution, private readonly datasets: LibraryDatasetBindingService,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry) {}

  private async copyData(context: XpertResolvedViewHostContext, document: LibraryDataset, folder: string) {
    const { file, buffer, descriptor } = await this.datasets.copy(context, document, folder)
    return { path: file.workspacePath, name: `${document.title}.${document.content.format}`, mimeType: descriptor.mimeType, size: buffer.length }
  }

  async prepare(context: XpertResolvedViewHostContext, releaseId: string, requestId: string): Promise<TaskDraftV2> {
    await this.resolution.catalog.actor(context, true)
    const selected = await this.resolution.selected(context, releaseId), task = selected.root
    if (task.kind !== 'example-task') throw new BadRequestException('LIBRARY_TASK_REQUIRED')
    if (task.content.execution.templateAlias) return this.prepareTemplate(context, { releaseId, requestId, title: task.title })
    this.resolution.checkRequirements(selected.resources)
    const workspaceFiles: TaskDraftV2['workspaceFiles'] = []
    for (const alias of task.content.dataAliases) {
      const dataset = selected.dependency(task, alias).document
      if (dataset.kind !== 'public-dataset') throw new BadRequestException('LIBRARY_DATASET_REQUIRED')
      workspaceFiles.push(await this.copyData(context, dataset, `dashboards/library-tasks/${requestId}/${reference(task).sha256}`))
    }
    for (const row of selected.rows) await this.resolution.catalog.resolve(context, row.id)
    return this.draft(task.content.prompt, workspaceFiles, selected)
  }

  private draft(prompt: string, workspaceFiles: TaskDraftV2['workspaceFiles'], selected: Awaited<ReturnType<LibraryExecutionResolution['selected']>>) {
    const skills = new Set(['live-dashboard', ...selected.resources.flatMap(document => 'requirements' in document.content
      ? document.content.requirements.skills.filter(skill => skill.required).map(skill => skill.name) : [])])
    const hasHtmlReference = workspaceFiles.some(file => file.name === 'reference.html' && file.mimeType === 'text/html')
    const referenceInstruction = hasHtmlReference
      ? 'Use sandbox_read_file on the attached reference.html at its workspace path. Read the complete source, continuing in sections if needed. Use its layout, primary charts and interactions as the design reference for your own HTML.'
      : 'Use the supplied materials as references.'
    const authoring = [
      'Read the live-dashboard skill and select matching examples from references/index.md.',
      referenceInstruction,
      'Write a new HTML file for this request using the actual previewed bindings and fields, then save an unpublished draft with dashboard_create_html.'
    ].join(' ')
    return taskDraftV2Schema.parse({ text: prompt + '\n\n' + authoring, workspaceFiles, skillNames: [...skills] })
  }

  async prepareTemplate(context: XpertResolvedViewHostContext, input: TemplatePreparation): Promise<TaskDraftV2> {
    input = prepareTemplateSchema.parse(input)
    const actor = await this.resolution.catalog.actor(context, true)
    const { template, inputs, selected, task, theme } = await this.resolution.template(context, input)
    const parameters = templateParameters(template, input.parameters ?? {})
    const folder = `dashboards/library-tasks/${input.requestId}/${sha256(Buffer.from(JSON.stringify(input)))}`
    const workspaceFiles: TaskDraftV2['workspaceFiles'] = []
    const write = async (fileName: string, buffer: Buffer, mimeType: string) => {
      const file = await this.runtime.require(WorkspaceFilesRuntimeCapability).writeRuntimeBuffer({ ...workspaceScope(context), folder, fileName, buffer, mimeType })
      workspaceFiles.push({ path: file.workspacePath, name: fileName, mimeType, size: buffer.length })
    }
    const sources = new Map<string, object>()
    const copyLibrarySource = async (releaseId: string) => {
      if (sources.has(releaseId)) return
      const { document } = await this.resolution.catalog.resolve(context, releaseId)
      if (document.kind !== 'public-dataset') throw new BadRequestException('LIBRARY_DATASET_REQUIRED')
      const file = await this.copyData(context, document, folder)
      workspaceFiles.push(file)
      sources.set(releaseId, { path: file.path, title: document.title, provenance: document.provenance, ...document.content })
    }
    for (const item of inputs) {
      const dataset = await this.datasets.authorizeInput(context, item)
      if (item.source.type === 'library') await copyLibrarySource(item.source.releaseId)
      else if (dataset) sources.set(dataset.artifactId, {
        artifactId: dataset.artifactId, revision: dataset.revision, ...dataset.definition
      })
    }
    if (task && !input.inputs) for (const alias of task.content.dataAliases) await copyLibrarySource(selected.dependency(task, alias).releaseId)
    const presentation = template.content.presentation
    if (presentation.type === 'html') {
      const asset = template.assets.find(asset => asset.id === presentation.documentAssetId)!
      await write('reference.html', await this.resolution.catalog.files.read(actor, asset), 'text/html')
    }
    if (theme?.content.renderer === 'live-dashboard.html') await write('theme.css', Buffer.from(themeStyles(theme.content.design)), 'text/css')
    await write('authoring-reference.json', Buffer.from(JSON.stringify({ title: input.title, template: reference(template),
      definition: template.content, inputs, parameters, datasets: Object.fromEntries(sources), theme: theme?.content }, null, 2)), 'application/json')
    for (const row of selected.rows) await this.resolution.catalog.resolve(context, row.id)
    for (const item of inputs) await this.datasets.authorizeInput(context, item)
    if (input.themeReleaseId) await this.resolution.catalog.resolve(context, input.themeReleaseId)
    return this.draft(task?.content.prompt ?? input.title, workspaceFiles, selected)
  }
}

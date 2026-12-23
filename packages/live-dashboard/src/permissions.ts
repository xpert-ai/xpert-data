import {
  AnalyticsDefinitionAuthoringCapability,
  AnalyticsRuntimeCapability,
  ArtifactContentRuntimeCapability,
  ArtifactDraftsRuntimeCapability,
  ArtifactUseGrantsRuntimeCapability,
  ArtifactsRuntimeCapability,
  ContentEditorsRuntimeCapability,
  ContentResourcesRuntimeCapability,
  DataSourceRuntimeCapability,
  ProjectAccessRuntimeCapability,
  ProjectFilesRuntimeCapability,
  SandboxJobsRuntimeCapability,
  WorkspaceFilesRuntimeCapability
} from '@xpert-ai/plugin-sdk'

export const permissions = [
  {
    type: 'runtime' as const,
    capability: ProjectAccessRuntimeCapability.id,
    operations: ['assertAssistant', 'assertEdit', 'assertManage', 'listReadable'],
    assistantProjects: true as const
  },
  {
    type: 'runtime' as const,
    capability: ArtifactsRuntimeCapability.id,
    operations: [
      'createArtifact',
      'deleteArtifact',
      'ensureArtifactShare',
      'ensureArtifactVersion',
      'findArtifactBySource',
      'getArtifact',
      'getArtifactShare',
      'listArtifactShareRecipients',
      'listArtifactVersions',
      'listArtifacts',
      'readArtifactVersion',
      'revokeArtifactShare'
    ]
  },
  {
    type: 'runtime' as const,
    capability: ArtifactDraftsRuntimeCapability.id,
    operations: ['get', 'list', 'publish', 'save', 'setRecycled']
  },
  {
    type: 'runtime' as const,
    capability: WorkspaceFilesRuntimeCapability.id,
    operations: [
      'deleteFile',
      'readBuffer',
      'readRuntimeBuffer',
      'resolveFile',
      'resolveRuntimeReference',
      'uploadBuffer',
      'writeRuntimeBuffer'
    ]
  },
  { type: 'runtime' as const, capability: ArtifactContentRuntimeCapability.id, operations: ['read', 'write'] },
  { type: 'runtime' as const, capability: ContentEditorsRuntimeCapability.id, operations: ['resolve'] },
  {
    type: 'runtime' as const,
    capability: AnalyticsRuntimeCapability.id,
    operations: ['discover', 'list', 'query']
  },
  {
    type: 'runtime' as const,
    capability: ProjectFilesRuntimeCapability.id,
    operations: ['list', 'mkdir', 'read', 'write']
  },
  {
    type: 'runtime' as const,
    capability: ContentResourcesRuntimeCapability.id,
    operations: ['catalog.coverage', 'catalog.create', 'catalog.register', 'discovery.list'],
    assistantProjects: true as const,
    resourceType: 'xpert.live-dashboard'
  },
  {
    type: 'runtime' as const,
    capability: SandboxJobsRuntimeCapability.id,
    operations: ['cancel', 'getActionHealth', 'getJob']
  },
  {
    type: 'runtime' as const,
    capability: ArtifactUseGrantsRuntimeCapability.id,
    operations: ['analysisOptions', 'issued', 'offer', 'revoke', 'targets']
  },
  {
    type: 'runtime' as const,
    capability: AnalyticsDefinitionAuthoringCapability.id,
    operations: ['catalog', 'inspect', 'register', 'sharing.authorizeOrganization', 'sharing.inspect']
  },
  { type: 'runtime' as const, capability: DataSourceRuntimeCapability.id, operations: ['list'] }
]

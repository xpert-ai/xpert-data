const { DashboardDataSourceService } = require('../dist/lib/data-source.service')
const { AnalyticsDefinitionAuthoringCapability, WorkspaceFilesRuntimeCapability, ProjectAccessRuntimeCapability } = require('@xpert-ai/plugin-sdk')
const { randomUUID } = require('node:crypto')
const { fixture } = require('./dataset-fixture.cjs')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider')
const { DashboardTemplateService } = require('../dist/lib/template.service')

function dataViewFixture() {
  const f = fixture(), binding = f.definition.binding
  f.sources[0] = { source: binding.source, name: 'Synthetic sales source', providers: [{
    id: binding.providerId, name: 'SQL', operations: [{ name: binding.operation, contractVersion: binding.contractVersion, readOnly: true }]
  }] }
  f.context.workspaceId = randomUUID()
  f.context.runtimeScope = { projectId: randomUUID() }
  const access = { projectId:f.context.runtimeScope.projectId,role:'owner',archived:false,canManage:true }
  const authorize = ({ actor, projectId }) => {
    if (projectId !== access.projectId || ['tenantId', 'organizationId', 'userId'].some(key => actor[key] !== f.context[key])) throw Error('PROJECT_ACCESS_DENIED')
    return access
  }
  f.capabilities[ProjectAccessRuntimeCapability.id] = {
    assertAssistant: async input => { authorize(input); if (input.assistantId !== f.context.hostId) throw Error('PROJECT_ASSISTANT_DENIED'); return access },
    assertEdit: async input => authorize(input), assertManage: async input => authorize(input),
    listReadable: async ({ actor, projectIds }) => projectIds.map(projectId => authorize({ actor, projectId }))
  }
  const authoring = { inspections: [], registrations: [], writes: [] }
  const definitionSchema = { definitions:{segment:{$ref:'#/definitions/text'},text:{type:'string'}},type: 'object', properties: { name: {type:'string'}, description: {type:'string'}, path: {type:'string'}, reader: {type:'object',properties:{format:{type:'string',enum:['csv','json']}}}, columns:{type:'array',items:{type:'object',properties:{label:{type:'string'},path:{type:'array',items:{$ref:'#/definitions/segment'}},logicalType:{type:'string',enum:['string','float64']},role:{type:'string',enum:['dimension','measure']}}}}},required:['name','description','path','reader','columns'] }
  f.capabilities[AnalyticsDefinitionAuthoringCapability.id] = {
    catalog: async scope => { authoring.scope = scope; return [{providerId:'file.table',connectionKey:'workspace',name:'Workspace files'}] },
    inspect: async (scope, selection, input) => { authoring.inspections.push({scope,selection,input}); return {inspectSchema:{type:'object',properties:{path:{type:'string'}}},definitionSchema,instructions:'Inspect actual file fields before saving.',metadata:{formats:['csv','json']}} },
    register: async (scope, input) => { authoring.registrations.push({scope,input}); if (!input.definition.path) throw Error('FILE_REQUIRED'); const source = {kind:'definition',definitionId:randomUUID(),versionId:randomUUID()}; f.sources.push({source,name:input.name,providers:[{id:input.providerId,name:'Files',operations:[{name:'query',contractVersion:1,readOnly:true}]}]}); return {source,providerId:input.providerId,name:input.name} }
  }
  f.capabilities[WorkspaceFilesRuntimeCapability.id].writeRuntimeBuffer = async input => { authoring.writes.push(input); return { reference: {source:'platform.workspace.files', catalog:'projects', projectId:f.context.runtimeScope.projectId, filePath:`${input.folder}/${input.fileName}`,workspacePath:`${input.folder}/${input.fileName}`} } }
  f.capabilities[WorkspaceFilesRuntimeCapability.id].resolveRuntimeReference = async ref => ref
  const dataSources = new DashboardDataSourceService(f.service, f.library, { require: key => f.capabilities[key.id] })
  const discoveries = []
  f.capabilities['platform.analytics'].discover = async (actor, input) => {
    discoveries.push({ actor, input })
    if (f.calls.denied) throw Error('SOURCE_ACCESS_REVOKED')
    const queryContract = { operation: binding.operation, contractVersion: binding.contractVersion, payloadSchema: { type: 'object' }, instructions: 'Synthetic fixture: inspect the existing sales query.' }
    if(input.source.kind === 'definition') return {items:[{id:'file',name:'Synthetic file table',kind:'dataset',metadata:{binding:{...binding,source:input.source,providerId:'file.table'}}}],queryContract}
    if(input.request?.kind === 'inspect') return {items:[{id:'sales',name:'Synthetic sales table',kind:'dataset',metadata:{object:{schema:'public',name:'sales',kind:'table'},columns:binding.output.fields.map(field=>({name:field.sourceField,dataType:field.logicalType==='string'?'text':'numeric',nullable:field.nullable,description:field.label})),binding:{...binding}}}],queryContract}
    return {items:[{id:'sales',name:'Synthetic sales table',kind:'dataset',inspectRequest:{kind:'inspect'},metadata:{objectKind:'table'}}],queryContract}
  }
  const templates = new DashboardTemplateService(f.service, f.library)
  return { ...f, discoveries, templates, authoring, dataSources, provider: new DashboardLibraryViewProvider(f.service, f.library, templates, ...Array(9).fill(undefined), dataSources) }
}

module.exports = { dataViewFixture }

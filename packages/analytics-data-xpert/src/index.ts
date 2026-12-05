import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INTEGRATION_PERMISSION_SERVICE_TOKEN, type XpertPlugin, type IntegrationPermissionService } from '@xpert-ai/plugin-sdk'
import { DATA_XPERT_INTEGRATION } from './lib/integration'
import { AnalyticsDataXpertPlugin } from './lib/plugin'
const packageJson: { name: string; version: string; xpert: { plugin: { level: XpertPlugin['meta']['level']; artifactNamespace: string } } } = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'))
const plugin: XpertPlugin = {
  meta: { name: packageJson.name, version: packageJson.version, category: 'tools', displayName: 'data-xpert Analytics', description: 'data-xpert Analytics', author: 'XpertAI', level: packageJson.xpert.plugin.level, artifactNamespace: packageJson.xpert.plugin.artifactNamespace },
  permissions: [{ type: 'integration', service: DATA_XPERT_INTEGRATION, operations: ['read'] }],
  register: (context) => ({
    module: AnalyticsDataXpertPlugin,
    providers: [{
      provide: INTEGRATION_PERMISSION_SERVICE_TOKEN,
      // Host services bind after Nest initialization; resolve only when an authorized operation executes.
      useValue: {
        readForConnector: (id: string, provider: string, scope: { tenantId: string; organizationId: string | null }) => {
          const reader = context.resolve<IntegrationPermissionService>(INTEGRATION_PERMISSION_SERVICE_TOKEN)
          if (!reader.readForConnector) throw new Error('DATAX_INTEGRATION_READER_UNAVAILABLE')
          return reader.readForConnector(id, provider, scope)
        }
      }
    }]
  })
}
export default plugin

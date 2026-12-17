import { copy } from './i18n'
import type { PluginMarketplaceAppConfig } from '@xpert-ai/contracts'

export const dashboardAppConfig = {
  scope: 'organization',
  assistantTemplateKey: 'live-dashboard-assistant',
  workspace: {
    mode: 'dedicated', sharing: 'private',
    name: copy('workspace.name'),
    description: copy('workspace.description')
  },
  knowledgebases: [],
  modelRequirements: { primary: true },
  presentation: {
    developer: 'Xpert AI',
    tagline: copy('app.tagline'),
    longDescription: copy('app.overview'),
    screenshots: [
      './assets/branding/cover-v1.webp',
      './assets/previews/trend-workspace.png',
      './assets/previews/profit-atlas.png',
      './assets/previews/customer-brief.png'
    ],
    features: [
      { key: 'visual-styles', title: copy('features.styles.title'), description: copy('features.styles.description') },
      { key: 'superstore', title: copy('features.retail.title'), description: copy('features.retail.description') },
      { key: 'examples', title: copy('features.examples.title'), description: copy('features.examples.description') },
      { key: 'project', title: copy('features.project.title'), description: copy('features.project.description') },
      { key: 'draft', title: copy('features.draft.title'), description: copy('features.draft.description') }
    ],
    useCases: [copy('useCase.sales'), copy('useCase.production')],
    dataScope: copy('app.dataScope'),
    initializationSummary: copy('setup.summary'),
    initializationSteps: [copy('setup.workspace'), copy('setup.template'), copy('setup.publish')]
  },
  entry: { type: 'assistant-chat' }
} satisfies PluginMarketplaceAppConfig

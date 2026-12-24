import { XpertTypeEnum, XpertWorkbenchInitialLayoutEnum, type TAvatar, type TXpertWorkbenchOptions } from '@xpert-ai/contracts'
import type { XpertTemplateCatalogProvider, XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { DASHBOARD_PROJECT_TYPE } from './project'
import { dashboardIcon } from './dashboard-icon'
import { workspacePrompts } from './prompt-workflows'
import { copy, dashboardLocale, dashboardLocales, dashboardMessages, type DashboardLocale } from './i18n'
import en from '../remote/locales/en.json'
import zhHans from '../remote/locales/zh-Hans.json'
import zhHant from '../remote/locales/zh-Hant.json'

const starterMessages = { en, 'zh-Hans': zhHans, 'zh-Hant': zhHant }

function authorQuestions(locale: DashboardLocale) {
  const starter = starterMessages[locale]
  return [
    { label: starter.regionalTitle, prompt: starter.regionalPrompt },
    { label: starter.realDataTitle, prompt: dashboardMessages(locale)['author.useData'] }
  ]
}

const authorAvatar = {
  url: `data:image/svg+xml;base64,${Buffer.from(dashboardIcon.value).toString('base64')}`
} satisfies TAvatar
const authorWorkbench = {
  initialLayout: XpertWorkbenchInitialLayoutEnum.WorkbenchMaximized,
  defaultViewKey: 'live-dashboard-library__explore'
} satisfies TXpertWorkbenchOptions

function template(monitor: boolean, locale: DashboardLocale): XpertTemplateContribution {
  const t = dashboardMessages(locale)
  const welcomePrompts = monitor ? [] : authorQuestions(locale)
  const middlewareProviders = monitor
    ? ['LiveDashboardMonitor', 'scheduler']
    : ['ProjectMiddleware', 'LiveDashboard', 'SandboxFile', 'skillsMiddleware', 'WebTools', 'LoopGuardMiddleware']
  const dslContent = JSON.stringify({
    team: { name: monitor ? 'live-dashboard-monitor' : 'live-dashboard-assistant', type: 'agent',
      title: monitor ? '看板巡检' : t['author.title'], version: monitor ? '1' : '10', agent: { key: 'Agent_Dashboard' },
      avatar: monitor ? undefined : authorAvatar,
      options: {
        workspaceScope: { mode: 'project-required', ...(monitor ? {} : { onMissing: 'create' }), projectType: DASHBOARD_PROJECT_TYPE },
        workbench: monitor ? undefined : authorWorkbench
      },
      features: monitor ? {} : { sandbox: { enabled: true }, opener: { enabled: true,
        message: t['author.greeting'], questions: welcomePrompts } },
      // Reading a recipe, registering its file and validating filters spans multiple graph steps per tool call.
      agentConfig: { recursionLimit: monitor ? 100 : 300 }, workspaceDataScope: 'shared', knowledgebases: [], toolsets: [], tags: [] },
    nodes: [
      { type: 'agent', key: 'Agent_Dashboard', position: { x: 200, y: 100 }, entity: { key: 'Agent_Dashboard',
        name: monitor ? 'dashboard-monitor' : 'dashboard-author', title: monitor ? '看板巡检' : t['author.agent'],
        avatar: monitor ? undefined : authorAvatar,
        prompt: monitor
          ? 'Inspect explicitly selected published dashboards in the current Project. Use dashboard_inspect to check live bindings as the scheduled run actor. Report failed bindings, incomplete results and the observed freshness; never claim business-data freshness from query time alone. Do not change definitions, publish, or expand access. Only schedule work when the human requests it. Use the user language.'
          : 'Create and maintain dashboards in the current Project. Discuss metrics and plans directly. When asked to produce a dashboard, select a Project first if needed, then read the live-dashboard skill before authoring. For a library card, use the attached reference files and the live-dashboard skill to author new HTML for the current Project. For skill examples use read_skill_file to read examples/catalog.json and the selected recipe directly relative to the catalog SKILL.md path; do not list sandbox directories to locate bundled files. After a successful draft receipt, report the receipt and let the user open its emitted card; do not reopen/update an unchanged dashboard merely to verify the save. For public-data research, read references/public-data.md from the live-dashboard skill, retrieve evidence with web_search and web_fetch, save verified observations as a Project file.table source and create a query-backed draft. Empty local sources do not imply that public data is unavailable. Finish supported dimensions and disclose gaps; ask for uploads only when necessary private data or access is missing. Ask whether to use labeled synthetic demo data or authorized real data when unspecified. Small onboarding demo files belong to the current Project and use file.table after registration. Use the selected recipe’s declared provider, prerequisites and query plans. If its authorized source is unavailable, report the missing prerequisite. Never substitute demo values for missing real data. For enterprise BI pages, read themes/README.md, choose one visual style appropriate to the requested analysis and read its guide and complete recipe. For multi-page examples, follow the theme and library choices specified for each page in the recipe. Use echarts plus exactly one matching theme library, adapt chart fields to discovered data, and preserve the selected theme on edits unless a redesign is requested. Discover registered data sources and validate exact bindings. Preserve the selected Artifact, component IDs and current draft revision on edits. Saving is not publication. Publication requires a manager in the Workbench. Never infer another dashboard from titles or recency. Use the user language.',
        collaboratorNames: [], toolsetIds: [], knowledgebaseIds: [] } },
      ...middlewareProviders.map((provider, index) => ({
        type: 'workflow', key: `Middleware_${provider}`, position: { x: 550, y: 100 + index * 120 },
        entity: { type: 'middleware', key: `Middleware_${provider}`, title: provider, provider, required: true,
          ...(provider === 'LiveDashboard' ? { options: { maxModelCalls: 64 } } : {}),
          ...(provider === 'LoopGuardMiddleware' ? { options: { warnThreshold: 3, hardLimit: 5, windowSize: 20, onLoop: 'end' } } : {}) }
      }))
    ],
    connections: middlewareProviders.map(provider => ({
      type: 'workflow', key: `Agent_Dashboard/Middleware_${provider}`, from: 'Agent_Dashboard', to: `Middleware_${provider}`, required: true
    }))
  })

  return {
    key: monitor ? 'live-dashboard-monitor' : 'live-dashboard-assistant',
    name: monitor ? 'Live Dashboard Monitor' : 'Live Dashboard Assistant',
    title: monitor ? '看板巡检' : copy('author.title'), type: XpertTypeEnum.Agent, icon: dashboardIcon,
    ...(monitor ? {} : { avatar: authorAvatar, availableLocales: [...dashboardLocales], locale }),
    description: monitor ? '在项目内以授权身份检查正式看板，不修改或发布。' : copy('author.description'),
    targetApps: ['xpert', 'data-xpert'], targetAppMeta: { xpert: { types: ['business-assistant'],
      capabilities: [monitor ? 'live_dashboard.monitor' : 'live_dashboard'], requiredPlugins: monitor ? ['@xpert-ai/plugin-live-dashboard'] : ['@xpert-ai/plugin-live-dashboard', '@xpert-ai/plugin-analytics-files', '@xpert-ai/plugin-web-tools', '@xpert-ai/plugin-loop-guard'] } },
    dependencies: { plugins: monitor ? ['@xpert-ai/plugin-live-dashboard'] : ['@xpert-ai/plugin-live-dashboard', '@xpert-ai/plugin-analytics-files', '@xpert-ai/plugin-web-tools', '@xpert-ai/plugin-loop-guard'],
      skills: monitor ? [] : [{ componentKey: 'live-dashboard', targetAgentKey: 'Agent_Dashboard' }] },
    category: 'Analytics',
    promptWorkflows: monitor ? undefined : workspacePrompts(locale),
    startPrompts: welcomePrompts.map(({ prompt }) => prompt),
    releaseNotes: monitor ? undefined : t['author.releaseNotes'],
    dslContent, default: false, order: monitor ? 36 : 35
  }
}

// Keep the original Chinese export for local tooling. The host supplies the language at installation.
export const dashboardTemplates = [template(false, 'zh-Hans'), template(true, 'zh-Hans')]

export const dashboardTemplateCatalog: XpertTemplateCatalogProvider = {
  kind: 'catalog',
  listTemplates() {
    // Omit defaultLocale so the host passes the installation language when no variant was selected.
    return dashboardTemplates.map(({ dslContent, promptWorkflows, startPrompts, releaseNotes, locale, ...metadata }) => metadata)
  },
  resolveTemplate(_context, key, language) {
    const [author, monitor] = dashboardTemplates
    if (key === monitor.key) return monitor
    if (key !== author.key) throw new Error('DASHBOARD_TEMPLATE_NOT_FOUND')
    const locale = dashboardLocale(language)
    return locale === 'zh-Hans' ? author : template(false, locale)
  }
}

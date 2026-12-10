import { XpertTypeEnum } from '@xpert-ai/contracts'
import type { XpertTemplateContribution } from '@xpert-ai/plugin-sdk'
import { DASHBOARD_PROJECT_TYPE } from './project'
import { dashboardIcon } from './dashboard-icon'
import { dashboardWorkspacePrompts } from './prompt-workflows'
import entries from '../../skills/live-dashboard/examples/welcome.json'

const welcomePrompts = entries.map(({ label, prompt }) => ({ label, prompt }))

const dsl = (monitor: boolean) => JSON.stringify({
  team: { name: monitor ? 'live-dashboard-monitor' : 'live-dashboard-assistant', type: 'agent',
    title: monitor ? '看板巡检' : '实时看板助理', version: monitor ? '1' : '8', agent: { key: 'Agent_Dashboard' },
    options: { workspaceScope: { mode: 'project-required', ...(monitor ? {} : { onMissing: 'create' }), projectType: DASHBOARD_PROJECT_TYPE } },
    features: monitor ? {} : { sandbox: { enabled: true }, opener: { enabled: true,
      message: '用数据，发现业务洞察', questions: welcomePrompts } },
    // Reading a recipe, registering its file and validating filters spans multiple graph steps per tool call.
    agentConfig: { recursionLimit: monitor ? 100 : 300 }, workspaceDataScope: 'shared', knowledgebases: [], toolsets: [], tags: [] },
  nodes: [
    { type: 'agent', key: 'Agent_Dashboard', position: { x: 200, y: 100 }, entity: { key: 'Agent_Dashboard',
      name: monitor ? 'dashboard-monitor' : 'dashboard-author', title: monitor ? '看板巡检' : '看板制作',
      prompt: monitor
        ? 'Inspect explicitly selected published dashboards in the current Project. Use dashboard_inspect to check live bindings as the scheduled run actor. Report failed bindings, incomplete results and the observed freshness; never claim business-data freshness from query time alone. Do not change definitions, publish, or expand access. Only schedule work when the human requests it. Use the user language.'
        : 'Create and maintain dashboards in the current Project. Discuss metrics and plans directly. When asked to produce a dashboard, select a Project first if needed, then read the live-dashboard skill before authoring. For a library card, use the attached reference files and the live-dashboard skill to author new HTML for the current Project. For skill examples use read_skill_file to read examples/catalog.json and the selected recipe directly relative to the catalog SKILL.md path; do not list sandbox directories to locate bundled files. After a successful draft receipt, report the receipt and let the user open its emitted card; do not reopen/update an unchanged dashboard merely to verify the save. For public-data research, read references/public-data.md from the live-dashboard skill, retrieve evidence with web_search and web_fetch, save verified observations as a Project file.table source and create a query-backed draft. Empty local sources do not imply that public data is unavailable. Finish supported dimensions and disclose gaps; ask for uploads only when necessary private data or access is missing. Ask whether to use labeled synthetic demo data or authorized real data when unspecified. Small onboarding demo files belong to the current Project and use file.table after registration. Use the selected recipe’s declared provider, prerequisites and query plans. If its authorized source is unavailable, report the missing prerequisite. Never substitute demo values for missing real data. For enterprise BI pages, read themes/README.md, choose one visual style appropriate to the requested analysis and read its guide and complete recipe. For multi-page examples, follow the theme and library choices specified for each page in the recipe. Use echarts plus exactly one matching theme library, adapt chart fields to discovered data, and preserve the selected theme on edits unless a redesign is requested. Discover registered data sources and validate exact bindings. Preserve the selected Artifact, component IDs and current draft revision on edits. Saving is not publication. Publication requires a manager in the Workbench. Never infer another dashboard from titles or recency. Use the user language.',
      collaboratorNames: [], toolsetIds: [], knowledgebaseIds: [] } },
    ...(monitor ? ['LiveDashboardMonitor', 'scheduler'] : ['ProjectMiddleware', 'LiveDashboard', 'SandboxFile', 'skillsMiddleware', 'WebTools']).map((provider, index) => ({
      type: 'workflow', key: `Middleware_${provider}`, position: { x: 550, y: 100 + index * 120 },
      entity: { type: 'middleware', key: `Middleware_${provider}`, title: provider, provider, required: true,
        ...(provider === 'LiveDashboard' ? { options: { maxModelCalls: 64 } } : {}) }
    }))
  ],
  connections: (monitor ? ['LiveDashboardMonitor', 'scheduler'] : ['ProjectMiddleware', 'LiveDashboard', 'SandboxFile', 'skillsMiddleware', 'WebTools']).map(provider => ({
    type: 'workflow', key: `Agent_Dashboard/Middleware_${provider}`, from: 'Agent_Dashboard', to: `Middleware_${provider}`, required: true
  }))
})

export const dashboardTemplates: XpertTemplateContribution[] = [false, true].map(monitor => ({
  key: monitor ? 'live-dashboard-monitor' : 'live-dashboard-assistant',
  name: monitor ? 'Live Dashboard Monitor' : 'Live Dashboard Assistant',
  title: monitor ? '看板巡检' : '实时看板助理', type: XpertTypeEnum.Agent, icon: dashboardIcon,
  description: monitor ? '在项目内以授权身份检查正式看板，不修改或发布。' : '在项目内制作和维护看板，草稿与正式发布分离。',
  targetApps: ['xpert', 'data-xpert'], targetAppMeta: { xpert: { types: ['business-assistant'],
    capabilities: [monitor ? 'live_dashboard.monitor' : 'live_dashboard'], requiredPlugins: monitor ? ['@xpert-ai/plugin-live-dashboard'] : ['@xpert-ai/plugin-live-dashboard', '@xpert-ai/plugin-analytics-files', '@xpert-ai/plugin-web-tools'] } },
  dependencies: { plugins: monitor ? ['@xpert-ai/plugin-live-dashboard'] : ['@xpert-ai/plugin-live-dashboard', '@xpert-ai/plugin-analytics-files', '@xpert-ai/plugin-web-tools'],
    skills: monitor ? [] : [{ componentKey: 'live-dashboard', targetAgentKey: 'Agent_Dashboard' }] },
  category: 'Analytics',
  promptWorkflows: monitor ? undefined : dashboardWorkspacePrompts,
  startPrompts: monitor ? [] : welcomePrompts.map(({ prompt }) => prompt),
  releaseNotes: monitor ? undefined : 'The Agent authors example and analysis dashboards as new HTML files using the selected references. Existing Assistant identity and saved dashboards are preserved on template update.',
  dslContent: dsl(monitor), default: false, order: monitor ? 36 : 35
}))

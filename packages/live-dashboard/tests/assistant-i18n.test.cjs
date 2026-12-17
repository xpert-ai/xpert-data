const { test } = require('node:test')
const assert = require('node:assert/strict')
const { RequestContext } = require('@xpert-ai/plugin-sdk')
const { dashboardLocales, dashboardLocale, copy } = require('../dist/lib/i18n')
const { dashboardApp } = require('../dist/lib/project')
const { DashboardMiddleware } = require('../dist/lib/middleware')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider')
const { dashboardTemplates } = require('../dist/lib/templates')
const { templates } = require('../dist/index').default
const authorKey = dashboardApp.appConfig.assistantTemplateKey

test('server catalogs have identical, nonempty keys and support platform locale aliases', () => {
  const keys = Object.keys(require('../dist/locales/en.json')).sort()
  for (const locale of dashboardLocales) {
    const strings = require(`../dist/locales/${locale}.json`)
    assert.deepEqual(Object.keys(strings).sort(), keys)
    for (const key of keys) assert.ok(strings[key].trim(), `${locale}: ${key}`)
  }
  for (const [alias, expected] of [
    ['en_US', 'en'], ['zh', 'zh-Hans'], ['zh_CN', 'zh-Hans'], ['zh-Hans-TW', 'zh-Hans'],
    ['zh_Hant', 'zh-Hant'], ['zh-TW', 'zh-Hant'], ['zh-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'],
    ['zh-Hant-CN', 'zh-Hant'], ['fr-FR', 'en'], ['bad locale', 'en'], [undefined, 'en']
  ]) assert.equal(dashboardLocale(alias), expected)
})

test('the catalog lists one author, resolves only known keys and leaves the monitor unchanged', async () => {
  assert.equal(templates.kind, 'catalog')
  const entries = await templates.listTemplates({})
  assert.deepEqual(entries.map(entry => entry.key), [authorKey, 'live-dashboard-monitor'])
  assert.deepEqual(entries[0].availableLocales, dashboardLocales)
  assert.equal(entries[0].defaultLocale, undefined)
  for (const entry of entries) {
    assert.equal(entry.dslContent, undefined)
    assert.equal(entry.promptWorkflows, undefined)
  }
  for (const locale of dashboardLocales) {
    assert.deepEqual(await templates.resolveTemplate({}, 'live-dashboard-monitor', locale), dashboardTemplates[1])
  }
  await assert.rejects(async () => templates.resolveTemplate({}, 'missing', 'en'), /DASHBOARD_TEMPLATE_NOT_FOUND/)
})

test('installation localizes the opener and twelve workflows without switching another request’s language', async t => {
  const strategy = new DashboardMiddleware({})
  let current = 'en'
  t.mock.method(RequestContext, 'getLanguageCode', () => current)
  const variants = [
    ['zh_TW', 'zh-Hant', 'zh_Hant', '即時看板助理'],
    ['en-US', 'en', 'en_US', 'Live Dashboard Assistant'],
    ['zh_CN', 'zh-Hans', 'zh_Hans', '实时看板助理'],
    ['fr', 'en', 'en_US', 'Live Dashboard Assistant']
  ]
  const results = await Promise.all(variants.map(([language]) => templates.resolveTemplate({}, authorKey, language)))
  for (const [i, [language, locale, field, title]] of variants.entries()) {
    current = language
    const author = results[i]
    const text = require(`../dist/locales/${locale}.json`)
    const ui = require(`../dist/remote/locales/${locale}.json`)
    const {team, nodes} = JSON.parse(author.dslContent)
    assert.equal(author.locale, locale)
    assert.equal(team.title, title)
    assert.equal(author.title[field], title)
    assert.equal(author.description[field], text['author.description'])
    assert.equal(team.options.workbench.defaultViewKey, 'live-dashboard-library__explore')
    assert.deepEqual(team.avatar, author.avatar)
    const agent = nodes.find(node => node.key === team.agent.key)
    assert.equal(agent.entity.title, text['author.agent'])
    assert.equal(agent.entity.prompt, JSON.parse(dashboardTemplates[0].dslContent).nodes[0].entity.prompt)
    assert.equal(team.features.opener.message, text['author.greeting'])
    assert.deepEqual(team.features.opener.questions, [
      { label: ui.regionalTitle, prompt: ui.regionalPrompt },
      { label: ui.realDataTitle, prompt: text['author.useData'] }
    ])
    assert.deepEqual(author.startPrompts, team.features.opener.questions.map(item => item.prompt))
    assert.equal(author.promptWorkflows.length, 12)
    const commands = strategy.meta.slashCommands
    for (const workflow of author.promptWorkflows) {
      const command = commands.find(item => 'live-' + item.name === workflow.name)
      assert.equal(workflow.label, command.label[field])
      assert.equal(workflow.description, command.description[field])
      assert.equal(workflow.argsHint, command.argsHint)
      assert.equal(workflow.template, command.action.template)
      assert.ok(workflow.template.endsWith(text['workflow.requirements'] + '\n\n{{args}}'))
    }
  }
})

test('setup and workbench action labels use the server catalogs without exposing operation IDs', () => {
  const views = new DashboardLibraryViewProvider().getViewManifests(
    {hostType:'agent', capabilities:{features:['live_dashboard']}}, 'agent.workbench'
  )
  assert.deepEqual(dashboardApp.displayName, copy('app.name'))
  assert.deepEqual(dashboardApp.appConfig.presentation.tagline, copy('app.tagline'))
  const explore = views.find(view => view.key === 'explore')
  assert.deepEqual(explore.title, copy('view.explore'))
  assert.ok(explore.actions.length > 0)
  for (const action of explore.actions) {
    for (const field of ['en_US', 'zh_Hans', 'zh_Hant']) {
      assert.ok(action.label[field].trim())
      assert.notEqual(action.label[field], action.key)
    }
  }
})

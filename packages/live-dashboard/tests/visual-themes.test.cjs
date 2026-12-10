const { test } = require('node:test'), assert = require('node:assert/strict')
const { readFileSync } = require('node:fs'), { randomUUID } = require('node:crypto')
const designs = require('../scripts/content/builtin-theme-designs.json')
const { themeDesignSchema, themeStyles } = require('../dist/lib/library/theme-design')
const { decodePackage, reference } = require('../dist/lib/library/archive')
const { resourceV2Schema } = require('../dist/lib/library/resource-contract')
const { LibraryBuiltinThemesService } = require('../dist/lib/library/builtin-themes.service')
const { templates } = require('../examples/analysis-templates/analysis-template-content.cjs')
const { html } = require('../examples/analysis-templates/analysis-template-html.cjs')
const pack = key => decodePackage(readFileSync(`${__dirname}/../dist/builtin-themes/${key}.zip`))

test('43 portable themes retain stable identities, truthful covers and validated presentation-only values', () => {
  assert.equal(designs.length, 43)
  const signatures = new Set()
  for (const item of designs) {
    const archive = pack(item.key), theme = archive.resources[0]
    assert.equal(theme.catalogKey, item.key); assert.deepEqual(theme.content.design, themeDesignSchema.parse(item.design))
    assert.equal(archive.roots[0].sha256, reference(theme).sha256)
    assert.ok(archive.blobs.get(theme.assets[0].sha256).equals(readFileSync(`${__dirname}/../assets/library/catalog/${item.key}.png`)))
    const css = themeStyles(item.design); signatures.add(css)
    assert.doesNotMatch(css, /url\(|@import|<script|javascript:/i)
  }
  assert.equal(signatures.size, 43)
  const legacy = pack(designs[0].key).resources[0]
  assert.doesNotThrow(() => resourceV2Schema.parse({ ...legacy, content: { renderer: 'live-dashboard.standard', theme: 'slate' } }))
  assert.equal(themeDesignSchema.safeParse({ ...designs[0].design, colors: { ...designs[0].design.colors, accent: '</style><script>alert(1)</script>' } }).success, false)
  assert.equal(themeDesignSchema.safeParse({ ...designs[0].design, css: 'body{display:none}' }).success, false)
})

test('each analysis reference uses the HTML theme contract', () => {
  for (const spec of templates) assert.match(html(spec), /name="xpert-theme-contract" content="analysis-v1"/)
})

test('theme preparation checks authorization and writes a scoped recipe without creating or sending a dashboard', async () => {
  const document = pack(designs[0].key).resources[0], writes = [], releaseId = randomUUID(), requestId = randomUUID()
  let allowed = true, resolves = 0
  const catalog = { async actor() { if (!allowed) throw Error('DENIED'); return { tenantId: randomUUID() } }, async resolve() { resolves++; return { document } } }
  const service = new LibraryBuiltinThemesService(catalog, {}, { require() { return { async writeRuntimeBuffer(input) { writes.push(input); return { workspacePath: `${input.folder}/${input.fileName}` } } } } })
  const result = await service.prepare({ hostType: 'project', hostId: 'project', projectId: 'project', workspaceId: 'workspace' }, { releaseId, requestId })
  assert.equal(result.workspaceFiles.length, 2); assert.equal(resolves, 2)
  const recipe = JSON.parse(writes.find(x => x.fileName === 'theme-recipe.json').buffer)
  assert.equal(recipe.releaseId, releaseId); assert.deepEqual(recipe.theme, reference(document))
  assert.equal(writes.find(x => x.fileName === 'theme.css').buffer.toString(), themeStyles(document.content.design))
  assert.ok(writes.every(x => x.folder.startsWith(`dashboards/library-themes/${requestId}/`)))
  allowed = false; await assert.rejects(() => service.prepare({}, { releaseId, requestId }), /DENIED/)
  assert.equal(writes.length, 2)
})

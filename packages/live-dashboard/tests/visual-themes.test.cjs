const { test } = require('node:test'), assert = require('node:assert/strict')
const { readFileSync } = require('node:fs'), { randomUUID } = require('node:crypto')
const designs = require('../src/lib/library/builtin-theme-designs.json')
const { themeDesignSchema, themeStyles } = require('../dist/lib/library/theme-design')
const { compileTemplate } = require('../dist/lib/library/template-compiler')
const { decodePackage, reference } = require('../dist/lib/library/archive')
const { resourceV2Schema } = require('../dist/lib/library/resource-contract')
const { LibraryBuiltinThemesService } = require('../dist/lib/library/builtin-themes.service')
const { templates } = require('../scripts/analysis-template-content.cjs')
const { html } = require('../scripts/analysis-template-html.cjs')
const { parse } = require('parse5')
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

test('compiler freezes the theme with all six HTML templates without changing their scripts or binding context', () => {
  for (const spec of templates) {
    const archive = decodePackage(readFileSync(`${__dirname}/../dist/builtin-templates/analysis-template-${spec.key}.zip`))
    const template = archive.resources.find(x => x.kind === 'analysis-template')
    const options = { id: randomUUID(), title: 'Styled analysis', theme: 'system', html: html(spec), parameters: {},
      origin: { schema: 'xpert.library.instance', version: 1, template: reference(template), inputs: [], parameters: {} } }
    const input = { slot: 'data', mapping: Object.fromEntries(spec.fields.map(([key]) => [key, 'mapped_'+key])), source: { type: 'dataset', artifactId: randomUUID(), revision: 1 } }
    const bound = [{ input, synthetic: true, origin: input.source, binding: { id: 'data', source: require('../examples/postgres-sales.json').bindings[0].source, providerId: 'file.table', operation: 'query', contractVersion: 1, payload: { key: 'opaque' }, parameters: [], output: { datasetId: 'data', grain: spec.grain.map(key => 'mapped_'+key), fields: spec.fields.map(([key,label,logicalType]) => ({ id: 'mapped_'+key, sourceField: 'mapped_'+key, label, logicalType, role: logicalType==='string'?'dimension':'measure', nullable: false })) } } }]
    options.origin.inputs = [{ slot: 'data', mapping: input.mapping, source: input.source }]
    const base = compileTemplate(template, bound, options)
    const scripts = doc => { const values = []; function visit(n) { if (n.tagName === 'script') values.push(n.childNodes?.[0]?.value); n.childNodes?.forEach(visit) } visit(parse(doc)); return values }
    for (const { design } of designs) {
      const result = compileTemplate(template, bound, { ...options, design })
      assert.deepEqual(scripts(result.presentation.html), scripts(base.presentation.html))
      assert.deepEqual(result.bindings, base.bindings); assert.deepEqual(result.controls, base.controls)
      assert.ok(result.presentation.html.includes('id="xpert-visual-theme"'))
    }
    assert.throws(() => compileTemplate(template, bound, { ...options, html: '<html><body>Custom</body></html>', design: designs[0].design }), /LIBRARY_THEME_INCOMPATIBLE/)
  }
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

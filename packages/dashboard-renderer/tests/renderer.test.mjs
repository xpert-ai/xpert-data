import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readRendererHtml } from '../src/index.mjs'

test('the built document runs without network access or a host API shim', () => {
  const html = readRendererHtml()
  assert.match(html, /^<!doctype html>/i)
  assert.match(html, /connect-src 'none'/)
  assert.ok(html.includes('dashboard-snapshot'))
  assert.doesNotMatch(html, /<script[^>]*\bsrc=|<link[^>]*\bhref=|window\.fetch\s*=|window\.openai|__DATASCIENCE_ARTIFACT_HOSTING__/i)
})

test('all renderer locales have the same messages and interpolation keys', () => {
  const catalog = locale => JSON.parse(readFileSync(new URL(`../src/locales/${locale}.json`, import.meta.url), 'utf8'))
  const en = catalog('en')
  const placeholders = value => value.match(/{{\w+}}/g)?.sort() ?? []
  for (const locale of ['zh-Hans', 'zh-Hant']) {
    const translated = catalog(locale)
    assert.deepEqual(Object.keys(translated).sort(), Object.keys(en).sort())
    for (const key of Object.keys(en)) {
      assert.ok(translated[key].trim(), key)
      assert.deepEqual(placeholders(translated[key]), placeholders(en[key]), key)
    }
  }
})

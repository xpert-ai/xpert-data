import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readRendererHtml } from '../src/index.mjs'

test('migration preserves the accepted upstream renderer bytes', () => {
  const metadata = JSON.parse(readFileSync(new URL('../UPSTREAM.json', import.meta.url), 'utf8'))
  const html = readRendererHtml()
  assert.equal(createHash('sha256').update(html).digest('hex'), metadata.sha256)
  assert.match(html, /<!doctype html>/i)
})

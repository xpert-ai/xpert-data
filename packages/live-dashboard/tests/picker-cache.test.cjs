const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function setup() {
  let now = 0
  const api = {}
  vm.runInNewContext(ts.transpileModule(readFileSync(require.resolve('../src/remote/picker-cache.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, { exports: api, Date: { now: () => now } })
  return { api, advance: value => { now += value } }
}
test('reopening reuses a resolved page regardless of elapsed time until invalidated', async () => {
  const { api, advance } = setup(); let calls = 0
  const load = async () => ++calls
  assert.equal(await api.requestPickerPage('project/a/all', load), 1)
  assert.equal(await api.requestPickerPage('project/a/all', load), 1)
  advance(600000)
  assert.equal(await api.requestPickerPage('project/a/all', load), 1)
  api.invalidatePickerCache()
  assert.equal(await api.requestPickerPage('project/a/all', load), 2)
  assert.equal(await api.requestPickerPage('project/b/all', load), 3)
  assert.equal(await api.requestPickerPage('project/a/shared', load), 4)
})
test('rapid reopen shares pending work; invalidation rejects late replies', async () => {
  const { api } = setup(); let resolve, calls = 0
  const load = () => { calls++; return new Promise(done => { resolve = done }) }
  const first = api.requestPickerPage('page', load), second = api.requestPickerPage('page', load)
  assert.equal(first, second); assert.equal(calls, 1)
  api.invalidatePickerCache(); resolve('old actor')
  await assert.rejects(first, /context changed/)
  assert.equal(api.readPickerCache('page'), undefined)
  assert.equal(await api.requestPickerPage('page', async () => 'current actor'), 'current actor')
})
test('failed responses are retryable and the cache is bounded', async () => {
  const { api } = setup()
  await assert.rejects(api.requestPickerPage('page', async () => { throw Error('denied') }), /denied/)
  assert.equal(api.readPickerCache('page'), undefined)
  assert.equal(await api.requestPickerPage('page', async () => 'ok'), 'ok')
  for(let i=0;i<65;i++) api.writePickerCache('key/'+i, i)
  assert.equal(api.readPickerCache('key/0'), undefined)
  assert.equal(api.readPickerCache('key/64').value, 64)
})

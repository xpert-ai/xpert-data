const { test } = require('node:test')
const assert = require('node:assert/strict')
const { postgresTableBinding } = require('../dist/lib/table-binding')
const { analyticsBindingSchema } = require('@xpert-ai/plugin-sdk/analytics')
const source = { kind: 'data-source', dataSourceId: '5f2d4746-590a-4823-9c8f-575bbfe93d3e' }

test('inspected tables become reusable queries with quoted identifiers and exact field types', () => {
  const types = ['bigint','numeric(20, 4)','integer','double precision','boolean','date','timestamp with time zone','timestamp without time zone','jsonb','USER-DEFINED']
  const detail = { object:{schema:'s"ales',name:'odd"; DROP TABLE x;--',kind:'table'},
    columns:types.map((dataType,index)=>({name:index===0?'id"':'field_'+index,dataType,nullable:index!==0})),
    keys:[{kind:'primary',columns:['id"']}],definition:'',diagnostics:[] }
  const binding = analyticsBindingSchema.parse(postgresTableBinding(detail,source))
  assert.deepEqual(binding.source,source)
  assert.equal(binding.providerId,'postgres.sql')
  assert.ok(binding.payload.sql.endsWith('FROM "s""ales"."odd""; DROP TABLE x;--"'))
  assert.ok(binding.payload.sql.includes('"id""" AS "id"""'))
  assert.ok(binding.payload.sql.includes('CAST("field_7" AS text) AS "field_7"'))
  assert.deepEqual(binding.output.fields.map(field=>field.logicalType),['int64','decimal','float64','float64','boolean','date','timestamp','string','string','string'])
  assert.deepEqual(binding.output.grain,['column_1'])
  assert.equal(binding.output.fields[1].role,'dimension','Do not infer business measures from numeric types')
  assert.equal(binding.output.fields[0].nullable,false)
  assert.deepEqual(binding.payload.parameterOrder,[])
  assert.ok(!binding.payload.sql.includes(' LIMIT '),'Preview limits must not silently persist in the saved query')
})

test('views without a primary key keep unasserted grain and original field names', () => {
  const binding=postgresTableBinding({object:{name:'orders',kind:'view',database:'warehouse',schema:'reporting'},columns:[{name:'region',dataType:'text'}],keys:[],definition:'',diagnostics:[]},source)
  assert.deepEqual(binding.output.grain,[])
  assert.equal(binding.output.fields[0].sourceField,'region')
  assert.equal(binding.payload.location.database,'warehouse')
  assert.equal(binding.payload.sql,'SELECT CAST("region" AS text) AS "region" FROM "reporting"."orders"')
})

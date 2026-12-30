import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ensureStableHoldingIds,
  isPreviewHolding,
  isPreviewId,
  isValidUuid,
  normalizeHoldingForDb,
  stripPreviewHoldings,
} from '../src/utils/holdings.js'

const REAL_D_UUID = 'd4a1b2c3-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const USER_UUID = '11111111-2222-4333-8444-555555555555'

test('isPreviewId catches d1/d2 preview IDs without misclassifying real UUIDs starting with d', () => {
  assert.equal(isPreviewId('d1'), true)
  assert.equal(isPreviewId('d2'), true)
  assert.equal(isPreviewId('D99'), true)
  assert.equal(isPreviewId(REAL_D_UUID), false)
  assert.equal(isValidUuid(REAL_D_UUID), true)
  assert.equal(isValidUuid('d1'), false)
})

test('stripPreviewHoldings removes preview rows while preserving real UUIDs starting with d', () => {
  const mixed = [
    { id: 'd1', symbol: 'RELIANCE' },
    { id: 'd2', symbol: 'TCS' },
    { id: 'abc', is_demo: true, symbol: 'DEMO' },
    { id: REAL_D_UUID, symbol: 'INFY' },
  ]
  const clean = stripPreviewHoldings(mixed)
  assert.equal(clean.length, 1)
  assert.equal(clean[0].id, REAL_D_UUID)
  assert.equal(isPreviewHolding(mixed[0]), true)
  assert.equal(isPreviewHolding(mixed[3]), false)
})

test('normalizeHoldingForDb rejects preview holdings and preserves real d-prefixed UUIDs', () => {
  assert.throws(() => {
    normalizeHoldingForDb({ id: 'd1', name: 'Demo', symbol: 'DEMO', type: 'stock' }, USER_UUID)
  })

  const row = normalizeHoldingForDb(
    {
      id: REAL_D_UUID,
      name: '  Infosys  ',
      symbol: 'infy',
      type: 'stock',
      units: '10',
      avg_cost: '1500',
      current_price: '1700',
      buy_date: '',
    },
    USER_UUID
  )

  // Must keep exact same UUID so upsert updates rather than creating a duplicate row!
  assert.equal(row.id, REAL_D_UUID)
  assert.equal(row.user_id, USER_UUID)
  assert.equal(row.name, 'Infosys')
  assert.equal(row.symbol, 'INFY')
  assert.equal(row.buy_date, null)
})

test('ensureStableHoldingIds assigns UUID once for new holdings and leaves existing UUIDs intact', () => {
  let seq = 0
  const fakeUid = () => `00000000-0000-4000-8000-00000000000${++seq}`
  const list = ensureStableHoldingIds(
    [
      { id: 'd1', symbol: 'RELIANCE' },
      { id: REAL_D_UUID, symbol: 'INFY' },
      { symbol: 'SBIN' },
    ],
    fakeUid
  )
  assert.equal(list[0].id, 'd1')
  assert.equal(list[1].id, REAL_D_UUID)
  assert.equal(list[2].id, '00000000-0000-4000-8000-000000000001')
})

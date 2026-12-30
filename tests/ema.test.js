import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateEMA,
  detectCrossover,
  filterCompletedCandles,
  findHistoricalCrossovers,
  getNextCandleCheckMs,
  makeCrossoverKey,
  MIN_SETTLE_CANDLES,
} from '../src/utils/ema.js'

const approxEqual = (a, b, eps = 1e-9) => {
  assert.ok(Math.abs(a - b) <= eps, `Expected ${a} to be within ${eps} of ${b}`)
}

test('calculateEMA matches TradingView ta.ema(close, length) with SMA seed and zero extra smoothing', () => {
  const closes = [10, 11, 12, 13, 14, 15, 14, 16, 18, 17]
  const length = 5
  const k = 2 / (length + 1)

  const ema = calculateEMA(closes, length)
  assert.equal(ema.length, closes.length)

  // First length-1 entries must be null
  for (let i = 0; i < length - 1; i++) {
    assert.equal(ema[i], null)
  }

  // Seed at index 4 = SMA(10,11,12,13,14) = 12
  const expectedSeed = (10 + 11 + 12 + 13 + 14) / 5
  approxEqual(ema[4], expectedSeed)

  // Verify subsequent bars recursively
  let prev = expectedSeed
  for (let i = length; i < closes.length; i++) {
    const expected = closes[i] * k + prev * (1 - k)
    approxEqual(ema[i], expected)
    prev = expected
  }
})

test('calculateEMA handles length 50 over 300 bars accurately', () => {
  const closes = Array.from({ length: 300 }, (_, i) => 100 + Math.sin(i * 0.1) * 10 + i * 0.2)
  const ema = calculateEMA(closes, 50)
  const k = 2 / 51

  assert.equal(ema[48], null)
  const seed = closes.slice(0, 50).reduce((s, v) => s + v, 0) / 50
  approxEqual(ema[49], seed)

  let expected = seed
  for (let i = 50; i < closes.length; i++) {
    expected = closes[i] * k + expected * (1 - k)
    approxEqual(ema[i], expected)
  }

  // Constant series converges identically to the constant
  const flat = Array(260).fill(2500.5)
  const flatEma = calculateEMA(flat, 50)
  approxEqual(flatEma[259], 2500.5)
})

test('calculateEMA returns all nulls when insufficient candles are supplied', () => {
  const ema = calculateEMA([100, 102, 104], 50)
  assert.deepEqual(ema, [null, null, null])
})

test('filterCompletedCandles excludes forming intraday bar and sorts/deduplicates', () => {
  const nowSec = 1_700_000_200 // Arbitrary point 200s into a 300s (5m) bar
  const barClosed = 1_700_000_000 - 400 // Closed 200s ago
  const barJustClosed = 1_700_000_000 - 100 // Open 100s ago + 300s = exactly nowSec!
  const barForming = 1_700_000_000 // Forming: 1_700_000_000 + 300 > nowSec

  const raw = [
    { time: barForming, open: 100, high: 105, low: 99, close: 104, volume: 50 },
    { time: barJustClosed, open: 98, high: 101, low: 97, close: 100, volume: 40 },
    { time: barClosed, open: 95, high: 99, low: 94, close: 96, volume: 10 },
    { time: barClosed, open: 95, high: 99, low: 94, close: 98, volume: 30 }, // duplicate, latest wins
    { time: barClosed - 300, open: 90, high: 92, low: 89, close: NaN, volume: 5 }, // invalid
  ]

  const completed = filterCompletedCandles(raw, '5m', nowSec * 1000)
  assert.equal(completed.length, 2)
  assert.equal(completed[0].time, barClosed)
  assert.equal(completed[0].close, 98)
  assert.equal(completed[1].time, barJustClosed)
  assert.equal(completed[1].close, 100)
})

test('filterCompletedCandles handles NSE daily 1D close cutoff in IST', () => {
  // 2026-03-10 06:30 UTC = 12:00 IST (market open — today's daily bar is NOT completed)
  const middayIstMs = Date.UTC(2026, 2, 10, 6, 30, 0)
  // 2026-03-10 10:10 UTC = 15:40 IST (past 15:35 IST buffer — today's daily bar IS completed)
  const afterCloseIstMs = Date.UTC(2026, 2, 10, 10, 10, 0)

  const prevDay = Math.floor(Date.UTC(2026, 2, 9, 3, 45, 0) / 1000) // 09:15 IST Mar 9
  const today = Math.floor(Date.UTC(2026, 2, 10, 3, 45, 0) / 1000) // 09:15 IST Mar 10

  const raw = [
    { time: prevDay, close: 100 },
    { time: today, close: 105 },
  ]

  const duringMarket = filterCompletedCandles(raw, '1D', middayIstMs)
  assert.equal(duringMarket.length, 1)
  assert.equal(duringMarket[0].time, prevDay)

  const afterClose = filterCompletedCandles(raw, '1D', afterCloseIstMs)
  assert.equal(afterClose.length, 2)
  assert.equal(afterClose[1].time, today)
})

function buildSeries(len = 260) {
  return Array.from({ length: len }, (_, i) => ({
    time: 1_700_000_000 + i * 86400,
    open: 100,
    high: 102,
    low: 98,
    close: 100,
    volume: 1000,
  }))
}

test('detectCrossover detects exact bullish and bearish crossovers and respects 250-candle minimum', () => {
  // Too few candles (< 250) must return null even on a sharp cross
  const shortCandles = buildSeries(120)
  shortCandles[118].close = 100
  shortCandles[119].close = 120
  const shortEma = calculateEMA(shortCandles.map((c) => c.close), 50)
  assert.equal(
    detectCrossover({ candles: shortCandles, emaValues: shortEma, symbol: 'RELIANCE', timeframe: '1D', length: 50 }),
    null
  )

  // Bullish: prev.close === prevEma AND curr.close > currEma
  const bullCandles = buildSeries(MIN_SETTLE_CANDLES)
  bullCandles[248].close = 100 // exact touch = prevEma (100)
  bullCandles[249].close = 110
  const bullEma = calculateEMA(bullCandles.map((c) => c.close), 50)
  const bull = detectCrossover({
    candles: bullCandles,
    emaValues: bullEma,
    symbol: 'reliance',
    timeframe: '1D',
    length: 50,
  })
  assert.ok(bull)
  assert.equal(bull.direction, 'bullish')
  assert.equal(bull.symbol, 'RELIANCE')
  assert.equal(bull.price, 110)
  assert.equal(
    bull.key,
    makeCrossoverKey('RELIANCE', '1D', 50, bullCandles[249].time, 'bullish')
  )

  // Bearish: prev.close === prevEma AND curr.close < currEma
  const bearCandles = buildSeries(MIN_SETTLE_CANDLES)
  bearCandles[248].close = 100
  bearCandles[249].close = 90
  const bearEma = calculateEMA(bearCandles.map((c) => c.close), 50)
  const bear = detectCrossover({
    candles: bearCandles,
    emaValues: bearEma,
    symbol: 'TCS',
    timeframe: '15m',
    length: 50,
  })
  assert.ok(bear)
  assert.equal(bear.direction, 'bearish')
  assert.equal(bear.symbol, 'TCS')
  assert.equal(bear.timeframe, '15m')
})

test('detectCrossover returns null when price stays on the same side or closes exactly on EMA', () => {
  const flat = buildSeries(260)
  const flatEma = calculateEMA(flat.map((c) => c.close), 50)
  assert.equal(
    detectCrossover({ candles: flat, emaValues: flatEma, symbol: 'INFY', timeframe: '1D', length: 50 }),
    null
  )

  const above = buildSeries(260)
  for (let i = 200; i < 260; i++) above[i].close = 150
  const aboveEma = calculateEMA(above.map((c) => c.close), 50)
  assert.equal(
    detectCrossover({ candles: above, emaValues: aboveEma, symbol: 'INFY', timeframe: '1D', length: 50 }),
    null
  )
})

test('findHistoricalCrossovers returns alternating bullish and bearish events after settle window', () => {
  const candles = buildSeries(290)
  for (let i = 250; i < 265; i++) candles[i].close = 120
  for (let i = 265; i < 280; i++) candles[i].close = 80
  for (let i = 280; i < 290; i++) candles[i].close = 130

  const emaValues = calculateEMA(candles.map((c) => c.close), 50)
  const events = findHistoricalCrossovers({
    candles,
    emaValues,
    symbol: 'HDFCBANK',
    timeframe: '1D',
    length: 50,
  })

  assert.equal(events.length, 3)
  assert.deepEqual(
    events.map((e) => e.direction),
    ['bullish', 'bearish', 'bullish']
  )
  // Dedup keys must all be unique
  assert.equal(new Set(events.map((e) => e.key)).size, 3)
})

test('getNextCandleCheckMs returns sensible positive delays across all timeframes', () => {
  const now = Date.UTC(2026, 2, 10, 5, 1, 0) // 10:31 IST Tuesday
  for (const tf of ['5m', '15m', '1h', '1D']) {
    const delay = getNextCandleCheckMs(tf, now)
    assert.ok(Number.isFinite(delay) && delay >= 15000, `Invalid delay for ${tf}: ${delay}`)
  }
})

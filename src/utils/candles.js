import {
  calculateEMA,
  detectCrossover,
  filterCompletedCandles,
  findHistoricalCrossovers,
  MIN_SETTLE_CANDLES,
  normalizeTimeframe,
} from './ema'
import { parseHttpError } from './holdings'

/**
 * Fetches OHLC candles from `/api/candles` (Yahoo Finance), filters strictly to
 * completed candles, computes TradingView-exact EMA, and extracts crossover data.
 */
export async function fetchEmaSeries({
  symbol,
  timeframe = '1D',
  length = 50,
  nowMs = Date.now(),
}) {
  const cleanSymbol = String(symbol || '').trim().toUpperCase()
  if (!cleanSymbol) {
    throw new Error('Symbol is required to load chart data.')
  }

  const tf = normalizeTimeframe(timeframe)
  const len = Math.max(1, Math.min(500, Math.floor(Number(length) || 50)))

  const res = await fetch(
    `/api/candles?symbol=${encodeURIComponent(cleanSymbol)}&interval=${encodeURIComponent(tf)}`
  )
  if (!res.ok) {
    const message = await parseHttpError(res, `Could not load ${tf} candles for ${cleanSymbol}`)
    throw new Error(message)
  }

  const data = await res.json().catch(() => null)
  if (!data || !Array.isArray(data.candles)) {
    throw new Error(`Invalid candle response for ${cleanSymbol}.`)
  }

  const completed = filterCompletedCandles(data.candles, tf, nowMs)
  if (!completed.length) {
    throw new Error(`No completed ${tf} candles available for ${cleanSymbol} yet.`)
  }

  const closes = completed.map((c) => c.close)
  const emaValues = calculateEMA(closes, len)
  const minRequired = Math.max(MIN_SETTLE_CANDLES, len)
  const settled = completed.length >= minRequired

  const series = completed.map((bar, idx) => ({
    ...bar,
    ema: emaValues[idx],
    spread: Number.isFinite(emaValues[idx]) ? bar.close - emaValues[idx] : null,
    spreadPct:
      Number.isFinite(emaValues[idx]) && emaValues[idx] > 0
        ? ((bar.close - emaValues[idx]) / emaValues[idx]) * 100
        : null,
  }))

  const latest = series[series.length - 1]
  const previous = series.length >= 2 ? series[series.length - 2] : null

  const latestCrossover = detectCrossover({
    candles: completed,
    emaValues,
    symbol: data.symbol || cleanSymbol,
    timeframe: tf,
    length: len,
    minCandles: MIN_SETTLE_CANDLES,
  })

  const crossovers = findHistoricalCrossovers({
    candles: completed,
    emaValues,
    symbol: data.symbol || cleanSymbol,
    timeframe: tf,
    length: len,
    settleFrom: Math.max(len, MIN_SETTLE_CANDLES - 1),
  })

  return {
    symbol: data.symbol || cleanSymbol,
    exchange: data.exchange || 'NSE',
    interval: tf,
    length: len,
    meta: data.meta || {},
    candles: completed,
    series,
    emaValues,
    latest,
    previous,
    latestCrossover,
    crossovers,
    settled,
    candleCount: completed.length,
    minRequired,
    rawCount: data.candles.length,
    fetchedAt: nowMs,
  }
}

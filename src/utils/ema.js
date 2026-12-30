/**
 * TradingView-exact Exponential Moving Average (EMA) & Crossover Engine.
 *
 * Matches Pine Script `ta.ema(close, length)`:
 *   - Source: close
 *   - Offset: 0
 *   - Smoothing: none (standard k = 2 / (length + 1))
 *   - Seed: SMA of the first `length` completed closes at index `length - 1`
 *   - Recurrence: ema[i] = close[i] * k + ema[i - 1] * (1 - k)
 */

export const MIN_SETTLE_CANDLES = 250

export const TIMEFRAMES = [
  { id: '5m', label: '5m', seconds: 300 },
  { id: '15m', label: '15m', seconds: 900 },
  { id: '1h', label: '1h', seconds: 3600 },
  { id: '1D', label: '1D', seconds: 86400 },
]

export const TIMEFRAME_MAP = Object.fromEntries(TIMEFRAMES.map((t) => [t.id, t]))

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

export function normalizeTimeframe(tf) {
  const s = String(tf || '1D').trim().toLowerCase()
  if (s === '5m') return '5m'
  if (s === '15m') return '15m'
  if (s === '1h' || s === '60m') return '1h'
  return '1D'
}

export function getTimeframeSeconds(tf) {
  return TIMEFRAME_MAP[normalizeTimeframe(tf)].seconds
}

/**
 * Returns IST calendar date string (YYYY-MM-DD) and minutes since midnight IST.
 */
export function getIstDateParts(ms) {
  const d = new Date(ms + IST_OFFSET_MS)
  const year = d.getUTCFullYear()
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  const hour = d.getUTCHours()
  const minute = d.getUTCMinutes()
  return {
    dateKey: `${year}-${month}-${day}`,
    minutesOfDay: hour * 60 + minute,
    dayOfWeek: d.getUTCDay(), // 0 Sun .. 6 Sat
  }
}

/**
 * Filters an OHLC candle array down to COMPLETED candles only (never includes the
 * currently-forming live candle).
 *
 * - For intraday bars (5m, 15m, 1h): completed iff barOpenTime + intervalSec <= nowSec.
 * - For daily bars (1D): completed iff the bar's IST date is strictly before today's
 *   IST date, OR today's IST time is >= 15:35 IST (5 min after NSE/BSE 15:30 close).
 */
export function filterCompletedCandles(candles, timeframe, nowMs = Date.now(), bufferSec = 0) {
  if (!Array.isArray(candles) || candles.length === 0) return []
  const tf = normalizeTimeframe(timeframe)
  const intervalSec = getTimeframeSeconds(tf)
  const nowSec = Math.floor(nowMs / 1000)
  const nowIst = getIstDateParts(nowMs)
  const dailyCloseMinutes = 15 * 60 + 35 // 15:35 IST safety buffer

  const seen = new Map()
  for (const bar of candles) {
    const time = Number(bar?.time)
    const close = Number(bar?.close)
    if (!Number.isFinite(time) || !Number.isFinite(close) || close <= 0) continue

    let isComplete = false
    if (tf === '1D') {
      const barIst = getIstDateParts(time * 1000)
      if (barIst.dateKey < nowIst.dateKey) {
        isComplete = true
      } else if (barIst.dateKey === nowIst.dateKey && nowIst.minutesOfDay >= dailyCloseMinutes) {
        isComplete = true
      }
    } else {
      isComplete = time + intervalSec + bufferSec <= nowSec
    }

    if (!isComplete) continue

    const open = Number(bar?.open)
    const high = Number(bar?.high)
    const low = Number(bar?.low)
    const volume = Number(bar?.volume)

    seen.set(time, {
      time,
      open: Number.isFinite(open) && open > 0 ? open : close,
      high: Number.isFinite(high) && high > 0 ? high : close,
      low: Number.isFinite(low) && low > 0 ? low : close,
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    })
  }

  return Array.from(seen.values()).sort((a, b) => a.time - b.time)
}

/**
 * Computes TradingView-exact EMA on an array of numeric close prices.
 * Returns an array of identical length where entries before `length - 1` are `null`.
 */
export function calculateEMA(closes, length = 50) {
  const n = Math.floor(Number(length))
  if (!Array.isArray(closes) || !Number.isFinite(n) || n < 1) {
    return Array.isArray(closes) ? closes.map(() => null) : []
  }

  const out = new Array(closes.length).fill(null)
  if (closes.length < n) return out

  const k = 2 / (n + 1)

  // Seed with simple moving average of the first `n` closes
  let sum = 0
  for (let i = 0; i < n; i++) {
    const val = Number(closes[i])
    if (!Number.isFinite(val)) return out
    sum += val
  }

  let prevEma = sum / n
  out[n - 1] = prevEma

  for (let i = n; i < closes.length; i++) {
    const val = Number(closes[i])
    if (!Number.isFinite(val)) {
      out[i] = null
      continue
    }
    const ema = val * k + prevEma * (1 - k)
    out[i] = ema
    prevEma = ema
  }

  return out
}

/**
 * Builds a unique deduplication key for a specific crossover event so the same
 * crossover can never trigger more than one notification.
 */
export function makeCrossoverKey(symbol, timeframe, length, candleTime, direction) {
  return [
    String(symbol || '').trim().toUpperCase(),
    normalizeTimeframe(timeframe),
    Math.floor(Number(length) || 50),
    Number(candleTime),
    String(direction || '').toLowerCase(),
  ].join('|')
}

/**
 * Detects whether the LATEST completed candle crossed the EMA relative to the
 * immediately preceding completed candle.
 *
 * Bullish: previous close <= previous EMA  AND  latest close > latest EMA
 * Bearish: previous close >= previous EMA  AND  latest close < latest EMA
 */
export function detectCrossover({
  candles,
  emaValues,
  symbol = '',
  timeframe = '1D',
  length = 50,
  minCandles = MIN_SETTLE_CANDLES,
}) {
  if (!Array.isArray(candles) || !Array.isArray(emaValues)) return null
  if (candles.length < 2 || candles.length !== emaValues.length) return null
  if (candles.length < minCandles) return null

  const i = candles.length - 1
  const prev = candles[i - 1]
  const curr = candles[i]
  const prevEma = emaValues[i - 1]
  const currEma = emaValues[i]

  if (
    !Number.isFinite(prev?.close) ||
    !Number.isFinite(curr?.close) ||
    !Number.isFinite(prevEma) ||
    !Number.isFinite(currEma)
  ) {
    return null
  }

  let direction = null
  if (prev.close <= prevEma && curr.close > currEma) {
    direction = 'bullish'
  } else if (prev.close >= prevEma && curr.close < currEma) {
    direction = 'bearish'
  }

  if (!direction) return null

  const tf = normalizeTimeframe(timeframe)
  const len = Math.floor(Number(length) || 50)
  return {
    key: makeCrossoverKey(symbol, tf, len, curr.time, direction),
    symbol: String(symbol || '').trim().toUpperCase(),
    timeframe: tf,
    length: len,
    direction,
    price: curr.close,
    ema: currEma,
    prevClose: prev.close,
    prevEma,
    candleTime: curr.time,
  }
}

/**
 * Finds all historical crossovers across a completed candle series (for chart markers).
 */
export function findHistoricalCrossovers({
  candles,
  emaValues,
  symbol = '',
  timeframe = '1D',
  length = 50,
  settleFrom = MIN_SETTLE_CANDLES - 1,
}) {
  if (!Array.isArray(candles) || !Array.isArray(emaValues)) return []
  const tf = normalizeTimeframe(timeframe)
  const len = Math.floor(Number(length) || 50)
  const start = Math.max(1, settleFrom)
  const events = []

  for (let i = start; i < Math.min(candles.length, emaValues.length); i++) {
    const prev = candles[i - 1]
    const curr = candles[i]
    const prevEma = emaValues[i - 1]
    const currEma = emaValues[i]
    if (
      !Number.isFinite(prev?.close) ||
      !Number.isFinite(curr?.close) ||
      !Number.isFinite(prevEma) ||
      !Number.isFinite(currEma)
    ) {
      continue
    }

    let direction = null
    if (prev.close <= prevEma && curr.close > currEma) direction = 'bullish'
    else if (prev.close >= prevEma && curr.close < currEma) direction = 'bearish'

    if (direction) {
      events.push({
        key: makeCrossoverKey(symbol, tf, len, curr.time, direction),
        symbol: String(symbol || '').trim().toUpperCase(),
        timeframe: tf,
        length: len,
        direction,
        price: curr.close,
        ema: currEma,
        candleTime: curr.time,
        index: i,
      })
    }
  }

  return events
}

/**
 * Computes milliseconds to wait before the next candle close check (+ small grace buffer
 * so the upstream data feed has finalized the closed bar).
 */
export function getNextCandleCheckMs(timeframe, nowMs = Date.now()) {
  const tf = normalizeTimeframe(timeframe)
  if (tf === '5m') {
    const period = 5 * 60 * 1000
    const next = Math.ceil((nowMs + 1000) / period) * period + 8000
    return Math.max(15000, next - nowMs)
  }
  if (tf === '15m') {
    const period = 15 * 60 * 1000
    const next = Math.ceil((nowMs + 1000) / period) * period + 10000
    return Math.max(15000, next - nowMs)
  }
  if (tf === '1h') {
    // NSE hourly bars align to :15 past the hour (09:15, 10:15, ..., 15:15 IST).
    // Check shortly after :15 past every hour, plus cap at 30 min safely.
    const ist = getIstDateParts(nowMs)
    const offsetMin = ist.minutesOfDay % 60
    const minsToNext = offsetMin < 16 ? 16 - offsetMin : 76 - offsetMin
    const ms = minsToNext * 60 * 1000
    return Math.max(60000, Math.min(ms, 30 * 60 * 1000))
  }
  // 1D: check shortly after 15:35 IST close, and poll gently every 30 min while open
  const ist = getIstDateParts(nowMs)
  const targetMin = 15 * 60 + 36 // 15:36 IST
  if (ist.minutesOfDay < targetMin && ist.dayOfWeek >= 1 && ist.dayOfWeek <= 5) {
    const msToClose = (targetMin - ist.minutesOfDay) * 60 * 1000
    return Math.max(60000, Math.min(msToClose, 30 * 60 * 1000))
  }
  return 30 * 60 * 1000
}

/**
 * Formats a candle epoch timestamp (seconds) in IST for alerts and chart axes.
 */
export function formatCandleTime(epochSec, timeframe = '1D') {
  const ms = Number(epochSec) * 1000
  if (!Number.isFinite(ms)) return '—'
  const d = new Date(ms)
  const tf = normalizeTimeframe(timeframe)
  if (tf === '1D') {
    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function formatChartAxisTime(epochSec, timeframe = '1D') {
  const ms = Number(epochSec) * 1000
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const tf = normalizeTimeframe(timeframe)
  if (tf === '1D') {
    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
    })
  }
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

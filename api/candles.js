const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LedgerAlpha/1.0)',
  Accept: 'application/json',
}

// Ranges selected to comfortably return >= 250 completed NSE/BSE candles
// so EMA(50) (and longer lengths like 100/200) settle cleanly.
const INTERVAL_CONFIG = {
  '5m': { yahooInterval: '5m', range: '60d', label: '5m' },
  '15m': { yahooInterval: '15m', range: '60d', label: '15m' },
  '1h': { yahooInterval: '60m', range: '1y', label: '1h' },
  '1d': { yahooInterval: '1d', range: '5y', label: '1D' },
}

function normalizeInterval(raw) {
  const key = String(raw || '1d').trim().toLowerCase()
  if (key === '60m' || key === '1h') return '1h'
  if (key === '5m') return '5m'
  if (key === '15m') return '15m'
  return '1d'
}

async function fetchYahooCandles(yahooSymbol, cfg) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=${cfg.range}&interval=${cfg.yahooInterval}&includePrePost=false`
  const r = await fetch(url, { headers: YAHOO_HEADERS })
  if (!r.ok) {
    if (r.status === 404) return null
    throw new Error(`Yahoo Finance returned HTTP ${r.status}`)
  }

  const d = await r.json().catch(() => null)
  const result = d?.chart?.result?.[0]
  if (!result) return null

  const timestamps = result.timestamp || []
  const quote = result.indicators?.quote?.[0] || {}
  const opens = quote.open || []
  const highs = quote.high || []
  const lows = quote.low || []
  const closes = quote.close || []
  const volumes = quote.volume || []

  // Deduplicate by timestamp (keep latest valid bar) and sort ascending
  const byTime = new Map()
  for (let i = 0; i < timestamps.length; i++) {
    const time = Number(timestamps[i])
    const close = closes[i]
    if (!Number.isFinite(time) || close === null || close === undefined) continue
    const cNum = Number(close)
    if (!Number.isFinite(cNum) || cNum <= 0) continue

    const oNum = Number(opens[i])
    const hNum = Number(highs[i])
    const lNum = Number(lows[i])
    const vNum = Number(volumes[i])

    byTime.set(time, {
      time,
      open: Number.isFinite(oNum) && oNum > 0 ? oNum : cNum,
      high: Number.isFinite(hNum) && hNum > 0 ? hNum : cNum,
      low: Number.isFinite(lNum) && lNum > 0 ? lNum : cNum,
      close: cNum,
      volume: Number.isFinite(vNum) && vNum >= 0 ? vNum : 0,
    })
  }

  const candles = Array.from(byTime.values()).sort((a, b) => a.time - b.time)
  if (!candles.length) return null

  const meta = result.meta || {}
  return {
    candles,
    meta: {
      currency: meta.currency || 'INR',
      exchangeName: meta.exchangeName || '',
      regularMarketPrice: Number.isFinite(Number(meta.regularMarketPrice))
        ? Number(meta.regularMarketPrice)
        : candles[candles.length - 1].close,
      regularMarketTime: Number.isFinite(Number(meta.regularMarketTime))
        ? Number(meta.regularMarketTime)
        : null,
      timezone: meta.exchangeTimezoneName || 'Asia/Kolkata',
    },
  }
}

export default async function handler(req, res) {
  const raw = String(req.query?.symbol || '').trim().toUpperCase()
  if (!raw) {
    return res.status(400).json({ error: 'symbol required' })
  }

  const intervalKey = normalizeInterval(req.query?.interval)
  const cfg = INTERVAL_CONFIG[intervalKey]

  try {
    if (raw.endsWith('.NS') || raw.endsWith('.BO') || raw.startsWith('^')) {
      const data = await fetchYahooCandles(raw, cfg)
      if (!data) {
        return res.status(404).json({ error: `No ${cfg.label} candle data found for ${raw}` })
      }
      return res.status(200).json({
        symbol: raw,
        exchange: raw.endsWith('.BO') ? 'BSE' : raw.endsWith('.NS') ? 'NSE' : 'INDEX',
        interval: cfg.label,
        source: 'yahoo',
        ...data,
      })
    }

    const nse = await fetchYahooCandles(`${raw}.NS`, cfg)
    if (nse) {
      return res.status(200).json({
        symbol: raw,
        exchange: 'NSE',
        interval: cfg.label,
        source: 'yahoo',
        ...nse,
      })
    }

    const bse = await fetchYahooCandles(`${raw}.BO`, cfg)
    if (bse) {
      return res.status(200).json({
        symbol: raw,
        exchange: 'BSE',
        interval: cfg.label,
        source: 'yahoo',
        ...bse,
      })
    }

    return res.status(404).json({
      error: `No ${cfg.label} candle data found on NSE or BSE for ${raw}`,
    })
  } catch (e) {
    return res.status(502).json({
      error: e?.message || 'Unable to reach Yahoo Finance chart service.',
    })
  }
}

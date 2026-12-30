const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LedgerAlpha/1.0)',
  Accept: 'application/json',
}

async function fetchYahooQuote(yahooSymbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=5d&interval=1d`
  const r = await fetch(url, { headers: YAHOO_HEADERS })
  if (!r.ok) {
    if (r.status === 404) return { price: null, notFound: true }
    throw new Error(`Yahoo Finance returned HTTP ${r.status}`)
  }
  const d = await r.json().catch(() => null)
  const result = d?.chart?.result?.[0]
  if (!result) {
    const errMsg = d?.chart?.error?.description
    return { price: null, notFound: true, detail: errMsg }
  }
  const meta = result.meta || {}
  const price = Number(meta.regularMarketPrice)
  if (!Number.isFinite(price) || price <= 0) {
    return { price: null, notFound: true }
  }
  return {
    price,
    currency: meta.currency || 'INR',
    marketTime: meta.regularMarketTime || null,
    previousClose: Number.isFinite(Number(meta.chartPreviousClose))
      ? Number(meta.chartPreviousClose)
      : null,
  }
}

export default async function handler(req, res) {
  const raw = String(req.query?.symbol || '').trim().toUpperCase()
  if (!raw) {
    return res.status(400).json({ error: 'symbol required' })
  }

  try {
    // Allow explicit suffixes (.NS, .BO) or index symbols (^NSEI, ^BSESN)
    if (raw.endsWith('.NS') || raw.endsWith('.BO') || raw.startsWith('^')) {
      const data = await fetchYahooQuote(raw)
      if (!data.price) {
        return res.status(404).json({ error: `No price found for ${raw}` })
      }
      return res.status(200).json({
        price: data.price,
        symbol: raw,
        exchange: raw.endsWith('.BO') ? 'BSE' : raw.endsWith('.NS') ? 'NSE' : 'INDEX',
        currency: data.currency,
        marketTime: data.marketTime,
        source: 'yahoo',
      })
    }

    const nse = await fetchYahooQuote(`${raw}.NS`)
    if (nse.price) {
      return res.status(200).json({
        price: nse.price,
        symbol: raw,
        exchange: 'NSE',
        currency: nse.currency,
        marketTime: nse.marketTime,
        source: 'yahoo',
      })
    }

    const bse = await fetchYahooQuote(`${raw}.BO`)
    if (bse.price) {
      return res.status(200).json({
        price: bse.price,
        symbol: raw,
        exchange: 'BSE',
        currency: bse.currency,
        marketTime: bse.marketTime,
        source: 'yahoo',
      })
    }

    return res.status(404).json({ error: `No price found on NSE or BSE for ${raw}` })
  } catch (e) {
    return res.status(502).json({
      error: e?.message || 'Unable to reach Yahoo Finance quote service.',
    })
  }
}

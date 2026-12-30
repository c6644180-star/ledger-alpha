const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LedgerAlpha/1.0)',
  Accept: 'application/json',
}

export default async function handler(req, res) {
  const q = String(req.query?.q || '').trim()
  if (!q) {
    return res.status(400).json({ error: 'q required' })
  }

  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0`
    const r = await fetch(url, { headers: YAHOO_HEADERS })
    if (!r.ok) {
      return res.status(502).json({ error: `Yahoo Finance search returned HTTP ${r.status}` })
    }
    const d = await r.json().catch(() => null)
    if (!d) {
      return res.status(502).json({ error: 'Invalid response from Yahoo Finance search' })
    }

    const seen = new Set()
    const found = []
    for (const x of d.quotes || []) {
      const isIndian = x.exchange === 'NSI' || x.exchange === 'BSE'
      const isIndex = x.quoteType === 'INDEX' && String(x.symbol || '').startsWith('^')
      if (!isIndian && !isIndex) continue

      const symbol = isIndex ? x.symbol : String(x.symbol || '').replace(/\.(NS|BO)$/, '')
      if (!symbol || seen.has(symbol)) continue
      seen.add(symbol)

      found.push({
        name: x.shortname || x.longname || x.symbol,
        symbol,
        exchange: x.exchange === 'NSI' ? 'NSE' : x.exchange === 'BSE' ? 'BSE' : 'INDEX',
        type: 'stock',
      })
    }

    return res.status(200).json({ results: found, source: 'yahoo' })
  } catch (e) {
    return res.status(502).json({
      error: e?.message || 'Unable to reach Yahoo Finance search service.',
    })
  }
}

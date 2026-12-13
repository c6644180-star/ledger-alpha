import React, { useEffect, useState } from 'react'
import { Check, Loader2, RefreshCw, Search, X } from 'lucide-react'
import { isAmfiCode, rupee } from '../utils/format'

/**
 * Accessible Add/Edit Holding modal with optional live exchange/AMFI lookup
 * and real-time invested vs. valuation calculation preview.
 */
export function HoldingModal({ initial, onClose, onSave }) {
  const [h, setH] = useState({
    type: 'stock',
    name: '',
    symbol: '',
    units: '',
    avg_cost: '',
    current_price: '',
    buy_date: '',
    ...initial,
  })
  const [lookupQuery, setLookupQuery] = useState('')
  const [lookupResults, setLookupResults] = useState([])
  const [lookupStatus, setLookupStatus] = useState('')
  const [searching, setSearching] = useState(false)
  const [fetchingPrice, setFetchingPrice] = useState(false)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const update = (k, v) => setH((x) => ({ ...x, [k]: v }))

  const runSearch = async () => {
    const q = lookupQuery.trim()
    if (!q) return
    setSearching(true)
    setLookupStatus('')
    try {
      if (h.type === 'stock') {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        const d = await r.json()
        const found = (d.results || []).slice(0, 8)
        setLookupResults(found)
        if (!found.length) setLookupStatus('No matching NSE/BSE tickers found.')
      } else {
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`)
        const d = await r.json()
        const found = (Array.isArray(d) ? d : []).slice(0, 8).map((x) => ({
          name: x.schemeName,
          symbol: String(x.schemeCode),
          type: 'fund',
        }))
        setLookupResults(found)
        if (!found.length) setLookupStatus('No matching AMFI schemes found.')
      }
    } catch {
      setLookupStatus('Market search unavailable right now.')
    } finally {
      setSearching(false)
    }
  }

  const pickLookupResult = async (item) => {
    setH((prev) => ({
      ...prev,
      name: item.name,
      symbol: item.symbol,
      type: item.type,
    }))
    setLookupResults([])
    setLookupQuery('')
    await fetchQuoteFor(item.symbol, item.type)
  }

  const fetchQuoteFor = async (sym = h.symbol, type = h.type) => {
    const cleanSym = String(sym || '').trim()
    if (!cleanSym) return
    setFetchingPrice(true)
    setLookupStatus('')
    try {
      if (type === 'stock') {
        const r = await fetch(`/api/quote?symbol=${encodeURIComponent(cleanSym)}`)
        const d = await r.json()
        if (d.price) {
          update('current_price', String(Number(d.price)))
        } else {
          setLookupStatus('No live NSE/BSE quote returned for this symbol.')
        }
      } else if (isAmfiCode(cleanSym)) {
        const r = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(cleanSym)}/latest`)
        const d = await r.json()
        const nav = Number(d?.data?.[0]?.nav)
        if (nav) {
          update('current_price', String(nav))
        } else {
          setLookupStatus('No AMFI NAV found for this scheme code.')
        }
      } else {
        setLookupStatus('Enter a numeric AMFI scheme code or use Search to auto-fill NAV.')
      }
    } catch {
      setLookupStatus('Quote lookup failed. You can enter the price manually.')
    } finally {
      setFetchingPrice(false)
    }
  }

  const unitsNum = Number(h.units) || 0
  const costNum = Number(h.avg_cost) || 0
  const priceNum = Number(h.current_price) || 0
  const investedTotal = unitsNum * costNum
  const currentTotal = unitsNum * priceNum
  const pnl = currentTotal - investedTotal
  const pnlPct = investedTotal > 0 ? (pnl / investedTotal) * 100 : 0

  return (
    <div
      className="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holding-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        className="modalCard"
        onSubmit={(e) => {
          e.preventDefault()
          onSave({
            ...h,
            name: h.name.trim(),
            symbol: h.symbol.trim().toUpperCase(),
            units: Number(h.units),
            avg_cost: Number(h.avg_cost),
            current_price: Number(h.current_price),
            buy_date: h.buy_date || null,
            updated_at: new Date().toISOString(),
          })
        }}
      >
        <button type="button" className="iconBtn modalClose" aria-label="Close modal" onClick={onClose}>
          <X size={18} />
        </button>

        <span className="eyebrow">{h.id ? 'EDIT HOLDING' : 'NEW HOLDING'}</span>
        <h2 id="holding-modal-title">{h.id ? 'Update position' : 'Add to ledger'}</h2>

        {!h.id && (
          <div className="modalLookup">
            <div className="modalLookup__bar">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                aria-label="Quick market lookup"
                placeholder={`Quick lookup ${h.type === 'stock' ? 'NSE/BSE ticker…' : 'AMFI fund scheme…'}`}
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    runSearch()
                  }
                }}
              />
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={runSearch}
                disabled={searching || !lookupQuery.trim()}
              >
                {searching ? <Loader2 size={12} className="spin" /> : 'Find'}
              </button>
            </div>
            {lookupResults.length > 0 && (
              <div className="modalLookup__results" role="listbox" aria-label="Search suggestions">
                {lookupResults.map((item) => (
                  <button
                    type="button"
                    key={`${item.type}-${item.symbol}`}
                    className="modalLookup__item"
                    onClick={() => pickLookupResult(item)}
                  >
                    <span>{item.name}</span>
                    <code>{item.symbol}</code>
                  </button>
                ))}
              </div>
            )}
            {lookupStatus && <p className="modalLookup__status">{lookupStatus}</p>}
          </div>
        )}

        <div className="formGridTwo">
          <div className="field">
            <label htmlFor="holding-type">Asset class</label>
            <select
              id="holding-type"
              value={h.type}
              onChange={(e) => {
                update('type', e.target.value)
                setLookupResults([])
                setLookupStatus('')
              }}
            >
              <option value="stock">Stock (NSE / BSE)</option>
              <option value="fund">SIP / Mutual Fund</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="holding-date">Purchase date (optional)</label>
            <input
              id="holding-date"
              type="date"
              value={h.buy_date || ''}
              onChange={(e) => update('buy_date', e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="holding-name">Instrument name</label>
          <input
            id="holding-name"
            required
            placeholder={h.type === 'stock' ? 'e.g. Reliance Industries' : 'e.g. Parag Parikh Flexi Cap Fund'}
            value={h.name || ''}
            onChange={(e) => update('name', e.target.value)}
          />
        </div>

        <div className="formGridTwo">
          <div className="field">
            <label htmlFor="holding-symbol">
              {h.type === 'stock' ? 'NSE / BSE ticker' : 'Symbol / AMFI code'}
            </label>
            <input
              id="holding-symbol"
              required
              placeholder={h.type === 'stock' ? 'RELIANCE' : '122639'}
              value={h.symbol || ''}
              onChange={(e) => update('symbol', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="holding-units">{h.type === 'stock' ? 'Quantity (shares)' : 'Units'}</label>
            <input
              id="holding-units"
              required
              min="0.0001"
              step="any"
              type="number"
              placeholder="0"
              value={h.units}
              onChange={(e) => update('units', e.target.value)}
            />
          </div>
        </div>

        <div className="formGridTwo">
          <div className="field">
            <label htmlFor="holding-avg">
              {h.type === 'stock' ? 'Average buy price (₹)' : 'Average NAV (₹)'}
            </label>
            <input
              id="holding-avg"
              required
              min="0"
              step="any"
              type="number"
              placeholder="0.00"
              value={h.avg_cost}
              onChange={(e) => update('avg_cost', e.target.value)}
            />
          </div>

          <div className="field">
            <div className="fieldLabelRow">
              <label htmlFor="holding-price">
                {h.type === 'stock' ? 'Current price (₹)' : 'Current NAV (₹)'}
              </label>
              <button
                type="button"
                className="inlineFetchBtn"
                onClick={() => fetchQuoteFor()}
                disabled={fetchingPrice || !h.symbol?.trim()}
              >
                <RefreshCw size={11} className={fetchingPrice ? 'spin' : ''} />
                <span>Fetch</span>
              </button>
            </div>
            <input
              id="holding-price"
              required
              min="0.0001"
              step="any"
              type="number"
              placeholder="0.00"
              value={h.current_price}
              onChange={(e) => update('current_price', e.target.value)}
            />
          </div>
        </div>

        {(investedTotal > 0 || currentTotal > 0) && (
          <div className="modalSummary" aria-live="polite">
            <div>
              <span>Invested</span>
              <strong>{rupee(investedTotal)}</strong>
            </div>
            <div>
              <span>Valuation</span>
              <strong>{rupee(currentTotal)}</strong>
            </div>
            <div>
              <span>Unrealized P&amp;L</span>
              <strong className={pnl >= 0 ? 'up' : 'down'}>
                {pnl >= 0 ? '+' : ''}
                {rupee(pnl)} ({pnlPct >= 0 ? '+' : ''}
                {pnlPct.toFixed(2)}%)
              </strong>
            </div>
          </div>
        )}

        <div className="modalActions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--gold" type="submit">
            <span>{h.id ? 'Save changes' : 'Add holding'}</span>
            <Check size={16} />
          </button>
        </div>
      </form>
    </div>
  )
}

import React, { useEffect, useState } from 'react'
import { Check, CircleAlert, Loader2, RefreshCw, Search, X } from 'lucide-react'
import { isAmfiCode, rupee } from '../utils/format'
import { parseHttpError } from '../utils/holdings'

/**
 * Accessible Add/Edit Holding modal with live Yahoo/AMFI lookup,
 * explicit error handling, and rollback-safe async save support.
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
  const [lookupStatus, setLookupStatus] = useState({ tone: 'info', text: '' })
  const [searching, setSearching] = useState(false)
  const [fetchingPrice, setFetchingPrice] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  const update = (k, v) => setH((x) => ({ ...x, [k]: v }))

  const runSearch = async () => {
    const q = lookupQuery.trim()
    if (!q) return
    setSearching(true)
    setLookupStatus({ tone: 'info', text: '' })
    try {
      if (h.type === 'stock') {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'Exchange search failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const found = (d.results || []).slice(0, 8)
        setLookupResults(found)
        if (!found.length) {
          setLookupStatus({ tone: 'info', text: 'No matching NSE/BSE tickers found.' })
        }
      } else {
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'AMFI search failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const found = (Array.isArray(d) ? d : []).slice(0, 10).map((x) => ({
          name: x.schemeName,
          symbol: String(x.schemeCode),
          type: 'fund',
        }))
        setLookupResults(found)
        if (!found.length) {
          setLookupStatus({ tone: 'info', text: 'No matching AMFI schemes found.' })
        }
      }
    } catch (err) {
      setLookupStatus({ tone: 'error', text: err?.message || 'Market search unavailable right now.' })
    } finally {
      setSearching(false)
    }
  }

  const fetchQuoteFor = async (sym = h.symbol, type = h.type) => {
    const cleanSym = String(sym || '').trim()
    if (!cleanSym) return
    setFetchingPrice(true)
    setLookupStatus({ tone: 'info', text: '' })
    try {
      if (type === 'stock') {
        const r = await fetch(`/api/quote?symbol=${encodeURIComponent(cleanSym)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'Quote lookup failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const price = Number(d?.price)
        if (Number.isFinite(price) && price > 0) {
          update('current_price', String(price))
        } else {
          setLookupStatus({ tone: 'error', text: 'No live NSE/BSE quote returned for this symbol.' })
        }
      } else if (isAmfiCode(cleanSym)) {
        const r = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(cleanSym)}/latest`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'AMFI NAV lookup failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const nav = Number(d?.data?.[0]?.nav)
        if (Number.isFinite(nav) && nav > 0) {
          update('current_price', String(nav))
        } else {
          setLookupStatus({ tone: 'error', text: 'No AMFI NAV found for this scheme code.' })
        }
      } else {
        setLookupStatus({
          tone: 'info',
          text: 'Use Quick lookup above to pick the exact AMFI scheme code, or enter NAV manually.',
        })
      }
    } catch (err) {
      setLookupStatus({
        tone: 'error',
        text: err?.message || 'Quote lookup failed. You can enter the price manually.',
      })
    } finally {
      setFetchingPrice(false)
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

  const unitsNum = Number(h.units) || 0
  const costNum = Number(h.avg_cost) || 0
  const priceNum = Number(h.current_price) || 0
  const investedTotal = unitsNum * costNum
  const currentTotal = unitsNum * priceNum
  const pnl = currentTotal - investedTotal
  const pnlPct = investedTotal > 0 ? (pnl / investedTotal) * 100 : 0

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaveError('')
    const name = String(h.name || '').trim()
    const symbol = String(h.symbol || '').trim().toUpperCase()
    if (!name || !symbol) {
      setSaveError('Instrument name and symbol are required.')
      return
    }
    if (!Number.isFinite(Number(h.units)) || Number(h.units) <= 0) {
      setSaveError('Units / quantity must be greater than zero.')
      return
    }
    if (!Number.isFinite(Number(h.current_price)) || Number(h.current_price) <= 0) {
      setSaveError('Current price / NAV must be greater than zero.')
      return
    }

    setSaving(true)
    try {
      const result = await onSave({
        ...h,
        name,
        symbol,
        units: Number(h.units),
        avg_cost: Number(h.avg_cost) || 0,
        current_price: Number(h.current_price),
        buy_date: h.buy_date || null,
        updated_at: new Date().toISOString(),
      })
      if (result && result.ok === false) {
        setSaveError(result.error || 'Could not save holding. Changes were rolled back.')
      }
    } catch (err) {
      setSaveError(err?.message || 'Could not save holding. Changes were rolled back.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holding-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <form className="modalCard" onSubmit={handleSubmit}>
        <button
          type="button"
          className="iconBtn modalClose"
          aria-label="Close modal"
          disabled={saving}
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <span className="kicker">{h.id ? 'Edit position' : 'New position'}</span>
        <h2 id="holding-modal-title">{h.id ? 'Update holding' : 'Add holding'}</h2>

        {saveError && (
          <div className="banner banner--error" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}

        {!h.id && (
          <div className="modalLookup">
            <div className="modalLookup__bar">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                aria-label="Quick market lookup"
                placeholder={`Search ${h.type === 'stock' ? 'NSE/BSE ticker…' : 'AMFI mutual fund…'}`}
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
              <div className="matchList matchList--compact" role="listbox" aria-label="Search suggestions">
                {lookupResults.map((item) => (
                  <button
                    type="button"
                    key={`${item.type}-${item.symbol}`}
                    className="matchOption"
                    onClick={() => pickLookupResult(item)}
                  >
                    <div className="matchOption__info">
                      <strong>{item.name}</strong>
                      <span className="tnum">{item.symbol}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {lookupStatus.text && (
              <p className={`modalLookup__status ${lookupStatus.tone === 'error' ? 'down' : ''}`}>
                {lookupStatus.text}
              </p>
            )}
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
                setLookupStatus({ tone: 'info', text: '' })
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
          <div className="modalSummary tnum" aria-live="polite">
            <div>
              <span>Invested</span>
              <strong>{rupee(investedTotal)}</strong>
            </div>
            <div>
              <span>Value</span>
              <strong>{rupee(currentTotal)}</strong>
            </div>
            <div>
              <span>P&amp;L</span>
              <strong className={pnl >= 0 ? 'up' : 'down'}>
                {pnl >= 0 ? '+' : '-'}
                {rupee(Math.abs(pnl))} ({pnlPct >= 0 ? '+' : ''}
                {pnlPct.toFixed(2)}%)
              </strong>
            </div>
          </div>
        )}

        <div className="modalActions">
          <button type="button" className="btn btn--ghost" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={saving}>
            <span>{saving ? 'Saving…' : h.id ? 'Save changes' : 'Add holding'}</span>
            {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
          </button>
        </div>
      </form>
    </div>
  )
}

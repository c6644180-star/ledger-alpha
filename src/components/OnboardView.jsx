import React, { useMemo, useState } from 'react'
import { ArrowUpRight, Check, ChevronLeft, CircleAlert, Loader2, RefreshCw, Search, X } from 'lucide-react'
import { funds, stocks } from '../data'
import { isAmfiCode, rupee, uid } from '../utils/format'
import { parseHttpError } from '../utils/holdings'
import { BrandMark } from './BrandMark'

/**
 * Portfolio onboarding view preserving NSE/BSE and AMFI mutual-fund lookup.
 * Never silently auto-matches manual funds — always presents candidate AMFI schemes
 * so the user explicitly chooses the right one.
 */
export function OnboardView({ initial, onDone, onBack, isPreview }) {
  const [tab, setTab] = useState('stock')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState(() => initial || [])
  const [remote, setRemote] = useState([])
  const [lookup, setLookup] = useState({ tone: 'info', text: '' })
  const [searching, setSearching] = useState(false)
  const [fetchingSymbol, setFetchingSymbol] = useState(null)
  const [rowErrors, setRowErrors] = useState({})
  const [amfiChoices, setAmfiChoices] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const catalog = tab === 'stock' ? stocks : funds

  const local = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return catalog
    return catalog.filter((x) => `${x.name} ${x.symbol}`.toLowerCase().includes(q))
  }, [catalog, query])

  const matches = useMemo(
    () => [...local, ...remote.filter((x) => !local.some((y) => y.symbol === x.symbol))],
    [local, remote]
  )

  const toggle = (item) => {
    setChosen((c) =>
      c.some((v) => v.symbol === item.symbol)
        ? c.filter((v) => v.symbol !== item.symbol)
        : [
            ...c,
            {
              ...item,
              id: uid(),
              units: '',
              avg_cost: '',
              current_price: '',
              buy_date: '',
            },
          ]
    )
    setRowErrors((prev) => {
      const next = { ...prev }
      delete next[item.symbol]
      return next
    })
    setAmfiChoices((prev) => {
      const next = { ...prev }
      delete next[item.symbol]
      return next
    })
  }

  const edit = (symbol, key, val) => {
    setChosen((c) => c.map((v) => (v.symbol === symbol ? { ...v, [key]: val } : v)))
  }

  const applyAmfiScheme = async (oldSymbol, scheme) => {
    setFetchingSymbol(oldSymbol)
    setRowErrors((prev) => ({ ...prev, [oldSymbol]: '' }))
    try {
      const r = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(scheme.schemeCode)}/latest`)
      if (!r.ok) {
        const msg = await parseHttpError(r, 'Could not fetch AMFI NAV')
        throw new Error(msg)
      }
      const d = await r.json()
      const nav = Number(d?.data?.[0]?.nav)
      if (!Number.isFinite(nav) || nav <= 0) {
        throw new Error(`No latest NAV returned for AMFI code ${scheme.schemeCode}.`)
      }
      setChosen((c) =>
        c.map((v) =>
          v.symbol === oldSymbol
            ? { ...v, name: scheme.schemeName, symbol: String(scheme.schemeCode), current_price: String(nav) }
            : v
        )
      )
      setAmfiChoices((prev) => {
        const next = { ...prev }
        delete next[oldSymbol]
        return next
      })
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [oldSymbol]: err?.message || 'Failed to fetch NAV for selected scheme.',
      }))
    } finally {
      setFetchingSymbol(null)
    }
  }

  const fetchLatestPrice = async (item) => {
    setFetchingSymbol(item.symbol)
    setRowErrors((prev) => ({ ...prev, [item.symbol]: '' }))
    try {
      if (item.type === 'stock') {
        const r = await fetch(`/api/quote?symbol=${encodeURIComponent(item.symbol)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'Quote lookup failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const price = Number(d?.price)
        if (!Number.isFinite(price) || price <= 0) {
          throw new Error(`No quote returned for ${item.symbol}.`)
        }
        edit(item.symbol, 'current_price', String(price))
      } else if (isAmfiCode(item.symbol)) {
        const r = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(String(item.symbol).trim())}/latest`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'AMFI NAV lookup failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const nav = Number(d?.data?.[0]?.nav)
        if (!Number.isFinite(nav) || nav <= 0) {
          throw new Error(`No latest NAV found for AMFI ${item.symbol}.`)
        }
        edit(item.symbol, 'current_price', String(nav))
      } else {
        // NEVER silently auto-match a manual fund — show matches and let the user choose!
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(item.name)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'AMFI search failed')
          throw new Error(msg)
        }
        const list = await r.json()
        const arr = Array.isArray(list) ? list.slice(0, 12) : []
        if (!arr.length) {
          throw new Error('No matching AMFI schemes found. Enter the NAV manually or search AMFI above.')
        }
        setAmfiChoices((prev) => ({
          ...prev,
          [item.symbol]: arr.map((x) => ({
            schemeCode: String(x.schemeCode),
            schemeName: x.schemeName,
          })),
        }))
      }
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [item.symbol]: err?.message || 'Unable to fetch quote right now.',
      }))
    } finally {
      setFetchingSymbol(null)
    }
  }

  const findRemote = async () => {
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setLookup({ tone: 'info', text: tab === 'stock' ? 'Searching NSE & BSE…' : 'Searching AMFI schemes…' })
    try {
      if (tab === 'stock') {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'Exchange search failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const found = d.results || []
        setRemote(found)
        setLookup(
          found.length
            ? { tone: 'info', text: '' }
            : { tone: 'info', text: 'No Indian exchange listings matched that query.' }
        )
      } else {
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`)
        if (!r.ok) {
          const msg = await parseHttpError(r, 'AMFI search failed')
          throw new Error(msg)
        }
        const d = await r.json()
        const found = (Array.isArray(d) ? d : []).slice(0, 40).map((x) => ({
          name: x.schemeName,
          symbol: String(x.schemeCode),
          type: 'fund',
        }))
        setRemote(found)
        setLookup(
          found.length
            ? { tone: 'info', text: '' }
            : { tone: 'info', text: 'No matching AMFI scheme found.' }
        )
      }
    } catch (err) {
      setLookup({ tone: 'error', text: err?.message || 'Lookup unavailable. Check your connection and retry.' })
    } finally {
      setSearching(false)
    }
  }

  const stockCount = chosen.filter((x) => x.type === 'stock').length
  const fundCount = chosen.filter((x) => x.type === 'fund').length
  const totalSelectedInvested = chosen.reduce(
    (sum, x) => sum + (Number(x.units) || 0) * (Number(x.avg_cost) || 0),
    0
  )
  const ready =
    chosen.length > 0 &&
    chosen.every(
      (x) =>
        Number(x.units) > 0 &&
        x.avg_cost !== '' &&
        Number(x.avg_cost) >= 0 &&
        Number(x.current_price) > 0
    )

  const handleSubmit = async (list) => {
    setSaving(true)
    setSaveError('')
    try {
      const normalized = list.map((x) => ({
        ...x,
        units: Number(x.units),
        avg_cost: Number(x.avg_cost),
        current_price: Number(x.current_price),
        buy_date: x.buy_date || null,
        updated_at: new Date().toISOString(),
      }))
      const result = await onDone(normalized)
      if (result && result.ok === false) {
        setSaveError(result.error || 'Could not save your portfolio. Please retry.')
      }
    } catch (err) {
      setSaveError(err?.message || 'Could not save your portfolio. Please retry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="onboardPage">
      <div className="onboardTop">
        <BrandMark compact />
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack} disabled={saving}>
          <ChevronLeft size={15} />
          <span>{isPreview ? 'Back to sign in' : 'Back'}</span>
        </button>
      </div>

      <header className="onboardHeader">
        <span className="kicker">Setup</span>
        <h1>Build your portfolio</h1>
        <p className="mutedText">
          Pick your NSE/BSE stocks and mutual funds, enter units and cost basis, or fetch quotes
          from Yahoo Finance and AMFI.
        </p>
      </header>

      {saveError && (
        <div className="banner banner--error onboardError" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="onboardControls">
        <div className="segmented" role="tablist" aria-label="Asset category">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stock'}
            className={tab === 'stock' ? 'is-active' : ''}
            onClick={() => {
              setTab('stock')
              setRemote([])
              setLookup({ tone: 'info', text: '' })
            }}
          >
            Stocks <span className="badgeCount">{stockCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'fund'}
            className={tab === 'fund' ? 'is-active' : ''}
            onClick={() => {
              setTab('fund')
              setRemote([])
              setLookup({ tone: 'info', text: '' })
            }}
          >
            Funds / SIP <span className="badgeCount">{fundCount}</span>
          </button>
        </div>

        <form
          className="searchRow glassCard"
          onSubmit={(e) => {
            e.preventDefault()
            findRemote()
          }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            aria-label={tab === 'stock' ? 'Search NSE and BSE shares' : 'Search mutual funds'}
            placeholder={
              tab === 'stock'
                ? 'Search NSE / BSE ticker (e.g. RELIANCE, TITAN)'
                : 'Search AMFI scheme (e.g. Parag Parikh, Nifty 50)'
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setRemote([])
              setLookup({ tone: 'info', text: '' })
            }}
          />
          {query && (
            <button
              type="button"
              className="iconBtn"
              aria-label="Clear search"
              onClick={() => {
                setQuery('')
                setRemote([])
                setLookup({ tone: 'info', text: '' })
              }}
            >
              <X size={14} />
            </button>
          )}
          <button type="submit" className="btn btn--secondary btn--sm" disabled={searching || !query.trim()}>
            {searching && <Loader2 size={14} className="spin" />}
            <span>{tab === 'stock' ? 'Search exchange' : 'Search AMFI'}</span>
          </button>
        </form>
      </div>

      {lookup.text && (
        <div className={`banner banner--${lookup.tone} lookupBanner`}>{lookup.text}</div>
      )}

      <div className="glassCard selectionList" role="list">
        {matches.length === 0 ? (
          <div className="stateBox">
            <p>
              No local matches for &ldquo;{query}&rdquo;. Tap{' '}
              <strong>{tab === 'stock' ? 'Search exchange' : 'Search AMFI'}</strong> to look up live markets.
            </p>
          </div>
        ) : (
          matches.map((x) => {
            const found = chosen.find((v) => v.symbol === x.symbol)
            const rowErr = rowErrors[x.symbol]
            const candidates = amfiChoices[x.symbol] || []
            return (
              <div
                className={`selectRow ${found ? 'is-selected' : ''}`}
                key={`${x.type}-${x.symbol}`}
                role="listitem"
              >
                <div className="selectRow__head">
                  <button
                    type="button"
                    aria-label={`${found ? 'Remove' : 'Select'} ${x.name}`}
                    aria-pressed={Boolean(found)}
                    className={`selectCheck ${found ? 'is-checked' : ''}`}
                    onClick={() => toggle(x)}
                  >
                    {found && <Check size={13} />}
                  </button>
                  <div className="assetMeta">
                    <strong>{x.name}</strong>
                    <span className="assetMeta__code">
                      <code className="symCode">{x.symbol}</code>
                      <span>· {x.type === 'stock' ? 'NSE / BSE' : isAmfiCode(x.symbol) ? 'AMFI' : 'Manual fund'}</span>
                    </span>
                  </div>
                  {found && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--xs"
                      onClick={() => fetchLatestPrice(found)}
                      disabled={fetchingSymbol === found.symbol}
                    >
                      <RefreshCw
                        size={12}
                        className={fetchingSymbol === found.symbol ? 'spin' : ''}
                      />
                      <span>{found.type === 'fund' && !isAmfiCode(found.symbol) ? 'Find AMFI' : 'Fetch quote'}</span>
                    </button>
                  )}
                </div>

                {found && rowErr && <div className="banner banner--error rowBanner">{rowErr}</div>}

                {found && candidates.length > 0 && (
                  <div className="inlineChooser">
                    <div className="inlineChooser__head">
                      <span>Choose the exact AMFI scheme:</span>
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() =>
                          setAmfiChoices((prev) => {
                            const next = { ...prev }
                            delete next[x.symbol]
                            return next
                          })
                        }
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="matchList">
                      {candidates.map((scheme) => (
                        <button
                          key={scheme.schemeCode}
                          type="button"
                          className="matchOption"
                          disabled={fetchingSymbol === x.symbol}
                          onClick={() => applyAmfiScheme(x.symbol, scheme)}
                        >
                          <div className="matchOption__info">
                            <strong>{scheme.schemeName}</strong>
                            <span className="tnum">AMFI {scheme.schemeCode}</span>
                          </div>
                          <Check size={14} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {found && (
                  <div className="inlineFields">
                    <label>
                      <span>{x.type === 'stock' ? 'Shares' : 'Units'}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={found.units}
                        onChange={(e) => edit(x.symbol, 'units', e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Avg {x.type === 'stock' ? 'price (₹)' : 'NAV (₹)'}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        value={found.avg_cost}
                        onChange={(e) => edit(x.symbol, 'avg_cost', e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Current {x.type === 'stock' ? 'price (₹)' : 'NAV (₹)'}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        value={found.current_price}
                        onChange={(e) => edit(x.symbol, 'current_price', e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Buy date</span>
                      <input
                        type="date"
                        value={found.buy_date || ''}
                        onChange={(e) => edit(x.symbol, 'buy_date', e.target.value)}
                      />
                    </label>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      <footer className="onboardFoot">
        <div className="onboardFoot__summary tnum">
          <strong>
            {chosen.length} selected
          </strong>
          {totalSelectedInvested > 0 && <span> · {rupee(totalSelectedInvested)} invested</span>}
        </div>
        <div className="onboardFoot__actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={saving}
            onClick={() => handleSubmit([])}
          >
            Skip
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!ready || saving}
            onClick={() => handleSubmit(chosen)}
          >
            <span>{saving ? 'Saving…' : 'Open portfolio'}</span>
            <ArrowUpRight size={15} />
          </button>
        </div>
      </footer>
    </main>
  )
}

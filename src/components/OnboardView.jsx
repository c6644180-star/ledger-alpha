import React, { useMemo, useState } from 'react'
import { ArrowUpRight, Check, ChevronLeft, Loader2, RefreshCw, Search, X } from 'lucide-react'
import { funds, stocks } from '../data'
import { isAmfiCode, rupee, uid } from '../utils/format'
import { BrandMark } from './BrandMark'

/**
 * Portfolio onboarding view preserving NSE/BSE and AMFI mutual-fund lookup
 * while adding Enter-to-search, optional quote auto-fill, buy date, and skip option.
 */
export function OnboardView({ initial, onDone, onBack, isPreview }) {
  const [tab, setTab] = useState('stock')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState(initial)
  const [remote, setRemote] = useState([])
  const [lookup, setLookup] = useState('')
  const [searching, setSearching] = useState(false)
  const [fetchingSymbol, setFetchingSymbol] = useState(null)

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
  }

  const edit = (symbol, key, val) => {
    setChosen((c) => c.map((v) => (v.symbol === symbol ? { ...v, [key]: val } : v)))
  }

  const fetchLatestPrice = async (item) => {
    setFetchingSymbol(item.symbol)
    try {
      if (item.type === 'stock') {
        const r = await fetch(`/api/quote?symbol=${encodeURIComponent(item.symbol)}`)
        const d = await r.json()
        if (d.price) edit(item.symbol, 'current_price', String(Number(d.price)))
      } else if (isAmfiCode(item.symbol)) {
        const r = await fetch(
          `https://api.mfapi.in/mf/${encodeURIComponent(String(item.symbol).trim())}/latest`
        )
        const d = await r.json()
        const nav = Number(d?.data?.[0]?.nav)
        if (nav) edit(item.symbol, 'current_price', String(nav))
      } else {
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(item.name)}`)
        const list = await r.json()
        const arr = Array.isArray(list) ? list : []
        if (arr.length) {
          const directGrowth = arr.find(
            (x) =>
              /direct/i.test(x.schemeName) &&
              /growth/i.test(x.schemeName) &&
              !/idcw|dividend/i.test(x.schemeName)
          )
          const anyGrowth = arr.find(
            (x) => /growth/i.test(x.schemeName) && !/idcw|dividend/i.test(x.schemeName)
          )
          const best = directGrowth || anyGrowth || arr[0]
          const navRes = await fetch(`https://api.mfapi.in/mf/${best.schemeCode}/latest`)
          const navData = await navRes.json()
          const nav = Number(navData?.data?.[0]?.nav)
          if (nav) {
            setChosen((c) =>
              c.map((v) =>
                v.symbol === item.symbol
                  ? { ...v, current_price: String(nav), symbol: String(best.schemeCode) }
                  : v
              )
            )
          }
        }
      }
    } catch {
      // Silently preserve manual input if quote lookup is unavailable
    } finally {
      setFetchingSymbol(null)
    }
  }

  const findRemote = async () => {
    if (!query.trim()) return
    setSearching(true)
    try {
      if (tab === 'stock') {
        setLookup('Searching NSE & BSE listings…')
        const r = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`)
        const d = await r.json()
        const found = d.results || []
        setRemote(found)
        setLookup(found.length ? '' : 'No Indian exchange listings matched this query.')
      } else {
        setLookup('Searching full AMFI mutual fund catalogue…')
        const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(query.trim())}`)
        const d = await r.json()
        const found = (Array.isArray(d) ? d : []).slice(0, 40).map((x) => ({
          name: x.schemeName,
          symbol: String(x.schemeCode),
          type: 'fund',
        }))
        setRemote(found)
        setLookup(found.length ? '' : 'No matching AMFI scheme found.')
      }
    } catch {
      setLookup('Lookup unavailable right now. Check your connection and retry.')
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
        Number(x.units) > 0 && Number(x.avg_cost) >= 0 && x.avg_cost !== '' && Number(x.current_price) > 0
    )

  const handleSubmit = () => {
    const normalized = chosen.map((x) => ({
      ...x,
      units: Number(x.units),
      avg_cost: Number(x.avg_cost),
      current_price: Number(x.current_price),
      buy_date: x.buy_date || null,
      updated_at: new Date().toISOString(),
    }))
    onDone(normalized)
  }

  return (
    <main className="onboardPage">
      <div className="onboardTop">
        <BrandMark compact />
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack}>
          <ChevronLeft size={15} />
          <span>{isPreview ? 'Back to Login' : 'Sign out'}</span>
        </button>
      </div>

      <header className="onboardHeader">
        <span className="eyebrow">PORTFOLIO SETUP · INITIAL LEDGER</span>
        <h1>
          Build your <em>ledger.</em>
        </h1>
        <p>
          Select the stocks and mutual funds you currently hold, enter your units and cost basis,
          or fetch live quotes to populate current prices.
        </p>
      </header>

      <div className="onboardControls">
        <div className="segmentedTabs" role="tablist" aria-label="Asset category">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stock'}
            className={tab === 'stock' ? 'is-active' : ''}
            onClick={() => {
              setTab('stock')
              setRemote([])
              setLookup('')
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
              setLookup('')
            }}
          >
            SIP / Mutual Funds <span className="badgeCount">{fundCount}</span>
          </button>
        </div>

        <form
          className="searchBar"
          onSubmit={(e) => {
            e.preventDefault()
            findRemote()
          }}
        >
          <Search size={16} className="searchBar__icon" aria-hidden="true" />
          <input
            aria-label={tab === 'stock' ? 'Search NSE and BSE shares' : 'Search mutual funds'}
            placeholder={`Search ${tab === 'stock' ? 'NSE & BSE shares (e.g. RELIANCE, TITAN)' : 'mutual funds (e.g. Parag Parikh, Nifty 50)'}`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setRemote([])
              setLookup('')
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
                setLookup('')
              }}
            >
              <X size={14} />
            </button>
          )}
          <button type="submit" className="btn btn--secondary btn--sm" disabled={searching || !query.trim()}>
            {searching ? <Loader2 size={14} className="spin" /> : null}
            <span>{tab === 'stock' ? 'Full Exchange Lookup' : 'Search AMFI Schemes'}</span>
          </button>
        </form>
      </div>

      {lookup && <p className="lookupStatus">{lookup}</p>}

      <div className="selectionList" role="list">
        {matches.length === 0 ? (
          <div className="emptyStateInline">
            No local matches for &ldquo;{query}&rdquo;. Press Enter or click{' '}
            <strong>{tab === 'stock' ? 'Full Exchange Lookup' : 'Search AMFI Schemes'}</strong> to
            search live markets.
          </div>
        ) : (
          matches.map((x) => {
            const found = chosen.find((v) => v.symbol === x.symbol)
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
                    {found && <Check size={14} />}
                  </button>
                  <div className="assetMeta">
                    <strong>{x.name}</strong>
                    <span className="assetMeta__code">
                      <code>{x.symbol}</code>
                      <span>· {x.type === 'stock' ? 'NSE / BSE' : 'MUTUAL FUND'}</span>
                    </span>
                  </div>
                  {found && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => fetchLatestPrice(found)}
                      disabled={fetchingSymbol === found.symbol}
                    >
                      <RefreshCw
                        size={12}
                        className={fetchingSymbol === found.symbol ? 'spin' : ''}
                      />
                      <span>Fetch quote</span>
                    </button>
                  )}
                </div>

                {found && (
                  <div className="inlineFields">
                    <label>
                      <span>{x.type === 'stock' ? 'Quantity' : 'Units'}</span>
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
                      <span>Avg {x.type === 'stock' ? 'buy price (₹)' : 'NAV (₹)'}</span>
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
                      <span>Buy date (opt.)</span>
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
        <div className="onboardFoot__summary">
          <strong>
            {chosen.length} holding{chosen.length !== 1 ? 's' : ''} selected
          </strong>
          {totalSelectedInvested > 0 && (
            <span> · Capital {rupee(totalSelectedInvested)}</span>
          )}
        </div>
        <div className="onboardFoot__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onDone([])}>
            Skip for now
          </button>
          <button
            type="button"
            className="btn btn--gold"
            disabled={!ready}
            onClick={handleSubmit}
          >
            <span>Build my portfolio</span>
            <ArrowUpRight size={16} />
          </button>
        </div>
      </footer>
    </main>
  )
}

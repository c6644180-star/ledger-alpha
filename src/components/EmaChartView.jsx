import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Bell,
  BellOff,
  CircleAlert,
  Loader2,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { fetchEmaSeries } from '../utils/candles'
import {
  formatCandleTime,
  formatChartAxisTime,
  TIMEFRAMES,
} from '../utils/ema'
import { rupeePrice } from '../utils/format'
import { parseHttpError } from '../utils/holdings'

const EMA_PRESETS = [20, 50, 100, 200]
const WINDOWS = [
  { id: 60, label: '60' },
  { id: 120, label: '120' },
  { id: 250, label: '250' },
  { id: 0, label: 'All' },
]

function PriceEmaTooltip({ active, payload, length, timeframe }) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  const hasEma = Number.isFinite(pt.ema)
  const spread = hasEma ? pt.close - pt.ema : null
  const spreadPct = hasEma && pt.ema > 0 ? (spread / pt.ema) * 100 : null

  return (
    <div className="chartTooltip">
      <div className="chartTooltip__title">{formatCandleTime(pt.time, timeframe)} IST</div>
      <div className="chartTooltip__row">
        <span>Open</span>
        <span className="tnum">{rupeePrice(pt.open)}</span>
      </div>
      <div className="chartTooltip__row">
        <span>High / Low</span>
        <span className="tnum">
          {rupeePrice(pt.high)} / {rupeePrice(pt.low)}
        </span>
      </div>
      <div className="chartTooltip__row">
        <span>Close</span>
        <strong className="tnum">{rupeePrice(pt.close)}</strong>
      </div>
      {hasEma && (
        <>
          <div className="chartTooltip__row">
            <span className="accentText">EMA {length}</span>
            <strong className="tnum accentText">{rupeePrice(pt.ema)}</strong>
          </div>
          <div className="chartTooltip__row chartTooltip__row--sep">
            <span>Distance</span>
            <strong className={`tnum ${spread >= 0 ? 'up' : 'down'}`}>
              {spread >= 0 ? '+' : '-'}
              {rupeePrice(Math.abs(spread))} ({spreadPct >= 0 ? '+' : ''}
              {spreadPct.toFixed(2)}%)
            </strong>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Chart-first view displaying completed OHLC close prices with the TradingView-exact
 * EMA overlay, crossover markers, symbol picker, timeframe and length controls.
 */
export function EmaChartView({
  symbol,
  onSymbolChange,
  stockHoldings,
  watchedSymbols,
  onToggleWatch,
  timeframe,
  onTimeframeChange,
  length,
  onLengthChange,
}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [windowBars, setWindowBars] = useState(120)
  const [searchInput, setSearchInput] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [lengthDraft, setLengthDraft] = useState(String(length))

  useEffect(() => {
    setLengthDraft(String(length))
  }, [length])

  // Build quick-select symbol list from holdings + watched symbols
  const quickSymbols = useMemo(() => {
    const out = []
    const seen = new Set()
    for (const h of stockHoldings || []) {
      const sym = String(h.symbol || '').trim().toUpperCase()
      if (sym && !seen.has(sym)) {
        seen.add(sym)
        out.push(sym)
      }
    }
    for (const symRaw of watchedSymbols || []) {
      const sym = String(symRaw || '').trim().toUpperCase()
      if (sym && !seen.has(sym)) {
        seen.add(sym)
        out.push(sym)
      }
    }
    if (symbol && !seen.has(symbol.toUpperCase())) {
      out.unshift(symbol.toUpperCase())
    }
    return out
  }, [stockHoldings, watchedSymbols, symbol])

  // Pick a sensible default symbol if none selected
  useEffect(() => {
    if (!symbol && quickSymbols.length > 0) {
      onSymbolChange(quickSymbols[0])
    }
  }, [symbol, quickSymbols, onSymbolChange])

  const loadChart = useCallback(async () => {
    if (!symbol) {
      setData(null)
      setError('')
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await fetchEmaSeries({ symbol, timeframe, length })
      setData(result)
    } catch (err) {
      setData(null)
      setError(err?.message || 'Unable to load chart candles.')
    } finally {
      setLoading(false)
    }
  }, [symbol, timeframe, length])

  useEffect(() => {
    loadChart()
  }, [loadChart])

  const runSearch = async (e) => {
    e.preventDefault()
    const q = searchInput.trim()
    if (!q) return
    setSearching(true)
    setSearchError('')
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
      if (!r.ok) {
        const msg = await parseHttpError(r, 'Symbol search failed')
        throw new Error(msg)
      }
      const d = await r.json()
      const found = d.results || []
      setSearchResults(found.slice(0, 8))
      if (!found.length) {
        setSearchError(`No NSE/BSE matches for "${q}".`)
      }
    } catch (err) {
      setSearchError(err?.message || 'Search unavailable right now.')
    } finally {
      setSearching(false)
    }
  }

  const commitLength = () => {
    const parsed = Math.floor(Number(lengthDraft))
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 500) {
      onLengthChange(parsed)
    } else {
      setLengthDraft(String(length))
    }
  }

  // Visible chart slice (EMA is ALWAYS computed on full >= 250 completed candles first!)
  const visibleSeries = useMemo(() => {
    if (!data?.series?.length) return []
    if (!windowBars || windowBars >= data.series.length) return data.series
    return data.series.slice(-windowBars)
  }, [data, windowBars])

  const visibleCrossovers = useMemo(() => {
    if (!data?.crossovers?.length || !visibleSeries.length) return []
    const minTime = visibleSeries[0].time
    return data.crossovers.filter((ev) => ev.candleTime >= minTime).slice(-8)
  }, [data, visibleSeries])

  const yDomain = useMemo(() => {
    if (!visibleSeries.length) return ['auto', 'auto']
    let min = Infinity
    let max = -Infinity
    for (const pt of visibleSeries) {
      if (pt.close < min) min = pt.close
      if (pt.close > max) max = pt.close
      if (Number.isFinite(pt.ema)) {
        if (pt.ema < min) min = pt.ema
        if (pt.ema > max) max = pt.ema
      }
    }
    const pad = (max - min) * 0.08 || max * 0.02 || 1
    return [Math.max(0, min - pad), max + pad]
  }, [visibleSeries])

  const latest = data?.latest
  const prev = data?.previous
  const dayDelta = latest && prev ? latest.close - prev.close : null
  const dayPct = latest && prev && prev.close > 0 ? (dayDelta / prev.close) * 100 : null
  const isAbove = Number.isFinite(latest?.ema) && latest.close > latest.ema
  const isWatched = symbol ? (watchedSymbols || []).includes(symbol.toUpperCase()) : false
  const lastCross = data?.crossovers?.length ? data.crossovers[data.crossovers.length - 1] : null

  return (
    <div className="pageStack">
      {/* Compact Symbol Search & Selector */}
      <section className="glassCard chartControlsCard" aria-label="Chart controls">
        <div className="chartHeaderRow">
          <div className="chartTitleBlock">
            <div className="chartSymbolLine">
              <h1>{symbol || 'Select a stock'}</h1>
              {data?.exchange && <span className="pillTag">{data.exchange}</span>}
              {latest && Number.isFinite(latest.ema) && (
                <span className={`biasTag ${isAbove ? 'biasTag--up' : 'biasTag--down'}`}>
                  {isAbove ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                  {isAbove ? `Above EMA ${length}` : `Below EMA ${length}`}
                </span>
              )}
            </div>
            {latest ? (
              <div className="chartPriceRow">
                <strong className="chartPrice tnum">{rupeePrice(latest.close)}</strong>
                {dayDelta !== null && (
                  <span className={`chartDelta tnum ${dayDelta >= 0 ? 'up' : 'down'}`}>
                    {dayDelta >= 0 ? '+' : '-'}
                    {rupeePrice(Math.abs(dayDelta))} ({dayPct >= 0 ? '+' : ''}
                    {dayPct.toFixed(2)}%)
                  </span>
                )}
                {Number.isFinite(latest.ema) && (
                  <span className="chartEmaReadout tnum">
                    EMA {length}: <strong>{rupeePrice(latest.ema)}</strong>
                  </span>
                )}
              </div>
            ) : (
              <p className="mutedText smallText">
                Completed candle close price with TradingView-exact EMA overlay.
              </p>
            )}
          </div>

          <div className="chartActionRow">
            {symbol && (
              <button
                type="button"
                className={`btn btn--sm ${isWatched ? 'btn--secondary' : 'btn--primary'}`}
                onClick={() => onToggleWatch(symbol)}
              >
                {isWatched ? <BellOff size={14} /> : <Bell size={14} />}
                <span>{isWatched ? 'Watching' : 'Watch alerts'}</span>
              </button>
            )}
            <button
              type="button"
              className="iconBtn iconBtn--bordered"
              onClick={loadChart}
              disabled={loading || !symbol}
              aria-label="Reload candles"
              title="Reload candles"
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <form className="searchRow" onSubmit={runSearch}>
          <Search size={15} aria-hidden="true" />
          <input
            type="text"
            aria-label="Search NSE or BSE ticker"
            placeholder="Search NSE/BSE stock or index (e.g. RELIANCE, TCS, ^NSEI)"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value)
              setSearchError('')
            }}
          />
          <button
            type="submit"
            className="btn btn--secondary btn--sm"
            disabled={searching || !searchInput.trim()}
          >
            {searching ? <Loader2 size={14} className="spin" /> : 'Find'}
          </button>
        </form>

        {searchError && <div className="banner banner--error">{searchError}</div>}

        {searchResults.length > 0 && (
          <div className="searchDropdown" role="listbox" aria-label="Ticker search results">
            {searchResults.map((item) => (
              <button
                key={item.symbol}
                type="button"
                className="searchDropdown__item"
                onClick={() => {
                  onSymbolChange(item.symbol)
                  setSearchResults([])
                  setSearchInput('')
                }}
              >
                <span>{item.name}</span>
                <code>
                  {item.symbol} · {item.exchange}
                </code>
              </button>
            ))}
          </div>
        )}

        {quickSymbols.length > 0 && (
          <div className="chipRow" role="group" aria-label="Quick symbol selector">
            {quickSymbols.slice(0, 12).map((sym) => (
              <button
                key={sym}
                type="button"
                className={`symChip ${symbol?.toUpperCase() === sym ? 'is-active' : ''}`}
                onClick={() => onSymbolChange(sym)}
              >
                {sym}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Primary Chart Surface */}
      <section className="glassCard chartSurfaceCard" aria-label="Price and EMA chart">
        <div className="chartToolbar">
          <div className="segmented" role="group" aria-label="Timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={timeframe === tf.id ? 'is-active' : ''}
                onClick={() => onTimeframeChange(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <div className="emaLengthControl">
            <label htmlFor="ema-length-input">EMA</label>
            <input
              id="ema-length-input"
              type="number"
              min="1"
              max="500"
              step="1"
              value={lengthDraft}
              onChange={(e) => setLengthDraft(e.target.value)}
              onBlur={commitLength}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitLength()
                }
              }}
            />
            <div className="presetRow">
              {EMA_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`miniPill ${length === p ? 'is-active' : ''}`}
                  onClick={() => onLengthChange(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="miniSegmented" role="group" aria-label="Visible candles">
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                className={windowBars === w.id ? 'is-active' : ''}
                onClick={() => setWindowBars(w.id)}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        {!symbol ? (
          <div className="stateBox">
            <p>Search for an NSE or BSE ticker above to view its price chart and {length} EMA.</p>
          </div>
        ) : error ? (
          <div className="stateBox stateBox--error">
            <CircleAlert size={20} aria-hidden="true" />
            <p>{error}</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={loadChart}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        ) : loading || !data ? (
          <div className="chartSkeleton" aria-busy="true" aria-label="Loading chart candles" />
        ) : (
          <>
            <div className="emaChartWrap">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={visibleSeries}
                  margin={{ top: 16, right: 8, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E5E9F0" stopOpacity={0.14} />
                      <stop offset="100%" stopColor="#E5E9F0" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="rgba(255, 255, 255, 0.06)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="time"
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    minTickGap={42}
                    tickFormatter={(v) => formatChartAxisTime(v, timeframe)}
                    tick={{ fontSize: 11, fill: '#8B93A7' }}
                  />
                  <YAxis
                    orientation="right"
                    domain={yDomain}
                    tickLine={false}
                    axisLine={false}
                    width={68}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
                    tick={{ fontSize: 11, fill: '#8B93A7' }}
                  />
                  <Tooltip
                    content={<PriceEmaTooltip length={length} timeframe={timeframe} />}
                    cursor={{ stroke: 'rgba(255,255,255,0.22)', strokeDasharray: '4 4' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="close"
                    stroke="#E5E9F0"
                    strokeWidth={1.9}
                    fill="url(#priceAreaGrad)"
                    dot={false}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: '#F3F5F8', stroke: '#0B0D11', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ema"
                    stroke="#2962FF"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: '#2962FF', stroke: '#0B0D11', strokeWidth: 2 }}
                  />
                  {visibleCrossovers.map((ev) => (
                    <ReferenceDot
                      key={ev.key}
                      x={ev.candleTime}
                      y={ev.ema}
                      r={4.5}
                      fill={ev.direction === 'bullish' ? '#22C55E' : '#EF4444'}
                      stroke="#0B0D11"
                      strokeWidth={1.5}
                    />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="chartFooterMeta">
              <div className="chartLegendInline">
                <span>
                  <i style={{ background: '#E5E9F0' }} /> Close
                </span>
                <span>
                  <i style={{ background: '#2962FF' }} /> EMA {length}
                </span>
                <span>
                  <i className="legendDot" style={{ background: '#22C55E' }} /> Bullish cross
                </span>
                <span>
                  <i className="legendDot" style={{ background: '#EF4444' }} /> Bearish cross
                </span>
              </div>

              <div className="chartStatusPills tnum">
                <span>
                  {data.candleCount} completed candles
                  {!data.settled ? ` (needs ${data.minRequired} to settle)` : ' · settled'}
                </span>
                {latest && <span>Last closed: {formatCandleTime(latest.time, timeframe)} IST</span>}
              </div>
            </div>

            {lastCross && (
              <div className="lastCrossBar">
                <span className="mutedText">Latest crossover:</span>
                <span
                  className={`signalPill ${
                    lastCross.direction === 'bullish' ? 'signalPill--bull' : 'signalPill--bear'
                  }`}
                >
                  {lastCross.direction === 'bullish' ? 'Bullish' : 'Bearish'}
                </span>
                <span className="tnum">
                  {rupeePrice(lastCross.price)} · {formatCandleTime(lastCross.candleTime, timeframe)} IST
                </span>
              </div>
            )}
          </>
        )}

        <p className="disclaimerNote">
          EMA uses TradingView formula: close source, offset 0, no smoothing. Notifications only — no trades are placed.
        </p>
      </section>
    </div>
  )
}

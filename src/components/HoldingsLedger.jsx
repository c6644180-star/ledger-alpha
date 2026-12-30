import React, { useMemo, useState } from 'react'
import { ArrowDownUp, Edit3, LineChart, Plus, Search, Trash2, X } from 'lucide-react'
import {
  decimal,
  formatDate,
  holdingGain,
  holdingInvested,
  holdingReturnPct,
  holdingValue,
  isAmfiCode,
  rupee,
  rupeePrice,
} from '../utils/format'

const SORT_OPTIONS = [
  { id: 'value-desc', label: 'Value: High to low' },
  { id: 'return-desc', label: 'Return %: High to low' },
  { id: 'pnl-desc', label: 'P&L: High to low' },
  { id: 'invested-desc', label: 'Invested: High to low' },
  { id: 'name-asc', label: 'Name: A to Z' },
  { id: 'date-desc', label: 'Buy date: Newest' },
]

/**
 * Clean holdings ledger with desktop table, mobile cards, filter/sort,
 * and one-tap jump to the 50 EMA Chart for any stock.
 */
export function HoldingsLedger({
  shown,
  total,
  view,
  onEdit,
  onDelete,
  onAdd,
  onOpenSetup,
  onOpenChart,
}) {
  const [search, setSearch] = useState('')
  const [perfFilter, setPerfFilter] = useState('all')
  const [sortBy, setSortBy] = useState('value-desc')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = shown.filter((h) => {
      if (q && !`${h.name} ${h.symbol}`.toLowerCase().includes(q)) return false
      const gain = holdingGain(h)
      if (perfFilter === 'gainers' && gain < 0) return false
      if (perfFilter === 'losers' && gain >= 0) return false
      return true
    })

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'value-desc':
          return holdingValue(b) - holdingValue(a)
        case 'value-asc':
          return holdingValue(a) - holdingValue(b)
        case 'return-desc':
          return holdingReturnPct(b) - holdingReturnPct(a)
        case 'return-asc':
          return holdingReturnPct(a) - holdingReturnPct(b)
        case 'pnl-desc':
          return holdingGain(b) - holdingGain(a)
        case 'invested-desc':
          return holdingInvested(b) - holdingInvested(a)
        case 'name-asc':
          return a.name.localeCompare(b.name)
        case 'date-desc':
          return new Date(b.buy_date || 0).getTime() - new Date(a.buy_date || 0).getTime()
        default:
          return 0
      }
    })
  }, [shown, search, perfFilter, sortBy])

  const filteredInvested = filtered.reduce((s, h) => s + holdingInvested(h), 0)
  const filteredValue = filtered.reduce((s, h) => s + holdingValue(h), 0)
  const filteredGain = filteredValue - filteredInvested
  const filteredPct = filteredInvested > 0 ? (filteredGain / filteredInvested) * 100 : 0

  const toggleHeaderSort = (descKey, ascKey) => {
    setSortBy((prev) => (prev === descKey ? ascKey : descKey))
  }

  const clearFilters = () => {
    setSearch('')
    setPerfFilter('all')
  }

  const getSourceTag = (h) => {
    if (h.type === 'stock') return 'Yahoo · NSE/BSE'
    return isAmfiCode(h.symbol) ? 'AMFI NAV' : 'Manual NAV'
  }

  return (
    <section className="ledgerSection" aria-labelledby="ledger-heading">
      <div className="ledgerHeader">
        <div>
          <span className="kicker">Positions</span>
          <h2 id="ledger-heading">Holdings</h2>
        </div>

        <div className="ledgerToolbar">
          <div className="ledgerSearch">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              aria-label="Filter holdings by name or symbol"
              placeholder="Search ticker…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="iconBtn"
                aria-label="Clear search"
                onClick={() => setSearch('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="miniSegmented" role="group" aria-label="Performance filter">
            {[
              ['all', 'All'],
              ['gainers', 'Gains'],
              ['losers', 'Losses'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={perfFilter === key ? 'is-active' : ''}
                onClick={() => setPerfFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="sortSelect">
            <ArrowDownUp size={13} aria-hidden="true" />
            <span className="srOnly">Sort holdings</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Desktop / Tablet Table */}
      <div className="glassCard tableWrap desktopLedger">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <button type="button" className="thSort" onClick={() => setSortBy('name-asc')}>
                  Instrument
                </button>
              </th>
              <th scope="col">Buy date</th>
              <th scope="col" className="num">Units</th>
              <th scope="col" className="num">Avg cost</th>
              <th scope="col" className="num">LTP / NAV</th>
              <th scope="col" className="num">
                <button
                  type="button"
                  className="thSort thSort--right"
                  onClick={() => toggleHeaderSort('invested-desc', 'value-asc')}
                >
                  Invested
                </button>
              </th>
              <th scope="col" className="num">
                <button
                  type="button"
                  className="thSort thSort--right"
                  onClick={() => toggleHeaderSort('value-desc', 'value-asc')}
                >
                  Value
                </button>
              </th>
              <th scope="col" className="num">
                <button
                  type="button"
                  className="thSort thSort--right"
                  onClick={() => toggleHeaderSort('return-desc', 'return-asc')}
                >
                  P&amp;L
                </button>
              </th>
              <th scope="col" className="num">Weight</th>
              <th scope="col" className="actionsCol">
                <span className="srOnly">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan="10" className="emptyCell">
                  <div className="emptyBox">
                    <p>
                      {view === 'fund'
                        ? 'No SIP or mutual fund holdings yet.'
                        : view === 'stock'
                          ? 'No stock holdings yet.'
                          : 'Your portfolio is empty. Add your first holding to start tracking.'}
                    </p>
                    <div className="emptyActions">
                      <button type="button" className="btn btn--primary btn--sm" onClick={onAdd}>
                        <Plus size={14} /> Add holding
                      </button>
                      {onOpenSetup && (
                        <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenSetup}>
                          Bulk setup
                        </button>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan="10" className="emptyCell">
                  <div className="emptyBox">
                    <p>No holdings match your current filter.</p>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
                      Clear filters
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((h) => {
                const val = holdingValue(h)
                const inv = holdingInvested(h)
                const gain = holdingGain(h)
                const pct = holdingReturnPct(h)
                const weight = total > 0 ? (val / total) * 100 : 0
                return (
                  <tr key={h.id}>
                    <td>
                      <div className="instrumentCell">
                        <strong>{h.name}</strong>
                        <span className="instrumentMeta">
                          <code className="symCode">{h.symbol}</code>
                          <span className="pillTag pillTag--subtle">{getSourceTag(h)}</span>
                        </span>
                      </div>
                    </td>
                    <td className="mutedText tnum">{formatDate(h.buy_date)}</td>
                    <td className="num tnum">{decimal(h.units)}</td>
                    <td className="num tnum">{rupeePrice(h.avg_cost)}</td>
                    <td className="num tnum valStrong">{rupeePrice(h.current_price)}</td>
                    <td className="num tnum mutedText">{rupee(inv)}</td>
                    <td className="num tnum valStrong">{rupee(val)}</td>
                    <td className="num tnum">
                      <div className={`pnlStack ${gain >= 0 ? 'up' : 'down'}`}>
                        <strong>
                          {gain >= 0 ? '+' : '-'}
                          {rupee(Math.abs(gain))}
                        </strong>
                        <span>
                          {pct >= 0 ? '+' : ''}
                          {pct.toFixed(2)}%
                        </span>
                      </div>
                    </td>
                    <td className="num tnum">
                      <div className="weightCell">
                        <span>{weight.toFixed(1)}%</span>
                        <div className="weightBar" aria-hidden="true">
                          <div
                            className={h.type === 'stock' ? 'fillAccent' : 'fillMuted'}
                            style={{ width: `${Math.min(weight, 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="rowActions">
                      {h.type === 'stock' && onOpenChart && (
                        <button
                          type="button"
                          aria-label={`Chart ${h.symbol}`}
                          title={`Open ${h.symbol} 50 EMA chart`}
                          onClick={() => onOpenChart(h.symbol)}
                        >
                          <LineChart size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Edit ${h.name}`}
                        title={`Edit ${h.name}`}
                        onClick={() => onEdit(h)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="deleteAction"
                        aria-label={`Delete ${h.name}`}
                        title={`Delete ${h.name}`}
                        onClick={() => onDelete(h)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan="5" className="mutedText">
                  Showing {filtered.length} of {shown.length} position{shown.length === 1 ? '' : 's'}
                </td>
                <td className="num tnum">{rupee(filteredInvested)}</td>
                <td className="num tnum">
                  <strong>{rupee(filteredValue)}</strong>
                </td>
                <td className="num tnum">
                  <strong className={filteredGain >= 0 ? 'up' : 'down'}>
                    {filteredGain >= 0 ? '+' : '-'}
                    {rupee(Math.abs(filteredGain))} ({filteredPct >= 0 ? '+' : ''}
                    {filteredPct.toFixed(2)}%)
                  </strong>
                </td>
                <td className="num tnum">
                  {total > 0 ? `${((filteredValue / total) * 100).toFixed(1)}%` : '0.0%'}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="mobileLedger">
        {shown.length === 0 ? (
          <div className="glassCard stateBox">
            <p>No holdings in this view yet.</p>
            <button type="button" className="btn btn--primary btn--sm" onClick={onAdd}>
              <Plus size={14} /> Add holding
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="glassCard stateBox">
            <p>No holdings match your filters.</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          filtered.map((h) => {
            const val = holdingValue(h)
            const inv = holdingInvested(h)
            const gain = holdingGain(h)
            const pct = holdingReturnPct(h)
            const weight = total > 0 ? (val / total) * 100 : 0
            return (
              <article className="glassCard mobileHoldingCard" key={`m-${h.id}`}>
                <div className="mobileHoldingCard__top">
                  <div>
                    <strong>{h.name}</strong>
                    <div className="instrumentMeta">
                      <code className="symCode">{h.symbol}</code>
                      <span className="pillTag pillTag--subtle">{getSourceTag(h)}</span>
                    </div>
                  </div>
                  <div className={`mobileHoldingCard__pnl tnum ${gain >= 0 ? 'up' : 'down'}`}>
                    <strong>
                      {pct >= 0 ? '+' : ''}
                      {pct.toFixed(2)}%
                    </strong>
                    <span>
                      {gain >= 0 ? '+' : '-'}
                      {rupee(Math.abs(gain))}
                    </span>
                  </div>
                </div>

                <div className="mobileHoldingCard__grid tnum">
                  <div>
                    <span>Value</span>
                    <strong>{rupee(val)}</strong>
                  </div>
                  <div>
                    <span>Invested</span>
                    <strong>{rupee(inv)}</strong>
                  </div>
                  <div>
                    <span>Units × Avg</span>
                    <strong>
                      {decimal(h.units)} × {rupeePrice(h.avg_cost)}
                    </strong>
                  </div>
                  <div>
                    <span>LTP ({weight.toFixed(1)}%)</span>
                    <strong>{rupeePrice(h.current_price)}</strong>
                  </div>
                </div>

                <div className="mobileHoldingCard__actions">
                  {h.type === 'stock' && onOpenChart && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => onOpenChart(h.symbol)}
                    >
                      <LineChart size={13} /> Chart
                    </button>
                  )}
                  <button type="button" className="btn btn--ghost btn--xs" onClick={() => onEdit(h)}>
                    <Edit3 size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs deleteAction"
                    onClick={() => onDelete(h)}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </section>
  )
}

import React, { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatShortDate,
  getSliceColor,
  holdingGain,
  holdingInvested,
  holdingReturnPct,
  holdingValue,
  rupee,
  rupeeCompact,
} from '../utils/format'

function TrajectoryTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  const val = Number(pt.value) || 0
  const inv = Number(pt.invested) || 0
  const pnl = val - inv
  const pct = inv > 0 ? (pnl / inv) * 100 : 0

  return (
    <div className="chartTooltip">
      <div className="chartTooltip__title">{pt.fullDate || pt.date}</div>
      <div className="chartTooltip__row">
        <span>Value</span>
        <strong className="tnum">{rupee(val)}</strong>
      </div>
      {inv > 0 && (
        <>
          <div className="chartTooltip__row">
            <span>Invested</span>
            <span className="tnum">{rupee(inv)}</span>
          </div>
          <div className="chartTooltip__row chartTooltip__row--sep">
            <span>P&amp;L</span>
            <strong className={`tnum ${pnl >= 0 ? 'up' : 'down'}`}>
              {pnl >= 0 ? '+' : '-'}
              {rupee(Math.abs(pnl))} ({pct >= 0 ? '+' : ''}
              {pct.toFixed(2)}%)
            </strong>
          </div>
        </>
      )}
    </div>
  )
}

function ReturnTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  return (
    <div className="chartTooltip">
      <div className="chartTooltip__title">
        <span>{pt.fullName}</span>
        <code>{pt.name}</code>
      </div>
      <div className="chartTooltip__row">
        <span>Invested</span>
        <span className="tnum">{rupee(pt.invested)}</span>
      </div>
      <div className="chartTooltip__row">
        <span>Current</span>
        <strong className="tnum">{rupee(pt.current)}</strong>
      </div>
      <div className="chartTooltip__row chartTooltip__row--sep">
        <span>Return</span>
        <strong className={`tnum ${pt.pnl >= 0 ? 'up' : 'down'}`}>
          {pt.pnl >= 0 ? '+' : '-'}
          {rupee(Math.abs(pt.pnl))} ({pt.pct >= 0 ? '+' : ''}
          {pt.pct.toFixed(2)}%)
        </strong>
      </div>
    </div>
  )
}

function AllocationTooltip({ active, payload, total }) {
  if (!active || !payload?.length) return null
  const item = payload[0]?.payload
  if (!item) return null
  const weight = total > 0 ? (item.value / total) * 100 : 0
  return (
    <div className="chartTooltip">
      <div className="chartTooltip__title">{item.label || item.name}</div>
      <div className="chartTooltip__row">
        <span>Value</span>
        <strong className="tnum">{rupee(item.value)}</strong>
      </div>
      <div className="chartTooltip__row">
        <span>Weight</span>
        <strong className="tnum">{weight.toFixed(1)}%</strong>
      </div>
    </div>
  )
}

/**
 * Calm TradingView-inspired portfolio charts using a single accent (#2962FF),
 * neutral slates, and green/red strictly for gains & losses.
 */
export function PortfolioCharts({ shown, history, total, cost, stocksValue, fundsValue }) {
  const [range, setRange] = useState('all')
  const [seriesMode, setSeriesMode] = useState('compare')
  const [allocMode, setAllocMode] = useState('holding')
  const [barMetric, setBarMetric] = useState('pct')
  const [hoveredSlice, setHoveredSlice] = useState(null)

  const trajectoryData = useMemo(() => {
    if (history.length > 0) {
      const now = Date.now()
      const daysMap = { '7d': 7, '1m': 30, '3m': 90 }
      const cutoff = daysMap[range] ? now - daysMap[range] * 864e5 : 0
      const filtered = cutoff
        ? history.filter((pt) => new Date(pt.recorded_at).getTime() >= cutoff)
        : history
      const source = filtered.length >= 2 ? filtered : history
      return source.map((pt) => {
        const dt = new Date(pt.recorded_at)
        return {
          value: Number(pt.value) || 0,
          invested: Number(pt.invested) || cost,
          date: formatShortDate(pt.recorded_at),
          fullDate: dt.toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
        }
      })
    }

    return [
      { value: cost, invested: cost, date: 'Invested', fullDate: 'Total invested capital' },
      { value: total, invested: cost, date: 'Current', fullDate: 'Current portfolio value' },
    ]
  }, [history, range, cost, total])

  const allocationData = useMemo(() => {
    if (allocMode === 'asset') {
      const items = []
      if (stocksValue > 0) {
        items.push({ name: 'Equities', label: 'Equities (Stocks)', value: stocksValue, fill: '#2962FF' })
      }
      if (fundsValue > 0) {
        items.push({ name: 'Funds / SIP', label: 'SIP / Mutual Funds', value: fundsValue, fill: '#64748B' })
      }
      return items
    }

    let stockIdx = 0
    let fundIdx = 0
    return [...shown]
      .sort((a, b) => holdingValue(b) - holdingValue(a))
      .map((h) => {
        const fill = getSliceColor(h, stockIdx, fundIdx)
        if (h.type === 'stock') stockIdx++
        else fundIdx++
        return { name: h.symbol, label: h.name, value: holdingValue(h), fill }
      })
  }, [allocMode, shown, stocksValue, fundsValue])

  const allocationTotal = useMemo(
    () => allocationData.reduce((s, x) => s + x.value, 0),
    [allocationData]
  )

  const activeSlice =
    hoveredSlice !== null && allocationData[hoveredSlice] ? allocationData[hoveredSlice] : null

  const barData = useMemo(
    () =>
      shown.map((h) => {
        const pct = holdingReturnPct(h)
        const pnl = holdingGain(h)
        return {
          name: h.symbol,
          fullName: h.name,
          pct,
          pnl,
          metric: barMetric === 'pct' ? pct : pnl,
          invested: holdingInvested(h),
          current: holdingValue(h),
        }
      }),
    [shown, barMetric]
  )

  return (
    <section className="chartsGrid" aria-label="Portfolio analytics">
      {/* 1. Trajectory */}
      <article className="glassCard panel panel--trajectory">
        <div className="panelHeader">
          <div>
            <div className="panelTitleRow">
              <h3>Portfolio trajectory</h3>
              <span className="pillTag">
                {history.length > 0
                  ? `${history.length} snapshot${history.length === 1 ? '' : 's'}`
                  : 'Cost vs current'}
              </span>
            </div>
            <p className="mutedText smallText">
              {history.length > 0
                ? 'Recorded valuation snapshots saved on price refresh.'
                : 'Refresh prices to record snapshots. No history is fabricated.'}
            </p>
          </div>
          <div className="panelControls">
            <div className="miniSegmented" role="group" aria-label="Series view">
              <button
                type="button"
                className={seriesMode === 'compare' ? 'is-active' : ''}
                onClick={() => setSeriesMode('compare')}
              >
                vs Cost
              </button>
              <button
                type="button"
                className={seriesMode === 'value' ? 'is-active' : ''}
                onClick={() => setSeriesMode('value')}
              >
                Value
              </button>
            </div>
            {history.length > 0 && (
              <div className="miniSegmented" role="group" aria-label="Time range">
                {[
                  ['7d', '7D'],
                  ['1m', '1M'],
                  ['3m', '3M'],
                  ['all', 'All'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={range === key ? 'is-active' : ''}
                    onClick={() => setRange(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="chartBody">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trajectoryData} margin={{ top: 10, right: 6, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id="accentAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2962FF" stopOpacity={0.26} />
                  <stop offset="96%" stopColor="#2962FF" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                interval="preserveStartEnd"
                minTickGap={28}
                tick={{ fontSize: 11, fill: '#8B93A7' }}
              />
              <YAxis
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={rupeeCompact}
                tick={{ fontSize: 11, fill: '#8B93A7' }}
                domain={['auto', 'auto']}
              />
              <Tooltip
                content={<TrajectoryTooltip />}
                cursor={{ stroke: 'rgba(41,98,255,0.45)', strokeDasharray: '4 4' }}
              />
              {seriesMode === 'compare' && (
                <Area
                  type="monotone"
                  dataKey="invested"
                  stroke="#64748B"
                  strokeWidth={1.5}
                  strokeDasharray="5 5"
                  fill="none"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke="#2962FF"
                strokeWidth={2}
                fill="url(#accentAreaFill)"
                isAnimationActive={false}
                activeDot={{ r: 4, stroke: '#0B0D11', strokeWidth: 2, fill: '#2962FF' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="chartLegendBar">
          <span>
            <i style={{ background: '#2962FF' }} /> Portfolio value
          </span>
          {seriesMode === 'compare' && (
            <span>
              <i className="legendDash" /> Invested capital
            </span>
          )}
        </div>
      </article>

      {/* 2. Allocation */}
      <article className="glassCard panel panel--allocation">
        <div className="panelHeader">
          <div>
            <h3>Allocation</h3>
            <p className="mutedText smallText">
              {allocMode === 'holding' ? 'By holding' : 'By asset class'}
            </p>
          </div>
          <div className="miniSegmented" role="group" aria-label="Allocation mode">
            <button
              type="button"
              className={allocMode === 'holding' ? 'is-active' : ''}
              onClick={() => {
                setAllocMode('holding')
                setHoveredSlice(null)
              }}
            >
              Holdings
            </button>
            <button
              type="button"
              className={allocMode === 'asset' ? 'is-active' : ''}
              onClick={() => {
                setAllocMode('asset')
                setHoveredSlice(null)
              }}
            >
              Class
            </button>
          </div>
        </div>

        {allocationData.length === 0 ? (
          <div className="stateBox">
            <p>Add holdings to see allocation.</p>
          </div>
        ) : (
          <>
            <div className="donutStage">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="66%"
                    outerRadius="86%"
                    paddingAngle={2}
                    stroke="#0B0D11"
                    strokeWidth={1.5}
                    isAnimationActive={false}
                    onMouseEnter={(_, idx) => setHoveredSlice(idx)}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    {allocationData.map((item, idx) => (
                      <Cell
                        key={`${item.name}-${idx}`}
                        fill={item.fill}
                        opacity={hoveredSlice === null || hoveredSlice === idx ? 1 : 0.35}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<AllocationTooltip total={allocationTotal} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donutCenter tnum" aria-hidden="true">
                <strong>{rupeeCompact(activeSlice ? activeSlice.value : allocationTotal)}</strong>
                <span>
                  {activeSlice
                    ? `${activeSlice.name} · ${
                        allocationTotal ? ((activeSlice.value / allocationTotal) * 100).toFixed(1) : 0
                      }%`
                    : `${allocationData.length} ${allocMode === 'asset' ? 'classes' : 'items'}`}
                </span>
              </div>
            </div>

            <div className="allocationLegend">
              {allocationData.map((item, i) => {
                const weight = allocationTotal ? (item.value / allocationTotal) * 100 : 0
                return (
                  <button
                    type="button"
                    key={`${item.name}-${i}`}
                    className={`allocItem ${hoveredSlice === i ? 'is-highlighted' : ''}`}
                    onMouseEnter={() => setHoveredSlice(i)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    onFocus={() => setHoveredSlice(i)}
                    onBlur={() => setHoveredSlice(null)}
                  >
                    <i style={{ background: item.fill }} />
                    <span className="allocItem__name">{item.name}</span>
                    <em className="allocItem__pct tnum">{weight.toFixed(1)}%</em>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </article>

      {/* 3. Return by Holding */}
      <article className="glassCard panel panel--returns">
        <div className="panelHeader">
          <div>
            <h3>Return by holding</h3>
            <p className="mutedText smallText">
              {barMetric === 'pct' ? 'Percentage return' : 'Rupee gain or loss'}
            </p>
          </div>
          <div className="miniSegmented" role="group" aria-label="Return metric">
            <button
              type="button"
              className={barMetric === 'pct' ? 'is-active' : ''}
              onClick={() => setBarMetric('pct')}
            >
              %
            </button>
            <button
              type="button"
              className={barMetric === 'pnl' ? 'is-active' : ''}
              onClick={() => setBarMetric('pnl')}
            >
              ₹
            </button>
          </div>
        </div>

        {barData.length === 0 ? (
          <div className="stateBox">
            <p>No holdings to compare in this view.</p>
          </div>
        ) : (
          <div className="chartBody">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 12, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  interval={0}
                  minTickGap={16}
                  tick={{ fontSize: 11, fill: '#8B93A7' }}
                />
                <YAxis
                  orientation="right"
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={(v) =>
                    barMetric === 'pct' ? `${Number(v).toFixed(0)}%` : rupeeCompact(v)
                  }
                  tick={{ fontSize: 11, fill: '#8B93A7' }}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" strokeWidth={1} />
                <Tooltip content={<ReturnTooltip />} cursor={{ fill: 'rgba(41,98,255,0.07)' }} />
                <Bar dataKey="metric" maxBarSize={42} minPointSize={3} isAnimationActive={false}>
                  {barData.map((entry, idx) => (
                    <Cell
                      key={`${entry.name}-${idx}`}
                      fill={entry.metric >= 0 ? '#22C55E' : '#EF4444'}
                      radius={entry.metric >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </article>
    </section>
  )
}

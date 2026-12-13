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
        <span>Portfolio value</span>
        <strong>{rupee(val)}</strong>
      </div>
      {inv > 0 && (
        <>
          <div className="chartTooltip__row">
            <span>Invested capital</span>
            <span>{rupee(inv)}</span>
          </div>
          <div className="chartTooltip__row chartTooltip__row--sep">
            <span>Unrealized P&amp;L</span>
            <strong className={pnl >= 0 ? 'up' : 'down'}>
              {pnl >= 0 ? '+' : ''}
              {rupee(pnl)} ({pct >= 0 ? '+' : ''}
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
        {pt.fullName} <code>{pt.name}</code>
      </div>
      <div className="chartTooltip__row">
        <span>Invested</span>
        <span>{rupee(pt.invested)}</span>
      </div>
      <div className="chartTooltip__row">
        <span>Current value</span>
        <strong>{rupee(pt.current)}</strong>
      </div>
      <div className="chartTooltip__row chartTooltip__row--sep">
        <span>Return</span>
        <strong className={pt.pnl >= 0 ? 'up' : 'down'}>
          {pt.pnl >= 0 ? '+' : ''}
          {rupee(pt.pnl)} ({pt.pct >= 0 ? '+' : ''}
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
        <span>Current value</span>
        <strong>{rupee(item.value)}</strong>
      </div>
      <div className="chartTooltip__row">
        <span>Portfolio weight</span>
        <strong>{weight.toFixed(1)}%</strong>
      </div>
    </div>
  )
}

/**
 * TradingView-inspired portfolio visualizations: Trajectory, Allocation, and Return Comparison.
 * Strictly renders recorded history snapshots or honest cost-to-current baseline without fabricating history.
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
      {
        value: cost,
        invested: cost,
        date: 'Cost Basis',
        fullDate: 'Total invested capital',
      },
      {
        value: total,
        invested: cost,
        date: 'Current',
        fullDate: 'Current portfolio valuation',
      },
    ]
  }, [history, range, cost, total])

  const allocationData = useMemo(() => {
    if (allocMode === 'asset') {
      const items = []
      if (stocksValue > 0) {
        items.push({ name: 'Equities (Stocks)', label: 'Equities (Stocks)', value: stocksValue, fill: '#f97316' })
      }
      if (fundsValue > 0) {
        items.push({ name: 'SIP / Mutual Funds', label: 'SIP / Mutual Funds', value: fundsValue, fill: '#fbbf24' })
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
        return {
          name: h.symbol,
          label: h.name,
          value: holdingValue(h),
          fill,
        }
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
      {/* 1. Trajectory Chart */}
      <article className="panel panel--trajectory">
        <div className="panelHeader">
          <div>
            <div className="panelTitleRow">
              <h3>Portfolio trajectory</h3>
              <span className="panelTag">
                {history.length > 0
                  ? `${history.length} snapshot${history.length === 1 ? '' : 's'}`
                  : 'Cost vs current'}
              </span>
            </div>
            <p className="panelSub">
              {history.length > 0
                ? 'Recorded valuation snapshots across price refreshes.'
                : 'Plotted from invested capital to current valuation. Refresh prices to record live snapshots.'}
            </p>
          </div>
          <div className="panelControls">
            <div className="miniTabs" role="group" aria-label="Series view">
              <button
                type="button"
                className={seriesMode === 'compare' ? 'is-active' : ''}
                onClick={() => setSeriesMode('compare')}
              >
                Value vs Cost
              </button>
              <button
                type="button"
                className={seriesMode === 'value' ? 'is-active' : ''}
                onClick={() => setSeriesMode('value')}
              >
                Net Value
              </button>
            </div>
            {history.length > 0 && (
              <div className="miniTabs" role="group" aria-label="Time range">
                {[
                  ['7d', '7D'],
                  ['1m', '1M'],
                  ['3m', '3M'],
                  ['all', 'ALL'],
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
                <linearGradient id="laOrangeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f97316" stopOpacity={0.36} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.08)" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.16)' }}
                interval="preserveStartEnd"
                minTickGap={28}
                tick={{ fontSize: 11, fill: '#a1a1aa' }}
              />
              <YAxis
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={62}
                tickFormatter={rupeeCompact}
                tick={{ fontSize: 11, fill: '#a1a1aa' }}
                domain={['auto', 'auto']}
              />
              <Tooltip
                content={<TrajectoryTooltip />}
                cursor={{ stroke: 'rgba(249,115,22,0.55)', strokeDasharray: '4 4' }}
              />
              {seriesMode === 'compare' && (
                <Area
                  type="monotone"
                  dataKey="invested"
                  stroke="#71717a"
                  strokeWidth={1.6}
                  strokeDasharray="5 5"
                  fill="none"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke="#f97316"
                strokeWidth={2.2}
                fill="url(#laOrangeGradient)"
                activeDot={{ r: 4.5, stroke: '#030305', strokeWidth: 2, fill: '#fb923c' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="chartLegendBar">
          <span>
            <i style={{ background: '#f97316' }} /> Portfolio value
          </span>
          {seriesMode === 'compare' && (
            <span>
              <i className="legendDash" /> Invested capital
            </span>
          )}
        </div>
      </article>

      {/* 2. Allocation Donut */}
      <article className="panel panel--allocation">
        <div className="panelHeader">
          <div>
            <h3>Allocation</h3>
            <p className="panelSub">
              {allocMode === 'holding' ? 'Weight by holding' : 'Equities vs SIP / Funds'}
            </p>
          </div>
          <div className="miniTabs" role="group" aria-label="Allocation breakdown">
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
              Asset Class
            </button>
          </div>
        </div>

        {allocationData.length === 0 ? (
          <div className="chartEmpty">Add holdings to visualize portfolio allocation.</div>
        ) : (
          <>
            <div className="donutStage">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="64%"
                    outerRadius="86%"
                    paddingAngle={2.5}
                    stroke="rgba(4,7,15,0.65)"
                    strokeWidth={1.5}
                    onMouseEnter={(_, idx) => setHoveredSlice(idx)}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    {allocationData.map((item, idx) => (
                      <Cell
                        key={`${item.name}-${idx}`}
                        fill={item.fill}
                        opacity={hoveredSlice === null || hoveredSlice === idx ? 1 : 0.42}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<AllocationTooltip total={allocationTotal} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donutCenter" aria-hidden="true">
                <strong>{rupeeCompact(activeSlice ? activeSlice.value : allocationTotal)}</strong>
                <span>
                  {activeSlice
                    ? `${activeSlice.name} · ${
                        allocationTotal ? ((activeSlice.value / allocationTotal) * 100).toFixed(1) : 0
                      }%`
                    : `${allocationData.length} ${allocMode === 'asset' ? 'CLASSES' : 'POSITIONS'}`}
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
                    <em className="allocItem__pct">{weight.toFixed(1)}%</em>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </article>

      {/* 3. Return by Holding */}
      <article className="panel panel--returns">
        <div className="panelHeader">
          <div>
            <h3>Return by holding</h3>
            <p className="panelSub">
              {barMetric === 'pct'
                ? 'Unrealized percentage return per instrument'
                : 'Unrealized rupee gain or loss per instrument'}
            </p>
          </div>
          <div className="miniTabs" role="group" aria-label="Return metric">
            <button
              type="button"
              className={barMetric === 'pct' ? 'is-active' : ''}
              onClick={() => setBarMetric('pct')}
            >
              % Return
            </button>
            <button
              type="button"
              className={barMetric === 'pnl' ? 'is-active' : ''}
              onClick={() => setBarMetric('pnl')}
            >
              ₹ P&amp;L
            </button>
          </div>
        </div>

        {barData.length === 0 ? (
          <div className="chartEmpty">No holdings in the selected view to compare returns.</div>
        ) : (
          <div className="chartBody">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 12, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.08)" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.16)' }}
                  interval={0}
                  minTickGap={16}
                  tick={{ fontSize: 11, fill: '#a1a1aa' }}
                />
                <YAxis
                  orientation="right"
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v) =>
                    barMetric === 'pct' ? `${Number(v).toFixed(0)}%` : rupeeCompact(v)
                  }
                  tick={{ fontSize: 11, fill: '#a1a1aa' }}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" strokeWidth={1} />
                <Tooltip content={<ReturnTooltip />} cursor={{ fill: 'rgba(249,115,22,0.08)' }} />
                <Bar dataKey="metric" maxBarSize={46} minPointSize={3}>
                  {barData.map((entry, idx) => (
                    <Cell
                      key={`${entry.name}-${idx}`}
                      fill={entry.metric >= 0 ? '#2fd193' : '#ef6b73'}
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

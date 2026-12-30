import React from 'react'
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  Info,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  formatTime,
  holdingInvested,
  holdingValue,
  rupee,
} from '../utils/format'
import { CountUp } from './CountUp'
import { HoldingsLedger } from './HoldingsLedger'
import { PortfolioCharts } from './PortfolioCharts'

function StatCard({ label, value, sub, badge, tone = 'neutral' }) {
  return (
    <article className="glassCard statCard">
      <div className="statCard__top">
        <span className="statCard__label">{label}</span>
        {badge && <span className={`statBadge statBadge--${tone}`}>{badge}</span>}
      </div>
      <strong className={`statCard__value tnum ${tone === 'up' ? 'up' : tone === 'down' ? 'down' : ''}`}>
        {value}
      </strong>
      {sub && <span className="statCard__sub">{sub}</span>}
    </article>
  )
}

function DashboardSkeleton() {
  return (
    <div className="skeletonStack" aria-busy="true" aria-label="Loading portfolio">
      <div className="skeletonBlock skeletonBlock--hero" />
      <div className="kpiGrid">
        <div className="skeletonBlock skeletonBlock--stat" />
        <div className="skeletonBlock skeletonBlock--stat" />
        <div className="skeletonBlock skeletonBlock--stat" />
        <div className="skeletonBlock skeletonBlock--stat" />
      </div>
      <div className="skeletonBlock skeletonBlock--chart" />
    </div>
  )
}

/**
 * Calm, institutional Portfolio tab preserving all equity/SIP ledger features,
 * scope switching, live Yahoo/AMFI refresh, and explicit error/empty states.
 */
export function PortfolioView({
  holdings,
  history,
  view,
  onViewChange,
  notice,
  onDismissNotice,
  dataError,
  onRetryLoad,
  amfiPendingCount,
  onReviewAmfi,
  refreshing,
  loadingData,
  lastUpdated,
  onRefresh,
  onEdit,
  onDelete,
  onAdd,
  onOpenSetup,
  onOpenChart,
}) {
  const shown = view === 'all' ? holdings : holdings.filter((h) => h.type === view)

  const total = shown.reduce((s, h) => s + holdingValue(h), 0)
  const cost = shown.reduce((s, h) => s + holdingInvested(h), 0)
  const gain = total - cost
  const returnPct = cost > 0 ? (gain / cost) * 100 : 0

  const allStocks = holdings.filter((h) => h.type === 'stock')
  const allFunds = holdings.filter((h) => h.type === 'fund')
  const stocksValue = allStocks.reduce((s, h) => s + holdingValue(h), 0)
  const stocksCost = allStocks.reduce((s, h) => s + holdingInvested(h), 0)
  const stocksPct = stocksCost > 0 ? ((stocksValue - stocksCost) / stocksCost) * 100 : 0

  const fundsValue = allFunds.reduce((s, h) => s + holdingValue(h), 0)
  const fundsCost = allFunds.reduce((s, h) => s + holdingInvested(h), 0)
  const fundsPct = fundsCost > 0 ? ((fundsValue - fundsCost) / fundsCost) * 100 : 0

  const combinedTotal = stocksValue + fundsValue
  const stocksWeight = combinedTotal > 0 ? (stocksValue / combinedTotal) * 100 : 0
  const fundsWeight = combinedTotal > 0 ? (fundsValue / combinedTotal) * 100 : 0

  const scopeLabel =
    view === 'stock'
      ? 'Equities value'
      : view === 'fund'
        ? 'SIP & mutual funds value'
        : 'Total portfolio value'

  if (loadingData) {
    return <DashboardSkeleton />
  }

  return (
    <div className="pageStack">
      {dataError && (
        <div className="banner banner--error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span className="banner__text">{dataError}</span>
          <button type="button" className="btn btn--secondary btn--xs" onClick={onRetryLoad}>
            Retry
          </button>
        </div>
      )}

      {notice && (
        <div
          className={`banner banner--${notice.tone || 'info'}`}
          role="status"
          aria-live="polite"
        >
          {notice.tone === 'success' ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : notice.tone === 'info' ? (
            <Info size={15} aria-hidden="true" />
          ) : (
            <CircleAlert size={15} aria-hidden="true" />
          )}
          <span className="banner__text">{notice.text}</span>
          {notice.tone === 'error' && (
            <button type="button" className="btn btn--secondary btn--xs" onClick={onRefresh}>
              Retry
            </button>
          )}
          <button
            type="button"
            className="iconBtn"
            aria-label="Dismiss notification"
            onClick={onDismissNotice}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {amfiPendingCount > 0 && (
        <div className="banner banner--info" role="status">
          <Info size={15} aria-hidden="true" />
          <span className="banner__text">
            {amfiPendingCount} manual fund{amfiPendingCount === 1 ? ' needs' : 's need'} AMFI scheme
            selection before NAV updates.
          </span>
          <button type="button" className="btn btn--primary btn--xs" onClick={onReviewAmfi}>
            Review matches
          </button>
        </div>
      )}

      {/* Calm Hero Summary */}
      <section className="glassCard heroCard" aria-labelledby="portfolio-value-label">
        <div className="heroCard__left">
          <div className="heroScopeRow">
            <span className="kicker" id="portfolio-value-label">
              {scopeLabel}
            </span>
            <div className="miniSegmented" role="tablist" aria-label="Portfolio scope">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'all'}
                className={view === 'all' ? 'is-active' : ''}
                onClick={() => onViewChange('all')}
              >
                All ({holdings.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'stock'}
                className={view === 'stock' ? 'is-active' : ''}
                onClick={() => onViewChange('stock')}
              >
                Stocks ({allStocks.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'fund'}
                className={view === 'fund' ? 'is-active' : ''}
                onClick={() => onViewChange('fund')}
              >
                Funds ({allFunds.length})
              </button>
            </div>
          </div>

          <h1 className="heroValue tnum">
            <CountUp value={total} />
          </h1>

          <div className="heroMeta">
            <span className={`heroDelta tnum ${gain >= 0 ? 'up' : 'down'}`}>
              {gain >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
              <strong>
                {gain >= 0 ? '+' : '-'}
                {rupee(Math.abs(gain))}
              </strong>
              <span>
                ({returnPct >= 0 ? '+' : ''}
                {returnPct.toFixed(2)}%)
              </span>
            </span>
            <span className="heroMeta__sep">·</span>
            <span className="mutedText tnum">Invested {rupee(cost)}</span>
            <span className="heroMeta__sep">·</span>
            <span className="mutedText tnum">
              {shown.length} holding{shown.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="heroCard__right">
          <div className="heroBtnRow">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onRefresh}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing…' : 'Refresh prices'}</span>
            </button>
            <button type="button" className="btn btn--primary" onClick={onAdd}>
              <Plus size={15} aria-hidden="true" />
              <span>Add holding</span>
            </button>
          </div>
          <span className="heroTimestamp">
            <Clock size={12} aria-hidden="true" />
            {lastUpdated ? `Synced ${formatTime(lastUpdated)} · Yahoo & AMFI` : 'Yahoo Finance · AMFI NAV'}
          </span>
        </div>
      </section>

      {/* KPI Row */}
      <section className="kpiGrid" aria-label="Portfolio summary">
        <StatCard
          label="Invested capital"
          value={rupee(cost)}
          sub={`${shown.length} active position${shown.length === 1 ? '' : 's'}`}
        />
        <StatCard
          label="Unrealized P&L"
          value={`${gain >= 0 ? '+' : '-'}${rupee(Math.abs(gain))}`}
          badge={`${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%`}
          sub="Total return vs cost basis"
          tone={gain >= 0 ? 'up' : 'down'}
        />
        <StatCard
          label="Equities"
          value={rupee(stocksValue)}
          badge={`${stocksWeight.toFixed(1)}%`}
          sub={`${allStocks.length} stock${allStocks.length === 1 ? '' : 's'} · ${stocksPct >= 0 ? '+' : ''}${stocksPct.toFixed(1)}%`}
        />
        <StatCard
          label="SIP / Mutual funds"
          value={rupee(fundsValue)}
          badge={`${fundsWeight.toFixed(1)}%`}
          sub={`${allFunds.length} fund${allFunds.length === 1 ? '' : 's'} · ${fundsPct >= 0 ? '+' : ''}${fundsPct.toFixed(1)}%`}
        />
      </section>

      {/* Chart-first Analytics */}
      <PortfolioCharts
        shown={shown}
        history={history}
        total={total}
        cost={cost}
        stocksValue={stocksValue}
        fundsValue={fundsValue}
      />

      {/* Holdings Ledger */}
      <HoldingsLedger
        shown={shown}
        total={total}
        cost={cost}
        view={view}
        onEdit={onEdit}
        onDelete={onDelete}
        onAdd={onAdd}
        onOpenSetup={onOpenSetup}
        onOpenChart={onOpenChart}
      />
    </div>
  )
}

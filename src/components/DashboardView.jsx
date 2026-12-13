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
import { TickerStrip } from './TickerStrip'
import { TopNav } from './TopNav'

function StatCard({ label, value, sub, badge, tone = 'neutral' }) {
  return (
    <article className={`statCard statCard--${tone}`}>
      <div className="statCard__top">
        <span className="statCard__label">{label}</span>
        {badge && <span className={`statCard__badge statCard__badge--${tone}`}>{badge}</span>}
      </div>
      <strong className="statCard__value">{value}</strong>
      {sub && <span className="statCard__sub">{sub}</span>}
    </article>
  )
}

function DashboardSkeleton() {
  return (
    <div className="skeletonWrap" aria-busy="true" aria-label="Loading portfolio">
      <div className="skeletonHero" />
      <div className="skeletonCards">
        <div className="skeletonCard" />
        <div className="skeletonCard" />
        <div className="skeletonCard" />
        <div className="skeletonCard" />
      </div>
      <div className="skeletonGrid">
        <div className="skeletonPanel" />
        <div className="skeletonPanel" />
      </div>
    </div>
  )
}

/**
 * Primary Ledger Alpha financial command dashboard.
 */
export function DashboardView({
  holdings,
  history,
  view,
  onViewChange,
  notice,
  onDismissNotice,
  refreshing,
  loadingData,
  lastUpdated,
  isPreview,
  userEmail,
  onRefresh,
  onLogout,
  onEdit,
  onDelete,
  onAdd,
  onOpenSetup,
  children,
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

  const counts = {
    all: holdings.length,
    stock: allStocks.length,
    fund: allFunds.length,
  }

  const scopeTitle =
    view === 'stock'
      ? 'EQUITIES PORTFOLIO VALUE'
      : view === 'fund'
        ? 'SIP & MUTUAL FUNDS VALUE'
        : 'COMBINED PORTFOLIO VALUE'

  const renderNoticeIcon = (tone) => {
    if (tone === 'success') return <CheckCircle2 size={16} aria-hidden="true" />
    if (tone === 'info') return <Info size={16} aria-hidden="true" />
    return <CircleAlert size={16} aria-hidden="true" />
  }

  return (
    <div className="dashShell">
      <TickerStrip holdings={holdings} />

      <div className="dashContainer">
        <TopNav
          view={view}
          onViewChange={onViewChange}
          counts={counts}
          isPreview={isPreview}
          userEmail={userEmail}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onAdd={onAdd}
          onLogout={onLogout}
        />

        {loadingData ? (
          <DashboardSkeleton />
        ) : (
          <main className="dashMain">
            {/* Hero Portfolio Command Header */}
            <section className="heroSection" aria-labelledby="portfolio-value-label">
              <div className="heroSection__primary">
                <span className="eyebrow" id="portfolio-value-label">
                  {scopeTitle}
                </span>
                <h1 className="heroValue">
                  <CountUp value={total} />
                </h1>
                <div className="heroMetrics">
                  <span className={`heroDelta ${gain >= 0 ? 'up' : 'down'}`}>
                    {gain >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                    <strong>
                      {gain >= 0 ? '+' : '-'}
                      {rupee(Math.abs(gain))}
                    </strong>
                    <em>
                      ({returnPct >= 0 ? '+' : ''}
                      {returnPct.toFixed(2)}%)
                    </em>
                  </span>
                  <span className="heroMetaPill">
                    Invested <strong>{rupee(cost)}</strong>
                  </span>
                  <span className="heroMetaPill">
                    <strong>{shown.length}</strong> position{shown.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              <div className="heroSection__actions">
                <div className="heroBtnRow">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={onRefresh}
                    disabled={refreshing}
                    aria-live="polite"
                  >
                    <RefreshCw size={15} className={refreshing ? 'spin' : ''} aria-hidden="true" />
                    <span>{refreshing ? 'Refreshing quotes…' : 'Refresh live prices'}</span>
                  </button>
                  <button type="button" className="btn btn--gold" onClick={onAdd}>
                    <Plus size={15} aria-hidden="true" />
                    <span>Add holding</span>
                  </button>
                </div>

                <div className="heroTimestamps">
                  <span className="timestampText">
                    <Clock size={12} aria-hidden="true" />
                    {lastUpdated
                      ? `Last synced ${formatTime(lastUpdated)}`
                      : 'Quotes not refreshed this session'}
                  </span>
                  <span className="sourceCaption">
                    NSE/BSE market API · AMFI scheme NAV auto-sync
                  </span>
                </div>
              </div>
            </section>

            {/* Typed Dismissible Notice */}
            {notice && (
              <div
                className={`alert alert--${notice.tone || 'info'} dashAlert`}
                role="status"
                aria-live="polite"
              >
                {renderNoticeIcon(notice.tone)}
                <span className="dashAlert__text">{notice.text}</span>
                {notice.tone === 'error' && (
                  <button type="button" className="alertRetry" onClick={onRefresh}>
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  className="iconBtn alertDismiss"
                  aria-label="Dismiss notification"
                  onClick={onDismissNotice}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* 4 Institutional KPI Summary Cards */}
            <section className="kpiGrid" aria-label="Portfolio summary metrics">
              <StatCard
                label="INVESTED CAPITAL"
                value={rupee(cost)}
                sub={`Across ${shown.length} active holding${shown.length === 1 ? '' : 's'}`}
                tone="neutral"
              />
              <StatCard
                label="OVERALL RETURNS"
                value={`${gain >= 0 ? '+' : '-'}${rupee(Math.abs(gain))}`}
                badge={`${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%`}
                sub="Total unrealized P&L"
                tone={gain >= 0 ? 'green' : 'red'}
              />
              <StatCard
                label="STOCKS SUMMARY"
                value={rupee(stocksValue)}
                badge={`${stocksWeight.toFixed(1)}% wt`}
                sub={`${allStocks.length} stocks · ${stocksPct >= 0 ? '+' : ''}${stocksPct.toFixed(2)}%`}
                tone="orange"
              />
              <StatCard
                label="SIP / FUND SUMMARY"
                value={rupee(fundsValue)}
                badge={`${fundsWeight.toFixed(1)}% wt`}
                sub={`${allFunds.length} funds · ${fundsPct >= 0 ? '+' : ''}${fundsPct.toFixed(2)}%`}
                tone="amber"
              />
            </section>

            {/* TradingView-Inspired Analytics */}
            <PortfolioCharts
              shown={shown}
              history={history}
              total={total}
              cost={cost}
              stocksValue={stocksValue}
              fundsValue={fundsValue}
            />

            {/* Institutional Holdings Ledger */}
            <HoldingsLedger
              shown={shown}
              total={total}
              cost={cost}
              view={view}
              onEdit={onEdit}
              onDelete={onDelete}
              onAdd={onAdd}
              onOpenSetup={onOpenSetup}
            />
          </main>
        )}
      </div>

      {children}
    </div>
  )
}

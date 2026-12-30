import React from 'react'
import { Bell, LineChart, LogOut, PieChart, Plus, RefreshCw, Sparkles } from 'lucide-react'
import { BrandMark } from './BrandMark'

const TABS = [
  { id: 'portfolio', label: 'Portfolio', Icon: PieChart },
  { id: 'chart', label: 'Chart', Icon: LineChart },
  { id: 'alerts', label: 'Alerts', Icon: Bell },
]

/**
 * Calm desktop top navigation bar (primary 3 tabs also appear in BottomNav on mobile).
 */
export function TopNav({
  activeTab,
  onTabChange,
  alertsEnabled,
  alertHistoryCount,
  isPreview,
  userEmail,
  refreshing,
  onRefresh,
  onAdd,
  onLogout,
  calmSpace = false,
  onToggleCalmSpace,
}) {
  return (
    <header className="topNav">
      <div className="topNav__inner">
        <div className="topNav__left">
          <BrandMark compact />
          {isPreview && <span className="previewTag">Sample preview</span>}
        </div>

        <nav className="topNav__tabs" aria-label="Primary sections">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`navTab ${activeTab === id ? 'is-active' : ''}`}
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => onTabChange(id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
              {id === 'alerts' && alertsEnabled && (
                <i className="navLiveDot" aria-label="Alerts active" />
              )}
              {id === 'alerts' && !alertsEnabled && alertHistoryCount > 0 && (
                <span className="navBadge">{alertHistoryCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="topNav__right">
          {userEmail && (
            <span className="userEmailPill" title={userEmail}>
              {userEmail}
            </span>
          )}
          {activeTab === 'portfolio' && (
            <>
              <button
                type="button"
                className="iconBtn iconBtn--bordered hideOnMobile"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh prices"
                title="Refresh prices"
              >
                <RefreshCw size={15} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm hideOnMobile"
                onClick={onAdd}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Add</span>
              </button>
            </>
          )}
          {onToggleCalmSpace && (
            <button
              type="button"
              className={`iconBtn iconBtn--bordered ${!calmSpace ? 'is-accentActive' : ''}`}
              onClick={onToggleCalmSpace}
              aria-pressed={!calmSpace}
              aria-label={calmSpace ? 'Enable full 3D space backdrop' : 'Dim space backdrop for calm focus'}
              title={calmSpace ? 'Full 3D space' : 'Calm backdrop'}
            >
              <Sparkles size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onLogout}
            aria-label={isPreview ? 'Exit preview' : 'Sign out'}
          >
            <LogOut size={15} aria-hidden="true" />
            <span className="hideOnMobile">{isPreview ? 'Sign in' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </header>
  )
}

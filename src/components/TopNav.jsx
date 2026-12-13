import React from 'react'
import { LogOut, Plus, RefreshCw } from 'lucide-react'
import { BrandMark } from './BrandMark'

/**
 * Primary application navigation bar with portfolio scope tabs,
 * live session/preview indicator, and quick actions.
 */
export function TopNav({
  view,
  onViewChange,
  counts,
  isPreview,
  userEmail,
  refreshing,
  onRefresh,
  onAdd,
  onLogout,
}) {
  return (
    <nav className="topNav" aria-label="Primary navigation">
      <div className="topNav__left">
        <BrandMark />
        <span className={`envBadge ${isPreview ? 'envBadge--preview' : ''}`}>
          <i className="statusDot" aria-hidden="true" />
          {isPreview ? 'SAMPLE PREVIEW · NOT SAVED' : 'INDIA · INR'}
        </span>
      </div>

      <div className="topNav__tabs" role="tablist" aria-label="Portfolio scope">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'all'}
          className={`scopeTab ${view === 'all' ? 'is-active' : ''}`}
          onClick={() => onViewChange('all')}
        >
          <span>Combined</span>
          <b>{counts.all}</b>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'stock'}
          className={`scopeTab ${view === 'stock' ? 'is-active' : ''}`}
          onClick={() => onViewChange('stock')}
        >
          <span>Stocks</span>
          <b>{counts.stock}</b>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'fund'}
          className={`scopeTab ${view === 'fund' ? 'is-active' : ''}`}
          onClick={() => onViewChange('fund')}
        >
          <span>SIP / Funds</span>
          <b>{counts.fund}</b>
        </button>
      </div>

      <div className="topNav__right">
        {userEmail && (
          <span className="userPill" title={userEmail}>
            {userEmail}
          </span>
        )}
        <button
          type="button"
          className="btn btn--secondary btn--sm navQuickBtn"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh live prices"
          title="Refresh live prices"
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} aria-hidden="true" />
          <span className="hideOnTablet">{refreshing ? 'Syncing…' : 'Sync'}</span>
        </button>
        <button
          type="button"
          className="btn btn--gold btn--sm navQuickBtn"
          onClick={onAdd}
          aria-label="Add holding"
        >
          <Plus size={14} aria-hidden="true" />
          <span className="hideOnMobile">Add</span>
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm logoutBtn"
          onClick={onLogout}
          aria-label={isPreview ? 'Exit preview' : 'Log out'}
        >
          <LogOut size={14} aria-hidden="true" />
          <span className="hideOnMobile">{isPreview ? 'Sign In' : 'Log out'}</span>
        </button>
      </div>
    </nav>
  )
}

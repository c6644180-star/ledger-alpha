import React from 'react'
import { Bell, LineChart, PieChart } from 'lucide-react'

const ITEMS = [
  { id: 'portfolio', label: 'Portfolio', Icon: PieChart },
  { id: 'chart', label: 'Chart', Icon: LineChart },
  { id: 'alerts', label: 'Alerts', Icon: Bell },
]

/**
 * Mobile-first bottom navigation bar with safe-area padding for Android & iOS.
 */
export function BottomNav({ activeTab, onTabChange, alertsEnabled, alertHistoryCount }) {
  return (
    <nav className="bottomNav" aria-label="Mobile navigation">
      {ITEMS.map(({ id, label, Icon }) => {
        const active = activeTab === id
        return (
          <button
            key={id}
            type="button"
            className={`bottomNav__item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onTabChange(id)}
          >
            <span className="bottomNav__iconWrap">
              <Icon size={20} strokeWidth={active ? 2.15 : 1.75} aria-hidden="true" />
              {id === 'alerts' && alertsEnabled && (
                <i className="bottomNav__dot" aria-hidden="true" />
              )}
              {id === 'alerts' && !alertsEnabled && alertHistoryCount > 0 && (
                <span className="bottomNav__count">{Math.min(alertHistoryCount, 99)}</span>
              )}
            </span>
            <span className="bottomNav__label">{label}</span>
          </button>
        )
      })}
    </nav>
  )
}

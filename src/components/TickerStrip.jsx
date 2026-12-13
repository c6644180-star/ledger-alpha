import React from 'react'
import { holdingReturnPct, rupeePrice } from '../utils/format'

/**
 * Continuous top market tape summarizing holdings and live return percentages.
 */
export function TickerStrip({ holdings }) {
  if (!holdings.length) {
    return (
      <div className="tickerBar tickerBar--empty" aria-label="Market tape">
        <span className="tickerEmptyMsg">
          <i className="statusDot" aria-hidden="true" />
          NSE · BSE · AMFI TELEMETRY READY — ADD A HOLDING TO TRACK LIVE VALUATION
        </span>
      </div>
    )
  }

  // Repeat items enough times so short portfolios still loop smoothly without gaps.
  const repeatCount = holdings.length < 4 ? 4 : 2
  const tapeItems = Array.from({ length: repeatCount }, () => holdings).flat()

  return (
    <div className="tickerBar" aria-label="Portfolio quote ticker">
      <div className="tickerTrack">
        {tapeItems.map((h, idx) => {
          const pct = holdingReturnPct(h)
          return (
            <span className="tickerItem" key={`${h.id || h.symbol}-${idx}`}>
              <strong>{h.symbol}</strong>
              <span className="tickerItem__price">{rupeePrice(h.current_price)}</span>
              <em className={pct >= 0 ? 'up' : 'down'}>
                {pct >= 0 ? '+' : ''}
                {pct.toFixed(2)}%
              </em>
            </span>
          )
        })}
      </div>
    </div>
  )
}

import React from 'react'

/**
 * Institutional Ledger Alpha wordmark and geometric orbital emblem (Black & Orange theme).
 */
export function BrandMark({ compact = false }) {
  return (
    <div className={`brandMark ${compact ? 'brandMark--compact' : ''}`}>
      <svg
        className="brandMark__icon"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="12.5"
          stroke="url(#laOrange)"
          strokeWidth="1.5"
        />
        <path d="M8.5 19.5V8.5H11V17H16.5V19.5H8.5Z" fill="currentColor" />
        <path
          d="M15.2 8.5L19.8 19.5H17.2L16.3 17H13.5L12.7 14.9H15.5L14 11L15.2 8.5Z"
          fill="url(#laOrange)"
        />
        <defs>
          <linearGradient id="laOrange" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FB923C" />
            <stop offset="1" stopColor="#EA580C" />
          </linearGradient>
        </defs>
      </svg>
      <span className="brandMark__text">
        LEDGER <i>ALPHA</i>
      </span>
    </div>
  )
}

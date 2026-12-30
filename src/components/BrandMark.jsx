import React from 'react'

/**
 * Minimalist Ledger Alpha mark using the single accent colour.
 */
export function BrandMark({ compact = false }) {
  return (
    <div className={`brandMark ${compact ? 'brandMark--compact' : ''}`}>
      <svg
        className="brandMark__icon"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="9"
          fill="rgba(41, 98, 255, 0.12)"
          stroke="rgba(41, 98, 255, 0.35)"
          strokeWidth="1.2"
        />
        <path
          d="M8 22L13.5 15.5L17.5 18.5L24 10"
          stroke="#2962FF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="10" r="2" fill="#F3F5F8" />
      </svg>
      <span className="brandMark__text">Ledger Alpha</span>
    </div>
  )
}

/**
 * Financial formatting and portfolio calculation utilities for Ledger Alpha.
 */

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const inrExact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const numFmt = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 3,
})

export const rupee = (n) => inrWhole.format(Number(n) || 0)

export const rupeePrice = (n) => {
  const val = Number(n) || 0
  if (Math.abs(val) < 1000 && val % 1 !== 0) return inrExact.format(val)
  if (val % 1 !== 0) return inrExact.format(val)
  return inrWhole.format(val)
}

export const rupeeCompact = (n) => {
  const val = Number(n) || 0
  const abs = Math.abs(val)
  const sign = val < 0 ? '-' : ''
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`
  return `${sign}₹${Math.round(abs)}`
}

export const decimal = (n) => numFmt.format(Number(n) || 0)

export const uid = () => crypto.randomUUID()

export const holdingValue = (h) => (Number(h?.units) || 0) * (Number(h?.current_price) || 0)

export const holdingInvested = (h) => (Number(h?.units) || 0) * (Number(h?.avg_cost) || 0)

export const holdingGain = (h) => holdingValue(h) - holdingInvested(h)

export const holdingReturnPct = (h) => {
  const cost = holdingInvested(h)
  if (cost <= 0) return 0
  return ((holdingValue(h) - cost) / cost) * 100
}

export const formatDate = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export const formatShortDate = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  })
}

export const formatTime = (date) => {
  if (!date) return ''
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const isAmfiCode = (symbol) => /^\d+$/.test(String(symbol || '').trim())

export const STOCK_PALETTE = [
  '#f97316',
  '#fb923c',
  '#ea580c',
  '#fdba74',
  '#c2410c',
  '#ff8a3d',
]

export const FUND_PALETTE = [
  '#f59e0b',
  '#fbbf24',
  '#d97706',
  '#cbd5e1',
  '#94a3b8',
  '#fcd34d',
]

export function getSliceColor(holding, stockIdx, fundIdx) {
  if (holding.type === 'stock') {
    return STOCK_PALETTE[stockIdx % STOCK_PALETTE.length]
  }
  return FUND_PALETTE[fundIdx % FUND_PALETTE.length]
}

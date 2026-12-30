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
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const isAmfiCode = (symbol) => /^\d+$/.test(String(symbol || '').trim())

// Restraint palette: single accent (#2962FF blue shades) + calm slate neutrals
export const STOCK_PALETTE = [
  '#2962FF',
  '#4F7DFF',
  '#1D4ED8',
  '#6B92FF',
  '#3B82F6',
  '#1E40AF',
]

export const FUND_PALETTE = [
  '#94A3B8',
  '#64748B',
  '#CBD5E1',
  '#475569',
  '#A1A9B8',
  '#334155',
]

export function getSliceColor(holding, stockIdx, fundIdx) {
  if (holding.type === 'stock') {
    return STOCK_PALETTE[stockIdx % STOCK_PALETTE.length]
  }
  return FUND_PALETTE[fundIdx % FUND_PALETTE.length]
}

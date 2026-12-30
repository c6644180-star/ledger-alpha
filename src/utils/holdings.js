/**
 * Pure holding ID and database-row normalization utilities.
 * Prevents demo/preview holding IDs (d1, d2, ...) from ever being upserted or creating
 * duplicate database rows, while preserving real UUIDs (including UUIDs starting with "d").
 */

const PREVIEW_ID_RE = /^d\d+$/i
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isPreviewId = (id) => PREVIEW_ID_RE.test(String(id ?? '').trim())

export const isValidUuid = (id) => UUID_RE.test(String(id ?? '').trim())

export const isPreviewHolding = (h) => Boolean(h?.is_demo || isPreviewId(h?.id))

export const stripPreviewHoldings = (list) =>
  Array.isArray(list) ? list.filter((h) => !isPreviewHolding(h)) : []

export function normalizeHoldingId(h, makeId = () => crypto.randomUUID()) {
  if (isValidUuid(h?.id)) return String(h.id).trim()
  return makeId()
}

export function normalizeHoldingForDb(h, userId, makeId = () => crypto.randomUUID()) {
  if (!userId) throw new Error('Authenticated user ID is required to save holdings.')
  if (isPreviewHolding(h)) {
    throw new Error(`Preview holding "${h?.symbol || h?.name || 'unknown'}" cannot be saved to the database.`)
  }
  const id = normalizeHoldingId(h, makeId)
  return {
    id,
    user_id: userId,
    name: String(h.name || '').trim(),
    symbol: String(h.symbol || '').trim().toUpperCase(),
    type: h.type === 'fund' ? 'fund' : 'stock',
    units: Number(h.units) || 0,
    avg_cost: Number(h.avg_cost) || 0,
    current_price: Number(h.current_price) || 0,
    buy_date: h.buy_date || null,
    updated_at: h.updated_at || new Date().toISOString(),
  }
}

/**
 * Ensures every non-preview holding in a list has a stable UUID assigned once
 * before persisting, so subsequent updates always upsert the exact same row.
 */
export function ensureStableHoldingIds(list, makeId = () => crypto.randomUUID()) {
  if (!Array.isArray(list)) return []
  return list.map((h) => {
    if (isPreviewHolding(h)) return h
    if (isValidUuid(h?.id)) return h
    return { ...h, id: makeId() }
  })
}

export function parseHttpError(response, fallbackMessage) {
  return response
    .json()
    .then((data) => data?.error || data?.message || `${fallbackMessage} (HTTP ${response.status})`)
    .catch(() => `${fallbackMessage} (HTTP ${response.status})`)
}

import React, { useEffect, useState } from 'react'
import { Check, Loader2, Search, X } from 'lucide-react'
import { parseHttpError } from '../utils/holdings'

/**
 * Explicit user chooser for manually added mutual funds lacking an AMFI scheme code.
 * Never silently auto-matches a fund — lets the user review candidates and select one
 * (or skip and keep the fund manual).
 */
export function AmfiMatchModal({ items, onSelect, onSkip, onClose }) {
  const [idx, setIdx] = useState(0)
  const [candidates, setCandidates] = useState([])
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [selectingCode, setSelectingCode] = useState(null)
  const [error, setError] = useState('')

  const current = items[idx]

  useEffect(() => {
    if (!current) return
    setCandidates(current.matches || [])
    setQuery(current.holding.name || '')
    setError(current.error || '')
  }, [current])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !selectingCode) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, selectingCode])

  if (!current) return null

  const runRefineSearch = async (e) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setError('')
    try {
      const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`)
      if (!r.ok) {
        const msg = await parseHttpError(r, 'AMFI search failed')
        throw new Error(msg)
      }
      const d = await r.json()
      const list = Array.isArray(d) ? d.slice(0, 20) : []
      setCandidates(
        list.map((x) => ({
          schemeCode: String(x.schemeCode),
          schemeName: x.schemeName,
        }))
      )
      if (!list.length) {
        setError(`No AMFI schemes matched "${q}". Try shorter keywords.`)
      }
    } catch (err) {
      setError(err?.message || 'Unable to search AMFI right now.')
    } finally {
      setSearching(false)
    }
  }

  const advance = () => {
    if (idx + 1 < items.length) {
      setIdx(idx + 1)
    } else {
      onClose()
    }
  }

  const handleChoose = async (scheme) => {
    setSelectingCode(scheme.schemeCode)
    setError('')
    try {
      await onSelect(current.holding, scheme)
      advance()
    } catch (err) {
      setError(err?.message || 'Could not update fund NAV. Please try again.')
    } finally {
      setSelectingCode(null)
    }
  }

  return (
    <div
      className="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="amfi-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !selectingCode) onClose()
      }}
    >
      <div className="modalCard">
        <button
          type="button"
          className="iconBtn modalClose"
          aria-label="Close AMFI matcher"
          onClick={onClose}
          disabled={Boolean(selectingCode)}
        >
          <X size={18} />
        </button>

        <span className="kicker">
          Select AMFI scheme · {idx + 1} of {items.length}
        </span>
        <h2 id="amfi-modal-title">{current.holding.name}</h2>
        <p className="mutedText">
          This mutual fund was added without an AMFI scheme code. Choose the exact scheme you hold
          to fetch its latest NAV, or skip to keep it manual.
        </p>

        <form className="searchRow" onSubmit={runRefineSearch}>
          <Search size={15} aria-hidden="true" />
          <input
            type="text"
            aria-label="Refine AMFI scheme search"
            placeholder="Refine scheme name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn--secondary btn--sm"
            disabled={searching || !query.trim()}
          >
            {searching ? <Loader2 size={14} className="spin" /> : 'Search'}
          </button>
        </form>

        {error && <div className="banner banner--error">{error}</div>}

        <div className="matchList" role="list">
          {candidates.length === 0 ? (
            <div className="emptyInline">
              No candidate schemes found. Refine your search above or keep this fund manual.
            </div>
          ) : (
            candidates.map((scheme) => {
              const busy = selectingCode === scheme.schemeCode
              return (
                <button
                  key={scheme.schemeCode}
                  type="button"
                  role="listitem"
                  className="matchOption"
                  disabled={Boolean(selectingCode)}
                  onClick={() => handleChoose(scheme)}
                >
                  <div className="matchOption__info">
                    <strong>{scheme.schemeName}</strong>
                    <span className="tnum">AMFI {scheme.schemeCode}</span>
                  </div>
                  <span className="matchOption__action">
                    {busy ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="modalActions">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={Boolean(selectingCode)}
            onClick={() => {
              onSkip(current.holding)
              advance()
            }}
          >
            Keep manual
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={Boolean(selectingCode)}
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

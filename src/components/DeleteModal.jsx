import React, { useEffect } from 'react'
import { AlertTriangle, CircleAlert, Trash2, X } from 'lucide-react'
import { decimal, holdingValue, rupee } from '../utils/format'

/**
 * Accessible confirmation dialog for holding deletion with explicit error display.
 */
export function DeleteModal({ holding, deleting, error, onCancel, onConfirm }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !deleting) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleting, onCancel])

  if (!holding) return null

  return (
    <div
      className="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel()
      }}
    >
      <div className="modalCard modalCard--compact">
        <button
          type="button"
          className="iconBtn modalClose"
          aria-label="Close confirmation"
          onClick={onCancel}
          disabled={deleting}
        >
          <X size={18} />
        </button>

        <div className="deleteBadge" aria-hidden="true">
          <AlertTriangle size={20} />
        </div>
        <span className="kicker">Remove position</span>
        <h2 id="delete-modal-title">Delete holding?</h2>
        <p className="mutedText">
          This permanently removes <strong>{holding.name}</strong> from your ledger.
        </p>

        {error && (
          <div className="banner banner--error" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="modalSummary tnum">
          <div>
            <span>Symbol</span>
            <strong>{holding.symbol}</strong>
          </div>
          <div>
            <span>Units</span>
            <strong>{decimal(holding.units)}</strong>
          </div>
          <div>
            <span>Value</span>
            <strong>{rupee(holdingValue(holding))}</strong>
          </div>
        </div>

        <div className="modalActions">
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={deleting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => onConfirm(holding.id)}
            disabled={deleting}
          >
            <Trash2 size={15} />
            <span>{deleting ? 'Removing…' : 'Delete'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

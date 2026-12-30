import React, { useEffect, useState } from 'react'
import {
  Bell,
  BellOff,
  CheckCircle2,
  CircleAlert,
  Info,
  LineChart,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { formatCandleTime, TIMEFRAMES } from '../utils/ema'
import { formatTime, rupeePrice } from '../utils/format'
import { parseHttpError } from '../utils/holdings'

const EMA_PRESETS = [20, 50, 100, 200]

/**
 * Calm, transparent 50 EMA crossover alerts panel.
 * Permission is requested ONLY when the user explicitly clicks "Enable alerts".
 */
export function AlertsView({ alerts, onOpenChart }) {
  const [symbolInput, setSymbolInput] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [lengthDraft, setLengthDraft] = useState(String(alerts.length))

  useEffect(() => {
    setLengthDraft(String(alerts.length))
  }, [alerts.length])

  const permLabel =
    alerts.permission === 'granted'
      ? 'Allowed'
      : alerts.permission === 'denied'
        ? 'Blocked'
        : alerts.permission === 'unsupported'
          ? 'Not supported'
          : 'Not requested'

  const commitLength = () => {
    const parsed = Math.floor(Number(lengthDraft))
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 500) {
      alerts.setLength(parsed)
    } else {
      setLengthDraft(String(alerts.length))
    }
  }

  const handleAddOrSearch = async (e) => {
    e.preventDefault()
    const raw = symbolInput.trim()
    if (!raw) return
    setSearching(true)
    setSearchError('')
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(raw)}`)
      if (!r.ok) {
        const msg = await parseHttpError(r, 'Symbol search failed')
        throw new Error(msg)
      }
      const d = await r.json()
      const found = (d.results || []).slice(0, 8)
      if (!found.length) {
        // Still let the user add an exact uppercase ticker manually if they wish
        setSearchResults([])
        setSearchError(`No Yahoo NSE/BSE matches for "${raw}". You can still add "${raw.toUpperCase()}" directly.`)
      } else {
        setSearchResults(found)
      }
    } catch (err) {
      setSearchError(err?.message || 'Unable to search tickers right now.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="pageStack">
      {/* Honest Always-Open Notice */}
      <div className="banner banner--info" role="note">
        <Info size={16} aria-hidden="true" />
        <span>
          <strong>Alerts stop when the app is closed.</strong> Ledger Alpha checks completed candles
          locally while open in your browser or installed app — no push server, email, or Telegram.
          Notifications only; no trades are placed.
        </span>
      </div>

      {alerts.alertNotice && (
        <div
          className={`banner banner--${alerts.alertNotice.tone || 'info'}`}
          role="status"
          aria-live="polite"
        >
          {alerts.alertNotice.tone === 'success' ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : alerts.alertNotice.tone === 'info' ? (
            <Info size={15} aria-hidden="true" />
          ) : (
            <CircleAlert size={15} aria-hidden="true" />
          )}
          <span className="banner__text">{alerts.alertNotice.text}</span>
          <button
            type="button"
            className="iconBtn"
            aria-label="Dismiss alert notice"
            onClick={alerts.dismissAlertNotice}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Primary Status & Permission Card */}
      <section className="glassCard alertsHeroCard" aria-label="Alert status">
        <div className="alertsHero__top">
          <div>
            <span className="kicker">Local browser notifications</span>
            <h1>{alerts.length} EMA Crossover Alerts</h1>
            <p className="mutedText">
              Permission: <strong>{permLabel}</strong> ·{' '}
              {alerts.enabled && alerts.permission === 'granted' ? (
                <span className="up">Active while open</span>
              ) : (
                <span>Paused</span>
              )}
              {alerts.lastCheckedAt && ` · Last check ${formatTime(alerts.lastCheckedAt)}`}
              {alerts.nextCheckAt && alerts.enabled && ` · Next ${formatTime(alerts.nextCheckAt)}`}
            </p>
          </div>

          <div className="alertsHero__actions">
            {alerts.enabled && alerts.permission === 'granted' ? (
              <button type="button" className="btn btn--secondary" onClick={alerts.disableAlerts}>
                <BellOff size={15} />
                <span>Pause alerts</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={alerts.enableAlerts}
                disabled={alerts.permission === 'unsupported'}
              >
                <Bell size={15} />
                <span>Enable alerts</span>
              </button>
            )}
          </div>
        </div>

        <div className="alertsQuickBar">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => alerts.checkNow({ notify: true })}
            disabled={alerts.checking || !alerts.watchedSymbols.length}
          >
            <RefreshCw size={14} className={alerts.checking ? 'spin' : ''} />
            <span>{alerts.checking ? 'Checking…' : 'Check now'}</span>
          </button>

          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={alerts.sendTestNotification}
            disabled={alerts.permission !== 'granted'}
          >
            <Bell size={14} />
            <span>Send test</span>
          </button>

          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => alerts.setSoundEnabled(!alerts.soundEnabled)}
            aria-pressed={alerts.soundEnabled}
          >
            {alerts.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{alerts.soundEnabled ? 'Sound on' : 'Muted'}</span>
          </button>
        </div>

        {/* EMA Length & Timeframe Config */}
        <div className="alertsConfigRow">
          <div className="configGroup">
            <span className="configLabel">Timeframe</span>
            <div className="segmented" role="group" aria-label="Alert timeframe">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  className={alerts.timeframe === tf.id ? 'is-active' : ''}
                  onClick={() => alerts.setTimeframe(tf.id)}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="configGroup">
            <label htmlFor="alert-ema-length" className="configLabel">
              EMA Length
            </label>
            <div className="emaLengthControl">
              <input
                id="alert-ema-length"
                type="number"
                min="1"
                max="500"
                step="1"
                value={lengthDraft}
                onChange={(e) => setLengthDraft(e.target.value)}
                onBlur={commitLength}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    commitLength()
                  }
                }}
              />
              <div className="presetRow">
                {EMA_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`miniPill ${alerts.length === p ? 'is-active' : ''}`}
                    onClick={() => {
                      setLengthDraft(String(p))
                      alerts.setLength(p)
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Watched Symbols */}
      <section className="glassCard sectionCard" aria-labelledby="watched-heading">
        <div className="sectionHeader">
          <div>
            <h2 id="watched-heading">Watched symbols</h2>
            <p className="mutedText smallText">
              Checked after each completed {alerts.timeframe} candle close (≥250 candles to settle EMA {alerts.length}).
            </p>
          </div>
        </div>

        <form className="searchRow" onSubmit={handleAddOrSearch}>
          <Plus size={15} aria-hidden="true" />
          <input
            type="text"
            aria-label="Add symbol to alert watchlist"
            placeholder="Search or add NSE/BSE ticker (e.g. INFY, SBIN, ^NSEI)"
            value={symbolInput}
            onChange={(e) => {
              setSymbolInput(e.target.value)
              setSearchError('')
            }}
          />
          <button
            type="submit"
            className="btn btn--secondary btn--sm"
            disabled={searching || !symbolInput.trim()}
          >
            {searching ? <Loader2 size={14} className="spin" /> : 'Search'}
          </button>
          {symbolInput.trim() && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                alerts.addWatchSymbol(symbolInput.trim())
                setSymbolInput('')
                setSearchResults([])
                setSearchError('')
              }}
            >
              Add
            </button>
          )}
        </form>

        {searchError && <div className="banner banner--error">{searchError}</div>}

        {searchResults.length > 0 && (
          <div className="searchDropdown" role="listbox">
            {searchResults.map((item) => (
              <button
                key={item.symbol}
                type="button"
                className="searchDropdown__item"
                onClick={() => {
                  alerts.addWatchSymbol(item.symbol)
                  setSearchResults([])
                  setSymbolInput('')
                }}
              >
                <span>{item.name}</span>
                <code>
                  {item.symbol} · {item.exchange}
                </code>
              </button>
            ))}
          </div>
        )}

        {alerts.watchedSymbols.length === 0 ? (
          <div className="stateBox">
            <p>No stocks watched yet. Search a ticker above to start monitoring crossovers.</p>
          </div>
        ) : (
          <div className="watchList" role="list">
            {alerts.watchedSymbols.map((sym) => {
              const st = alerts.symbolStatuses[sym]
              return (
                <div className="watchRow" key={sym} role="listitem">
                  <div className="watchRow__main">
                    <div className="watchRow__title">
                      <strong>{sym}</strong>
                      {st?.ok && (
                        <span
                          className={`biasTag biasTag--sm ${
                            st.bias === 'above' ? 'biasTag--up' : 'biasTag--down'
                          }`}
                        >
                          {st.bias === 'above' ? 'Above' : 'Below'} EMA {alerts.length}
                        </span>
                      )}
                      {st?.ok && !st.settled && (
                        <span className="pillTag">Warming up ({st.candleCount})</span>
                      )}
                    </div>
                    {st?.ok ? (
                      <p className="mutedText smallText tnum">
                        Close {rupeePrice(st.close)} · EMA {rupeePrice(st.ema)} ·{' '}
                        {formatCandleTime(st.candleTime, alerts.timeframe)} IST
                      </p>
                    ) : st && !st.ok ? (
                      <p className="down smallText">{st.error}</p>
                    ) : (
                      <p className="mutedText smallText">Not checked yet in this session</p>
                    )}
                  </div>

                  <div className="watchRow__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => onOpenChart(sym)}
                      aria-label={`Open ${sym} chart`}
                    >
                      <LineChart size={14} />
                      <span className="hideOnMobile">Chart</span>
                    </button>
                    <button
                      type="button"
                      className="iconBtn iconBtn--danger"
                      aria-label={`Remove ${sym} from alerts`}
                      onClick={() => alerts.removeWatchSymbol(sym)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Alert History */}
      <section className="glassCard sectionCard" aria-labelledby="history-heading">
        <div className="sectionHeader">
          <div>
            <h2 id="history-heading">Alert history</h2>
            <p className="mutedText smallText">
              Each completed-candle crossover is recorded once so duplicates never fire.
            </p>
          </div>
          {alerts.history.length > 0 && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={alerts.clearHistory}>
              Clear history
            </button>
          )}
        </div>

        {alerts.history.length === 0 ? (
          <div className="stateBox">
            <p>No crossover alerts recorded yet. Enable alerts or tap “Check now” to scan completed candles.</p>
          </div>
        ) : (
          <div className="historyList" role="list">
            {alerts.history.map((ev) => (
              <button
                type="button"
                key={ev.key}
                role="listitem"
                className="historyRow"
                onClick={() => onOpenChart(ev.symbol)}
              >
                <div className="historyRow__left">
                  <span
                    className={`signalPill ${
                      ev.direction === 'bullish' ? 'signalPill--bull' : 'signalPill--bear'
                    }`}
                  >
                    {ev.direction === 'bullish' ? 'Bullish' : 'Bearish'}
                  </span>
                  <strong>{ev.symbol}</strong>
                  <span className="pillTag">
                    EMA {ev.length} · {ev.timeframe}
                  </span>
                </div>
                <div className="historyRow__right tnum">
                  <strong>{rupeePrice(ev.price)}</strong>
                  <span className="mutedText smallText">
                    {ev.candleTimeLabel || formatCandleTime(ev.candleTime, ev.timeframe)} IST
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Concise Android Chrome tip */}
      <section className="glassCard tipCard" aria-label="Android Chrome tip">
        <h3>Using on Android Chrome</h3>
        <p className="mutedText smallText">
          Open this site in Chrome, tap the menu (⋮) → <strong>Add to Home screen / Install app</strong>,
          then open Ledger Alpha and tap <strong>Enable alerts</strong>. Keep the app open to receive
          candle-close notifications with sound and vibration.
        </p>
      </section>
    </div>
  )
}

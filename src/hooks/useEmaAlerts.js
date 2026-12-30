import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchEmaSeries } from '../utils/candles'
import { formatCandleTime, getNextCandleCheckMs, normalizeTimeframe } from '../utils/ema'
import { rupeePrice } from '../utils/format'
import {
  getNotificationPermission,
  registerServiceWorker,
  requestNotificationPermission,
  showLocalNotification,
} from '../utils/notifications'

const STORAGE_PREFIX = 'ledger-alpha:ema-alerts:v1:'
const MAX_HISTORY = 200
const MAX_SEEN_KEYS = 800

function defaultState() {
  return {
    enabled: false,
    length: 50,
    timeframe: '1D',
    soundEnabled: true,
    watchedSymbols: [],
    history: [],
    seenKeys: [],
  }
}

function loadState(scope) {
  if (!scope || typeof window === 'undefined') return defaultState()
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + scope)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    return {
      enabled: Boolean(parsed.enabled),
      length: Math.max(1, Math.min(500, Math.floor(Number(parsed.length) || 50))),
      timeframe: normalizeTimeframe(parsed.timeframe || '1D'),
      soundEnabled: parsed.soundEnabled !== false,
      watchedSymbols: Array.isArray(parsed.watchedSymbols)
        ? [...new Set(parsed.watchedSymbols.map((s) => String(s).trim().toUpperCase()).filter(Boolean))]
        : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [],
      seenKeys: Array.isArray(parsed.seenKeys) ? parsed.seenKeys.slice(-MAX_SEEN_KEYS) : [],
    }
  } catch {
    return defaultState()
  }
}

function saveState(scope, state) {
  if (!scope || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_PREFIX + scope, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/**
 * Manages client-side 50 EMA crossover monitoring, candle-close scheduling,
 * deduplicated local browser/PWA notifications, and user-scoped alert history.
 *
 * Important: Alerts run only while the app is open. Permission is requested ONLY
 * when the user explicitly invokes `enableAlerts()`.
 */
export function useEmaAlerts({ storageScope, stockHoldings }) {
  const [state, setState] = useState(() => loadState(storageScope))
  const [permission, setPermission] = useState(() => getNotificationPermission())
  const [checking, setChecking] = useState(false)
  const [lastCheckedAt, setLastCheckedAt] = useState(null)
  const [nextCheckAt, setNextCheckAt] = useState(null)
  const [symbolStatuses, setSymbolStatuses] = useState({})
  const [alertNotice, setAlertNotice] = useState(null)

  const stateRef = useRef(state)
  const scopeRef = useRef(storageScope)
  const checkingRef = useRef(false)
  const seededScopeRef = useRef(null)

  stateRef.current = state
  scopeRef.current = storageScope

  // Register SW silently (never requests notification permission!)
  useEffect(() => {
    registerServiceWorker()
  }, [])

  // Reload / reset cleanly when authenticated user scope changes (including logout!)
  useEffect(() => {
    setSymbolStatuses({})
    setLastCheckedAt(null)
    setNextCheckAt(null)
    setAlertNotice(null)
    setPermission(getNotificationPermission())

    if (!storageScope) {
      seededScopeRef.current = null
      setState(defaultState())
      return
    }

    const loaded = loadState(storageScope)
    setState(loaded)
    seededScopeRef.current = null
  }, [storageScope])

  // Seed initial watchlist from stock holdings once per empty scope (without overwriting user edits)
  useEffect(() => {
    if (!storageScope) return
    if (seededScopeRef.current === storageScope) return
    const holdingSymbols = (stockHoldings || [])
      .filter((h) => h.type === 'stock' && h.symbol && String(h.symbol).trim())
      .map((h) => String(h.symbol).trim().toUpperCase())
    if (!holdingSymbols.length) return

    seededScopeRef.current = storageScope
    setState((prev) => {
      if (prev.watchedSymbols.length > 0) return prev
      const next = { ...prev, watchedSymbols: [...new Set(holdingSymbols)] }
      saveState(storageScope, next)
      return next
    })
  }, [storageScope, stockHoldings])

  const updateState = useCallback((updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (scopeRef.current) saveState(scopeRef.current, next)
      return next
    })
  }, [])

  const setLength = useCallback(
    (rawLen) => {
      const n = Math.max(1, Math.min(500, Math.floor(Number(rawLen) || 50)))
      updateState((prev) => ({ ...prev, length: n }))
    },
    [updateState]
  )

  const setTimeframe = useCallback(
    (tf) => {
      updateState((prev) => ({ ...prev, timeframe: normalizeTimeframe(tf) }))
    },
    [updateState]
  )

  const setSoundEnabled = useCallback(
    (val) => {
      updateState((prev) => ({ ...prev, soundEnabled: Boolean(val) }))
    },
    [updateState]
  )

  const toggleWatchSymbol = useCallback(
    (symbol) => {
      const sym = String(symbol || '').trim().toUpperCase()
      if (!sym) return
      updateState((prev) => {
        const exists = prev.watchedSymbols.includes(sym)
        return {
          ...prev,
          watchedSymbols: exists
            ? prev.watchedSymbols.filter((x) => x !== sym)
            : [...prev.watchedSymbols, sym],
        }
      })
    },
    [updateState]
  )

  const addWatchSymbol = useCallback(
    (symbol) => {
      const sym = String(symbol || '').trim().toUpperCase()
      if (!sym) return
      updateState((prev) => {
        if (prev.watchedSymbols.includes(sym)) return prev
        return { ...prev, watchedSymbols: [...prev.watchedSymbols, sym] }
      })
    },
    [updateState]
  )

  const removeWatchSymbol = useCallback(
    (symbol) => {
      const sym = String(symbol || '').trim().toUpperCase()
      updateState((prev) => ({
        ...prev,
        watchedSymbols: prev.watchedSymbols.filter((x) => x !== sym),
      }))
      setSymbolStatuses((prev) => {
        const next = { ...prev }
        delete next[sym]
        return next
      })
    },
    [updateState]
  )

  const clearHistory = useCallback(() => {
    updateState((prev) => ({ ...prev, history: [] }))
    setAlertNotice({ tone: 'info', text: 'Alert history cleared. Previous crossover keys remain muted to prevent duplicates.' })
  }, [updateState])

  const clearScopeData = useCallback((scopeToRemove) => {
    if (scopeToRemove && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_PREFIX + scopeToRemove)
      } catch {
        // Ignore
      }
    }
    setState(defaultState())
    setSymbolStatuses({})
    setLastCheckedAt(null)
    setNextCheckAt(null)
    setAlertNotice(null)
  }, [])

  const checkNow = useCallback(
    async ({ notify = true } = {}) => {
      const current = stateRef.current
      if (!scopeRef.current || checkingRef.current) return
      if (!current.watchedSymbols.length) {
        setAlertNotice({ tone: 'info', text: 'Add at least one NSE/BSE symbol to watch for EMA crossovers.' })
        return
      }

      checkingRef.current = true
      setChecking(true)
      const nowMs = Date.now()
      const seenSet = new Set(current.seenKeys)
      const newEvents = []
      const statusUpdates = {}
      let failedCount = 0

      for (const sym of current.watchedSymbols) {
        try {
          const data = await fetchEmaSeries({
            symbol: sym,
            timeframe: current.timeframe,
            length: current.length,
            nowMs,
          })

          const emaVal = data.latest?.ema
          const closeVal = data.latest?.close
          const bias =
            Number.isFinite(emaVal) && Number.isFinite(closeVal)
              ? closeVal > emaVal
                ? 'above'
                : 'below'
              : 'neutral'

          statusUpdates[sym] = {
            ok: true,
            symbol: data.symbol,
            exchange: data.exchange,
            close: closeVal,
            ema: emaVal,
            bias,
            candleTime: data.latest?.time || null,
            candleCount: data.candleCount,
            settled: data.settled,
            crossover: data.latestCrossover,
            checkedAt: nowMs,
            error: null,
          }

          if (data.latestCrossover && !seenSet.has(data.latestCrossover.key)) {
            seenSet.add(data.latestCrossover.key)
            const eventRecord = {
              ...data.latestCrossover,
              triggeredAt: new Date(nowMs).toISOString(),
              candleTimeLabel: formatCandleTime(data.latestCrossover.candleTime, data.latestCrossover.timeframe),
            }
            newEvents.push(eventRecord)
          }
        } catch (err) {
          failedCount++
          statusUpdates[sym] = {
            ok: false,
            symbol: sym,
            checkedAt: nowMs,
            error: err?.message || 'Unable to fetch candles',
          }
        }
      }

      // Guard against logout during async fetch
      if (!scopeRef.current) {
        checkingRef.current = false
        setChecking(false)
        return
      }

      setSymbolStatuses((prev) => ({ ...prev, ...statusUpdates }))
      setLastCheckedAt(new Date(nowMs))

      if (newEvents.length > 0) {
        updateState((prev) => {
          const mergedSeen = [...prev.seenKeys]
          for (const ev of newEvents) {
            if (!mergedSeen.includes(ev.key)) mergedSeen.push(ev.key)
          }
          return {
            ...prev,
            seenKeys: mergedSeen.slice(-MAX_SEEN_KEYS),
            history: [...newEvents, ...prev.history].slice(0, MAX_HISTORY),
          }
        })

        if (notify) {
          for (const ev of newEvents) {
            const label = ev.direction === 'bullish' ? 'Bullish' : 'Bearish'
            await showLocalNotification({
              title: `${ev.symbol} · ${label} ${ev.length} EMA Crossover (${ev.timeframe})`,
              body: `Closed at ${rupeePrice(ev.price)} vs EMA ${rupeePrice(ev.ema)} · ${ev.candleTimeLabel} IST`,
              tag: ev.key,
              direction: ev.direction,
              sound: current.soundEnabled,
              symbol: ev.symbol,
              timeframe: ev.timeframe,
            })
          }
        }

        setAlertNotice({
          tone: 'success',
          text: `${newEvents.length} new crossover alert${newEvents.length === 1 ? '' : 's'} triggered.`,
        })
      } else if (failedCount === current.watchedSymbols.length) {
        setAlertNotice({
          tone: 'error',
          text: 'Could not check any watched symbols. Check your connection and retry.',
        })
      } else if (failedCount > 0) {
        setAlertNotice({
          tone: 'warning',
          text: `Checked ${current.watchedSymbols.length - failedCount} of ${current.watchedSymbols.length} symbol(s). ${failedCount} failed — see details below.`,
        })
      } else {
        setAlertNotice({
          tone: 'info',
          text: `Checked ${current.watchedSymbols.length} symbol(s) on completed ${current.timeframe} candles — no new crossovers.`,
        })
      }

      checkingRef.current = false
      setChecking(false)
    },
    [updateState]
  )

  const enableAlerts = useCallback(async () => {
    const nextPerm = await requestNotificationPermission()
    setPermission(nextPerm)

    if (nextPerm === 'unsupported') {
      setAlertNotice({
        tone: 'error',
        text: 'This browser does not support notifications. Try Chrome on Android or a modern desktop browser.',
      })
      return
    }
    if (nextPerm === 'denied') {
      setAlertNotice({
        tone: 'error',
        text: 'Notification permission is blocked. Allow notifications for this site in your browser settings, then try again.',
      })
      return
    }

    updateState((prev) => ({ ...prev, enabled: true }))
    setAlertNotice({
      tone: 'success',
      text: 'Alerts enabled. Checking completed candles now (alerts run only while this app is open).',
    })
    checkNow({ notify: true })
  }, [checkNow, updateState])

  const disableAlerts = useCallback(() => {
    updateState((prev) => ({ ...prev, enabled: false }))
    setNextCheckAt(null)
    setAlertNotice({ tone: 'info', text: 'Alerts paused. You can re-enable them anytime.' })
  }, [updateState])

  const sendTestNotification = useCallback(async () => {
    const perm = getNotificationPermission()
    setPermission(perm)
    if (perm !== 'granted') {
      setAlertNotice({
        tone: 'info',
        text: 'Tap "Enable alerts" first to grant notification permission.',
      })
      return
    }
    const sampleTime = formatCandleTime(Math.floor(Date.now() / 1000), stateRef.current.timeframe)
    const res = await showLocalNotification({
      title: `Ledger Alpha · Test ${stateRef.current.length} EMA Alert`,
      body: `Sample Bullish crossover · RELIANCE ₹2,870 · ${sampleTime} IST`,
      tag: `test-${Date.now()}`,
      direction: 'bullish',
      sound: stateRef.current.soundEnabled,
      symbol: stateRef.current.watchedSymbols[0] || 'RELIANCE',
      timeframe: stateRef.current.timeframe,
    })
    if (res.shown) {
      setAlertNotice({
        tone: 'success',
        text: `Test notification sent via ${res.via === 'service-worker' ? 'service worker' : 'browser'}.`,
      })
    } else {
      setAlertNotice({ tone: 'error', text: res.reason || 'Test notification failed.' })
    }
  }, [])

  // Schedule checks precisely after each candle closes while the app is open
  useEffect(() => {
    if (!storageScope || !state.enabled || permission !== 'granted') {
      setNextCheckAt(null)
      return
    }

    let cancelled = false
    let timerId = 0

    const scheduleNext = () => {
      if (cancelled) return
      const waitMs = getNextCandleCheckMs(stateRef.current.timeframe, Date.now())
      setNextCheckAt(new Date(Date.now() + waitMs))
      timerId = window.setTimeout(async () => {
        if (cancelled) return
        if (document.visibilityState === 'visible' && navigator.onLine !== false) {
          await checkNow({ notify: true })
        }
        scheduleNext()
      }, waitMs)
    }

    scheduleNext()

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && stateRef.current.enabled) {
        checkNow({ notify: true })
      }
    }
    const onOnline = () => {
      if (stateRef.current.enabled) {
        checkNow({ notify: true })
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)

    return () => {
      cancelled = true
      window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }, [storageScope, state.enabled, state.timeframe, permission, checkNow])

  return {
    ...state,
    permission,
    checking,
    lastCheckedAt,
    nextCheckAt,
    symbolStatuses,
    alertNotice,
    dismissAlertNotice: () => setAlertNotice(null),
    setLength,
    setTimeframe,
    setSoundEnabled,
    toggleWatchSymbol,
    addWatchSymbol,
    removeWatchSymbol,
    enableAlerts,
    disableAlerts,
    checkNow,
    sendTestNotification,
    clearHistory,
    clearScopeData,
  }
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoHoldings } from './data'
import { useEmaAlerts } from './hooks/useEmaAlerts'
import { configured, supabase } from './supabase'
import { holdingInvested, holdingValue, isAmfiCode, uid } from './utils/format'
import {
  ensureStableHoldingIds,
  isPreviewHolding,
  isPreviewId,
  normalizeHoldingForDb,
  parseHttpError,
  stripPreviewHoldings,
} from './utils/holdings'
import { AlertsView } from './components/AlertsView'
import { AmfiMatchModal } from './components/AmfiMatchModal'
import { BottomNav } from './components/BottomNav'
import { PortfolioView } from './components/DashboardView'
import { DeleteModal } from './components/DeleteModal'
import { EmaChartView } from './components/EmaChartView'
import { HoldingModal } from './components/HoldingModal'
import { LoginView } from './components/LoginView'
import { OnboardView } from './components/OnboardView'
import { SpaceScene } from './components/SpaceScene'
import { TopNav } from './components/TopNav'
import './style.css'

function App() {
  const [session, setSession] = useState(null)
  const [screen, setScreen] = useState('login')
  const [activeTab, setActiveTab] = useState('portfolio')
  const [chartSymbol, setChartSymbol] = useState('')
  const [setupFromDash, setSetupFromDash] = useState(false)
  const [isPreview, setIsPreview] = useState(false)
  const [view, setView] = useState('all')
  const [holdings, setHoldings] = useState([])
  const [history, setHistory] = useState([])
  const [notice, setNotice] = useState(null)
  const [dataError, setDataError] = useState(null)
  const [loadingData, setLoadingData] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [modal, setModal] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [amfiPending, setAmfiPending] = useState([])
  const [showAmfiModal, setShowAmfiModal] = useState(false)
  const [spaceTelemetry, setSpaceTelemetry] = useState(null)
  const [calmSpace, setCalmSpace] = useState(false)

  const sessionRef = useRef(session)
  const isPreviewRef = useRef(isPreview)
  sessionRef.current = session
  isPreviewRef.current = isPreview

  const stockHoldings = useMemo(
    () => holdings.filter((h) => h.type === 'stock'),
    [holdings]
  )

  const alertScope = useMemo(() => {
    if (screen !== 'dashboard') return null
    if (session?.user?.id) return `user:${session.user.id}`
    if (isPreview) return 'preview'
    return null
  }, [screen, session?.user?.id, isPreview])

  const alerts = useEmaAlerts({
    storageScope: alertScope,
    stockHoldings,
  })

  // Completely clears the previous user's in-memory data on logout or session loss
  const resetUserState = useCallback((nextNotice = null) => {
    setSession(null)
    setIsPreview(false)
    setHoldings([])
    setHistory([])
    setLastUpdated(null)
    setDataError(null)
    setNotice(nextNotice)
    setModal(null)
    setDeleteTarget(null)
    setDeleteError('')
    setAmfiPending([])
    setShowAmfiModal(false)
    setView('all')
    setActiveTab('portfolio')
    setChartSymbol('')
    setSetupFromDash(false)
    setScreen('login')
  }, [])

  // Handle notification click messages from Service Worker
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const onMessage = (event) => {
      if (event.data?.type === 'LEDGER_ALPHA_NOTIFICATION_CLICK') {
        const sym = event.data?.payload?.symbol
        if (sym) {
          setChartSymbol(String(sym).toUpperCase())
          setActiveTab('chart')
        } else {
          setActiveTab('alerts')
        }
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  // Initialize Supabase auth session and handle errors explicitly
  useEffect(() => {
    if (!configured) return
    let mounted = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return
        if (error) {
          setNotice({ tone: 'error', text: `Auth error: ${error.message}` })
          return
        }
        setSession(data?.session || null)
      })
      .catch((err) => {
        if (!mounted) return
        setNotice({ tone: 'error', text: err?.message || 'Unable to verify sign-in session.' })
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!nextSession) {
        resetUserState()
        return
      }
      setIsPreview(false)
      setSession(nextSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [resetUserState])

  // Load authenticated user's holdings, profile, and history
  const loadUserData = useCallback(async (activeSession) => {
    if (!activeSession || !configured) return
    setIsPreview(false)
    setLoadingData(true)
    setDataError(null)
    setNotice(null)

    try {
      const [{ data: h, error: hErr }, { data: p, error: pErr }, { data: hist, error: histErr }] =
        await Promise.all([
          supabase.from('holdings').select('*').order('updated_at'),
          supabase.from('profiles').select('setup_complete').maybeSingle(),
          supabase.from('portfolio_history').select('*').order('recorded_at').limit(60),
        ])

      // Ignore stale result if user logged out while loading
      if (!sessionRef.current || sessionRef.current.user.id !== activeSession.user.id) return

      const errs = [hErr, pErr, histErr].filter(Boolean).map((e) => e.message)
      if (errs.length > 0) {
        setDataError(errs.join(' · '))
      }

      const cleanHoldings = stripPreviewHoldings(h || [])
      setHoldings(cleanHoldings)
      setHistory(hist || [])
      setScreen(p?.setup_complete ? 'dashboard' : 'onboard')
    } catch (e) {
      if (!sessionRef.current || sessionRef.current.user.id !== activeSession.user.id) return
      setDataError(e?.message || 'Failed to load portfolio data.')
      setScreen('dashboard')
    } finally {
      if (sessionRef.current?.user?.id === activeSession.user.id) {
        setLoadingData(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!session) return
    loadUserData(session)
  }, [session?.user?.id, loadUserData])

  /**
   * Persists holdings with strict optimistic rollback if Supabase returns an error.
   * Never upserts preview/demo holdings (d1, d2, ...).
   */
  const persistHoldings = useCallback(
    async (nextRaw, prevSnapshot) => {
      const next = ensureStableHoldingIds(nextRaw)
      const previous = prevSnapshot ?? holdings

      // Preview / local mode: update memory only, never write to database
      if (isPreviewRef.current || !configured || !sessionRef.current) {
        setHoldings(next)
        return { ok: true, holdings: next }
      }

      const realRows = stripPreviewHoldings(next)
      let payload
      try {
        payload = realRows.map((h) => normalizeHoldingForDb(h, sessionRef.current.user.id))
      } catch (err) {
        setHoldings(previous)
        const msg = err?.message || 'Invalid holding data.'
        setNotice({ tone: 'error', text: msg })
        return { ok: false, error: msg }
      }

      // Optimistic UI update
      setHoldings(realRows)

      if (!payload.length) {
        return { ok: true, holdings: realRows }
      }

      try {
        const { error } = await supabase.from('holdings').upsert(payload, { onConflict: 'id' })
        if (error) {
          setHoldings(previous)
          setNotice({ tone: 'error', text: `Save failed (rolled back): ${error.message}` })
          return { ok: false, error: error.message }
        }
        return { ok: true, holdings: realRows }
      } catch (err) {
        setHoldings(previous)
        const msg = err?.message || 'Network error while saving holdings.'
        setNotice({ tone: 'error', text: `Save failed (rolled back): ${msg}` })
        return { ok: false, error: msg }
      }
    },
    [holdings]
  )

  const recordSnapshot = useCallback(
    async (list) => {
      const total = list.reduce((s, h) => s + holdingValue(h), 0)
      const investedTotal = list.reduce((s, h) => s + holdingInvested(h), 0)
      const point = {
        value: total,
        invested: investedTotal,
        recorded_at: new Date().toISOString(),
      }
      const prevHistory = history
      setHistory((x) => [...x, point])

      if (!isPreviewRef.current && configured && sessionRef.current) {
        try {
          const { error } = await supabase
            .from('portfolio_history')
            .insert({ ...point, user_id: sessionRef.current.user.id })
          if (error) {
            setHistory(prevHistory)
            setNotice({
              tone: 'warning',
              text: `Prices updated, but snapshot save failed (rolled back): ${error.message}`,
            })
            return false
          }
        } catch (err) {
          setHistory(prevHistory)
          setNotice({
            tone: 'warning',
            text: `Prices updated, but snapshot save failed: ${err?.message || 'network error'}`,
          })
          return false
        }
      }
      return true
    },
    [history]
  )

  const login = async (provider) => {
    if (!configured) {
      enterPreview()
      setNotice({
        tone: 'info',
        text: 'Supabase is not configured. Exploring sample preview (changes are not saved).',
      })
      return
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      })
      if (error) {
        setNotice({ tone: 'error', text: `Sign-in failed: ${error.message}` })
      }
    } catch (err) {
      setNotice({ tone: 'error', text: err?.message || 'Unable to start sign-in.' })
    }
  }

  const enterPreview = () => {
    setSession(null)
    setIsPreview(true)
    setHoldings(demoHoldings.map((h) => ({ ...h, is_demo: true })))
    setHistory([])
    setLastUpdated(null)
    setDataError(null)
    setNotice(null)
    setAmfiPending([])
    setShowAmfiModal(false)
    setView('all')
    setActiveTab('portfolio')
    setScreen('dashboard')
  }

  /**
   * Refreshes Yahoo Finance stock quotes & AMFI NAVs.
   * NEVER silently matches a manual fund — collects candidate matches into `amfiPending`
   * so the user can review and explicitly choose the right scheme.
   */
  const refresh = async () => {
    if (!holdings.length) {
      setNotice({ tone: 'info', text: 'Add at least one holding to refresh live prices.' })
      return
    }

    setRefreshing(true)
    setNotice(null)
    const previous = holdings

    try {
      const stocksOnly = holdings.filter((h) => h.type === 'stock' && h.symbol?.trim())
      const fundsWithCode = holdings.filter((h) => h.type === 'fund' && isAmfiCode(h.symbol))
      const fundsManual = holdings.filter((h) => h.type === 'fund' && !isAmfiCode(h.symbol))

      const stockErrors = []
      const stockQuotes = (
        await Promise.all(
          stocksOnly.map(async (h) => {
            try {
              const r = await fetch(`/api/quote?symbol=${encodeURIComponent(h.symbol.trim())}`)
              if (!r.ok) {
                const msg = await parseHttpError(r, `${h.symbol} quote failed`)
                stockErrors.push(msg)
                return null
              }
              const d = await r.json()
              const price = Number(d?.price)
              if (!Number.isFinite(price) || price <= 0) {
                stockErrors.push(`${h.symbol}: no quote`)
                return null
              }
              return [h.id, price]
            } catch (err) {
              stockErrors.push(`${h.symbol}: ${err?.message || 'network error'}`)
              return null
            }
          })
        )
      ).filter(Boolean)

      const fundErrors = []
      const fundQuotes = (
        await Promise.all(
          fundsWithCode.map(async (h) => {
            try {
              const r = await fetch(
                `https://api.mfapi.in/mf/${encodeURIComponent(String(h.symbol).trim())}/latest`
              )
              if (!r.ok) {
                const msg = await parseHttpError(r, `${h.symbol} NAV failed`)
                fundErrors.push(msg)
                return null
              }
              const d = await r.json()
              const nav = Number(d?.data?.[0]?.nav)
              if (!Number.isFinite(nav) || nav <= 0) {
                fundErrors.push(`${h.symbol}: no NAV`)
                return null
              }
              return { id: h.id, nav }
            } catch (err) {
              fundErrors.push(`${h.symbol}: ${err?.message || 'network error'}`)
              return null
            }
          })
        )
      ).filter(Boolean)

      // Search AMFI candidates for manual funds WITHOUT silently modifying them!
      const manualCandidates = await Promise.all(
        fundsManual.map(async (h) => {
          try {
            const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(h.name)}`)
            if (!r.ok) {
              const msg = await parseHttpError(r, 'AMFI search failed')
              return { holding: h, matches: [], error: msg }
            }
            const list = await r.json()
            const arr = Array.isArray(list) ? list.slice(0, 15) : []
            return {
              holding: h,
              matches: arr.map((x) => ({
                schemeCode: String(x.schemeCode),
                schemeName: x.schemeName,
              })),
              error: arr.length ? '' : 'No AMFI matches found. Try shorter keywords inside the chooser.',
            }
          } catch (err) {
            return {
              holding: h,
              matches: [],
              error: err?.message || 'AMFI search unavailable.',
            }
          }
        })
      )

      setAmfiPending(manualCandidates)

      const quoteMap = new Map([...stockQuotes, ...fundQuotes.map((f) => [f.id, f.nav])])
      const nowIso = new Date().toISOString()

      const next = holdings.map((h) =>
        quoteMap.has(h.id) ? { ...h, current_price: quoteMap.get(h.id), updated_at: nowIso } : h
      )

      const anyUpdated = stockQuotes.length > 0 || fundQuotes.length > 0
      if (anyUpdated) {
        const saved = await persistHoldings(next, previous)
        if (!saved.ok) {
          // persistHoldings already rolled back state & showed clear error notice
          return
        }
        await recordSnapshot(saved.holdings)
      }

      const parts = []
      if (stocksOnly.length) parts.push(`${stockQuotes.length}/${stocksOnly.length} stock(s)`)
      if (fundsWithCode.length) parts.push(`${fundQuotes.length}/${fundsWithCode.length} fund NAV(s)`)
      if (manualCandidates.length) parts.push(`${manualCandidates.length} manual fund(s) awaiting choice`)

      const failures = [...stockErrors, ...fundErrors]
      let msg = parts.length ? `Refreshed ${parts.join(' · ')}.` : 'Nothing to refresh.'
      if (failures.length) {
        msg += ` Issues: ${failures.slice(0, 2).join('; ')}${failures.length > 2 ? ` (+${failures.length - 2} more)` : ''}.`
      }

      const hasWarnings = failures.length > 0 || manualCandidates.length > 0
      setNotice({
        tone: !anyUpdated && failures.length > 0 ? 'error' : hasWarnings ? 'warning' : 'success',
        text: msg,
      })

      if (manualCandidates.length > 0) {
        setShowAmfiModal(true)
      }
    } catch (e) {
      setHoldings(previous)
      setNotice({ tone: 'error', text: e?.message || 'Quote refresh failed.' })
    } finally {
      setRefreshing(false)
      setLastUpdated(new Date())
    }
  }

  // User explicitly chose an AMFI scheme for a manual fund
  const handleSelectAmfiScheme = async (holding, scheme) => {
    const r = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(scheme.schemeCode)}/latest`)
    if (!r.ok) {
      const msg = await parseHttpError(r, 'Could not fetch AMFI NAV')
      throw new Error(msg)
    }
    const d = await r.json()
    const nav = Number(d?.data?.[0]?.nav)
    if (!Number.isFinite(nav) || nav <= 0) {
      throw new Error(`No latest NAV returned for AMFI code ${scheme.schemeCode}.`)
    }

    const previous = holdings
    const next = holdings.map((h) =>
      h.id === holding.id
        ? {
            ...h,
            name: scheme.schemeName,
            symbol: String(scheme.schemeCode),
            current_price: nav,
            updated_at: new Date().toISOString(),
          }
        : h
    )

    const saved = await persistHoldings(next, previous)
    if (!saved.ok) {
      throw new Error(saved.error || 'Could not save selected AMFI scheme.')
    }

    setAmfiPending((prev) => prev.filter((item) => item.holding.id !== holding.id))
    setNotice({
      tone: 'success',
      text: `Linked "${scheme.schemeName}" (AMFI ${scheme.schemeCode}) at NAV ₹${nav.toFixed(2)}.`,
    })
  }

  const handleSkipAmfiScheme = (holding) => {
    setAmfiPending((prev) => prev.filter((item) => item.holding.id !== holding.id))
  }

  const saveHolding = async (h) => {
    const previous = holdings
    const isEdit = Boolean(h.id)
    const entry = isEdit ? h : { ...h, id: uid() }
    const next = isEdit ? holdings.map((x) => (x.id === entry.id ? entry : x)) : [...holdings, entry]

    const result = await persistHoldings(next, previous)
    if (!result.ok) return result

    setModal(null)
    setNotice({
      tone: 'success',
      text: isEdit ? `Updated ${entry.symbol}.` : `Added ${entry.symbol} to your ledger.`,
    })
    return result
  }

  const confirmDelete = async (id) => {
    setDeleting(true)
    setDeleteError('')
    const previous = holdings

    try {
      // Optimistically remove from view
      setHoldings((prev) => prev.filter((h) => h.id !== id))

      if (!isPreviewRef.current && configured && sessionRef.current && !isPreviewId(id)) {
        const { error } = await supabase.from('holdings').delete().eq('id', id)
        if (error) {
          setHoldings(previous)
          setDeleteError(`Delete failed (rolled back): ${error.message}`)
          return
        }
      }

      setDeleteTarget(null)
      setNotice({ tone: 'info', text: 'Holding removed from your ledger.' })
    } catch (err) {
      setHoldings(previous)
      setDeleteError(`Delete failed (rolled back): ${err?.message || 'network error'}`)
    } finally {
      setDeleting(false)
    }
  }

  const handleLogout = async () => {
    const oldScope = sessionRef.current?.user?.id ? `user:${sessionRef.current.user.id}` : isPreviewRef.current ? 'preview' : null
    if (configured && sessionRef.current) {
      const { error } = await supabase.auth.signOut()
      if (error) {
        setNotice({ tone: 'error', text: `Sign-out error: ${error.message}` })
        return
      }
    }
    // Clear previous user's in-memory state + alert status/session cache
    alerts.clearScopeData(isPreviewRef.current ? 'preview' : null)
    if (oldScope && oldScope.startsWith('user:')) {
      // Reset live hook state while leaving only non-sensitive or explicitly clearing as requested
      alerts.clearScopeData(oldScope)
    }
    resetUserState()
  }

  const handleOpenChart = (sym) => {
    setChartSymbol(String(sym || '').trim().toUpperCase())
    setActiveTab('chart')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const sceneMode = screen === 'login' ? 'login' : screen === 'onboard' ? 'onboard' : activeTab

  return (
    <div className="appRoot">
      <SpaceScene
        mode={sceneMode}
        calmMode={calmSpace}
        onTelemetry={setSpaceTelemetry}
      />

      <div className="appLayer">
        {screen === 'login' && (
          <LoginView
            onLogin={login}
            onPreview={enterPreview}
            notice={notice}
            telemetry={spaceTelemetry}
          />
        )}

      {screen === 'onboard' && (
        <OnboardView
          initial={stripPreviewHoldings(holdings).filter((h) => !isPreviewHolding(h))}
          isPreview={isPreview}
          onDone={async (selected) => {
            const previous = holdings
            const saved = await persistHoldings(selected, previous)
            if (!saved.ok) {
              return saved
            }

            if (!isPreviewRef.current && configured && sessionRef.current) {
              try {
                const { error } = await supabase
                  .from('profiles')
                  .upsert({ id: sessionRef.current.user.id, setup_complete: true })
                if (error) {
                  setHoldings(previous)
                  return { ok: false, error: `Could not complete setup: ${error.message}` }
                }
              } catch (err) {
                setHoldings(previous)
                return { ok: false, error: err?.message || 'Could not update profile setup status.' }
              }
            }

            setSetupFromDash(false)
            setScreen('dashboard')
            setActiveTab('portfolio')
            return { ok: true }
          }}
          onBack={() => {
            if (setupFromDash) {
              setSetupFromDash(false)
              setScreen('dashboard')
            } else {
              handleLogout()
            }
          }}
        />
      )}

      {screen === 'dashboard' && (
        <div className="appShell">
          <TopNav
            activeTab={activeTab}
            onTabChange={setActiveTab}
            alertsEnabled={alerts.enabled && alerts.permission === 'granted'}
            alertHistoryCount={alerts.history.length}
            isPreview={isPreview}
            userEmail={session?.user?.email || ''}
            refreshing={refreshing}
            onRefresh={refresh}
            onAdd={() => setModal({ type: view === 'fund' ? 'fund' : 'stock' })}
            onLogout={handleLogout}
            calmSpace={calmSpace}
            onToggleCalmSpace={() => setCalmSpace((v) => !v)}
          />

          <main className="appContainer">
            {activeTab === 'portfolio' && (
              <PortfolioView
                holdings={holdings}
                history={history}
                view={view}
                onViewChange={setView}
                notice={notice}
                onDismissNotice={() => setNotice(null)}
                dataError={dataError}
                onRetryLoad={() => loadUserData(session)}
                amfiPendingCount={amfiPending.length}
                onReviewAmfi={() => setShowAmfiModal(true)}
                refreshing={refreshing}
                loadingData={loadingData}
                lastUpdated={lastUpdated}
                onRefresh={refresh}
                onEdit={(h) => setModal(h)}
                onDelete={(h) => {
                  setDeleteError('')
                  setDeleteTarget(h)
                }}
                onAdd={() => setModal({ type: view === 'fund' ? 'fund' : 'stock' })}
                onOpenSetup={() => {
                  setSetupFromDash(true)
                  setScreen('onboard')
                }}
                onOpenChart={handleOpenChart}
              />
            )}

            {activeTab === 'chart' && (
              <EmaChartView
                symbol={chartSymbol}
                onSymbolChange={setChartSymbol}
                stockHoldings={stockHoldings}
                watchedSymbols={alerts.watchedSymbols}
                onToggleWatch={alerts.toggleWatchSymbol}
                timeframe={alerts.timeframe}
                onTimeframeChange={alerts.setTimeframe}
                length={alerts.length}
                onLengthChange={alerts.setLength}
              />
            )}

            {activeTab === 'alerts' && (
              <AlertsView
                alerts={alerts}
                onOpenChart={handleOpenChart}
              />
            )}
          </main>

          <BottomNav
            activeTab={activeTab}
            onTabChange={setActiveTab}
            alertsEnabled={alerts.enabled && alerts.permission === 'granted'}
            alertHistoryCount={alerts.history.length}
          />

          {modal && (
            <HoldingModal
              initial={
                modal.id
                  ? modal
                  : { ...modal, units: '', avg_cost: '', current_price: '', buy_date: '' }
              }
              onClose={() => setModal(null)}
              onSave={saveHolding}
            />
          )}

          {deleteTarget && (
            <DeleteModal
              holding={deleteTarget}
              deleting={deleting}
              error={deleteError}
              onCancel={() => {
                setDeleteError('')
                setDeleteTarget(null)
              }}
              onConfirm={confirmDelete}
            />
          )}

          {showAmfiModal && amfiPending.length > 0 && (
            <AmfiMatchModal
              items={amfiPending}
              onSelect={handleSelectAmfiScheme}
              onSkip={handleSkipAmfiScheme}
              onClose={() => setShowAmfiModal(false)}
            />
          )}
        </div>
      )}
      </div>
    </div>
  )
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <main className="authPage">
          <div className="glassCard authCard">
            <span className="kicker">Unexpected error</span>
            <h2>Something went wrong</h2>
            <p className="mutedText smallText">{this.state.error.message || 'An unexpected UI error occurred.'}</p>
            <button
              type="button"
              className="btn btn--primary btn--full"
              onClick={() => window.location.reload()}
            >
              Reload app
            </button>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
)

import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoHoldings } from './data'
import { configured, supabase } from './supabase'
import { holdingInvested, holdingValue, isAmfiCode, uid } from './utils/format'
import { CosmicBackdrop } from './components/CosmicBackdrop'
import { LoginView } from './components/LoginView'
import { OnboardView } from './components/OnboardView'
import { DashboardView } from './components/DashboardView'
import { HoldingModal } from './components/HoldingModal'
import { DeleteModal } from './components/DeleteModal'
import './style.css'

const toDbRow = (h, userId) => ({
  id: !h.id || String(h.id).startsWith('d') ? uid() : h.id,
  user_id: userId,
  name: h.name,
  symbol: h.symbol,
  type: h.type,
  units: Number(h.units) || 0,
  avg_cost: Number(h.avg_cost) || 0,
  current_price: Number(h.current_price) || 0,
  buy_date: h.buy_date || null,
  updated_at: h.updated_at || new Date().toISOString(),
})

function App() {
  const [session, setSession] = useState(null)
  const [screen, setScreen] = useState('login')
  const [setupFromDash, setSetupFromDash] = useState(false)
  const [isPreview, setIsPreview] = useState(false)
  const [view, setView] = useState('all')
  const [holdings, setHoldings] = useState(demoHoldings)
  const [history, setHistory] = useState([])
  const [notice, setNotice] = useState(null)
  const [loadingData, setLoadingData] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [modal, setModal] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  useEffect(() => {
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (!nextSession) {
        setScreen('login')
        setIsPreview(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    let cancelled = false
    setIsPreview(false)
    setLoadingData(true)

    async function load() {
      try {
        const [{ data: h, error: hErr }, { data: p, error: pErr }, { data: hist, error: histErr }] =
          await Promise.all([
            supabase.from('holdings').select('*').order('updated_at'),
            supabase.from('profiles').select('setup_complete').maybeSingle(),
            supabase.from('portfolio_history').select('*').order('recorded_at').limit(60),
          ])

        if (cancelled) return
        if (hErr || pErr || histErr) {
          setNotice({
            tone: 'error',
            text: (hErr || pErr || histErr).message,
          })
        }
        setHoldings(h || [])
        setHistory(hist || [])
        setScreen(p?.setup_complete ? 'dashboard' : 'onboard')
      } catch (e) {
        if (!cancelled) {
          setNotice({ tone: 'error', text: e.message || 'Failed to load portfolio data.' })
          setScreen('dashboard')
        }
      } finally {
        if (!cancelled) setLoadingData(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [session])

  const persist = async (next) => {
    setHoldings(next)
    if (configured && session) {
      if (!next.length) return
      const payload = next.map((h) => toDbRow(h, session.user.id))
      const { error } = await supabase.from('holdings').upsert(payload)
      if (error) {
        setNotice({ tone: 'error', text: error.message })
      }
    }
  }

  const login = async (provider) => {
    if (!configured) {
      enterPreview()
      setNotice({
        tone: 'info',
        text: 'Supabase environment variables are not configured. Exploring in sample preview mode.',
      })
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    })
    if (error) setNotice({ tone: 'error', text: error.message })
  }

  const enterPreview = () => {
    setIsPreview(true)
    setHoldings(demoHoldings)
    setHistory([])
    setLastUpdated(null)
    setNotice(null)
    setView('all')
    setScreen('dashboard')
  }

  const record = async (list) => {
    const total = list.reduce((s, h) => s + holdingValue(h), 0)
    const investedTotal = list.reduce((s, h) => s + holdingInvested(h), 0)
    const point = {
      value: total,
      invested: investedTotal,
      recorded_at: new Date().toISOString(),
    }
    setHistory((x) => [...x, point])
    if (configured && session) {
      const { error } = await supabase
        .from('portfolio_history')
        .insert({ ...point, user_id: session.user.id })
      if (error) {
        setNotice({ tone: 'warning', text: `Prices synced, but snapshot save failed: ${error.message}` })
      }
    }
  }

  const refresh = async () => {
    if (!holdings.length) {
      setNotice({ tone: 'info', text: 'Add at least one holding to fetch live market prices.' })
      return
    }

    setRefreshing(true)
    setNotice(null)

    try {
      const stocksOnly = holdings.filter((h) => h.type === 'stock' && h.symbol && h.symbol.trim())
      const fundsWithCode = holdings.filter(
        (h) => h.type === 'fund' && isAmfiCode(h.symbol)
      )
      const fundsManual = holdings.filter(
        (h) => h.type === 'fund' && !isAmfiCode(h.symbol)
      )

      let stockQuotes = []
      const stockAttempted = stocksOnly.length
      if (stockAttempted) {
        const results = await Promise.all(
          stocksOnly.map(async (h) => {
            try {
              const r = await fetch(`/api/quote?symbol=${encodeURIComponent(h.symbol.trim())}`)
              const d = await r.json()
              if (!d.price) return null
              return [h.id, Number(d.price)]
            } catch {
              return null
            }
          })
        )
        stockQuotes = results.filter(Boolean)
      }

      const fundResults = await Promise.all(
        fundsWithCode.map(async (h) => {
          try {
            const r = await fetch(
              `https://api.mfapi.in/mf/${encodeURIComponent(String(h.symbol).trim())}/latest`
            )
            const d = await r.json()
            const nav = Number(d?.data?.[0]?.nav)
            if (!nav) return null
            return { id: h.id, nav }
          } catch {
            return null
          }
        })
      )
      const fundQuotes = fundResults.filter(Boolean)

      let matchedManual = 0
      const manualUpgrades = await Promise.all(
        fundsManual.map(async (h) => {
          try {
            const r = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(h.name)}`)
            const list = await r.json()
            const arr = Array.isArray(list) ? list : []
            if (!arr.length) return null
            const directGrowth = arr.find(
              (x) =>
                /direct/i.test(x.schemeName) &&
                /growth/i.test(x.schemeName) &&
                !/idcw|dividend/i.test(x.schemeName)
            )
            const anyGrowth = arr.find(
              (x) => /growth/i.test(x.schemeName) && !/idcw|dividend/i.test(x.schemeName)
            )
            const best = directGrowth || anyGrowth || arr[0]
            const navRes = await fetch(`https://api.mfapi.in/mf/${best.schemeCode}/latest`)
            const navData = await navRes.json()
            const nav = Number(navData?.data?.[0]?.nav)
            if (!nav) return null
            matchedManual++
            return { id: h.id, nav, scheme: String(best.schemeCode) }
          } catch {
            return null
          }
        })
      )
      const upgrades = manualUpgrades.filter(Boolean)

      const map = new Map([...stockQuotes, ...fundQuotes.map((f) => [f.id, f.nav])])
      const upgradeMap = new Map(upgrades.map((u) => [u.id, u]))
      const nowIso = new Date().toISOString()

      const next = holdings.map((h) => {
        if (map.has(h.id)) {
          return { ...h, current_price: map.get(h.id), updated_at: nowIso }
        }
        if (upgradeMap.has(h.id)) {
          const u = upgradeMap.get(h.id)
          return { ...h, current_price: u.nav, symbol: u.scheme, updated_at: nowIso }
        }
        return h
      })

      await persist(next)
      await record(next)

      const stockFailed = stockAttempted - stockQuotes.length
      const fundFailed = fundsWithCode.length - fundQuotes.length
      const parts = []
      if (stockAttempted) parts.push(`${stockQuotes.length} of ${stockAttempted} stock(s)`)
      if (fundsWithCode.length) parts.push(`${fundQuotes.length} of ${fundsWithCode.length} fund NAV(s)`)
      if (matchedManual) parts.push(`${matchedManual} manual fund(s) matched to AMFI`)

      let msg = parts.length
        ? `Refreshed ${parts.join(' · ')}.`
        : 'Nothing to refresh — add a holding first.'
      if (stockFailed > 0) msg += ` ${stockFailed} stock symbol(s) returned no quote.`
      if (fundFailed > 0) msg += ` ${fundFailed} fund(s) returned no NAV.`
      const unmatched = fundsManual.length - matchedManual
      if (unmatched > 0) {
        msg += ` ${unmatched} fund(s) could not be matched by name — re-select via AMFI scheme search.`
      }

      const anyUpdated = stockQuotes.length > 0 || fundQuotes.length > 0 || matchedManual > 0
      const hasWarnings = stockFailed > 0 || fundFailed > 0 || unmatched > 0
      setNotice({
        tone: !anyUpdated && hasWarnings ? 'error' : hasWarnings ? 'warning' : 'success',
        text: msg,
      })
    } catch (e) {
      setNotice({ tone: 'error', text: e.message || 'Quote refresh failed.' })
    } finally {
      setRefreshing(false)
      setLastUpdated(new Date())
    }
  }

  const saveHolding = async (h) => {
    const next = modal?.id
      ? holdings.map((x) => (x.id === h.id ? h : x))
      : [...holdings, { ...h, id: uid() }]
    await persist(next)
    setModal(null)
  }

  const confirmDelete = async (id) => {
    setDeleting(true)
    try {
      if (configured && session && !String(id).startsWith('d')) {
        const { error } = await supabase.from('holdings').delete().eq('id', id)
        if (error) {
          setNotice({ tone: 'error', text: error.message })
          return
        }
      }
      setHoldings((prev) => prev.filter((h) => h.id !== id))
      setDeleteTarget(null)
      setNotice({ tone: 'info', text: 'Holding removed from your ledger.' })
    } finally {
      setDeleting(false)
    }
  }

  const handleLogout = async () => {
    if (configured && session) {
      await supabase.auth.signOut()
    }
    setIsPreview(false)
    setNotice(null)
    setScreen('login')
  }

  return (
    <>
      <CosmicBackdrop variant={screen} />

      {screen === 'login' && (
        <LoginView
          onLogin={login}
          onPreview={enterPreview}
          notice={notice?.text || ''}
        />
      )}

      {screen === 'onboard' && (
        <OnboardView
          initial={holdings.filter((h) => !String(h.id).startsWith('d'))}
          isPreview={isPreview}
          onDone={async (selected) => {
            await persist(selected)
            if (configured && session) {
              const { error } = await supabase
                .from('profiles')
                .upsert({ id: session.user.id, setup_complete: true })
              if (error) {
                setNotice({ tone: 'error', text: error.message })
              }
            }
            setSetupFromDash(false)
            setScreen('dashboard')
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
        <DashboardView
          holdings={holdings}
          history={history}
          view={view}
          onViewChange={setView}
          notice={notice}
          onDismissNotice={() => setNotice(null)}
          refreshing={refreshing}
          loadingData={loadingData}
          lastUpdated={lastUpdated}
          isPreview={isPreview}
          userEmail={session?.user?.email || ''}
          onRefresh={refresh}
          onLogout={handleLogout}
          onEdit={(h) => setModal(h)}
          onDelete={(h) => setDeleteTarget(h)}
          onAdd={() =>
            setModal({
              type: view === 'fund' ? 'fund' : 'stock',
            })
          }
          onOpenSetup={() => {
            setSetupFromDash(true)
            setScreen('onboard')
          }}
        >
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
              onCancel={() => setDeleteTarget(null)}
              onConfirm={confirmDelete}
            />
          )}
        </DashboardView>
      )}
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)

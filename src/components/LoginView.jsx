import React, { useState } from 'react'
import { ArrowRight, CircleAlert, Eye, EyeOff, Lock, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { configured, supabase } from '../supabase'
import { BrandMark } from './BrandMark'

/**
 * Institutional authentication view preserving Supabase Email, Google, and X OAuth flows,
 * plus an explicit read-only/in-memory sample preview entry.
 */
export function LoginView({ onLogin, onPreview, notice }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [localNotice, setLocalNotice] = useState(null)

  const handleEmailAuth = async (e) => {
    e.preventDefault()
    if (!email || !password) {
      setLocalNotice({ tone: 'error', text: 'Please enter both email and password.' })
      return
    }
    if (!configured) {
      setLocalNotice({
        tone: 'info',
        text: 'Supabase environment variables are not configured. Use "Explore Sample Portfolio" below to preview the platform.',
      })
      return
    }

    setLoading(true)
    setLocalNotice(null)

    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        setLocalNotice({
          tone: 'success',
          text: 'Account created. Check your inbox if confirmation is required, or sign in now.',
        })
        setMode('login')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (err) {
      setLocalNotice({ tone: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  const activeNotice = localNotice || (notice ? { tone: 'error', text: notice } : null)

  return (
    <main className="loginPage">
      <header className="loginTopbar">
        <BrandMark />
        <span className="loginTopbar__tag">INDIA · NSE / BSE / AMFI</span>
      </header>

      <div className="loginGrid">
        <section className="loginHero" aria-labelledby="login-heading">
          <span className="eyebrow">PRIVATE FINANCIAL COMMAND CENTER</span>
          <h1 id="login-heading">
            Every rupee.
            <br />
            <em>In its place.</em>
          </h1>
          <p className="loginHero__lead">
            An institutional-grade portfolio ledger engineered for clarity—unifying Indian equities,
            mutual fund SIPs, cost basis, and live valuation telemetry.
          </p>

          <ul className="loginPillars">
            <li>
              <TrendingUp size={16} aria-hidden="true" />
              <div>
                <strong>Unified Equity &amp; SIP Ledger</strong>
                <span>Track NSE/BSE shares and AMFI mutual fund schemes in one precision workspace.</span>
              </div>
            </li>
            <li>
              <ShieldCheck size={16} aria-hidden="true" />
              <div>
                <strong>Capital vs. Valuation Telemetry</strong>
                <span>Every refresh records verified portfolio snapshots with zero fabricated history.</span>
              </div>
            </li>
            <li>
              <Lock size={16} aria-hidden="true" />
              <div>
                <strong>Private Row-Level Security</strong>
                <span>Your holdings and audit history stay isolated under your authenticated account.</span>
              </div>
            </li>
          </ul>

          <div className="loginSeal" aria-hidden="true">
            <span className="loginSeal__rupee">₹</span>
            <span className="loginSeal__meta">LEDGER ALPHA · EST. 2026</span>
          </div>
        </section>

        <section className="loginCard" aria-label="Sign in to Ledger Alpha">
          <div className="segmentedTabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'is-active' : ''}
              onClick={() => {
                setMode('login')
                setLocalNotice(null)
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'is-active' : ''}
              onClick={() => {
                setMode('signup')
                setLocalNotice(null)
              }}
            >
              Create Account
            </button>
          </div>

          <form className="loginForm" onSubmit={handleEmailAuth} noValidate>
            <div className="field">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="passwordInputWrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  className="iconBtn passwordToggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn--gold btn--full" disabled={loading}>
              {loading
                ? 'Authenticating…'
                : mode === 'login'
                  ? 'Sign In to Ledger'
                  : 'Create Ledger Account'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>

          <div className="divider">
            <span>OR CONTINUE WITH</span>
          </div>

          <div className="oauthGroup">
            <button type="button" className="btn btn--oauth" onClick={() => onLogin('google')}>
              <img
                src="https://developers.google.com/identity/images/g-logo.png"
                alt=""
                width="18"
                height="18"
              />
              <span>Continue with Google</span>
            </button>
            <button type="button" className="btn btn--oauth" onClick={() => onLogin('twitter')}>
              <span className="xGlyph" aria-hidden="true">
                𝕏
              </span>
              <span>Continue with X</span>
            </button>
          </div>

          <button type="button" className="btn btn--ghost btn--full previewBtn" onClick={onPreview}>
            <Sparkles size={15} aria-hidden="true" />
            <span>Explore Sample Portfolio</span>
          </button>

          {activeNotice && (
            <div className={`alert alert--${activeNotice.tone}`} role="status" aria-live="polite">
              <CircleAlert size={16} aria-hidden="true" />
              <span>{activeNotice.text}</span>
            </div>
          )}

          <p className="loginTerms">
            By continuing, you agree to manage your own personal investment records. Sample preview
            uses illustrative holdings and does not persist changes.
          </p>
        </section>
      </div>
    </main>
  )
}

import React, { useState } from 'react'
import { ArrowRight, CircleAlert, Eye, EyeOff } from 'lucide-react'
import { configured, supabase } from '../supabase'
import { BrandMark } from './BrandMark'

/**
 * Dramatic hyper-real 8K space login stage pairing an open celestial hero
 * (compact Schwarzschild GR black hole + 3D atmospheric exoplanet) with a
 * sleek frosted-glass sign-in terminal.
 */
export function LoginView({ onLogin, onPreview, notice, telemetry }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [localNotice, setLocalNotice] = useState(null)

  const handleEmailAuth = async (e) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setLocalNotice({ tone: 'error', text: 'Enter both your email and password.' })
      return
    }
    if (mode === 'signup' && password.length < 6) {
      setLocalNotice({ tone: 'error', text: 'Password must be at least 6 characters.' })
      return
    }
    if (!configured) {
      setLocalNotice({
        tone: 'info',
        text: 'Supabase is not configured in this environment. Use "Explore sample portfolio" below.',
      })
      return
    }

    setLoading(true)
    setLocalNotice(null)

    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) throw error
        setLocalNotice({
          tone: 'success',
          text: 'Account created. Check your inbox if confirmation is enabled, then sign in.',
        })
        setMode('login')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
    } catch (err) {
      setLocalNotice({ tone: 'error', text: err?.message || 'Authentication failed. Please retry.' })
    } finally {
      setLoading(false)
    }
  }

  const activeNotice = localNotice || (notice ? { tone: notice.tone || 'error', text: notice.text || notice } : null)
  const tierLabel = telemetry?.tier || '8K'

  return (
    <main className="authPage">
      <header className="authTopbar">
        <BrandMark />
        <div className="authTopbar__badges">
          <span className="spaceBadge">
            <i className="spaceBadge__dot" aria-hidden="true" />
            <span>{tierLabel} 3D Space · Live</span>
          </span>
        </div>
      </header>

      <div className="authGrid">
        <section className="authHero" aria-labelledby="login-heading">
          <span className="spaceKicker">India · NSE / BSE / AMFI</span>
          <h1 id="login-heading">
            Your portfolio,
            <br />
            in deep-space clarity.
          </h1>
          <p className="authTagline">
            Track Indian equities, mutual fund SIPs, and TradingView-exact 50 EMA crossover alerts
            inside a quiet orbital command deck.
          </p>
        </section>

        <section className="glassCard authCard" aria-label="Sign in to Ledger Alpha">
          <div className="glassRim" aria-hidden="true" />
          <div className="authCard__head">
            <span className="kicker">Access</span>
            <h2>Sign in to Ledger Alpha</h2>
          </div>

          <div className="segmented" role="tablist" aria-label="Authentication mode">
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
              Sign in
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
              Create account
            </button>
          </div>

          <form className="authForm" onSubmit={handleEmailAuth} noValidate>
            <div className="field">
              <label htmlFor="login-email">Email</label>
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
              <div className="passwordWrap">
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

            <button type="submit" className="btn btn--primary btn--full" disabled={loading}>
              <span>
                {loading
                  ? 'Signing in…'
                  : mode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </form>

          <div className="divider">
            <span>or</span>
          </div>

          <div className="oauthList">
            <button type="button" className="btn btn--secondary btn--full" onClick={() => onLogin('google')}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
            <button type="button" className="btn btn--secondary btn--full" onClick={() => onLogin('twitter')}>
              <span className="xGlyph" aria-hidden="true">𝕏</span>
              <span>Continue with X</span>
            </button>
          </div>

          <button type="button" className="btn btn--ghost btn--full previewEntryBtn" onClick={onPreview}>
            Explore sample portfolio
          </button>

          {activeNotice && (
            <div className={`banner banner--${activeNotice.tone}`} role="status" aria-live="polite">
              <CircleAlert size={15} aria-hidden="true" />
              <span>{activeNotice.text}</span>
            </div>
          )}

          <p className="authFootNote">
            Private row-level security via Supabase. Sample preview stays local and never saves to a database.
          </p>
        </section>
      </div>

      <footer className="authTelemetry" aria-label="Space render telemetry">
        <div className="authTelemetry__items tnum">
          <span>
            Skybox <strong>{telemetry?.skyRes || '8192×4096'}</strong>
          </span>
          <i aria-hidden="true" />
          <span>
            Accretion <strong>{telemetry?.diskRes || '8192×2048'}</strong>
          </span>
          <i aria-hidden="true" />
          <span>
            Planet <strong>{telemetry?.planetRes || '4096×2048'}</strong>
          </span>
        </div>
        <span>Schwarzschild GR · WebGL 3D</span>
      </footer>
    </main>
  )
}

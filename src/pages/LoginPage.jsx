import { useState, useRef, useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, ArrowRight, AlertCircle } from 'lucide-react'
import { useAuthStore } from '../stores/authStore'
import LoadingSpinner from '../components/shared/LoadingSpinner'

// The escalation ladder is the heart of the product — showing it on the sign-in
// panel says exactly what NexGen does before the user is even inside.
const LADDER = [
  { label: 'Due today', dot: 'bg-blue-400', tone: 'text-blue-100' },
  { label: '3 days overdue', dot: 'bg-yellow-300', tone: 'text-blue-100' },
  { label: '7 days overdue', dot: 'bg-orange-300', tone: 'text-blue-100' },
  { label: 'Final notice', dot: 'bg-red-300', tone: 'text-blue-100' },
]

function BrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-brand-600 lg:flex lg:w-[45%] lg:flex-col lg:justify-between lg:p-12">
      {/* Subtle depth without competing with the content. */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 0%, rgba(255,255,255,0.18), transparent 45%), radial-gradient(circle at 90% 100%, rgba(0,0,0,0.25), transparent 40%)',
        }}
        aria-hidden="true"
      />

      <div className="relative flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
          <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M9 23V9H12.1L20 18.4V9H23V23H19.9L12 13.6V23H9Z" fill="white" />
          </svg>
        </div>
        <span className="text-lg font-semibold text-white">NexGen Systems</span>
      </div>

      <div className="relative">
        <h2 className="max-w-sm text-2xl font-semibold leading-snug text-white">
          Chase every overdue invoice — without lifting a finger.
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-blue-100">
          Automated, tiered reminders across email and SMS, with a full delivery
          and audit trail for every account.
        </p>

        <ul className="mt-8 space-y-3">
          {LADDER.map((step, i) => (
            <li key={step.label} className="flex items-center gap-3">
              <span className={`h-2 w-2 shrink-0 rounded-full ${step.dot}`} />
              <span className={`text-sm ${step.tone}`}>{step.label}</span>
              {i < LADDER.length - 1 && (
                <span className="ml-1 text-blue-200/60" aria-hidden="true">
                  →
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs text-blue-200/80">
        © {new Date().getFullYear()} NexGen Systems. Invoice automation.
      </p>
    </div>
  )
}

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const inputRef = useRef(null)

  const authenticated = useAuthStore((s) => s.authenticated)
  const initializing = useAuthStore((s) => s.initializing)
  const loggingIn = useAuthStore((s) => s.loggingIn)
  const error = useAuthStore((s) => s.error)
  const login = useAuthStore((s) => s.login)

  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/'

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Already signed in (or became so) — send them where they were headed.
  if (!initializing && authenticated) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!password || loggingIn) return
    const result = await login(password)
    if (result.success) {
      navigate(from, { replace: true })
    } else {
      // Keep focus on the field so the user can correct and retry.
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-950">
      <BrandPanel />

      <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-sm animate-fade-in-up">
          {/* Compact mark for mobile, where the brand panel is hidden. */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <path d="M9 23V9H12.1L20 18.4V9H23V23H19.9L12 13.6V23H9Z" fill="currentColor" />
              </svg>
            </div>
            <span className="text-base font-semibold text-gray-900 dark:text-white">
              NexGen Systems
            </span>
          </div>

          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Sign in</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Enter your access password to open the dashboard.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Password
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </span>
                <input
                  ref={inputRef}
                  id="password"
                  name="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? 'login-error' : undefined}
                  className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-600"
                  placeholder="••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                id="login-error"
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-900/30 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!password || loggingIn}
              aria-busy={loggingIn || undefined}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700 active:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loggingIn ? (
                <>
                  <LoadingSpinner size="sm" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

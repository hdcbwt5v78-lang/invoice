import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { useThemeStore } from './stores/themeStore'
import { UNAUTHORIZED_EVENT } from './api/client'
import ToastContainer from './components/shared/Toast'
import LoadingSpinner from './components/shared/LoadingSpinner'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import InvoicesPage from './pages/InvoicesPage'
import AuditPage from './pages/AuditPage'

function BrandMark({ className = 'h-11 w-11' }) {
  return (
    <div
      className={`flex items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm ${className}`}
    >
      <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M9 23V9H12.1L20 18.4V9H23V23H19.9L12 13.6V23H9Z" fill="currentColor" />
      </svg>
    </div>
  )
}

// Shown while the first check-auth request is in flight, so we never flash the
// login screen for an already-signed-in user (or vice versa).
function FullscreenSplash() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 bg-gray-50 dark:bg-gray-950">
      <BrandMark />
      <LoadingSpinner size="md" className="text-gray-400 dark:text-gray-600" label="Loading NexGen" />
    </div>
  )
}

function RequireAuth({ children }) {
  const authenticated = useAuthStore((s) => s.authenticated)
  const initializing = useAuthStore((s) => s.initializing)
  const location = useLocation()

  if (initializing) return <FullscreenSplash />
  if (!authenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return children
}

export default function App() {
  const checkAuth = useAuthStore((s) => s.checkAuth)
  const clearAuth = useAuthStore((s) => s.clearAuth)
  const initTheme = useThemeStore((s) => s.init)
  const navigate = useNavigate()

  // Boot: sync the theme class and resolve the session once.
  useEffect(() => {
    initTheme()
    checkAuth()
  }, [checkAuth, initTheme])

  // Any 401 from the API dispatches UNAUTHORIZED_EVENT (see api/client.js).
  // Clear auth and bounce to the login screen from wherever the user was.
  useEffect(() => {
    const handler = () => {
      clearAuth()
      navigate('/login', { replace: true })
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handler)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handler)
  }, [clearAuth, navigate])

  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/invoices"
          element={
            <RequireAuth>
              <InvoicesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/audit"
          element={
            <RequireAuth>
              <AuditPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastContainer />
    </>
  )
}

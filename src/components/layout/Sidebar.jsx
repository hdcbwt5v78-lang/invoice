import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, FileText, ScrollText, LogOut } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/audit', label: 'Audit Log', icon: ScrollText },
]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 font-bold text-white shadow-sm">
        <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M9 23V9H12.1L20 18.4V9H23V23H19.9L12 13.6V23H9Z" fill="currentColor" />
        </svg>
      </div>
      <div className="hidden min-w-0 lg:block">
        <p className="truncate text-sm font-semibold leading-tight text-gray-900 dark:text-white">
          NexGen Systems
        </p>
        <p className="truncate text-[11px] leading-tight text-gray-500 dark:text-gray-400">
          Invoice Automation
        </p>
      </div>
    </div>
  )
}

function SystemStatus() {
  const error = useInvoiceStore((s) => s.error)
  const online = !error
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-2 py-2 lg:bg-gray-50 lg:dark:bg-gray-800/50">
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span
          className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
            online ? 'animate-ping bg-green-400' : 'bg-red-400'
          }`}
        />
        <span
          className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
            online ? 'bg-green-500' : 'bg-red-500'
          }`}
        />
      </span>
      <span className="hidden text-xs text-gray-500 dark:text-gray-400 lg:block">
        {online ? 'All systems operational' : 'Backend unreachable'}
      </span>
    </div>
  )
}

export default function Sidebar() {
  const navigate = useNavigate()
  const logout = useAuthStore((s) => s.logout)
  const addToast = useToastStore((s) => s.add)

  const handleSignOut = async () => {
    await logout()
    addToast('Signed out', 'info')
    navigate('/login', { replace: true })
  }

  return (
    <aside className="flex h-full w-16 shrink-0 flex-col border-r border-gray-200 bg-white lg:w-64 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex h-16 items-center border-b border-gray-200 px-3 lg:px-5 dark:border-gray-800">
        <Logo />
      </div>

      <nav className="flex-1 space-y-1 px-2 py-4 lg:px-3">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={label}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors lg:px-3 ${
                isActive
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-600/15 dark:text-brand-300'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100'
              }`
            }
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="hidden lg:block">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="space-y-1 border-t border-gray-200 p-2 lg:p-3 dark:border-gray-800">
        <SystemStatus />
        <button
          type="button"
          onClick={handleSignOut}
          title="Sign out"
          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 lg:px-3 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:block">Sign out</span>
        </button>
      </div>
    </aside>
  )
}

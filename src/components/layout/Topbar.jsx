import { useLocation } from 'react-router-dom'
import { Moon, Sun, Play, User } from 'lucide-react'
import { useThemeStore } from '../../stores/themeStore'
import { useRunStore } from '../../stores/runStore'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'
import Button from '../shared/Button'

const TITLES = {
  '/': 'Dashboard',
  '/invoices': 'Invoices',
  '/audit': 'Audit Log',
}

function pageTitle(pathname) {
  return TITLES[pathname] || 'Dashboard'
}

export default function Topbar() {
  const location = useLocation()
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggle)

  const run = useRunStore((s) => s.run)
  const running = useRunStore((s) => s.running)
  const refresh = useInvoiceStore((s) => s.refresh)
  const addToast = useToastStore((s) => s.add)

  const handleRun = async () => {
    const result = await run()
    if (result.success) {
      const { sent, skipped, errors, dryRun } = result.summary
      const prefix = dryRun ? 'Dry run complete' : 'Run complete'
      const type = errors > 0 ? 'danger' : 'success'
      addToast(`${prefix} — sent ${sent}, skipped ${skipped}, ${errors} error${errors === 1 ? '' : 's'}`, type)
      // Reminders may have changed invoice + delivery state.
      refresh()
    } else {
      addToast(result.error || 'Run failed', 'danger')
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-gray-200 bg-white/80 px-4 backdrop-blur-md sm:px-6 dark:border-gray-800 dark:bg-gray-900/80">
      <h1 className="truncate text-lg font-semibold text-gray-900 dark:text-white">
        {pageTitle(location.pathname)}
      </h1>

      <div className="flex items-center gap-2 sm:gap-3">
        <Button
          variant="primary"
          size="md"
          icon={Play}
          loading={running}
          onClick={handleRun}
        >
          <span className="hidden sm:inline">{running ? 'Running…' : 'Run'}</span>
        </Button>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 text-gray-600 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <div
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
          title="Signed in"
          aria-hidden="true"
        >
          <User className="h-5 w-5" />
        </div>
      </div>
    </header>
  )
}

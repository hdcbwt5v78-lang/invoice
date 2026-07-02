import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import StatsRow from '../components/dashboard/StatsRow'
import RunLogPanel from '../components/dashboard/RunLogPanel'
import QuickActions from '../components/dashboard/QuickActions'
import OutstandingChart from '../components/dashboard/OutstandingChart'
import { useInvoiceStore } from '../stores/invoiceStore'

export default function DashboardPage() {
  const fetchData = useInvoiceStore((s) => s.fetch)
  const refresh = useInvoiceStore((s) => s.refresh)
  const refreshing = useInvoiceStore((s) => s.refreshing)
  const loaded = useInvoiceStore((s) => s.loaded)

  // Load once per session; subsequent visits reuse cached data (Run/actions
  // call refresh() to keep it current).
  useEffect(() => {
    if (!loaded) fetchData()
  }, [loaded, fetchData])

  return (
    <AppShell>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Overview</h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            Outstanding balances and the latest reminder activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          disabled={refreshing}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      <div className="space-y-6">
        <StatsRow />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <RunLogPanel />
          </div>
          <div className="xl:col-span-1">
            <QuickActions />
          </div>
        </div>

        <OutstandingChart />
      </div>
    </AppShell>
  )
}

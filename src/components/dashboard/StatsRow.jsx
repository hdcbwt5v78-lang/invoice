import { Wallet, AlertTriangle, Clock, Send } from 'lucide-react'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { formatCurrency } from '../../utils/formatters'

function StatCard({ icon: Icon, label, value, sub, accent, delay }) {
  return (
    <div
      className={`animate-fade-in-up rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 ${delay}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-2 truncate text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
            {value}
          </p>
          {sub && <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">{sub}</p>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-start justify-between">
        <div className="w-full space-y-3">
          <div className="h-3.5 w-24 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-7 w-28 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        </div>
        <div className="h-10 w-10 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800" />
      </div>
    </div>
  )
}

export default function StatsRow() {
  const stats = useInvoiceStore((s) => s.stats)
  const loading = useInvoiceStore((s) => s.loading)

  if (loading && !stats) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    )
  }

  const s = stats || {}
  const cards = [
    {
      icon: Wallet,
      label: 'Outstanding',
      value: formatCurrency(s.total_outstanding ?? 0),
      sub: `${s.total_invoices ?? 0} invoice${s.total_invoices === 1 ? '' : 's'} tracked`,
      accent: 'bg-brand-50 text-brand-600 dark:bg-brand-600/15 dark:text-brand-300',
      delay: '[animation-delay:0ms]',
    },
    {
      icon: AlertTriangle,
      label: 'Overdue amount',
      value: formatCurrency(s.overdue_amount ?? 0),
      sub: 'Past due date',
      accent: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300',
      delay: '[animation-delay:80ms]',
    },
    {
      icon: Clock,
      label: 'Overdue count',
      value: String(s.overdue_count ?? 0),
      sub: 'Invoices needing action',
      accent: 'bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300',
      delay: '[animation-delay:160ms]',
    },
    {
      icon: Send,
      label: 'Reminders today',
      value: String(s.reminders_today ?? 0),
      sub: 'Sent in the last run cycle',
      accent: 'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-300',
      delay: '[animation-delay:240ms]',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <StatCard key={c.label} {...c} />
      ))}
    </div>
  )
}

import { useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts'
import { PieChart as ChartIcon } from 'lucide-react'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useThemeStore } from '../../stores/themeStore'
import { formatCurrency, formatCurrencyCompact } from '../../utils/formatters'
import EmptyState from '../shared/EmptyState'

// Fixed bucket order + bar colour per tier (matches the badge palette).
const BUCKETS = [
  { key: 'due_today', label: 'Due today', color: '#3B82F6' },
  { key: '3_days_overdue', label: '3-day', color: '#EAB308' },
  { key: '7_days_overdue', label: '7-day', color: '#F97316' },
  { key: 'final_notice', label: 'Final', color: '#EF4444' },
  { key: 'snoozed', label: 'Snoozed', color: '#9CA3AF' },
  { key: 'up_to_date', label: 'Up to date', color: '#10B981' },
]

function bucketFor(invoice) {
  if (invoice.snooze_until) return 'snoozed'
  if (!invoice.applicable_tier) return 'up_to_date'
  return BUCKETS.some((b) => b.key === invoice.applicable_tier)
    ? invoice.applicable_tier
    : 'up_to_date'
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-gray-700 dark:bg-gray-900">
      <p className="font-semibold text-gray-900 dark:text-white">{point.label}</p>
      <p className="mt-0.5 text-gray-500 dark:text-gray-400">
        {formatCurrency(point.amount)} · {point.count} invoice{point.count === 1 ? '' : 's'}
      </p>
    </div>
  )
}

export default function OutstandingChart() {
  const invoices = useInvoiceStore((s) => s.invoices)
  const loading = useInvoiceStore((s) => s.loading)
  const theme = useThemeStore((s) => s.theme)

  const data = useMemo(() => {
    const totals = Object.fromEntries(BUCKETS.map((b) => [b.key, { amount: 0, count: 0 }]))
    for (const inv of invoices) {
      const bucket = bucketFor(inv)
      totals[bucket].amount += Number(inv.amount_due_raw) || 0
      totals[bucket].count += 1
    }
    return BUCKETS.map((b) => ({
      label: b.label,
      color: b.color,
      amount: Math.round(totals[b.key].amount * 100) / 100,
      count: totals[b.key].count,
    }))
  }, [invoices])

  const hasData = data.some((d) => d.amount > 0 || d.count > 0)
  const gridColor = theme === 'dark' ? '#1f2937' : '#f1f5f9'
  const axisColor = theme === 'dark' ? '#9ca3af' : '#6b7280'

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Outstanding by stage</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Where the money sits across the reminder pipeline.
        </p>
      </div>

      {loading && invoices.length === 0 ? (
        <div className="h-64 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
      ) : !hasData ? (
        <EmptyState
          icon={ChartIcon}
          title="Nothing to chart yet"
          description="Once invoices are tracked, their totals will break down here by stage."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={gridColor} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 12 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCurrencyCompact(v)}
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: gridColor, opacity: 0.4 }} />
              <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={64}>
                {data.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

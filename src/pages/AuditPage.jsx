import { useEffect, useMemo, useState } from 'react'
import { Download, ScrollText, SearchX, RefreshCw, Mail, MessageSquare } from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import Badge from '../components/shared/Badge'
import Button from '../components/shared/Button'
import EmptyState from '../components/shared/EmptyState'
import LoadingSpinner from '../components/shared/LoadingSpinner'
import { api } from '../api/client'
import { useToastStore } from '../stores/toastStore'
import { getActionVariant, getStatusVariant, humanizeAction } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

const COLUMNS = [
  'Timestamp',
  'Run ID',
  'Actor',
  'Action',
  'Invoice #',
  'Tier',
  'Channel',
  'Status',
  'Detail',
]

const get = (entry, key) => entry[key] ?? entry[key.toLowerCase()] ?? ''

function toCsv(rows) {
  const header = ['Timestamp', 'Run ID', 'Actor', 'Action', 'Invoice Number', 'Tier', 'Channel', 'Recipient', 'Status', 'Detail']
  const escape = (v) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [header.join(',')]
  for (const e of rows) {
    lines.push(
      [
        get(e, 'Timestamp'),
        get(e, 'Run ID'),
        get(e, 'Actor'),
        get(e, 'Action'),
        get(e, 'Invoice Number'),
        get(e, 'Tier'),
        get(e, 'Channel'),
        get(e, 'Recipient'),
        get(e, 'Status'),
        get(e, 'Detail'),
      ]
        .map(escape)
        .join(','),
    )
  }
  return lines.join('\n')
}

function ChannelCell({ channel }) {
  const c = String(channel || '').toLowerCase()
  if (!c) return <span className="text-gray-400 dark:text-gray-600">—</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
      {c === 'email' ? (
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      ) : c === 'sms' ? (
        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
      ) : null}
      <span className="capitalize">{c}</span>
    </span>
  )
}

function selectClass() {
  return 'appearance-none rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm text-gray-700 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200'
}

export default function AuditPage() {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const addToast = useToastStore((s) => s.add)

  const [actionFilter, setActionFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.getAudit()
      setEntries(Array.isArray(data?.entries) ? data.entries : [])
    } catch (err) {
      setError(err?.message || 'Could not load the audit log')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // Distinct values for the filter dropdowns.
  const actionTypes = useMemo(
    () => Array.from(new Set(entries.map((e) => get(e, 'Action')).filter(Boolean))).sort(),
    [entries],
  )
  const statusTypes = useMemo(
    () => Array.from(new Set(entries.map((e) => get(e, 'Status')).filter(Boolean))).sort(),
    [entries],
  )

  const filtered = useMemo(() => {
    const rows = entries.filter((e) => {
      if (actionFilter !== 'all' && get(e, 'Action') !== actionFilter) return false
      if (statusFilter !== 'all' && get(e, 'Status') !== statusFilter) return false

      const ts = get(e, 'Timestamp')
      if (from || to) {
        const day = ts ? String(ts).slice(0, 10) : ''
        if (from && day < from) return false
        if (to && day > to) return false
      }
      return true
    })
    // Newest first.
    return rows.sort(
      (a, b) =>
        new Date(get(b, 'Timestamp') || 0).getTime() -
        new Date(get(a, 'Timestamp') || 0).getTime(),
    )
  }, [entries, actionFilter, statusFilter, from, to])

  const hasFilters =
    actionFilter !== 'all' || statusFilter !== 'all' || from !== '' || to !== ''
  const clearFilters = () => {
    setActionFilter('all')
    setStatusFilter('all')
    setFrom('')
    setTo('')
  }

  const exportCsv = () => {
    if (filtered.length === 0) {
      addToast('Nothing to export for the current filters', 'info')
      return
    }
    const csv = toCsv(filtered)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nexgen-audit-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    addToast(`Exported ${filtered.length} row${filtered.length === 1 ? '' : 's'}`, 'success')
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Audit log</h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {filtered.length} of {entries.length} event{entries.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Button icon={Download} variant="secondary" onClick={exportCsv}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <div>
          <label htmlFor="audit-action" className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">
            Action
          </label>
          <select
            id="audit-action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className={selectClass()}
          >
            <option value="all">All actions</option>
            {actionTypes.map((a) => (
              <option key={a} value={a}>
                {humanizeAction(a)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-status" className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">
            Status
          </label>
          <select
            id="audit-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={selectClass()}
          >
            <option value="all">All statuses</option>
            {statusTypes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-from" className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">
            From
          </label>
          <input
            id="audit-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          />
        </div>

        <div>
          <label htmlFor="audit-to" className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">
            To
          </label>
          <input
            id="audit-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          />
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="h-9 rounded-lg px-3 text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <LoadingSpinner size="md" label="Loading audit log" />
          </div>
        ) : error ? (
          <EmptyState icon={ScrollText} title="Couldn’t load the audit log" description={error} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No audit events yet"
            description="Once reminders run, every action will be recorded here."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No matching events"
            description="No audit events match your current filters."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800">
                  {COLUMNS.map((c) => (
                    <th
                      key={c}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {filtered.map((e, i) => {
                  const action = get(e, 'Action')
                  const stat = get(e, 'Status')
                  const tier = get(e, 'Tier')
                  return (
                    <tr
                      key={`${get(e, 'Run ID')}-${i}`}
                      className="align-top transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                        {formatDateTime(get(e, 'Timestamp'))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                          {get(e, 'Run ID') || '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs capitalize text-gray-600 dark:text-gray-300">
                        {get(e, 'Actor') || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {action ? (
                          <Badge variant={getActionVariant(action)}>{humanizeAction(action)}</Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-gray-700 dark:text-gray-200">
                        {get(e, 'Invoice Number') || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                        {tier ? tier.replace(/_/g, ' ') : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <ChannelCell channel={get(e, 'Channel')} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {stat ? <Badge variant={getStatusVariant(stat)}>{stat}</Badge> : '—'}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                        <span className="line-clamp-2 break-words">{get(e, 'Detail') || '—'}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  )
}

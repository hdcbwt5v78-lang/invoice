import { useEffect, useMemo, useState } from 'react'
import { Plus, FileText, SearchX, RefreshCw } from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import InvoiceFilters from '../components/invoices/InvoiceFilters'
import InvoiceTable from '../components/invoices/InvoiceTable'
import EmptyState from '../components/shared/EmptyState'
import Button from '../components/shared/Button'
import SnoozeModal from '../components/modals/SnoozeModal'
import PaymentModal from '../components/modals/PaymentModal'
import AIModal from '../components/modals/AIModal'
import HistoryModal from '../components/modals/HistoryModal'
import AddInvoiceModal from '../components/modals/AddInvoiceModal'
import { useInvoiceStore } from '../stores/invoiceStore'
import { formatCurrency } from '../utils/formatters'

const CLOSED = { type: null, invoice: null }

function matchesStatus(inv, status) {
  const days = Number(inv.days_overdue)
  switch (status) {
    case 'overdue':
      return days > 0
    case 'due_today':
      return days === 0
    case 'snoozed':
      return Boolean(inv.snooze_until)
    default:
      return true
  }
}

function sortInvoices(list, sort) {
  const copy = [...list]
  switch (sort) {
    case 'amount':
      return copy.sort(
        (a, b) => (Number(b.amount_due_raw) || 0) - (Number(a.amount_due_raw) || 0),
      )
    case 'due_date':
      return copy.sort(
        (a, b) => new Date(a.due_date || 0).getTime() - new Date(b.due_date || 0).getTime(),
      )
    case 'days_overdue':
    default:
      return copy.sort((a, b) => (Number(b.days_overdue) || 0) - (Number(a.days_overdue) || 0))
  }
}

export default function InvoicesPage() {
  const invoices = useInvoiceStore((s) => s.invoices)
  const loading = useInvoiceStore((s) => s.loading)
  const loaded = useInvoiceStore((s) => s.loaded)
  const refreshing = useInvoiceStore((s) => s.refreshing)
  const fetchData = useInvoiceStore((s) => s.fetch)
  const refresh = useInvoiceStore((s) => s.refresh)

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('days_overdue')
  const [modal, setModal] = useState(CLOSED)

  useEffect(() => {
    if (!loaded) fetchData()
  }, [loaded, fetchData])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const byQuery = invoices.filter((inv) => {
      if (!q) return true
      return (
        String(inv.invoice_number || '').toLowerCase().includes(q) ||
        String(inv.client_name || '').toLowerCase().includes(q)
      )
    })
    const byStatus = byQuery.filter((inv) => matchesStatus(inv, status))
    return sortInvoices(byStatus, sort)
  }, [invoices, search, status, sort])

  const outstanding = useMemo(
    () => invoices.reduce((sum, inv) => sum + (Number(inv.amount_due_raw) || 0), 0),
    [invoices],
  )

  const openModal = (type, invoice) => setModal({ type, invoice })
  const closeModal = () => setModal(CLOSED)

  const hasFilters = search.trim() !== '' || status !== 'all'
  const clearFilters = () => {
    setSearch('')
    setStatus('all')
  }

  const showSkeleton = loading && invoices.length === 0

  return (
    <AppShell>
      {/* Page header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">All invoices</h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {invoices.length} invoice{invoices.length === 1 ? '' : 's'} ·{' '}
            <span className="tabular-nums">{formatCurrency(outstanding)}</span> outstanding
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Button icon={Plus} onClick={() => openModal('add', null)}>
            Add invoice
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <InvoiceFilters
          search={search}
          onSearch={setSearch}
          status={status}
          onStatus={setStatus}
          sort={sort}
          onSort={setSort}
        />

        {showSkeleton ? (
          <InvoiceTable loading />
        ) : invoices.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <EmptyState
              icon={FileText}
              title="No invoices yet"
              description="Add your first invoice to start sending automated, tiered reminders."
              action={
                <Button icon={Plus} onClick={() => openModal('add', null)}>
                  Add invoice
                </Button>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <EmptyState
              icon={SearchX}
              title="No matching invoices"
              description="No invoices match your current search and filters."
              action={
                <Button variant="secondary" onClick={clearFilters} disabled={!hasFilters}>
                  Clear filters
                </Button>
              }
            />
          </div>
        ) : (
          <InvoiceTable invoices={filtered} onAction={openModal} />
        )}
      </div>

      {/* Modals — a single active modal at a time */}
      <HistoryModal
        open={modal.type === 'history'}
        onClose={closeModal}
        invoice={modal.invoice}
      />
      <SnoozeModal open={modal.type === 'snooze'} onClose={closeModal} invoice={modal.invoice} />
      <PaymentModal open={modal.type === 'payment'} onClose={closeModal} invoice={modal.invoice} />
      <AIModal open={modal.type === 'ai'} onClose={closeModal} invoice={modal.invoice} />
      <AddInvoiceModal open={modal.type === 'add'} onClose={closeModal} />
    </AppShell>
  )
}

import { useState, useEffect } from 'react'
import { CalendarClock } from 'lucide-react'
import Modal from '../shared/Modal'
import Button from '../shared/Button'
import { api } from '../../api/client'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'
import { formatDate, toInputDate } from '../../utils/formatters'

function tomorrowISO() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return toInputDate(d)
}

export default function SnoozeModal({ open, onClose, invoice, onDone }) {
  const [date, setDate] = useState('')
  const [saving, setSaving] = useState(false)
  const refresh = useInvoiceStore((s) => s.refresh)
  const patchInvoice = useInvoiceStore((s) => s.patchInvoice)
  const addToast = useToastStore((s) => s.add)

  const minDate = tomorrowISO()

  useEffect(() => {
    if (open) setDate(invoice?.snooze_until ? toInputDate(invoice.snooze_until) : '')
  }, [open, invoice])

  if (!invoice) return null

  const save = async (snoozeUntil) => {
    setSaving(true)
    try {
      await api.snooze(invoice.row_index, invoice.invoice_number, snoozeUntil)
      patchInvoice(invoice.row_index, { snooze_until: snoozeUntil || '' })
      addToast(
        snoozeUntil
          ? `${invoice.invoice_number} snoozed until ${formatDate(snoozeUntil)}`
          : `${invoice.invoice_number} un-snoozed`,
        'success',
      )
      refresh()
      onDone?.()
      onClose()
    } catch (err) {
      addToast(err?.message || 'Could not update snooze', 'danger')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Snooze reminders"
      description={`Pause automated reminders for ${invoice.invoice_number} — ${invoice.client_name}.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={CalendarClock}
            loading={saving}
            disabled={!date}
            onClick={() => save(date)}
          >
            Snooze
          </Button>
        </>
      }
    >
      <label
        htmlFor="snooze-date"
        className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        Snooze until
      </label>
      <input
        id="snooze-date"
        type="date"
        min={minDate}
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="w-full rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:bg-white dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:focus:bg-gray-800"
      />
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        No reminders will be sent before this date. Earliest is {formatDate(minDate)}.
      </p>

      {invoice.snooze_until && (
        <div className="mt-4 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Currently snoozed until {formatDate(invoice.snooze_until)}
          </span>
          <button
            type="button"
            onClick={() => save('')}
            disabled={saving}
            className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:opacity-60 dark:text-brand-400"
          >
            Clear snooze
          </button>
        </div>
      )}
    </Modal>
  )
}

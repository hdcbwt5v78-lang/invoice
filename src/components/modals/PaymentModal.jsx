import { useState, useEffect } from 'react'
import { CheckCircle2 } from 'lucide-react'
import Modal from '../shared/Modal'
import Button from '../shared/Button'
import { api } from '../../api/client'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'
import { formatCurrency } from '../../utils/formatters'

export default function PaymentModal({ open, onClose, invoice, onDone }) {
  const [sendConfirmation, setSendConfirmation] = useState(true)
  const [saving, setSaving] = useState(false)
  const refresh = useInvoiceStore((s) => s.refresh)
  const addToast = useToastStore((s) => s.add)

  useEffect(() => {
    if (open) setSendConfirmation(Boolean(invoice?.client_email))
  }, [open, invoice])

  if (!invoice) return null

  const confirm = async () => {
    setSaving(true)
    try {
      await api.markPaid(invoice.row_index, invoice.invoice_number)

      let confirmationNote = ''
      if (sendConfirmation && invoice.client_email) {
        try {
          await api.paymentConfirmed(invoice)
          confirmationNote = ' · confirmation emailed'
        } catch {
          confirmationNote = ' · confirmation email failed'
        }
      }

      addToast(`${invoice.invoice_number} marked as paid${confirmationNote}`, 'success')
      refresh()
      onDone?.()
      onClose()
    } catch (err) {
      addToast(err?.message || 'Could not mark as paid', 'danger')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mark invoice as paid"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" icon={CheckCircle2} loading={saving} onClick={confirm}>
            Mark as paid
          </Button>
        </>
      }
    >
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/40">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-900 dark:text-white">
            {invoice.invoice_number}
          </span>
          <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {formatCurrency(invoice.amount_due_raw ?? invoice.amount_due)}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{invoice.client_name}</p>
      </div>

      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={sendConfirmation}
          disabled={!invoice.client_email}
          onChange={(e) => setSendConfirmation(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700"
        />
        <span className="text-sm text-gray-700 dark:text-gray-300">
          Send a payment confirmation email
          {invoice.client_email ? (
            <span className="block text-xs text-gray-400 dark:text-gray-500">
              to {invoice.client_email}
            </span>
          ) : (
            <span className="block text-xs text-gray-400 dark:text-gray-500">
              No email on file for this client
            </span>
          )}
        </span>
      </label>
    </Modal>
  )
}

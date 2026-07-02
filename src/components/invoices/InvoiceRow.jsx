import { useState } from 'react'
import { Check, Send, Clock, Sparkles } from 'lucide-react'
import Badge from '../shared/Badge'
import LoadingSpinner from '../shared/LoadingSpinner'
import { api } from '../../api/client'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'
import {
  getTierConfig,
  getDeliveryBadge,
  AI_MIN_DAYS_OVERDUE,
} from '../../utils/constants'
import { formatCurrency, formatDate, formatDateShort, overdueLabel } from '../../utils/formatters'

function IconAction({ icon: Icon, label, onClick, loading, disabled, tone = 'default' }) {
  const tones = {
    default:
      'text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100',
    success:
      'text-gray-500 hover:bg-green-50 hover:text-green-700 dark:text-gray-400 dark:hover:bg-green-900/30 dark:hover:text-green-300',
    brand:
      'text-gray-500 hover:bg-brand-50 hover:text-brand-700 dark:text-gray-400 dark:hover:bg-brand-600/15 dark:hover:text-brand-300',
    ai: 'text-gray-500 hover:bg-violet-50 hover:text-violet-700 dark:text-gray-400 dark:hover:bg-violet-900/30 dark:hover:text-violet-300',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      title={label}
      aria-label={label}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]}`}
    >
      {loading ? (
        <LoadingSpinner size="xs" />
      ) : (
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span className="hidden 2xl:inline">{label}</span>
    </button>
  )
}

export default function InvoiceRow({ invoice, onAction }) {
  const [sending, setSending] = useState(false)
  const delivery = useInvoiceStore((s) => s.statuses[invoice.invoice_number])
  const refresh = useInvoiceStore((s) => s.refresh)
  const addToast = useToastStore((s) => s.add)

  const isSnoozed = Boolean(invoice.snooze_until)
  const tier = getTierConfig(invoice.applicable_tier)
  const days = Number(invoice.days_overdue)
  const showAi = !Number.isNaN(days) && days >= AI_MIN_DAYS_OVERDUE

  const emailBadge = getDeliveryBadge(delivery?.email?.action)
  const smsBadge = getDeliveryBadge(delivery?.sms?.action)
  const hasDelivery = emailBadge || smsBadge

  const handleSend = async () => {
    setSending(true)
    try {
      const data = await api.sendClient(invoice)
      addToast(
        data?.message || `Reminder sent to ${invoice.client_name}`,
        data?.success === false ? 'danger' : 'success',
      )
      refresh()
    } catch (err) {
      addToast(err?.message || 'Could not send reminder', 'danger')
    } finally {
      setSending(false)
    }
  }

  return (
    <tr className={`group transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40 ${isSnoozed ? 'opacity-60' : ''}`}>
      {/* Invoice # */}
      <td className="whitespace-nowrap px-4 py-3">
        <button
          type="button"
          onClick={() => onAction('history', invoice)}
          className="rounded text-sm font-semibold text-brand-600 hover:text-brand-700 hover:underline dark:text-brand-400"
        >
          {invoice.invoice_number}
        </button>
      </td>

      {/* Client */}
      <td className="px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
            {invoice.client_name}
          </p>
          {invoice.client_email && (
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">
              {invoice.client_email}
            </p>
          )}
        </div>
      </td>

      {/* Amount */}
      <td className="whitespace-nowrap px-4 py-3 text-right">
        <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
          {formatCurrency(invoice.amount_due_raw ?? invoice.amount_due)}
        </span>
      </td>

      {/* Due date */}
      <td className="whitespace-nowrap px-4 py-3">
        <p className="text-sm text-gray-700 dark:text-gray-300">
          {invoice.due_date_friendly || formatDate(invoice.due_date)}
        </p>
        {days > 0 && (
          <p className="text-xs text-red-600 dark:text-red-400">{overdueLabel(days)}</p>
        )}
      </td>

      {/* Status */}
      <td className="whitespace-nowrap px-4 py-3">
        {isSnoozed ? (
          <Badge variant="muted">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Snoozed until {formatDateShort(invoice.snooze_until)}
          </Badge>
        ) : (
          <Badge variant={tier.variant}>{tier.label}</Badge>
        )}
      </td>

      {/* Delivery */}
      <td className="whitespace-nowrap px-4 py-3">
        {hasDelivery ? (
          <div className="flex flex-wrap gap-1">
            {emailBadge && <Badge variant={emailBadge.variant}>{emailBadge.label}</Badge>}
            {smsBadge && <Badge variant={smsBadge.variant}>{smsBadge.label}</Badge>}
          </div>
        ) : (
          <span className="text-xs text-gray-400 dark:text-gray-600">No sends yet</span>
        )}
      </td>

      {/* Actions */}
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex items-center justify-end gap-0.5">
          <IconAction
            icon={Check}
            label="Paid"
            tone="success"
            onClick={() => onAction('payment', invoice)}
          />
          <IconAction
            icon={Send}
            label="Send"
            tone="brand"
            loading={sending}
            onClick={handleSend}
          />
          <IconAction
            icon={Clock}
            label="Snooze"
            onClick={() => onAction('snooze', invoice)}
          />
          {showAi && (
            <IconAction
              icon={Sparkles}
              label="AI"
              tone="ai"
              onClick={() => onAction('ai', invoice)}
            />
          )}
        </div>
      </td>
    </tr>
  )
}

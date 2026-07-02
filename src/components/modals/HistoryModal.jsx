import { useState, useEffect } from 'react'
import { Mail, MessageSquare, Activity, History } from 'lucide-react'
import Modal from '../shared/Modal'
import Badge from '../shared/Badge'
import LoadingSpinner from '../shared/LoadingSpinner'
import EmptyState from '../shared/EmptyState'
import { api } from '../../api/client'
import {
  getActionVariant,
  getStatusVariant,
  humanizeAction,
} from '../../utils/constants'
import { formatDateTime } from '../../utils/formatters'

function ChannelIcon({ channel }) {
  const c = String(channel || '').toLowerCase()
  if (c === 'email') return <Mail className="h-3.5 w-3.5" aria-hidden="true" />
  if (c === 'sms') return <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
  return <Activity className="h-3.5 w-3.5" aria-hidden="true" />
}

function TimelineEntry({ entry, isLast }) {
  const action = entry.Action || entry.action || ''
  const status = entry.Status || entry.status || ''
  const channel = entry.Channel || entry.channel || ''
  const detail = entry.Detail || entry.detail || ''
  const recipient = entry.Recipient || entry.recipient || ''
  const timestamp = entry.Timestamp || entry.timestamp || ''

  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {/* Connector line */}
      {!isLast && (
        <span
          className="absolute left-[11px] top-6 h-full w-px bg-gray-200 dark:bg-gray-800"
          aria-hidden="true"
        />
      )}
      <span className="relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        <ChannelIcon channel={channel} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={getActionVariant(action)}>{humanizeAction(action)}</Badge>
          {status && <Badge variant={getStatusVariant(status)}>{status}</Badge>}
        </div>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {formatDateTime(timestamp)}
          {recipient && <> · {recipient}</>}
        </p>
        {detail && (
          <p className="mt-1 break-words text-xs text-gray-600 dark:text-gray-300">{detail}</p>
        )}
      </div>
    </li>
  )
}

export default function HistoryModal({ open, onClose, invoice }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open || !invoice) return
    let cancelled = false

    setLoading(true)
    setError(null)
    api
      .getAuditFor(invoice.invoice_number)
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data?.entries) ? [...data.entries] : []
        // Oldest at top for a readable chronological timeline.
        list.sort((a, b) => {
          const ta = new Date(a.Timestamp || a.timestamp || 0).getTime()
          const tb = new Date(b.Timestamp || b.timestamp || 0).getTime()
          return ta - tb
        })
        setEntries(list)
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not load history')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, invoice])

  if (!invoice) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`History — ${invoice.invoice_number}`}
      description={`${invoice.client_name} · every action taken on this invoice.`}
      size="lg"
    >
      <div className="max-h-[60vh] overflow-y-auto scrollbar-thin pr-1">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-gray-400">
            <LoadingSpinner size="md" label="Loading history" />
          </div>
        ) : error ? (
          <EmptyState
            icon={History}
            title="Couldn’t load history"
            description={error}
          />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={History}
            title="No activity yet"
            description="Reminders, sends and payment updates for this invoice will appear here."
          />
        ) : (
          <ul className="mt-1">
            {entries.map((entry, i) => (
              <TimelineEntry
                key={`${entry['Run ID'] || entry.run_id || i}-${i}`}
                entry={entry}
                isLast={i === entries.length - 1}
              />
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

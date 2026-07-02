import { useState, useEffect } from 'react'
import {
  Sparkles,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ArrowLeft,
  AlertTriangle,
} from 'lucide-react'
import Modal from '../shared/Modal'
import Button from '../shared/Button'
import LoadingSpinner from '../shared/LoadingSpinner'
import { api } from '../../api/client'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'
import { SMS_MAX, EMAIL_SUBJECT_MAX } from '../../utils/constants'
import { formatPhone } from '../../utils/formatters'

function CharCounter({ value, max }) {
  const len = value.length
  const over = len > max
  const near = len > max * 0.9
  return (
    <span
      className={`text-xs tabular-nums ${
        over
          ? 'text-red-600 dark:text-red-400'
          : near
            ? 'text-orange-600 dark:text-orange-400'
            : 'text-gray-400 dark:text-gray-500'
      }`}
    >
      {len}/{max}
    </span>
  )
}

function ChannelToggle({ channel, onChange, disabled }) {
  const options = [
    { value: 'email', label: 'Email', icon: Mail },
    { value: 'sms', label: 'SMS', icon: MessageSquare },
  ]
  return (
    <div
      role="group"
      aria-label="Channel"
      className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5 dark:border-gray-700 dark:bg-gray-900"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = channel === value
        return (
          <button
            key={value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(value)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
              active
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        )
      })}
    </div>
  )
}

const textAreaClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-600'

export default function AIModal({ open, onClose, invoice, onDone }) {
  const [channel, setChannel] = useState('email')
  const [extraContext, setExtraContext] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [hasDraft, setHasDraft] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [sending, setSending] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const refresh = useInvoiceStore((s) => s.refresh)
  const addToast = useToastStore((s) => s.add)

  // Reset everything each time the modal opens.
  useEffect(() => {
    if (open) {
      setChannel('email')
      setExtraContext('')
      setSubject('')
      setBody('')
      setHasDraft(false)
      setGenerating(false)
      setSending(false)
      setConfirming(false)
    }
  }, [open])

  if (!invoice) return null

  const isEmail = channel === 'email'
  const recipient = isEmail ? invoice.client_email : invoice.client_phone
  const recipientMissing = !recipient
  const bodyOverLimit = !isEmail && body.length > SMS_MAX
  const canSend = hasDraft && body.trim() && !recipientMissing && !bodyOverLimit

  // Switching channel invalidates the current draft.
  const changeChannel = (next) => {
    if (next === channel) return
    setChannel(next)
    setSubject('')
    setBody('')
    setHasDraft(false)
    setConfirming(false)
  }

  const generate = async () => {
    setGenerating(true)
    try {
      const data = await api.generateFollowup(invoice.row_index, channel, extraContext.trim())
      const draft = data?.draft || {}
      setSubject(isEmail ? (draft.subject || '').slice(0, EMAIL_SUBJECT_MAX) : '')
      setBody(draft.body || '')
      setHasDraft(true)
    } catch (err) {
      addToast(err?.message || 'Could not generate a draft', 'danger')
    } finally {
      setGenerating(false)
    }
  }

  const send = async () => {
    setSending(true)
    try {
      const data = await api.sendCustom(
        invoice.row_index,
        channel,
        isEmail ? subject.trim() : undefined,
        body.trim(),
      )
      addToast(
        data?.message ||
          `${isEmail ? 'Email' : 'SMS'} sent to ${invoice.client_name}`,
        data?.success === false ? 'danger' : 'success',
      )
      refresh()
      onDone?.()
      onClose()
    } catch (err) {
      addToast(err?.message || 'Could not send message', 'danger')
    } finally {
      setSending(false)
    }
  }

  // ---- Confirmation step ----------------------------------------------------
  if (confirming) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Confirm send"
        description="Review the final message before it goes out."
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              icon={ArrowLeft}
              onClick={() => setConfirming(false)}
              disabled={sending}
            >
              Back
            </Button>
            <Button variant="primary" icon={Send} loading={sending} onClick={send}>
              Send now
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-sm dark:bg-gray-800/50">
            {isEmail ? (
              <Mail className="h-4 w-4 text-gray-400" aria-hidden="true" />
            ) : (
              <MessageSquare className="h-4 w-4 text-gray-400" aria-hidden="true" />
            )}
            <span className="text-gray-500 dark:text-gray-400">To</span>
            <span className="font-medium text-gray-900 dark:text-white">
              {isEmail ? recipient : formatPhone(recipient)}
            </span>
          </div>

          {isEmail && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
                Subject
              </p>
              <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                {subject || <span className="italic text-gray-400">No subject</span>}
              </p>
            </div>
          )}

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">
              Message
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200">
              {body}
            </p>
          </div>
        </div>
      </Modal>
    )
  }

  // ---- Compose step ---------------------------------------------------------
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI follow-up"
      description={`Draft a reminder for ${invoice.invoice_number} — ${invoice.client_name}.`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={generating || sending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={Send}
            disabled={!canSend}
            onClick={() => setConfirming(true)}
          >
            Review &amp; send
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label
              htmlFor="ai-context"
              className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Extra context <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              id="ai-context"
              rows={2}
              value={extraContext}
              onChange={(e) => setExtraContext(e.target.value)}
              placeholder="e.g. spoke to their accountant last week, chasing since May"
              className={textAreaClass}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ChannelToggle channel={channel} onChange={changeChannel} disabled={generating} />
          <Button
            variant={hasDraft ? 'secondary' : 'primary'}
            size="sm"
            icon={hasDraft ? RefreshCw : Sparkles}
            loading={generating}
            onClick={generate}
          >
            {hasDraft ? 'Regenerate' : 'Generate draft'}
          </Button>
        </div>

        {recipientMissing && (
          <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2.5 text-sm text-orange-700 dark:border-orange-900 dark:bg-orange-900/30 dark:text-orange-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              No {isEmail ? 'email address' : 'phone number'} on file for this client — add one
              before sending {isEmail ? 'an email' : 'an SMS'}.
            </span>
          </div>
        )}

        {/* Draft area */}
        <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-gray-800/30">
          {generating ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <LoadingSpinner size="md" className="text-brand-500" />
              <p className="text-sm text-gray-500 dark:text-gray-400">Drafting your reminder…</p>
            </div>
          ) : !hasDraft ? (
            <div className="py-8 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-gray-300 dark:text-gray-600" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                No draft yet
              </p>
              <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
                Add any context, pick a channel, then generate a draft you can edit.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {isEmail && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="ai-subject"
                      className="text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Subject
                    </label>
                    <CharCounter value={subject} max={EMAIL_SUBJECT_MAX} />
                  </div>
                  <input
                    id="ai-subject"
                    type="text"
                    maxLength={EMAIL_SUBJECT_MAX}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                  />
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="ai-body"
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Message
                  </label>
                  {!isEmail && <CharCounter value={body} max={SMS_MAX} />}
                </div>
                <textarea
                  id="ai-body"
                  rows={isEmail ? 8 : 4}
                  maxLength={isEmail ? undefined : SMS_MAX}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className={textAreaClass}
                />
                {!isEmail && (
                  <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                    SMS messages are capped at {SMS_MAX} characters.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

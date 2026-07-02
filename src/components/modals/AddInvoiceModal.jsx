import { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import Modal from '../shared/Modal'
import Button from '../shared/Button'
import { api } from '../../api/client'
import { useInvoiceStore } from '../../stores/invoiceStore'
import { useToastStore } from '../../stores/toastStore'

const EMPTY = {
  invoice_number: '',
  client_name: '',
  client_email: '',
  client_phone: '',
  amount: '',
  due_date: '',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^\+?[\d\s()-]{6,}$/

function validate(form) {
  const errors = {}
  if (!form.invoice_number.trim()) errors.invoice_number = 'Invoice number is required.'
  if (!form.client_name.trim()) errors.client_name = 'Client name is required.'

  if (form.client_email && !EMAIL_RE.test(form.client_email.trim())) {
    errors.client_email = 'Enter a valid email address.'
  }
  if (form.client_phone && !PHONE_RE.test(form.client_phone.trim())) {
    errors.client_phone = 'Enter a valid phone number.'
  }
  if (!form.client_email.trim() && !form.client_phone.trim()) {
    errors.client_email = 'Add an email or phone so reminders can be delivered.'
  }

  const amount = parseFloat(form.amount)
  if (!form.amount.trim() || Number.isNaN(amount) || amount <= 0) {
    errors.amount = 'Enter an amount greater than zero.'
  }
  if (!form.due_date) errors.due_date = 'Due date is required.'

  return errors
}

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">{hint}</p>
      ) : null}
    </div>
  )
}

const inputClass =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-600'

export default function AddInvoiceModal({ open, onClose, onDone }) {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const refresh = useInvoiceStore((s) => s.refresh)
  const addToast = useToastStore((s) => s.add)

  useEffect(() => {
    if (open) {
      setForm(EMPTY)
      setErrors({})
    }
  }, [open])

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  const borders = (key) =>
    errors[key]
      ? 'border-red-300 dark:border-red-800'
      : 'border-gray-300 dark:border-gray-700'

  const handleSubmit = async () => {
    const nextErrors = validate(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    const amount = parseFloat(form.amount)
    const payload = {
      invoice_number: form.invoice_number.trim(),
      client_name: form.client_name.trim(),
      client_email: form.client_email.trim(),
      client_phone: form.client_phone.trim(),
      amount_due: amount.toFixed(2),
      amount_due_raw: amount,
      due_date: form.due_date,
      status: 'Unpaid',
    }

    try {
      const data = await api.addInvoice(payload)
      addToast(
        data?.message || `Invoice ${payload.invoice_number} added`,
        data?.success === false ? 'danger' : 'success',
      )
      refresh()
      onDone?.()
      onClose()
    } catch (err) {
      addToast(err?.message || 'Could not add invoice', 'danger')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add invoice"
      description="Create an invoice to start automated reminders."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" icon={Plus} loading={saving} onClick={handleSubmit}>
            Add invoice
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="inv-number" label="Invoice #" error={errors.invoice_number}>
            <input
              id="inv-number"
              type="text"
              value={form.invoice_number}
              onChange={update('invoice_number')}
              placeholder="INV-001"
              aria-invalid={!!errors.invoice_number}
              className={`${inputClass} ${borders('invoice_number')}`}
            />
          </Field>

          <Field id="inv-amount" label="Amount (AUD)" error={errors.amount}>
            <input
              id="inv-amount"
              type="text"
              inputMode="decimal"
              value={form.amount}
              onChange={update('amount')}
              placeholder="4800.00"
              aria-invalid={!!errors.amount}
              className={`${inputClass} tabular-nums ${borders('amount')}`}
            />
          </Field>
        </div>

        <Field id="inv-client" label="Client name" error={errors.client_name}>
          <input
            id="inv-client"
            type="text"
            value={form.client_name}
            onChange={update('client_name')}
            placeholder="Apex Mining Co"
            aria-invalid={!!errors.client_name}
            className={`${inputClass} ${borders('client_name')}`}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="inv-email"
            label="Email"
            error={errors.client_email}
            hint="Used for email reminders"
          >
            <input
              id="inv-email"
              type="email"
              value={form.client_email}
              onChange={update('client_email')}
              placeholder="accounts@apex.com"
              aria-invalid={!!errors.client_email}
              className={`${inputClass} ${borders('client_email')}`}
            />
          </Field>

          <Field
            id="inv-phone"
            label="Phone"
            error={errors.client_phone}
            hint="Used for SMS reminders"
          >
            <input
              id="inv-phone"
              type="tel"
              value={form.client_phone}
              onChange={update('client_phone')}
              placeholder="+61 412 345 678"
              aria-invalid={!!errors.client_phone}
              className={`${inputClass} ${borders('client_phone')}`}
            />
          </Field>
        </div>

        <Field id="inv-due" label="Due date" error={errors.due_date}>
          <input
            id="inv-due"
            type="date"
            value={form.due_date}
            onChange={update('due_date')}
            aria-invalid={!!errors.due_date}
            className={`${inputClass} ${borders('due_date')}`}
          />
        </Field>
      </div>
    </Modal>
  )
}

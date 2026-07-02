import { format, parseISO, isValid, formatDistanceToNow } from 'date-fns'

// AUD currency. amount_due arrives as a string; amount_due_raw as a number.
const currencyFormatter = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(value) {
  const n = typeof value === 'string' ? parseFloat(value) : value
  if (n == null || Number.isNaN(n)) return '$0.00'
  return currencyFormatter.format(n)
}

// Compact currency for stat cards ($4.8k) — falls back to full for small sums.
export function formatCurrencyCompact(value) {
  const n = typeof value === 'string' ? parseFloat(value) : value
  if (n == null || Number.isNaN(n)) return '$0'
  if (Math.abs(n) >= 1000) {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(n)
  }
  return currencyFormatter.format(n)
}

function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return isValid(value) ? value : null
  const d = typeof value === 'string' ? parseISO(value) : new Date(value)
  return isValid(d) ? d : null
}

// "24 Jun 2026"
export function formatDate(value) {
  const d = toDate(value)
  return d ? format(d, 'dd MMM yyyy') : '—'
}

// "24 Jun"
export function formatDateShort(value) {
  const d = toDate(value)
  return d ? format(d, 'dd MMM') : '—'
}

// "1 Jul 2026, 10:00 am"
export function formatDateTime(value) {
  const d = toDate(value)
  return d ? format(d, "d MMM yyyy, h:mm aaa") : '—'
}

// "3 hours ago"
export function formatRelative(value) {
  const d = toDate(value)
  if (!d) return ''
  try {
    return formatDistanceToNow(d, { addSuffix: true })
  } catch {
    return ''
  }
}

// Format an ISO date to the value an <input type="date"> expects (yyyy-MM-dd).
export function toInputDate(value) {
  const d = toDate(value)
  return d ? format(d, 'yyyy-MM-dd') : ''
}

// Light-touch AU phone formatting for display only.
export function formatPhone(value) {
  if (!value) return '—'
  const trimmed = String(value).trim()
  const digits = trimmed.replace(/[^\d+]/g, '')
  // +61 4XX XXX XXX
  if (/^\+614\d{8}$/.test(digits)) {
    return `+61 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`
  }
  // 04XX XXX XXX
  if (/^04\d{8}$/.test(digits)) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return trimmed
}

// Overdue descriptor for the due-date cell.
export function overdueLabel(daysOverdue) {
  const n = Number(daysOverdue)
  if (Number.isNaN(n) || n < 0) return ''
  if (n === 0) return 'Due today'
  if (n === 1) return '1 day overdue'
  return `${n} days overdue`
}

// ---------------------------------------------------------------------------
// Badge variants — single source of truth for pill colours.
// Every coloured pill in the app resolves to one of these six variants so the
// palette stays consistent across tiers, delivery states and audit actions.
// ---------------------------------------------------------------------------
export const BADGE_VARIANTS = {
  success: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300 dark:border-green-900',
  warning: 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/40 dark:text-yellow-300 dark:border-yellow-900',
  danger: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-900',
  info: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-900',
  muted: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/40 dark:text-orange-300 dark:border-orange-900',
}

// ---------------------------------------------------------------------------
// Tier badges (Status column on the invoice table).
// ---------------------------------------------------------------------------
export const TIER_CONFIG = {
  final_notice: { label: 'Final Notice', variant: 'danger' },
  '7_days_overdue': { label: '7 Days Overdue', variant: 'orange' },
  '3_days_overdue': { label: '3 Days Overdue', variant: 'warning' },
  due_today: { label: 'Due Today', variant: 'info' },
  snoozed: { label: 'Snoozed', variant: 'muted' },
}

export const NO_TIER = { label: 'Up to date', variant: 'muted' }

export function getTierConfig(tier) {
  if (!tier) return NO_TIER
  return TIER_CONFIG[tier] || { label: tier.replace(/_/g, ' '), variant: 'muted' }
}

// ---------------------------------------------------------------------------
// Delivery status badges (Delivery column). Keyed by the `action` field from
// /api/invoice-statuses. Missing actions fall back to a muted "No data" badge.
// ---------------------------------------------------------------------------
export const DELIVERY_MAP = {
  EMAIL_DELIVERED: { label: '📧 Delivered', variant: 'success' },
  EMAIL_OPENED: { label: '📧 Opened', variant: 'success' },
  EMAIL_CLICKED: { label: '📧 Clicked', variant: 'success' },
  EMAIL_BOUNCED: { label: '📧 Bounced', variant: 'danger' },
  EMAIL_DROPPED: { label: '📧 Dropped', variant: 'danger' },
  EMAIL_SPAM: { label: '📧 Spam', variant: 'danger' },
  EMAIL_UNSUBSCRIBED: { label: '📧 Unsub', variant: 'danger' },
  EMAIL_DEFERRED: { label: '📧 Deferred', variant: 'info' },
  EMAIL_PROCESSED: { label: '📧 Queued', variant: 'info' },
  SMS_DELIVERED: { label: '📱 Delivered', variant: 'success' },
  SMS_SENT: { label: '📱 Sent', variant: 'info' },
  SMS_QUEUED: { label: '📱 Queued', variant: 'info' },
  SMS_FAILED: { label: '📱 Failed', variant: 'danger' },
  SMS_UNDELIVERED: { label: '📱 Undelivered', variant: 'danger' },
}

export function getDeliveryBadge(action) {
  if (!action) return null
  return DELIVERY_MAP[action] || { label: action.replace(/_/g, ' '), variant: 'muted' }
}

// ---------------------------------------------------------------------------
// Audit log pills — derive a colour variant from an action or status string.
// ---------------------------------------------------------------------------
const DANGER_HINTS = ['FAIL', 'BOUNCE', 'DROP', 'SPAM', 'UNDELIVER', 'ERROR', 'UNSUB']
const SUCCESS_HINTS = ['PAID', 'DELIVERED', 'OPENED', 'CLICKED', 'CONFIRM', 'SUCCESS', 'SENT_OK']
const INFO_HINTS = ['REMINDER', 'SENT', 'QUEUED', 'PROCESSED', 'DEFERRED', 'ESCALAT', 'REPORT', 'CUSTOM']
const MUTED_HINTS = ['SNOOZE', 'SKIP', 'DRY_RUN', 'NOTE']

export function getActionVariant(action = '') {
  const a = action.toUpperCase()
  if (DANGER_HINTS.some((h) => a.includes(h))) return 'danger'
  if (SUCCESS_HINTS.some((h) => a.includes(h))) return 'success'
  if (MUTED_HINTS.some((h) => a.includes(h))) return 'muted'
  if (INFO_HINTS.some((h) => a.includes(h))) return 'info'
  return 'muted'
}

export function getStatusVariant(status = '') {
  const s = status.toUpperCase()
  if (s === 'SUCCESS' || s === 'OK' || s === 'DELIVERED') return 'success'
  if (s === 'FAILED' || s === 'ERROR' || s === 'FAILURE') return 'danger'
  if (s === 'SKIPPED' || s === 'DRY_RUN') return 'muted'
  return 'info'
}

// Human-readable action labels for pills (fallback: title-cased raw value).
export function humanizeAction(action = '') {
  return action
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

// ---------------------------------------------------------------------------
// Invoice filter / sort option definitions used by InvoiceFilters.
// ---------------------------------------------------------------------------
export const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'due_today', label: 'Due Today' },
  { value: 'snoozed', label: 'Snoozed' },
]

export const SORT_OPTIONS = [
  { value: 'days_overdue', label: 'Days overdue' },
  { value: 'amount', label: 'Amount' },
  { value: 'due_date', label: 'Due date' },
]

// Field limits for the AI drafting flow.
export const SMS_MAX = 160
export const EMAIL_SUBJECT_MAX = 100

// Minimum days overdue before the AI follow-up action is offered.
export const AI_MIN_DAYS_OVERDUE = 3

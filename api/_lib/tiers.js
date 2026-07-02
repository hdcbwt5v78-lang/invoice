// ---------------------------------------------------------------------------
// Reminder tiers + message templating. This is the ONE place tiers live now,
// replacing the two divergent copies that were in app.py and invoice_chaser.py.
// Ordered most-severe-first so selection is a simple "first threshold met".
// ---------------------------------------------------------------------------

import { config } from './config.js'

export const REMINDER_TIERS = [
  {
    label: 'final_notice',
    days_overdue: 14,
    send_email: true,
    send_sms: true,
    email_subject: 'FINAL NOTICE: Invoice {invoice_number} — immediate action required',
    email_body: `Hi {client_name},

FINAL NOTICE

Invoice {invoice_number} for \${amount_due} remains unpaid and is now 14 days overdue. This is our final communication before we escalate this matter.

If payment is not received or a satisfactory arrangement made within 48 hours, we will have no choice but to refer this debt to a collection agency and/or pursue the matter through the appropriate legal channels.

To avoid this outcome, please arrange payment immediately or contact us urgently.

{from_name}`,
    sms_body:
      'FINAL NOTICE: Invoice {invoice_number} (${amount_due}) is 14 days overdue. Pay within 48hrs or this will be referred to debt collection.',
  },
  {
    label: '7_days_overdue',
    days_overdue: 7,
    send_email: true,
    send_sms: true,
    email_subject: 'OVERDUE: Invoice {invoice_number} requires immediate attention',
    email_body: `Hi {client_name},

Invoice {invoice_number} for \${amount_due} is now 7 days overdue. Despite our previous reminders, we have not yet received payment.

We require payment to be made immediately. If you are experiencing difficulties, please contact us within 48 hours.

Regards,
{from_name}`,
    sms_body:
      'URGENT: Invoice {invoice_number} (${amount_due}) is 7 days overdue. Immediate payment required or contact us within 48hrs.',
  },
  {
    label: '3_days_overdue',
    days_overdue: 3,
    send_email: true,
    send_sms: true,
    email_subject: 'Invoice {invoice_number} is now overdue',
    email_body: `Hi {client_name},

Invoice {invoice_number} for \${amount_due} was due on {due_date} and is now 3 days overdue.

We understand things get busy — if there's an issue please get in touch. Otherwise, we'd appreciate payment as soon as possible.

Regards,
{from_name}`,
    sms_body:
      'Hi {client_name}, invoice {invoice_number} (${amount_due}) is 3 days overdue. Please arrange payment or contact us.',
  },
  {
    label: 'due_today',
    days_overdue: 0,
    send_email: true,
    send_sms: true,
    email_subject: 'Invoice {invoice_number} is due today',
    email_body: `Hi {client_name},

Just a reminder that invoice {invoice_number} for \${amount_due} is due today ({due_date}).

Please arrange payment at your earliest convenience.

Thanks,
{from_name}`,
    sms_body:
      'Hi {client_name}, invoice {invoice_number} (${amount_due}) is due today. Please arrange payment.',
  },
  {
    label: 'friendly_reminder',
    days_overdue: -3,
    send_email: true,
    send_sms: false,
    email_subject: 'Quick reminder: Invoice {invoice_number} due in 3 days',
    email_body: `Hi {client_name},

Just a quick heads-up that invoice {invoice_number} for \${amount_due} is due in 3 days on {due_date}.

No action needed if you've already arranged payment.

Cheers,
{from_name}`,
    sms_body: null,
  },
]

// Human-readable tier names (mirrors the frontend's TIER_CONFIG labels).
export const TIER_DISPLAY = {
  final_notice: 'Final Notice',
  '7_days_overdue': '7 Days Overdue',
  '3_days_overdue': '3 Days Overdue',
  due_today: 'Due Today',
  friendly_reminder: 'Friendly Reminder',
  snoozed: 'Snoozed',
}

// The most severe tier an invoice qualifies for by days overdue, or null.
// (Whether it has *already been sent* is decided separately, against the audit
// log, so we never rely on fragile substring matching of the sheet cell.)
export function getApplicableTier(daysOverdue) {
  return REMINDER_TIERS.find((t) => daysOverdue >= t.days_overdue) || null
}

export function tierByLabel(label) {
  return REMINDER_TIERS.find((t) => t.label === label) || null
}

// Fill {placeholders} in a template. Returns null if the template is null.
export function formatTemplate(template, invoice) {
  if (template == null) return null
  const map = {
    invoice_number: invoice.invoice_number,
    client_name: invoice.client_name,
    amount_due: invoice.amount_due,
    due_date: invoice.due_date_friendly || invoice.due_date,
    from_name: config.fromName,
  }
  return template.replace(/\{(\w+)\}/g, (m, key) =>
    key in map ? String(map[key] ?? '') : m,
  )
}

// A "pay this invoice" line, if a payment link is configured. Empirically the
// single biggest lift to collection rates, so it goes on every reminder email.
export function paymentLine(invoice) {
  if (!config.paymentLink) return ''
  const link = config.paymentLink.replace('{invoice_number}', encodeURIComponent(invoice.invoice_number))
  return `\nPay this invoice now: ${link}\n`
}

// Australian Spam Act 2003 footer: identifies the sender and offers opt-out.
// Cheap to include and makes the system safe to resell to other businesses.
export function emailFooter() {
  const lines = ['—', `Sent by ${config.businessName}.`]
  if (config.businessAddress) lines.push(config.businessAddress)
  lines.push('Reply STOP to opt out of payment reminders.')
  return '\n\n' + lines.join('\n') + '\n'
}

// Compose the full email body: message + optional payment link + footer.
export function composeEmailBody(baseBody, invoice) {
  return `${baseBody}${paymentLine(invoice)}${emailFooter()}`
}

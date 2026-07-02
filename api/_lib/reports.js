// ---------------------------------------------------------------------------
// Owner-facing reports: the weekly summary and the 14-day escalation alert.
// Kept here (not inline in the routes) so the dashboard endpoints and the cron
// jobs share exactly one implementation.
// ---------------------------------------------------------------------------

import { config } from './config.js'
import { getInvoiceSheet, parseInvoices, parseAmount } from './sheets.js'
import { normalizeDueDate, daysOverdue, todayISO, friendlyDate } from './dates.js'
import { sendEmail } from './messaging.js'
import { emailFooter } from './tiers.js'
import { logAudit } from './audit.js'

const money = (n) =>
  n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Read every row once and split into unpaid (with overdue days) and paid.
async function classifyRows() {
  const ws = await getInvoiceSheet()
  const rows = await ws.getRows()
  const today = todayISO()
  const unpaid = []
  const paid = []
  for (const row of rows) {
    const status = String(row.get('Status') || '').trim()
    const amount = parseAmount(row.get('Amount Due'))
    const rec = {
      invoice_number: String(row.get('Invoice Number') || '').trim(),
      client_name: String(row.get('Client Name') || '').trim(),
      amount_due: amount.toFixed(2),
      amount_due_raw: amount,
      status: status || 'Unpaid',
    }
    if (status.toLowerCase().startsWith('paid')) {
      paid.push(rec)
      continue
    }
    const dueISO = normalizeDueDate(row.get('Due Date'))
    if (!dueISO) continue
    rec.days_overdue = daysOverdue(dueISO, today)
    unpaid.push(rec)
  }
  return { unpaid, paid, today }
}

export async function weeklyReport({ actor = 'system' } = {}) {
  if (!config.ownerEmail) return { success: false, message: 'OWNER_EMAIL is not set' }

  const { unpaid, paid, today } = await classifyRows()
  const overdue = unpaid.filter((i) => i.days_overdue > 0)
  const totalOutstanding = unpaid.reduce((s, i) => s + i.amount_due_raw, 0)
  const overdueAmount = overdue.reduce((s, i) => s + i.amount_due_raw, 0)
  const dateStr = friendlyDate(today)

  let body = `Hi ${config.ownerName},

Here is your weekly invoice summary for ${dateStr}.

OUTSTANDING
Total outstanding: $${money(totalOutstanding)}
Unpaid invoices: ${unpaid.length}
Overdue invoices: ${overdue.length}
Overdue amount: $${money(overdueAmount)}

OVERDUE INVOICES
`
  if (overdue.length) {
    for (const inv of overdue) {
      body += `  ${inv.invoice_number} — ${inv.client_name} — $${inv.amount_due} — ${inv.days_overdue} days overdue\n`
    }
  } else {
    body += '  None — all invoices are current\n'
  }
  body += `\nPAID INVOICES ON RECORD\nTotal paid: ${paid.length}\n`
  body += `\nHave a great week,\n${config.businessName}${emailFooter()}`

  const r = await sendEmail({
    to: config.ownerEmail,
    subject: `Weekly Invoice Summary — ${dateStr}`,
    body,
  })
  await logAudit({
    actor,
    action: 'WEEKLY_REPORT',
    status: r.ok ? 'SUCCESS' : 'FAILED',
    detail: r.ok ? `unpaid=${unpaid.length} overdue=${overdue.length}` : String(r.error || r.status),
  })
  return {
    success: r.ok,
    message: r.ok ? 'Weekly report sent' : `Could not send report: ${r.error || r.status}`,
  }
}

export async function escalationCheck({ actor = 'system' } = {}) {
  if (!config.ownerEmail) return { success: false, message: 'OWNER_EMAIL is not set' }

  const invoices = await parseInvoices()
  const escalated = invoices.filter((i) => i.days_overdue >= 14)

  if (!escalated.length) {
    await logAudit({ actor, action: 'ESCALATION_CHECK', status: 'SUCCESS', detail: 'none' })
    return { success: true, message: 'No escalations needed' }
  }

  let body = `Hi ${config.ownerName},

The following invoice(s) have hit 14 days overdue and need your personal attention:

`
  for (const inv of escalated) {
    body += `  ${inv.invoice_number} — ${inv.client_name} — $${inv.amount_due} — ${inv.days_overdue} days overdue\n`
  }
  body += `\nThese clients have received all automated reminders. We recommend contacting them directly.\n\n${config.businessName}${emailFooter()}`

  const r = await sendEmail({
    to: config.ownerEmail,
    subject: `ACTION REQUIRED — ${escalated.length} invoice(s) at final notice`,
    body,
  })
  await logAudit({
    actor,
    action: 'ESCALATION_ALERT',
    status: r.ok ? 'SUCCESS' : 'FAILED',
    detail: r.ok ? `count=${escalated.length}` : String(r.error || r.status),
  })
  return {
    success: r.ok,
    message: r.ok
      ? `Escalation alert sent for ${escalated.length} invoice(s)`
      : `Could not send alert: ${r.error || r.status}`,
  }
}

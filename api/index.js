// ---------------------------------------------------------------------------
// Single consolidated Vercel serverless function — all routes in one file so
// the Hobby plan's 12-function limit is not hit. Routing is by req.url path.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto'
import { config } from './_lib/config.js'
import {
  readJson, json, ok, badRequest, unauthorized, serverError, methodNotAllowed,
} from './_lib/http.js'
import {
  verifyPassword, issueToken, setSessionCookie, clearSessionCookie, isAuthenticated,
} from './_lib/auth.js'
import {
  parseInvoices, getInvoiceSheet, findRowByIndex, ensureTab,
  DELIVERY_TAB, DELIVERY_HEADERS,
} from './_lib/sheets.js'
import { getApplicableTier } from './_lib/tiers.js'
import { todayISO, shortDate, normalizeDueDate, nowISO } from './_lib/dates.js'
import {
  logAudit, getAuditEntries, getAuditFor, getDeliveryStatuses, recordDelivery,
} from './_lib/audit.js'
import { sendEmail, sendSms } from './_lib/messaging.js'
import { composeEmailBody, emailFooter } from './_lib/tiers.js'
import { runReminders } from './_lib/reminders.js'
import { weeklyReport, escalationCheck } from './_lib/reports.js'
import { generateFollowup } from './_lib/ai.js'

// ── Auth guard ───────────────────────────────────────────────────────────────
function requireAuth(req, res) {
  if (!isAuthenticated(req)) { unauthorized(res); return false }
  return true
}

// ── Path parsing ─────────────────────────────────────────────────────────────
function parsePath(req) {
  return (req.url || '').split('?')[0].replace(/^\/api/, '').replace(/\/$/, '') || '/'
}

// ── Route handlers ───────────────────────────────────────────────────────────

async function handleCheckAuth(req, res) {
  if (req.method !== 'GET') return json(res, 405, { authenticated: false })
  return json(res, 200, { authenticated: isAuthenticated(req) })
}

async function handleLogin(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  try {
    const { password } = await readJson(req)
    const valid = await verifyPassword(password)
    if (!valid) return json(res, 200, { success: false, error: 'Incorrect password. Please try again.' })
    setSessionCookie(res, issueToken())
    return ok(res)
  } catch (err) { return serverError(res, err) }
}

async function handleLogout(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  clearSessionCookie(res)
  return ok(res)
}

async function handleInvoices(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const invoices = await parseInvoices()
  return ok(res, { invoices })
}

async function handleStats(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const invoices = await parseInvoices()
  const today = todayISO()
  const overdue = invoices.filter((i) => i.days_overdue > 0)
  const totalOutstanding = invoices.reduce((s, i) => s + i.amount_due_raw, 0)
  const overdueAmount = overdue.reduce((s, i) => s + i.amount_due_raw, 0)
  const actionable = invoices.filter(
    (i) => !(i.snooze_until && i.snooze_until >= today) && getApplicableTier(i.days_overdue) !== null,
  ).length
  return ok(res, { stats: { total_outstanding: totalOutstanding, overdue_amount: overdueAmount, overdue_count: overdue.length, reminders_today: actionable, total_invoices: invoices.length } })
}

async function handleInvoiceStatuses(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const statuses = await getDeliveryStatuses()
  return ok(res, { statuses })
}

async function handleRun(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const body = await readJson(req)
  const dryRun = body?.dry_run === true || String(req.query?.dry || '') === '1'
  const result = await runReminders({ actor: 'dashboard', dryRun })
  return json(res, 200, result)
}

async function handleMarkPaid(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const { row_index, invoice_number } = await readJson(req)
  if (!row_index) return badRequest(res, 'row_index is required')
  const row = await findRowByIndex(row_index)
  if (!row) return badRequest(res, `No invoice found at row ${row_index}`)
  row.set('Status', `Paid — ${shortDate(todayISO())}`)
  await row.save()
  await logAudit({ actor: 'dashboard', action: 'MARKED_PAID', invoiceNumber: invoice_number || '', status: 'SUCCESS' })
  return ok(res, { message: `${invoice_number || 'Invoice'} marked as paid` })
}

async function handleSnooze(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const { row_index, invoice_number, snooze_until } = await readJson(req)
  if (!row_index) return badRequest(res, 'row_index is required')
  const row = await findRowByIndex(row_index)
  if (!row) return badRequest(res, `No invoice found at row ${row_index}`)
  const iso = snooze_until ? normalizeDueDate(snooze_until) : ''
  if (snooze_until && !iso) return badRequest(res, 'snooze_until is not a valid date')
  row.set('Snooze Until', iso || '')
  await row.save()
  const cleared = !iso
  await logAudit({ actor: 'dashboard', action: cleared ? 'SNOOZE_CLEARED' : 'SNOOZED', invoiceNumber: invoice_number || '', status: 'SUCCESS', detail: cleared ? '' : `until ${iso}` })
  return ok(res, { message: cleared ? `Snooze cleared for ${invoice_number || 'invoice'}` : `${invoice_number || 'Invoice'} snoozed until ${iso}` })
}

async function handleSendClient(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const inv = await readJson(req)
  const email = inv?.client_email
  if (!email) return badRequest(res, 'No client email on this invoice')
  const subject = `Invoice ${inv.invoice_number} — ${config.fromName}`
  const base = `Hi ${inv.client_name || 'there'},\n\nHere are the details for invoice ${inv.invoice_number} for $${inv.amount_due}, due on ${inv.due_date_friendly || inv.due_date}.\n\nIf you have any questions, please don't hesitate to get in touch.\n\nKind regards,\n${config.fromName}`
  const r = await sendEmail({ to: email, subject, body: composeEmailBody(base, inv) })
  await logAudit({ actor: 'dashboard', action: 'INVOICE_SENT', invoiceNumber: inv.invoice_number || '', channel: 'email', recipient: email, status: r.ok ? 'SUCCESS' : 'FAILED', detail: r.ok ? '' : String(r.error || r.status) })
  if (r.ok) await recordDelivery({ invoiceNumber: inv.invoice_number, channel: 'email', status: r.status, providerId: r.providerId })
  if (!r.ok) return serverError(res, r.error || `Email ${r.status}`)
  return ok(res, { message: `Invoice sent to ${inv.client_name || email}` })
}

async function handlePaymentConfirmed(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const inv = await readJson(req)
  const email = inv?.client_email
  if (!email) return badRequest(res, 'No client email on this invoice')
  const subject = `Payment received — Invoice ${inv.invoice_number}`
  const body = `Hi ${inv.client_name || 'there'},\n\nThank you — we've received your payment for invoice ${inv.invoice_number} for $${inv.amount_due}.\n\nYour account is now up to date. We appreciate your business.\n\nKind regards,\n${config.fromName}${emailFooter()}`
  const r = await sendEmail({ to: email, subject, body })
  await logAudit({ actor: 'dashboard', action: 'PAYMENT_CONFIRMED', invoiceNumber: inv.invoice_number || '', channel: 'email', recipient: email, status: r.ok ? 'SUCCESS' : 'FAILED', detail: r.ok ? '' : String(r.error || r.status) })
  if (!r.ok) return serverError(res, r.error || `Email ${r.status}`)
  return ok(res, { message: `Payment confirmation sent to ${inv.client_name || email}` })
}

async function handleEscalationCheck(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  return json(res, 200, await escalationCheck({ actor: 'dashboard' }))
}

async function handleWeeklyReport(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  return json(res, 200, await weeklyReport({ actor: 'dashboard' }))
}

async function handleGenerateFollowup(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const { row_index, channel, extra_context } = await readJson(req)
  if (!row_index) return badRequest(res, 'row_index is required')
  const ch = channel === 'sms' ? 'sms' : 'email'
  const invoices = await parseInvoices()
  const inv = invoices.find((i) => i.row_index === Number(row_index))
  if (!inv) return badRequest(res, `No invoice found at row ${row_index}`)
  const draft = await generateFollowup(inv, ch, extra_context)
  logAudit({ actor: 'dashboard', action: 'AI_DRAFTED', invoiceNumber: inv.invoice_number, channel: ch, status: 'SUCCESS' }).catch(() => {})
  return ok(res, { draft })
}

async function handleSendCustom(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const { row_index, channel, subject, body } = await readJson(req)
  if (!row_index) return badRequest(res, 'row_index is required')
  if (!body || !String(body).trim()) return badRequest(res, 'Message body is required')
  const ch = channel === 'sms' ? 'sms' : 'email'
  const invoices = await parseInvoices()
  const inv = invoices.find((i) => i.row_index === Number(row_index))
  if (!inv) return badRequest(res, `No invoice found at row ${row_index}`)
  let r
  if (ch === 'email') {
    if (!inv.client_email) return badRequest(res, 'No client email on this invoice')
    r = await sendEmail({ to: inv.client_email, subject: subject || `Invoice ${inv.invoice_number} — ${config.fromName}`, body: composeEmailBody(String(body), inv) })
  } else {
    if (!inv.client_phone) return badRequest(res, 'No client phone on this invoice')
    r = await sendSms({ to: inv.client_phone, body: String(body) })
  }
  const recipient = ch === 'email' ? inv.client_email : inv.client_phone
  await logAudit({ actor: 'dashboard', action: 'CUSTOM_SENT', invoiceNumber: inv.invoice_number, channel: ch, recipient, status: r.ok ? 'SUCCESS' : 'FAILED', detail: r.ok ? '' : String(r.error || r.status) })
  if (r.ok) await recordDelivery({ invoiceNumber: inv.invoice_number, channel: ch, status: r.status, providerId: r.providerId })
  if (!r.ok) return serverError(res, r.error || `${ch} ${r.status}`)
  return ok(res, { message: `${ch === 'email' ? 'Email' : 'SMS'} sent to ${inv.client_name || recipient}` })
}

async function handleAddInvoice(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const p = await readJson(req)
  const invoiceNumber = String(p.invoice_number || '').trim()
  if (!invoiceNumber) return badRequest(res, 'invoice_number is required')
  const dueISO = normalizeDueDate(p.due_date)
  if (!dueISO) return badRequest(res, 'A valid due_date is required')
  const ws = await getInvoiceSheet()
  const rows = await ws.getRows()
  const dup = rows.find((r) => String(r.get('Invoice Number')).trim().toLowerCase() === invoiceNumber.toLowerCase())
  if (dup) return json(res, 200, { success: false, message: `Invoice ${invoiceNumber} already exists` })
  await ws.addRow({ 'Invoice Number': invoiceNumber, 'Client Name': p.client_name || '', 'Client Email': p.client_email || '', 'Client Phone': p.client_phone || '', 'Amount Due': p.amount_due_raw ?? p.amount_due ?? '', 'Due Date': dueISO, Status: 'Unpaid', 'Last Reminder Sent': '', 'Reminder Count': 0, 'Snooze Until': '' })
  await logAudit({ actor: 'dashboard', action: 'INVOICE_ADDED', invoiceNumber, status: 'SUCCESS', detail: `due ${dueISO}` })
  return ok(res, { message: `Invoice ${invoiceNumber} added` })
}

async function handleAudit(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const entries = await getAuditEntries()
  return ok(res, { entries })
}

async function handleAuditInvoice(req, res, invoiceParam) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!requireAuth(req, res)) return
  const entries = await getAuditFor(invoiceParam)
  return ok(res, { entries })
}

async function handleCronRun(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!config.cronSecret) return json(res, 500, { success: false, error: 'CRON_SECRET is not set' })
  if (req.headers.authorization !== `Bearer ${config.cronSecret}`) return unauthorized(res)
  return json(res, 200, await runReminders({ actor: 'cron' }))
}

async function handleCronWeeklyReport(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res)
  if (!config.cronSecret) return json(res, 500, { success: false, error: 'CRON_SECRET is not set' })
  if (req.headers.authorization !== `Bearer ${config.cronSecret}`) return unauthorized(res)
  return json(res, 200, await weeklyReport({ actor: 'cron' }))
}

// SendGrid webhook
const SG_EVENT_MAP = { processed:'PROCESSED', delivered:'DELIVERED', open:'OPENED', click:'CLICKED', bounce:'BOUNCED', dropped:'DROPPED', spamreport:'SPAM', unsubscribe:'UNSUBSCRIBED', group_unsubscribe:'UNSUBSCRIBED', deferred:'DEFERRED' }
async function handleWebhookSendgrid(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  if (config.webhookSecret && req.query?.token !== config.webhookSecret) return json(res, 401, { ok: false })
  let events = []
  if (Array.isArray(req.body)) events = req.body
  else if (req.body && typeof req.body === 'object') events = [req.body]
  else { const chunks = []; for await (const c of req) chunks.push(c); try { const p = JSON.parse(Buffer.concat(chunks).toString('utf8') || '[]'); events = Array.isArray(p) ? p : [p] } catch { events = [] } }
  if (!events.length) return json(res, 200, { ok: true, updated: 0 })
  const sheet = await ensureTab(DELIVERY_TAB, DELIVERY_HEADERS)
  const rows = await sheet.getRows()
  let updated = 0
  for (const ev of events) {
    const status = SG_EVENT_MAP[String(ev.event || '').toLowerCase()]
    if (!status) continue
    const eventId = String(ev.sg_message_id || ev.smtp_id || '')
    if (!eventId) continue
    const row = rows.find((r) => { const pid = String(r.get('Provider ID') || ''); return pid && (eventId === pid || eventId.startsWith(pid)) })
    if (!row) continue
    const action = `EMAIL_${status}`
    row.set('Action', action); row.set('Status', status); row.set('Timestamp', nowISO())
    await row.save(); updated++
    await logAudit({ actor: 'sendgrid', action, invoiceNumber: row.get('Invoice Number') || '', channel: 'email', recipient: ev.email || '', status, detail: ev.reason || ev.response || '' })
  }
  return json(res, 200, { ok: true, updated })
}

// Twilio webhook
const TW_STATUS_MAP = { queued:'QUEUED', sent:'SENT', delivered:'DELIVERED', undelivered:'UNDELIVERED', failed:'FAILED' }
async function handleWebhookTwilio(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  if (config.webhookSecret && req.query?.token !== config.webhookSecret) return json(res, 401, { ok: false })
  let params = {}
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) params = req.body
  else { let raw = typeof req.body === 'string' ? req.body : ''; if (!raw) { const chunks = []; for await (const c of req) chunks.push(c); raw = Buffer.concat(chunks).toString('utf8') } for (const [k, v] of new URLSearchParams(raw)) params[k] = v }
  const sig = req.headers['x-twilio-signature']
  if (sig && config.twilioAuthToken) {
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const url = `${proto}://${req.headers.host}${req.url}`
    let base = url; for (const key of Object.keys(params).sort()) base += key + params[key]
    const expected = crypto.createHmac('sha1', config.twilioAuthToken).update(Buffer.from(base, 'utf8')).digest('base64')
    try { if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) console.warn('Twilio signature mismatch') } catch { console.warn('Twilio signature mismatch') }
  }
  const sid = String(params.MessageSid || params.SmsSid || '')
  const status = TW_STATUS_MAP[String(params.MessageStatus || params.SmsStatus || '').toLowerCase()]
  if (!sid || !status) return json(res, 200, { ok: true, updated: 0 })
  const sheet = await ensureTab(DELIVERY_TAB, DELIVERY_HEADERS)
  const rows = await sheet.getRows()
  const row = rows.find((r) => String(r.get('Provider ID') || '') === sid)
  if (!row) return json(res, 200, { ok: true, updated: 0 })
  const action = `SMS_${status}`
  row.set('Action', action); row.set('Status', status); row.set('Timestamp', nowISO())
  await row.save()
  await logAudit({ actor: 'twilio', action, invoiceNumber: row.get('Invoice Number') || '', channel: 'sms', status, detail: params.ErrorCode ? `error ${params.ErrorCode}` : '' })
  return json(res, 200, { ok: true, updated: 1 })
}

// ── Main router ───────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  const path = parsePath(req)
  try {
    // Static routes
    if (path === '/check-auth')         return await handleCheckAuth(req, res)
    if (path === '/login')              return await handleLogin(req, res)
    if (path === '/logout')             return await handleLogout(req, res)
    if (path === '/invoices')           return await handleInvoices(req, res)
    if (path === '/stats')              return await handleStats(req, res)
    if (path === '/invoice-statuses')   return await handleInvoiceStatuses(req, res)
    if (path === '/run')                return await handleRun(req, res)
    if (path === '/mark-paid')          return await handleMarkPaid(req, res)
    if (path === '/snooze')             return await handleSnooze(req, res)
    if (path === '/send-client')        return await handleSendClient(req, res)
    if (path === '/payment-confirmed')  return await handlePaymentConfirmed(req, res)
    if (path === '/escalation-check')   return await handleEscalationCheck(req, res)
    if (path === '/weekly-report')      return await handleWeeklyReport(req, res)
    if (path === '/generate-followup')  return await handleGenerateFollowup(req, res)
    if (path === '/send-custom')        return await handleSendCustom(req, res)
    if (path === '/add-invoice')        return await handleAddInvoice(req, res)
    if (path === '/audit')              return await handleAudit(req, res)
    if (path === '/cron/run')           return await handleCronRun(req, res)
    if (path === '/cron/weekly-report') return await handleCronWeeklyReport(req, res)
    if (path === '/webhooks/sendgrid')  return await handleWebhookSendgrid(req, res)
    if (path === '/webhooks/twilio')    return await handleWebhookTwilio(req, res)

    // Temporary diagnostic — remove after setup is confirmed working
    if (path === '/debug') {
      const hasJson = !!process.env.GOOGLE_CREDENTIALS_JSON
      const hasEmail = !!process.env.GOOGLE_CLIENT_EMAIL
      const hasKey = !!process.env.GOOGLE_PRIVATE_KEY
      let parseError = null
      if (hasJson) { try { JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON) } catch (e) { parseError = e.message } }
      return json(res, 200, {
        GOOGLE_CREDENTIALS_JSON: hasJson ? (parseError ? 'SET BUT INVALID: ' + parseError : 'SET and valid JSON') : 'NOT SET',
        GOOGLE_CLIENT_EMAIL: hasEmail ? process.env.GOOGLE_CLIENT_EMAIL : 'NOT SET',
        GOOGLE_PRIVATE_KEY: hasKey ? 'SET — starts with: ' + process.env.GOOGLE_PRIVATE_KEY.slice(0, 40) : 'NOT SET',
        SPREADSHEET_ID: process.env.SPREADSHEET_ID || 'NOT SET',
        APP_SECRET: !!process.env.APP_SECRET ? 'SET' : 'NOT SET',
      })
    }
    
    // Dynamic: /audit/:invoice
    const auditMatch = path.match(/^\/audit\/(.+)$/)
    if (auditMatch) return await handleAuditInvoice(req, res, decodeURIComponent(auditMatch[1]))

    return json(res, 404, { success: false, error: `Unknown API route: ${path}` })
  } catch (err) {
    return serverError(res, err)
  }
}

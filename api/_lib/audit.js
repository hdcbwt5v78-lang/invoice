// ---------------------------------------------------------------------------
// Audit log + delivery status.
//
// Two auxiliary tabs (auto-created on first use):
//   • "Audit"    — an append-only record of every action (who did what, when).
//                  Powers the Audit page and the per-invoice History timeline,
//                  and is the authoritative answer to "have we already sent this
//                  tier/channel?" — replacing the old fragile substring check.
//   • "Delivery" — the latest delivery state per (invoice, channel), keyed so
//                  webhooks can later upgrade PROCESSED/SENT to DELIVERED/OPENED.
// ---------------------------------------------------------------------------

import {
  ensureTab,
  AUDIT_TAB,
  AUDIT_HEADERS,
  DELIVERY_TAB,
  DELIVERY_HEADERS,
} from './sheets.js'
import { nowISO } from './dates.js'

// ── Audit ────────────────────────────────────────────────────────────────────

// Append one or more audit entries. Each entry may set any of AUDIT_HEADERS
// (Timestamp is filled automatically if omitted).
export async function logAudit(entries) {
  const list = Array.isArray(entries) ? entries : [entries]
  if (list.length === 0) return
  const sheet = await ensureTab(AUDIT_TAB, AUDIT_HEADERS)
  const rows = list.map((e) => ({
    Timestamp: e.timestamp || nowISO(),
    'Run ID': e.runId || '',
    Actor: e.actor || 'system',
    Action: e.action || '',
    'Invoice Number': e.invoiceNumber || '',
    Tier: e.tier || '',
    Channel: e.channel || '',
    Recipient: e.recipient || '',
    Status: e.status || '',
    Detail: e.detail || '',
  }))
  await sheet.addRows(rows)
}

// Read all audit entries as plain objects keyed by the capitalized headers the
// frontend expects.
export async function getAuditEntries() {
  const sheet = await ensureTab(AUDIT_TAB, AUDIT_HEADERS)
  const rows = await sheet.getRows()
  return rows.map((r) => {
    const obj = {}
    for (const h of AUDIT_HEADERS) obj[h] = r.get(h) || ''
    return obj
  })
}

export async function getAuditFor(invoiceNumber) {
  const all = await getAuditEntries()
  const target = String(invoiceNumber || '').trim().toLowerCase()
  return all.filter(
    (e) => String(e['Invoice Number'] || '').trim().toLowerCase() === target,
  )
}

// Set of `${invoice}||${tier}||${channel}` that have a SUCCESSFUL automated
// reminder recorded — so a re-run never resends a channel that already went out
// (this is the per-channel idempotency the reliability notes called for).
export async function getSentReminderKeys() {
  const all = await getAuditEntries()
  const set = new Set()
  for (const e of all) {
    if (String(e.Action) === 'REMINDER_SENT') {
      set.add(
        `${String(e['Invoice Number']).trim()}||${String(e.Tier).trim()}||${String(e.Channel).trim()}`,
      )
    }
  }
  return set
}

// ── Delivery ─────────────────────────────────────────────────────────────────

// Map a send result to a DELIVERY_MAP action key the frontend understands,
// e.g. ('email','PROCESSED') -> 'EMAIL_PROCESSED', ('sms','SENT') -> 'SMS_SENT'.
export function deliveryActionKey(channel, status) {
  return `${String(channel).toUpperCase()}_${String(status).toUpperCase()}`
}

// Upsert the latest delivery state for an (invoice, channel) pair.
export async function recordDelivery({ invoiceNumber, channel, status, providerId }) {
  const sheet = await ensureTab(DELIVERY_TAB, DELIVERY_HEADERS)
  const rows = await sheet.getRows()
  const inv = String(invoiceNumber).trim()
  const ch = String(channel).toLowerCase()
  const existing = rows.find(
    (r) =>
      String(r.get('Invoice Number')).trim() === inv &&
      String(r.get('Channel')).toLowerCase() === ch,
  )
  const values = {
    'Invoice Number': inv,
    Channel: ch,
    Action: deliveryActionKey(channel, status),
    Status: String(status).toUpperCase(),
    Timestamp: nowISO(),
    'Provider ID': providerId || '',
  }
  if (existing) {
    for (const [k, v] of Object.entries(values)) existing.set(k, v)
    await existing.save()
  } else {
    await sheet.addRow(values)
  }
}

// Build the statuses map the frontend consumes:
//   { [invoice_number]: { email: {action,status,timestamp}, sms: {...} } }
export async function getDeliveryStatuses() {
  const sheet = await ensureTab(DELIVERY_TAB, DELIVERY_HEADERS)
  const rows = await sheet.getRows()
  const out = {}
  for (const r of rows) {
    const inv = String(r.get('Invoice Number')).trim()
    const ch = String(r.get('Channel')).toLowerCase()
    if (!inv || (ch !== 'email' && ch !== 'sms')) continue
    if (!out[inv]) out[inv] = {}
    out[inv][ch] = {
      action: r.get('Action') || '',
      status: r.get('Status') || '',
      timestamp: r.get('Timestamp') || '',
    }
  }
  return out
}

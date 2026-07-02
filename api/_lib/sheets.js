// ---------------------------------------------------------------------------
// Google Sheets access layer. Uses the service account to open the spreadsheet
// and exposes typed helpers for the rest of the API. The sheet stays the single
// source of truth (no database), exactly as before — this is the JS port of the
// old gspread code, with the invoice parsing enriched for the new frontend.
// ---------------------------------------------------------------------------

import { GoogleSpreadsheet } from 'google-spreadsheet'
import { JWT } from 'google-auth-library'
import {
  config,
  SHEET,
  AUDIT_TAB,
  AUDIT_HEADERS,
  DELIVERY_TAB,
  DELIVERY_HEADERS,
  META_TAB,
  META_HEADERS,
} from './config.js'
import { daysOverdue, friendlyDate, normalizeDueDate, todayISO } from './dates.js'
import { getApplicableTier, TIER_DISPLAY } from './tiers.js'

const SCOPES = ['https://www.googleapis.com/auth/spreadsheets']

let _docPromise = null

function serviceAccount() {
  if (config.googleCredentialsJson) {
    let parsed
    try {
      parsed = JSON.parse(config.googleCredentialsJson)
    } catch {
      throw new Error('GOOGLE_CREDENTIALS_JSON is not valid JSON')
    }
    return {
      email: parsed.client_email,
      // Env vars often store the key with escaped newlines.
      key: String(parsed.private_key || '').replace(/\\n/g, '\n'),
    }
  }
  if (config.googleClientEmail && config.googlePrivateKey) {
    return {
      email: config.googleClientEmail,
      key: config.googlePrivateKey.replace(/\\n/g, '\n'),
    }
  }
  throw new Error(
    'Google credentials missing — set GOOGLE_CREDENTIALS_JSON (recommended) ' +
      'or GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY',
  )
}

// Load (and cache within the warm lambda) the authenticated spreadsheet.
export async function getDoc() {
  if (!config.spreadsheetId) throw new Error('SPREADSHEET_ID is not set')
  if (!_docPromise) {
    const sa = serviceAccount()
    const auth = new JWT({ email: sa.email, key: sa.key, scopes: SCOPES })
    const doc = new GoogleSpreadsheet(config.spreadsheetId, auth)
    _docPromise = doc.loadInfo().then(() => doc)
  }
  return _docPromise
}

// The invoices worksheet (first tab).
export async function getInvoiceSheet() {
  const doc = await getDoc()
  return doc.sheetsByIndex[0]
}

// Ensure an auxiliary tab exists with the given headers; create it if missing.
export async function ensureTab(title, headers) {
  const doc = await getDoc()
  let sheet = doc.sheetsByTitle[title]
  if (!sheet) {
    sheet = await doc.addSheet({ title, headerValues: headers })
  }
  return sheet
}

// A1 helper: 'H' + rowNumber -> 'H5'.
export function cell(colLetter, rowNumber) {
  return `${colLetter}${rowNumber}`
}

// ── Phone formatting (ported verbatim in behaviour from the Python) ──────────
export function formatPhone(raw) {
  let p = String(raw || '').trim().replace(/\s+/g, '')
  if (!p) return ''
  if (!p.startsWith('+')) p = '+' + p
  if (p.startsWith('+61') && p.length === 12) {
    return `+61 ${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}`
  }
  return p
}

// ── Money parsing ────────────────────────────────────────────────────────────
export function parseAmount(raw) {
  const n = parseFloat(String(raw || '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

// ---------------------------------------------------------------------------
// Build one enriched invoice object from a sheet row (shared by all readers).
// ---------------------------------------------------------------------------
function buildInvoice(row, today) {
  const status = String(row.get('Status') || '').trim()
  if (status.toLowerCase().startsWith('paid')) return null

  const dueISO = normalizeDueDate(row.get('Due Date'))
  if (!dueISO) return null

  const snoozeUntil = normalizeDueDate(row.get('Snooze Until')) || ''
  const overdue = daysOverdue(dueISO, today)
  const amountRaw = parseAmount(row.get('Amount Due'))

  const invoice = {
    // rowNumber is 1-based incl. header; matches the old row_index semantics.
    row_index: row.rowNumber,
    invoice_number: String(row.get('Invoice Number') || '').trim(),
    client_name: String(row.get('Client Name') || '').trim(),
    client_email: String(row.get('Client Email') || '').trim(),
    client_phone: formatPhone(row.get('Client Phone')),
    amount_due: amountRaw.toFixed(2),
    amount_due_raw: amountRaw,
    due_date: dueISO,
    due_date_friendly: friendlyDate(dueISO),
    days_overdue: overdue,
    status: status || 'Unpaid',
    last_reminder_sent: String(row.get('Last Reminder Sent') || '').trim(),
    reminder_count: parseInt(row.get('Reminder Count'), 10) || 0,
    // Only surface a snooze that is still in effect, so the UI never shows
    // "Snoozed until <past date>" for an expired snooze.
    snooze_until: snoozeUntil && snoozeUntil >= today ? snoozeUntil : '',
  }

  const snoozed = snoozeUntil && snoozeUntil >= today
  if (snoozed) {
    invoice.applicable_tier = 'snoozed'
    invoice.applicable_tier_display = 'Snoozed'
  } else {
    const tier = getApplicableTier(overdue)
    invoice.applicable_tier = tier ? tier.label : null
    invoice.applicable_tier_display = tier ? TIER_DISPLAY[tier.label] : null
  }
  return invoice
}

// ---------------------------------------------------------------------------
// Read all unpaid invoices, enriched with the fields the frontend expects:
// amount_due_raw, snooze_until, applicable_tier, applicable_tier_display.
// Skips paid rows and rows without a valid due date.
// ---------------------------------------------------------------------------
export async function parseInvoices(sheet) {
  const ws = sheet || (await getInvoiceSheet())
  const rows = await ws.getRows()
  const today = todayISO()
  const invoices = []
  for (const row of rows) {
    const inv = buildInvoice(row, today)
    if (inv) invoices.push(inv)
  }
  return invoices
}

// Like parseInvoices, but also returns the underlying row objects keyed by
// row_index, so the reminder run can write back (Last Reminder Sent, Reminder
// Count, Snooze) without re-reading or duplicating the parse logic.
export async function getInvoicesWithRows() {
  const ws = await getInvoiceSheet()
  const rows = await ws.getRows()
  const today = todayISO()
  const invoices = []
  const rowByIndex = new Map()
  for (const row of rows) {
    const inv = buildInvoice(row, today)
    if (inv) {
      invoices.push(inv)
      rowByIndex.set(inv.row_index, row)
    }
  }
  return { invoices, rowByIndex, sheet: ws }
}

// Find one row object by its 1-based rowNumber (for writes).
export async function findRowByIndex(rowIndex, sheet) {
  const ws = sheet || (await getInvoiceSheet())
  const rows = await ws.getRows()
  return rows.find((r) => r.rowNumber === Number(rowIndex)) || null
}

// Export tab constants for callers that need them.
export {
  AUDIT_TAB,
  AUDIT_HEADERS,
  DELIVERY_TAB,
  DELIVERY_HEADERS,
  META_TAB,
  META_HEADERS,
  SHEET,
}

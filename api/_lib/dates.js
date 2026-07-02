// ---------------------------------------------------------------------------
// Date helpers. Everything overdue-related is computed against a configured
// timezone (default Australia/Brisbane) rather than the server's local clock,
// which on Vercel/Render is UTC. This removes the ~10-hour nightly window where
// "due today in Brisbane" read as "due tomorrow" and mis-triggered tiers.
// ---------------------------------------------------------------------------

import { config } from './config.js'

// Returns today's calendar date in the configured zone as a 'YYYY-MM-DD' string.
export function todayISO(tz = config.timezone) {
  // en-CA formats as YYYY-MM-DD, which is exactly what we want.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year').value
  const m = parts.find((p) => p.type === 'month').value
  const d = parts.find((p) => p.type === 'day').value
  return `${y}-${m}-${d}`
}

// Current wall-clock timestamp in the configured zone, ISO-8601 with offset,
// e.g. 2026-07-02T09:30:00+10:00 — used for audit-log rows.
export function nowISO(tz = config.timezone) {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (t) => parts.find((p) => p.type === t).value
  const date = `${get('year')}-${get('month')}-${get('day')}`
  let hour = get('hour')
  if (hour === '24') hour = '00' // some engines emit 24 at midnight
  const time = `${hour}:${get('minute')}:${get('second')}`
  return `${date}T${time}${tzOffset(now, tz)}`
}

// Parse a 'YYYY-MM-DD' string to a UTC-midnight epoch for safe day arithmetic.
function utcMidnight(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

// Whole days a due date is overdue relative to today (negative = not yet due).
// Both dates are treated as plain calendar dates, so DST never skews the count.
export function daysOverdue(dueISO, today = todayISO()) {
  const due = utcMidnight(dueISO)
  const now = utcMidnight(today)
  return Math.round((now - due) / 86_400_000)
}

// '2026-07-02' -> '02 July 2026'
export function friendlyDate(isoDate) {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

// '2026-07-02' -> '02 Jul 2026' (compact form used in sheet writes)
export function shortDate(isoDate) {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

// Compute the numeric UTC offset (e.g. "+10:00") for a zone at a given instant.
function tzOffset(date, tz) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
  const parts = dtf.formatToParts(date)
  const map = {}
  for (const p of parts) map[p.type] = p.value
  let hour = map.hour === '24' ? '00' : map.hour
  const asUTC = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(hour),
    Number(map.minute),
    Number(map.second),
  )
  const diffMinutes = Math.round((asUTC - date.getTime()) / 60000)
  const sign = diffMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(diffMinutes)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  return `${sign}${hh}:${mm}`
}

// Normalise a due-date cell that may arrive as 'YYYY-MM-DD' or a spreadsheet
// date. Returns 'YYYY-MM-DD' or null if unparseable.
export function normalizeDueDate(raw) {
  const s = String(raw || '').trim()
  if (!s) return null
  // Already ISO.
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  // DD/MM/YYYY or D/M/YYYY (AU-style) — assume day-first.
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (dmy) {
    const [, d, m, y] = dmy
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10)
  }
  return null
}

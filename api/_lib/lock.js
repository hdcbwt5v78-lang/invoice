// ---------------------------------------------------------------------------
// Run lock. The reliability notes asked for a lock so the daily cron and a
// manual dashboard "Run" can't fire concurrently and double-send. Serverless
// has no shared /tmp, so the lock lives in a "Meta" tab cell instead. It's a
// best-effort guard (Sheets reads/writes aren't atomic), paired with the
// per-channel idempotency in the run itself; together they make a double-send
// very unlikely. A stale lock auto-expires after ttlSeconds.
// ---------------------------------------------------------------------------

import { ensureTab, META_TAB, META_HEADERS } from './sheets.js'
import { nowISO } from './dates.js'

const LOCK_KEY = 'run_lock'

async function lockRow() {
  const sheet = await ensureTab(META_TAB, META_HEADERS)
  const rows = await sheet.getRows()
  let row = rows.find((r) => String(r.get('Key')) === LOCK_KEY)
  return { sheet, row }
}

// Try to acquire the lock. Returns { acquired, heldBy?, since? }.
export async function acquireLock(holder, ttlSeconds = 120) {
  try {
    const { sheet, row } = await lockRow()
    const now = Date.now()
    if (row) {
      const val = String(row.get('Value') || '')
      const since = val ? Date.parse(val) : NaN
      const fresh = Number.isFinite(since) && now - since < ttlSeconds * 1000
      if (fresh) {
        return { acquired: false, heldBy: String(row.get('Updated At') || 'another run'), since: val }
      }
      row.set('Value', nowISO())
      row.set('Updated At', holder)
      await row.save()
    } else {
      await sheet.addRow({ Key: LOCK_KEY, Value: nowISO(), 'Updated At': holder })
    }
    return { acquired: true }
  } catch {
    // If the lock mechanism itself fails, don't block the run — degrade to the
    // per-channel idempotency guard.
    return { acquired: true, degraded: true }
  }
}

export async function releaseLock() {
  try {
    const { row } = await lockRow()
    if (row) {
      row.set('Value', '')
      row.set('Updated At', `released ${nowISO()}`)
      await row.save()
    }
  } catch {
    /* non-fatal */
  }
}

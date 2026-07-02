// ---------------------------------------------------------------------------
// The reminder run — the JS port of the old /api/run loop, hardened per the
// reliability notes:
//   • one run-lock so cron + manual "Run" can't double-send (lock.js)
//   • per-channel idempotency from the audit log, not a fragile sheet substring
//     (audit.js getSentReminderKeys) — a re-run only retries channels that
//     haven't already succeeded for the current tier
//   • timezone-correct overdue maths (dates.js)
//   • retry-with-backoff inside the senders (messaging.js)
//   • sheet write-back (Last Reminder Sent + Reminder Count) only on success
//
// Returns the shape runStore expects: { success, log[], sent, skipped, errors,
// run_id, dry_run }. Log entries are { message, level, status } so the UI can
// colour them (level ∈ send | fail | skip | info).
// ---------------------------------------------------------------------------

import { makeRunId } from './http.js'
import { todayISO, shortDate } from './dates.js'
import { getInvoicesWithRows } from './sheets.js'
import { getApplicableTier, formatTemplate, composeEmailBody } from './tiers.js'
import { sendEmail, sendSms } from './messaging.js'
import { logAudit, recordDelivery, getSentReminderKeys } from './audit.js'
import { acquireLock, releaseLock } from './lock.js'

const titleCase = (s) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export async function runReminders({ actor = 'system', dryRun = false } = {}) {
  const runId = makeRunId()
  const log = []
  const push = (message, level = 'info', status) => log.push({ message, level, status })

  const lock = await acquireLock(`${actor}:${runId}`, 120)
  if (!lock.acquired) {
    push(
      `A run is already in progress (since ${lock.since || 'moments ago'}) — skipped to avoid double-sending.`,
      'skip',
    )
    return { success: true, log, sent: 0, skipped: 0, errors: 0, run_id: runId, dry_run: dryRun }
  }

  let sent = 0
  let skipped = 0
  let errors = 0

  try {
    const { invoices, rowByIndex } = await getInvoicesWithRows()
    push(
      `Connected to Google Sheet — ${invoices.length} unpaid invoice(s) found.${dryRun ? ' [DRY RUN — nothing will be sent]' : ''}`,
    )

    const sentKeys = await getSentReminderKeys()
    const today = todayISO()

    for (const inv of invoices) {
      const label = inv.invoice_number || `row ${inv.row_index}`

      if (inv.snooze_until && inv.snooze_until >= today) {
        push(`SKIP ${label} · ${inv.client_name} — snoozed until ${inv.snooze_until}`, 'skip')
        skipped++
        continue
      }

      const tier = getApplicableTier(inv.days_overdue)
      if (!tier) {
        push(`SKIP ${label} · ${inv.client_name} — no reminder due`, 'skip')
        skipped++
        continue
      }

      const emailKey = `${inv.invoice_number}||${tier.label}||email`
      const smsKey = `${inv.invoice_number}||${tier.label}||sms`
      const doEmail = tier.send_email && inv.client_email && !sentKeys.has(emailKey)
      const doSms = tier.send_sms && tier.sms_body && inv.client_phone && !sentKeys.has(smsKey)

      if (!doEmail && !doSms) {
        push(`SKIP ${label} · ${inv.client_name} — ${titleCase(tier.label)} already sent`, 'skip')
        skipped++
        continue
      }

      push(`SEND ${label} · ${inv.client_name} — ${titleCase(tier.label)}`)

      const auditRows = []
      let anySuccess = false

      if (doEmail) {
        if (dryRun) {
          push(`  DRY email → ${inv.client_email}`, 'skip')
        } else {
          const subject = formatTemplate(tier.email_subject, inv)
          const body = composeEmailBody(formatTemplate(tier.email_body, inv), inv)
          const r = await sendEmail({ to: inv.client_email, subject, body })
          push(
            `  ${r.ok ? 'OK' : 'FAIL'} email → ${inv.client_email}${r.ok ? '' : ` (${r.error || r.status})`}`,
            r.ok ? 'send' : 'fail',
            r.ok ? 'SUCCESS' : 'FAILED',
          )
          auditRows.push({
            runId,
            actor,
            action: 'REMINDER_SENT',
            invoiceNumber: inv.invoice_number,
            tier: tier.label,
            channel: 'email',
            recipient: inv.client_email,
            status: r.ok ? 'SUCCESS' : 'FAILED',
            detail: r.ok ? '' : String(r.error || r.status),
          })
          if (r.ok) {
            anySuccess = true
            sentKeys.add(emailKey)
            await recordDelivery({
              invoiceNumber: inv.invoice_number,
              channel: 'email',
              status: r.status,
              providerId: r.providerId,
            })
          } else {
            errors++
          }
        }
      }

      if (doSms) {
        if (dryRun) {
          push(`  DRY sms → ${inv.client_phone}`, 'skip')
        } else {
          const smsText = formatTemplate(tier.sms_body, inv)
          const r = await sendSms({ to: inv.client_phone, body: smsText })
          push(
            `  ${r.ok ? 'OK' : 'FAIL'} sms → ${inv.client_phone}${r.ok ? '' : ` (${r.error || r.status})`}`,
            r.ok ? 'send' : 'fail',
            r.ok ? 'SUCCESS' : 'FAILED',
          )
          auditRows.push({
            runId,
            actor,
            action: 'REMINDER_SENT',
            invoiceNumber: inv.invoice_number,
            tier: tier.label,
            channel: 'sms',
            recipient: inv.client_phone,
            status: r.ok ? 'SUCCESS' : 'FAILED',
            detail: r.ok ? '' : String(r.error || r.status),
          })
          if (r.ok) {
            anySuccess = true
            sentKeys.add(smsKey)
            await recordDelivery({
              invoiceNumber: inv.invoice_number,
              channel: 'sms',
              status: r.status,
              providerId: r.providerId,
            })
          } else {
            errors++
          }
        }
      }

      if (!dryRun && auditRows.length) {
        await logAudit(auditRows)
      }

      if (!dryRun && anySuccess) {
        const row = rowByIndex.get(inv.row_index)
        if (row) {
          row.set('Last Reminder Sent', `${shortDate(today)} — ${titleCase(tier.label)}`)
          row.set('Reminder Count', inv.reminder_count + 1)
          let saved = true
          try {
            await row.save()
          } catch (e) {
            saved = false
            push(`  WARN could not update sheet for ${label}: ${e.message}`, 'fail')
          }
          if (saved) push(`  Sheet updated — reminder #${inv.reminder_count + 1} logged`)
        }
        sent++
      }
    }

    push(
      `DONE — sent ${sent}, skipped ${skipped}, errors ${errors}${dryRun ? ' [DRY RUN]' : ''}`,
      errors ? 'fail' : 'send',
    )

    if (!dryRun) {
      try {
        await logAudit({
          runId,
          actor,
          action: 'RUN_COMPLETED',
          status: errors ? 'PARTIAL' : 'SUCCESS',
          detail: `sent=${sent} skipped=${skipped} errors=${errors}`,
        })
      } catch {
        /* audit of the summary is best-effort */
      }
    }

    return { success: true, log, sent, skipped, errors, run_id: runId, dry_run: dryRun }
  } catch (err) {
    push(`ERROR ${err?.message || err}`, 'fail')
    return {
      success: false,
      log,
      sent,
      skipped,
      errors: errors + 1,
      run_id: runId,
      dry_run: dryRun,
      error: String(err?.message || err),
    }
  } finally {
    if (lock.acquired && !lock.degraded) await releaseLock()
  }
}

// ---------------------------------------------------------------------------
// Outbound messaging: SendGrid email + Twilio SMS.
//
// Both wrap the provider call in a small retry-with-backoff so a transient
// hiccup (provider 5xx, network blip, Twilio 429) doesn't silently drop a
// reminder. Permanent errors (bad address, 4xx) are NOT retried. Each function
// returns a structured result so the caller can record per-channel outcomes and
// only mark a channel "sent" on confirmed success.
// ---------------------------------------------------------------------------

import sgMail from '@sendgrid/mail'
import twilio from 'twilio'
import { config } from './config.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Retry `fn` up to `attempts` times. `isPermanent(err)` short-circuits retries
// for errors that will never succeed (e.g. HTTP 4xx from the provider).
async function withRetry(fn, { attempts = 3, baseDelay = 500, isPermanent } = {}) {
  let lastErr
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (isPermanent && isPermanent(err)) break
      if (i < attempts - 1) await sleep(baseDelay * 2 ** i)
    }
  }
  throw lastErr
}

function statusCodeOf(err) {
  return err?.code || err?.status || err?.response?.statusCode || err?.statusCode || 0
}

// ── Email ────────────────────────────────────────────────────────────────────
// Returns { ok, channel:'email', status, providerId, error }.
export async function sendEmail({ to, subject, body }) {
  if (!config.sendgridApiKey || !config.fromEmail) {
    return { ok: false, channel: 'email', status: 'CONFIG', error: 'SendGrid not configured' }
  }
  if (!to) {
    return { ok: false, channel: 'email', status: 'NO_RECIPIENT', error: 'No email address' }
  }

  sgMail.setApiKey(config.sendgridApiKey)
  const msg = {
    to,
    from: { email: config.fromEmail, name: config.fromName },
    subject,
    text: body,
    ...(config.bccEmail ? { bcc: config.bccEmail } : {}),
  }

  try {
    const [resp] = await withRetry(() => sgMail.send(msg), {
      isPermanent: (err) => {
        const c = statusCodeOf(err)
        return c >= 400 && c < 500
      },
    })
    return {
      ok: true,
      channel: 'email',
      status: 'PROCESSED', // SendGrid accepted it; delivery is async (webhooks upgrade this)
      providerId: resp?.headers?.['x-message-id'] || '',
    }
  } catch (err) {
    return {
      ok: false,
      channel: 'email',
      status: 'FAILED',
      error: err?.response?.body ? JSON.stringify(err.response.body).slice(0, 300) : String(err?.message || err),
    }
  }
}

// ── SMS ──────────────────────────────────────────────────────────────────────
// Returns { ok, channel:'sms', status, providerId, error }.
export async function sendSms({ to, body }) {
  if (!config.twilioAccountSid || !config.twilioAuthToken || !config.twilioFromNumber) {
    return { ok: false, channel: 'sms', status: 'CONFIG', error: 'Twilio not configured' }
  }
  if (!to) {
    return { ok: false, channel: 'sms', status: 'NO_RECIPIENT', error: 'No phone number' }
  }

  // Twilio wants E.164 with no spaces.
  const dest = to.replace(/\s+/g, '')
  const client = twilio(config.twilioAccountSid, config.twilioAuthToken)

  try {
    const msg = await withRetry(
      () => client.messages.create({ body, from: config.twilioFromNumber, to: dest }),
      {
        isPermanent: (err) => {
          const c = Number(err?.status) || 0
          return c >= 400 && c < 500 && c !== 429 // 429 (rate limit) is worth retrying
        },
      },
    )
    return {
      ok: true,
      channel: 'sms',
      status: (msg?.status || 'sent').toUpperCase(), // QUEUED / SENT
      providerId: msg?.sid || '',
    }
  } catch (err) {
    return {
      ok: false,
      channel: 'sms',
      status: 'FAILED',
      error: String(err?.message || err).slice(0, 300),
    }
  }
}

// ---------------------------------------------------------------------------
// Central configuration — every environment variable the API reads lives here,
// so there is a single place to see what must be set in Vercel (see BACKEND.md).
// Nothing secret is hard-coded; missing required values fail loudly at use time.
// ---------------------------------------------------------------------------

const bool = (v, fallback = false) =>
  v === undefined ? fallback : /^(1|true|yes|on)$/i.test(String(v).trim())

export const config = {
  // ── Google Sheets ────────────────────────────────────────────────────────
  spreadsheetId: process.env.SPREADSHEET_ID || '',
  // The service-account JSON, pasted whole into one env var. We also accept the
  // two fields split out, which is friendlier to some secret managers.
  googleCredentialsJson: process.env.GOOGLE_CREDENTIALS_JSON || '',
  googleClientEmail: process.env.GOOGLE_CLIENT_EMAIL || '',
  googlePrivateKey: process.env.GOOGLE_PRIVATE_KEY || '',

  // ── Time ─────────────────────────────────────────────────────────────────
  // All "is this overdue?" maths is done against this zone, not server local
  // time — this is the fix for the UTC-vs-Brisbane off-by-one-day bug.
  timezone: process.env.TIMEZONE || 'Australia/Brisbane',

  // ── SendGrid (email) ─────────────────────────────────────────────────────
  sendgridApiKey: process.env.SENDGRID_API_KEY || '',
  fromEmail: process.env.FROM_EMAIL || '',
  fromName: process.env.FROM_NAME || 'NexGen Systems',
  bccEmail: process.env.BCC_EMAIL || '',

  // ── Twilio (SMS) ─────────────────────────────────────────────────────────
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',

  // ── Anthropic (AI follow-ups) ────────────────────────────────────────────
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'claude-haiku-4-5',

  // ── Auth ─────────────────────────────────────────────────────────────────
  // Used to sign the session cookie. MUST be set in production.
  appSecret: process.env.APP_SECRET || '',
  // Preferred: a bcrypt hash (generate with scripts/hash-password.mjs).
  // Fallback: a plaintext password, supported only to ease first migration.
  dashboardPasswordHash: process.env.DASHBOARD_PASSWORD_HASH || '',
  dashboardPassword: process.env.DASHBOARD_PASSWORD || '',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 24 * 7),

  // ── Owner / business identity ────────────────────────────────────────────
  ownerEmail: process.env.OWNER_EMAIL || '',
  ownerName: process.env.OWNER_NAME || 'there',
  businessName: process.env.BUSINESS_NAME || process.env.FROM_NAME || 'NexGen Systems',
  businessAddress: process.env.BUSINESS_ADDRESS || '',

  // ── Optional features ────────────────────────────────────────────────────
  // If set, a "pay this invoice" link is appended to reminder emails. Supports
  // a {invoice_number} placeholder; otherwise the raw link is used as-is.
  paymentLink: process.env.PAYMENT_LINK || '',

  // ── Cron protection ──────────────────────────────────────────────────────
  cronSecret: process.env.CRON_SECRET || '',
  // Shared secret that provider webhooks must present as ?token= (defence in
  // depth alongside Twilio signature validation).
  webhookSecret: process.env.WEBHOOK_SECRET || '',

  // ── Environment ──────────────────────────────────────────────────────────
  isProd: (process.env.VERCEL_ENV || process.env.NODE_ENV) === 'production',
  allowInsecureCookie: bool(process.env.ALLOW_INSECURE_COOKIE, false),
}

// Sheet layout (row 1 = headers). Written by column letter, read by header name.
export const SHEET = {
  headers: [
    'Invoice Number', // A
    'Client Name', // B
    'Client Email', // C
    'Client Phone', // D
    'Amount Due', // E
    'Due Date', // F
    'Status', // G
    'Last Reminder Sent', // H
    'Reminder Count', // I
    'Snooze Until', // J  (new — powers per-invoice snooze)
  ],
  col: {
    status: 'G',
    lastReminder: 'H',
    reminderCount: 'I',
    snoozeUntil: 'J',
  },
}

export const AUDIT_TAB = 'Audit'
export const AUDIT_HEADERS = [
  'Timestamp',
  'Run ID',
  'Actor',
  'Action',
  'Invoice Number',
  'Tier',
  'Channel',
  'Recipient',
  'Status',
  'Detail',
]

export const DELIVERY_TAB = 'Delivery'
export const DELIVERY_HEADERS = [
  'Invoice Number',
  'Channel',
  'Action',
  'Status',
  'Timestamp',
  'Provider ID',
]

export const META_TAB = 'Meta'
export const META_HEADERS = ['Key', 'Value', 'Updated At']

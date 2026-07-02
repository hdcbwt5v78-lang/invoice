# NexGen Systems — Backend (Vercel Serverless)

The backend is a set of **Vercel serverless functions** under [`/api`](./api), deployed in the **same project** as the React frontend. Because they share one origin in production, there is no CORS and no cross-site-cookie configuration — the session cookie "just works". **Google Sheets remains the only data store** (no database).

This replaces the previous Flask app on Render. The old `app.py` / `invoice_chaser.py` logic has been ported to JavaScript and hardened along the way.

---

## 1. What got fixed vs. the old backend

| # | Old behaviour | Now |
|---|---|---|
| 1 | `date.today()` used the server's clock (UTC on the host), so late-evening AEST reminders fired against the wrong day | All overdue maths runs in a configured `TIMEZONE` (default `Australia/Brisbane`) — [`_lib/dates.js`](./api/_lib/dates.js) |
| 2 | "Already sent?" was a fragile substring test on the sheet's *Last Reminder Sent* cell | An append-only **Audit** tab is the source of truth; dedupe matches exactly on `invoice + tier + channel` — [`_lib/audit.js`](./api/_lib/audit.js) |
| 3 | A failed send was silently dropped; a partial send could re-send the channel that already went out | Senders retry transient failures with backoff; the run only retries the **specific channel** that hasn't succeeded — [`_lib/messaging.js`](./api/_lib/messaging.js), [`_lib/reminders.js`](./api/_lib/reminders.js) |
| 4 | No lock — the cron and a manual "Run" could double-send | A best-effort run-lock in a **Meta** tab, with a stale-lock timeout, plus the per-channel idempotency above — [`_lib/lock.js`](./api/_lib/lock.js) |
| 5 | Tiers + logic were duplicated across two files that had already drifted | One definition of everything in [`_lib/`](./api/_lib) |

**New capabilities:** per-invoice **snooze**; an **audit log** + per-invoice history; **delivery tracking** (SendGrid/Twilio webhooks upgrade the status badges); **AI-drafted** follow-ups (Claude); a **payment link** and an Australian **Spam Act 2003** footer on every reminder email.

---

## 2. Architecture

```
nexgen-frontend/
├── src/                 React app (unchanged) — calls /api/*
├── api/
│   ├── _lib/            shared core (config, sheets, tiers, dates, auth,
│   │                    messaging, ai, audit, lock, reminders, reports, http)
│   ├── *.js             one file per endpoint (login, invoices, run, …)
│   ├── audit/           /api/audit and /api/audit/[invoice]
│   ├── cron/            /api/cron/run, /api/cron/weekly-report
│   └── webhooks/        /api/webhooks/sendgrid, /api/webhooks/twilio
├── scripts/hash-password.mjs
└── vercel.json          rewrites (SPA), crons, function maxDuration
```

Files/folders under `api/_lib` are **not** routes (the leading underscore tells Vercel to skip them).

---

## 3. Environment variables

All variables are read in [`_lib/config.js`](./api/_lib/config.js). See [`.env.example`](./.env.example) for the annotated list. Set them in **Vercel → Project → Settings → Environment Variables** (and in `.env.local` for `vercel dev`).

**Required:** `SPREADSHEET_ID`, `GOOGLE_CREDENTIALS_JSON`, `APP_SECRET`, `DASHBOARD_PASSWORD_HASH` (or `DASHBOARD_PASSWORD`), `SENDGRID_API_KEY`, `FROM_EMAIL`, `CRON_SECRET`.

**Recommended:** `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` (SMS), `ANTHROPIC_API_KEY` (AI drafting), `OWNER_EMAIL` (reports/escalation), `BUSINESS_ADDRESS` (Spam Act), `WEBHOOK_SECRET` (webhooks), `PAYMENT_LINK`.

Server-side variables must **not** be prefixed `VITE_` — only `VITE_` vars are exposed to the browser bundle.

---

## 4. Google Sheet setup

1. In Google Cloud, create a **service account**, enable the **Google Sheets API**, and create a **JSON key**. Put the whole JSON into `GOOGLE_CREDENTIALS_JSON`.
2. **Share the spreadsheet** with the service account's `client_email` as an **Editor**.
3. The **invoice worksheet** (first tab) uses a header row. Columns are read **by header name**, so order is flexible, but the expected headers are:

   `Invoice Number | Client Name | Client Email | Client Phone | Amount Due | Due Date | Status | Last Reminder Sent | Reminder Count | Snooze Until`

   **Add the `Snooze Until` column** if your existing sheet doesn't have it (column J in the original layout). `Due Date` may be `YYYY-MM-DD` or `DD/MM/YYYY`.

4. Three auxiliary tabs are **created automatically** on first use — you don't need to add them by hand:
   - **Audit** — every action (powers the Audit page, the per-invoice history, and send-dedupe)
   - **Delivery** — latest email/sms delivery state per invoice (powers the Delivery column)
   - **Meta** — holds the run-lock

---

## 5. Authentication

Stateless, signed **HttpOnly** cookie (`nexgen_session`), `SameSite=Lax`, `Secure` in production — see [`_lib/auth.js`](./api/_lib/auth.js). No server-side session store is needed.

Generate a password hash and set it as `DASHBOARD_PASSWORD_HASH`:

```bash
npm run hash-password -- "your new password"
```

A plaintext `DASHBOARD_PASSWORD` still works as a fallback (with a warning in the logs) so nothing breaks before you set the hash — but set the hash and remove the plaintext value.

---

## 6. Scheduled runs (Vercel Cron)

Configured in [`vercel.json`](./vercel.json):

- `POST`→`GET /api/cron/run` — **daily 22:00 UTC = 08:00 AEST** (the reminder cycle)
- `GET /api/cron/weekly-report` — **Sunday 23:00 UTC = Monday 09:00 AEST**

Vercel automatically calls these with `Authorization: Bearer $CRON_SECRET`. **`CRON_SECRET` must be set**, or the endpoints return 500 (they refuse to run unauthenticated).

**Plan limits:** on the Hobby plan, cron jobs run at most once per day and are limited in number; schedules may be delayed. For tighter timing or more frequent runs, use a Pro plan (or trigger `/api/cron/run` from an external scheduler that sends the same Bearer header). Adjust the schedule to your timezone as needed.

---

## 7. Delivery webhooks (optional but recommended)

These upgrade the Delivery badges from "Queued/Sent" to "Delivered/Opened/Bounced/…". Events are matched to the invoice by **provider message ID** (captured when the message is sent), so no extra tagging is required.

Both endpoints are gated by a shared secret in the query string. Set `WEBHOOK_SECRET`, then configure:

- **SendGrid** → Settings → Mail Settings → **Event Webhook**
  URL: `https://YOUR_DOMAIN/api/webhooks/sendgrid?token=YOUR_WEBHOOK_SECRET`
  Select the events you care about (delivered, opened, clicked, bounced, dropped, spam report, unsubscribe, deferred). *Hardening:* SendGrid can additionally sign events (ECDSA); enable "Signed Event Webhook" and verify the signature for defence beyond the token.

- **Twilio** → the messaging status callback URL:
  `https://YOUR_DOMAIN/api/webhooks/twilio?token=YOUR_WEBHOOK_SECRET`
  If `TWILIO_AUTH_TOKEN` is set, the `X-Twilio-Signature` is also checked (a mismatch is logged but not rejected, since proxy URL rewriting can cause false negatives and the token already authenticates the caller).

---

## 8. Local development

Use the Vercel CLI so the functions and the frontend run together on one origin, exactly like production:

```bash
npm install
npm i -g vercel        # if you don't have it
vercel dev             # serves the app + /api on http://localhost:3000
```

Put your secrets in `.env.local`. (`npm run dev` alone runs only the Vite frontend; set `VITE_API_TARGET` to a deployed backend if you want to use it against a live API — see [`vite.config.js`](./vite.config.js).)

---

## 9. Deploy

Import the repo into Vercel (framework preset **Vite** is auto-detected), set the environment variables from §3, and deploy. The SPA rewrite in `vercel.json` sends everything except `/api/*` to `index.html`, and the functions serve `/api/*`. See [DEPLOY.md](./DEPLOY.md) for the step-by-step.

---

## 10. ⚠️ Security — rotate the leaked credentials

The original backend archive committed real secrets (a Google service-account **private key** in `credentials.json`, plus SendGrid/Twilio keys and the dashboard password in `.env`). Treat all of these as **compromised** and rotate them before go-live:

- **Google:** delete the exposed service-account key in Google Cloud → IAM → Service Accounts → Keys, and create a new one.
- **SendGrid:** delete that API key and issue a new one.
- **Twilio:** rotate the auth token.
- **Dashboard:** choose a new password and store only its hash (`DASHBOARD_PASSWORD_HASH`).

Never commit `.env` or `credentials.json` — both are git-ignored here, and all secrets belong in Vercel's environment variables.

---

## 11. Endpoint reference

All responses are JSON. Authenticated endpoints require the session cookie; a missing/expired cookie returns `401` (except `check-auth`, which always returns `200`).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/check-auth` | `{ authenticated }` (always 200) |
| POST | `/api/login` | `{ password }` → sets cookie; wrong password returns `200 {success:false}` |
| POST | `/api/logout` | clears the cookie |
| GET | `/api/invoices` | `{ invoices: [...] }` |
| GET | `/api/stats` | `{ stats: {...} }` |
| GET | `/api/invoice-statuses` | `{ statuses: {...} }` delivery state per invoice |
| POST | `/api/run` | run reminders; body `{ dry_run: true }` for a safe test |
| POST | `/api/mark-paid` | `{ row_index, invoice_number }` |
| POST | `/api/snooze` | `{ row_index, invoice_number, snooze_until }` (empty clears) |
| POST | `/api/send-client` | (invoice body) email the invoice to the client |
| POST | `/api/payment-confirmed` | (invoice body) thank-you email |
| POST | `/api/escalation-check` | alert the owner about 14+ day invoices |
| POST | `/api/weekly-report` | email the owner the weekly summary |
| POST | `/api/generate-followup` | `{ row_index, channel, extra_context? }` → `{ draft }` |
| POST | `/api/send-custom` | `{ row_index, channel, subject?, body }` |
| POST | `/api/add-invoice` | append a new invoice row |
| GET | `/api/audit` | `{ entries: [...] }` full audit log |
| GET | `/api/audit/:invoice` | `{ entries: [...] }` for one invoice |
| GET | `/api/cron/run` | daily run (Bearer `CRON_SECRET`) |
| GET | `/api/cron/weekly-report` | weekly report (Bearer `CRON_SECRET`) |
| POST | `/api/webhooks/sendgrid` | email delivery events (`?token=`) |
| POST | `/api/webhooks/twilio` | SMS status callbacks (`?token=`) |

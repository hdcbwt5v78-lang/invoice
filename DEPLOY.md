# Deploying NexGen Systems

This is a **single Vercel project**: a React + Vite single-page app **and** its
backend, which runs as Vercel **serverless functions** under [`/api`](./api).
Frontend and backend share one origin, so the session cookie is first-party —
there is **no CORS and no cross-site-cookie setup**. Google Sheets is the data
store.

> For everything backend-specific — environment variables, Google Sheet setup,
> auth, cron, webhooks, and the endpoint reference — see **[BACKEND.md](./BACKEND.md)**.
> This file covers deploying and running the whole thing.

---

## 1. Local development

```bash
npm install
npm i -g vercel          # once, if you don't have the Vercel CLI
vercel dev               # runs the app + /api together at http://localhost:3000
```

`vercel dev` serves the frontend and the serverless functions on one origin,
exactly like production. Put your secrets in `.env.local` (git-ignored); the
required keys are listed in [`.env.example`](./.env.example) and explained in
[BACKEND.md §3](./BACKEND.md).

Frontend-only scripts:

```bash
npm run build     # production build → dist/
npm run preview   # serve the built frontend locally
npm run lint      # eslint across src/ and api/ (zero warnings enforced)
```

`npm run dev` runs **only** the Vite frontend (no `/api`). If you want to run the
frontend that way against a *deployed* backend, set `VITE_API_TARGET` to that
URL in `.env.local` and Vite will proxy `/api` there (see `vite.config.js`).

---

## 2. Deploy to Vercel

1. Push this folder to a Git repo and **import it in Vercel** (or run `vercel`
   from the CLI). The **Vite** framework preset is auto-detected; build settings
   are pinned in [`vercel.json`](./vercel.json) (build `npm run build`, output
   `dist/`).
2. Add the **environment variables** in **Project → Settings → Environment
   Variables** — see [`.env.example`](./.env.example) and [BACKEND.md §3](./BACKEND.md).
   At minimum: `SPREADSHEET_ID`, `GOOGLE_CREDENTIALS_JSON`, `APP_SECRET`,
   `DASHBOARD_PASSWORD_HASH`, `SENDGRID_API_KEY`, `FROM_EMAIL`, `CRON_SECRET`.
3. **Deploy.**

That's it — no second service. `vercel.json` sends every non-`/api` path to
`index.html` (SPA routing) and Vercel serves `/api/*` from the functions. The
cron schedules in `vercel.json` are registered automatically.

After the first deploy, finish the one-time setup in **[BACKEND.md](./BACKEND.md)**:
share the Google Sheet with the service account (§4), set a password hash (§5),
and — if you use them — point the SendGrid/Twilio webhooks at your domain (§7).

---

## 3. ⚠️ Before go-live: rotate the old secrets

The previous backend committed real credentials (Google service-account key,
SendGrid/Twilio keys, dashboard password). Rotate all of them and store only the
new values in Vercel's environment variables. Details in
[BACKEND.md §10](./BACKEND.md).

---

## 4. Pointing at a different Google Sheet / providers

Everything is configuration — no source changes. Change the relevant environment
variable in Vercel (e.g. `SPREADSHEET_ID`, `SENDGRID_API_KEY`) and redeploy, or
update `.env.local` and restart `vercel dev` locally.

---

## 5. Troubleshooting

**Login succeeds then bounces back to `/login`.** The session cookie isn't
sticking. With this same-origin setup that usually means `APP_SECRET` isn't set
(the cookie can't be signed/verified) — check the function logs for an
`APP_SECRET is not set` error, and confirm you're on HTTPS in production.

**`/api/*` returns 404.** Make sure the `api/` folder deployed and that
`vercel.json` is present (its rewrite deliberately excludes `/api/`). Locally,
remember `npm run dev` alone doesn't serve `/api` — use `vercel dev`.

**Client routes 404 on refresh.** Ensure `vercel.json` deployed; it rewrites
non-API paths to `index.html`.

**A reminder run reports Google errors.** Confirm the Sheet is shared with the
service account's `client_email` as an Editor, `SPREADSHEET_ID` is correct, and
`GOOGLE_CREDENTIALS_JSON` contains the full, valid JSON key.

**Cron didn't fire.** `CRON_SECRET` must be set (the endpoint refuses to run
without it). Note the Hobby-plan cron limits in [BACKEND.md §6](./BACKEND.md).

**Function timeouts on large sends.** `vercel.json` sets `maxDuration` to 60s.
Very large invoice volumes may need batching or a plan with a higher limit.

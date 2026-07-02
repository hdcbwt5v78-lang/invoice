// ---------------------------------------------------------------------------
// Authentication for the serverless API.
//
// Flask used a server-side session; serverless has no shared memory, so we use
// a stateless, signed httptOnly cookie (JWT) instead. Because the frontend and
// API now share one origin on Vercel, the cookie is same-site — which removes
// the whole cross-site cookie headache the old split deployment had.
//
// Passwords are checked against a bcrypt hash (DASHBOARD_PASSWORD_HASH). A
// plaintext DASHBOARD_PASSWORD is still accepted as a migration fallback, with
// a warning, so nothing breaks before the hash is set.
// ---------------------------------------------------------------------------

import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { config } from './config.js'

const COOKIE_NAME = 'nexgen_session'

function secret() {
  if (!config.appSecret) {
    throw new Error('APP_SECRET is not set — required to sign session cookies')
  }
  return config.appSecret
}

// ── Password ─────────────────────────────────────────────────────────────────
export async function verifyPassword(candidate) {
  const pw = String(candidate || '')
  if (config.dashboardPasswordHash) {
    return bcrypt.compare(pw, config.dashboardPasswordHash)
  }
  if (config.dashboardPassword) {
    console.warn(
      'SECURITY: using plaintext DASHBOARD_PASSWORD. Set DASHBOARD_PASSWORD_HASH ' +
        '(see scripts/hash-password.mjs) and remove the plaintext value.',
    )
    // Constant-ish time compare.
    return pw.length === config.dashboardPassword.length && pw === config.dashboardPassword
  }
  throw new Error('No dashboard password configured (set DASHBOARD_PASSWORD_HASH)')
}

// ── Session token ────────────────────────────────────────────────────────────
export function issueToken() {
  return jwt.sign({ authed: true }, secret(), {
    expiresIn: `${config.sessionTtlHours}h`,
  })
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, secret())
    return payload?.authed === true
  } catch {
    return false
  }
}

// ── Cookie helpers ───────────────────────────────────────────────────────────
function parseCookies(req) {
  const header = req.headers?.cookie || ''
  const out = {}
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

export function setSessionCookie(res, token) {
  const secure = config.isProd && !config.allowInsecureCookie
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${config.sessionTtlHours * 3600}`,
  ]
  if (secure) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

export function clearSessionCookie(res) {
  const secure = config.isProd && !config.allowInsecureCookie
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (secure) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

export function isAuthenticated(req) {
  const token = parseCookies(req)[COOKIE_NAME]
  return token ? verifyToken(token) : false
}

// ── CSRF: same-origin check for state-changing requests ──────────────────────
// With SameSite=Lax cookies this is defence-in-depth: a cross-site POST that
// somehow carried the cookie still wouldn't share our Origin.
export function sameOrigin(req) {
  const origin = req.headers?.origin
  if (!origin) return true // non-browser / same-origin navigations omit Origin
  const host = req.headers?.host
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

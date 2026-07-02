// ---------------------------------------------------------------------------
// Small HTTP helpers shared by every route handler.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto'

// Parse a JSON request body robustly across Vercel's parsing modes.
export async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body
  }
  if (typeof req.body === 'string' && req.body.length) {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  // Fall back to reading the raw stream.
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return {}
  }
}

export function json(res, status, data) {
  res.status(status)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.send(JSON.stringify(data))
}

export const ok = (res, data = {}) => json(res, 200, { success: true, ...data })
export const badRequest = (res, error) => json(res, 400, { success: false, error })
export const unauthorized = (res, error = 'Not authenticated') =>
  json(res, 401, { success: false, error })
export const forbidden = (res, error = 'Forbidden') => json(res, 403, { success: false, error })
export const notFound = (res, error = 'Not found') => json(res, 404, { success: false, error })
export const methodNotAllowed = (res, error = 'Method not allowed') =>
  json(res, 405, { success: false, error })
export const serverError = (res, error) =>
  json(res, 500, { success: false, error: String(error?.message || error) })

// Short, human-legible run identifier for grouping audit rows from one run.
export function makeRunId() {
  return 'run_' + crypto.randomBytes(4).toString('hex')
}

// Wrap a handler with method-checking, cookie auth, and uniform error handling
// so every route stays a few lines. `method` may be a string or array; set
// `auth:false` for public endpoints (login, check-auth, webhooks).
export function guard(handler, { method = 'GET', auth = true } = {}) {
  const methods = Array.isArray(method) ? method : [method]
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) return methodNotAllowed(res)
      if (auth) {
        // Imported lazily to avoid loading jsonwebtoken/bcrypt on public routes.
        const { isAuthenticated } = await import('./auth.js')
        if (!isAuthenticated(req)) return unauthorized(res)
      }
      return await handler(req, res)
    } catch (err) {
      return serverError(res, err)
    }
  }
}

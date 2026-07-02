// ---------------------------------------------------------------------------
// API client
//
// All calls send the session cookie via `credentials: 'include'`.
//
//  • Local dev: VITE_API_BASE_URL is empty, so requests hit `/api/...` and the
//    Vite proxy forwards them to the Render backend (same-origin to the
//    browser, so the Flask session cookie just works).
//  • Production: set VITE_API_BASE_URL to the absolute backend URL. Requests go
//    cross-origin, which requires the backend's CORS + cookie config described
//    in DEPLOY.md.
//
// A 401 from any endpoint dispatches a `nexgen:unauthorized` window event.
// authStore listens for it and clears auth + the router redirects to /login.
// Using an event (rather than importing the store here) avoids a circular
// dependency between the client and the store.
// ---------------------------------------------------------------------------

const BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

export const UNAUTHORIZED_EVENT = 'nexgen:unauthorized'

export class ApiError extends Error {
  constructor(message, { status = 0, data = null, isNetwork = false } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.isNetwork = isNetwork
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    // fetch only rejects on network failure / CORS, not on HTTP error codes.
    if (err?.name === 'AbortError') throw err
    throw new ApiError('Could not connect to backend', { isNetwork: true })
  }

  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    throw new ApiError('Your session has expired. Please sign in again.', {
      status: 401,
    })
  }

  // Attempt to parse a JSON body; tolerate empty/non-JSON responses.
  let data = null
  const text = await res.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { raw: text }
    }
  }

  if (!res.ok) {
    const message =
      data?.error || data?.message || `Request failed (${res.status})`
    throw new ApiError(message, { status: res.status, data })
  }

  return data
}

export const api = {
  // ---- Auth -------------------------------------------------------------
  checkAuth: () => request('/api/check-auth'),
  login: (password) => request('/api/login', { method: 'POST', body: { password } }),
  logout: () => request('/api/logout', { method: 'POST', body: {} }),

  // ---- Core data --------------------------------------------------------
  getInvoices: () => request('/api/invoices'),
  getStats: () => request('/api/stats'),
  getStatuses: () => request('/api/invoice-statuses'),

  // ---- Actions ----------------------------------------------------------
  run: () => request('/api/run', { method: 'POST', body: {} }),
  markPaid: (rowIndex, invoiceNumber) =>
    request('/api/mark-paid', {
      method: 'POST',
      body: { row_index: rowIndex, invoice_number: invoiceNumber },
    }),
  snooze: (rowIndex, invoiceNumber, snoozeUntil) =>
    request('/api/snooze', {
      method: 'POST',
      body: {
        row_index: rowIndex,
        invoice_number: invoiceNumber,
        snooze_until: snoozeUntil || '',
      },
    }),
  sendClient: (invoice) =>
    request('/api/send-client', { method: 'POST', body: invoice }),
  escalationCheck: () => request('/api/escalation-check', { method: 'POST', body: {} }),
  weeklyReport: () => request('/api/weekly-report', { method: 'POST', body: {} }),
  paymentConfirmed: (invoice) =>
    request('/api/payment-confirmed', { method: 'POST', body: invoice }),

  // ---- AI follow-up -----------------------------------------------------
  generateFollowup: (rowIndex, channel, extraContext) =>
    request('/api/generate-followup', {
      method: 'POST',
      body: {
        row_index: rowIndex,
        channel,
        ...(extraContext ? { extra_context: extraContext } : {}),
      },
    }),
  sendCustom: (rowIndex, channel, subject, body) =>
    request('/api/send-custom', {
      method: 'POST',
      body: {
        row_index: rowIndex,
        channel,
        ...(subject !== undefined ? { subject } : {}),
        body,
      },
    }),

  // ---- Add invoice ------------------------------------------------------
  // NOTE: the provided backend reference does not document a create-invoice
  // endpoint. The Add Invoice modal posts here; wire up POST /api/add-invoice
  // on the backend (or change this path) for it to succeed end-to-end. See
  // DEPLOY.md → "Add Invoice endpoint".
  addInvoice: (payload) =>
    request('/api/add-invoice', { method: 'POST', body: payload }),

  // ---- Audit ------------------------------------------------------------
  getAudit: () => request('/api/audit'),
  getAuditFor: (invoiceNumber) =>
    request(`/api/audit/${encodeURIComponent(invoiceNumber)}`),
}

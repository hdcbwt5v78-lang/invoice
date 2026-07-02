import { create } from 'zustand'
import { api } from '../api/client'

// Normalise a log entry (string or object) into { text, level } where level is
// one of send | fail | skip | info, used for colour coding in RunLogPanel.
function classify(entry) {
  let text = ''
  let level = 'info'

  if (typeof entry === 'string') {
    text = entry
  } else if (entry && typeof entry === 'object') {
    text = entry.message || entry.text || entry.detail || JSON.stringify(entry)
    if (entry.level) level = String(entry.level).toLowerCase()
    if (entry.status) {
      const s = String(entry.status).toUpperCase()
      if (s === 'SUCCESS') level = 'send'
      else if (s === 'FAILED' || s === 'ERROR') level = 'fail'
      else if (s === 'SKIPPED') level = 'skip'
    }
  }

  // Keyword fallback / override based on the text itself.
  const upper = text.toUpperCase()
  if (level === 'info') {
    if (/\b(FAIL|ERROR|BOUNCE|UNDELIVERED)\b/.test(upper)) level = 'fail'
    else if (/\b(SKIP|SKIPPED|SNOOZE)\b/.test(upper)) level = 'skip'
    else if (/\b(SEND|SENT|SUCCESS|DELIVERED|REMINDER)\b/.test(upper)) level = 'send'
  }

  return { text, level }
}

export const useRunStore = create((set) => ({
  log: [],
  summary: null, // { sent, skipped, errors, runId, dryRun }
  running: false,
  lastRunAt: null,
  error: null,

  run: async () => {
    set({ running: true, error: null })
    try {
      const data = await api.run()
      const log = Array.isArray(data?.log) ? data.log.map(classify) : []
      const summary = {
        sent: data?.sent ?? 0,
        skipped: data?.skipped ?? 0,
        errors: data?.errors ?? 0,
        runId: data?.run_id || null,
        dryRun: !!data?.dry_run,
      }
      set({
        log,
        summary,
        running: false,
        lastRunAt: new Date().toISOString(),
      })
      return { success: true, summary }
    } catch (err) {
      set({ running: false, error: err?.message || 'Run failed' })
      return { success: false, error: err?.message || 'Run failed' }
    }
  },

  clear: () => set({ log: [], summary: null, lastRunAt: null, error: null }),
}))

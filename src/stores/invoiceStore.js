import { create } from 'zustand'
import { api } from '../api/client'

export const useInvoiceStore = create((set, get) => ({
  invoices: [],
  stats: null,
  statuses: {},
  loading: false,
  refreshing: false,
  loaded: false,
  error: null,

  // Full load with a skeleton state — used on first mount of a page.
  fetch: async () => {
    set({ loading: true, error: null })
    await get()._load()
    set({ loading: false, loaded: true })
  },

  // Quiet reload without the skeleton — used after actions and on the
  // "refresh" affordance.
  refresh: async () => {
    set({ refreshing: true })
    await get()._load()
    set({ refreshing: false, loaded: true })
  },

  _load: async () => {
    try {
      const [invoicesRes, statsRes, statusesRes] = await Promise.all([
        api.getInvoices(),
        api.getStats(),
        api.getStatuses(),
      ])
      set({
        invoices: invoicesRes?.invoices || [],
        stats: statsRes?.stats || null,
        statuses: statusesRes?.statuses || {},
        error: null,
      })
    } catch (err) {
      set({ error: err?.message || 'Failed to load invoices' })
      throw err
    }
  },

  // Merge partial fields into a single invoice by row_index (optimistic UI).
  patchInvoice: (rowIndex, patch) =>
    set((state) => ({
      invoices: state.invoices.map((inv) =>
        inv.row_index === rowIndex ? { ...inv, ...patch } : inv,
      ),
    })),
}))

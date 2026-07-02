import { create } from 'zustand'

const MAX_TOASTS = 3
const DEFAULT_DURATION = 4000

let counter = 0

export const useToastStore = create((set, get) => ({
  toasts: [],

  add: (message, type = 'info', duration = DEFAULT_DURATION) => {
    const id = ++counter
    set((state) => {
      // Keep the newest MAX_TOASTS; drop the oldest when full.
      const next = [...state.toasts, { id, message, type }]
      return { toasts: next.slice(-MAX_TOASTS) }
    })

    if (duration > 0) {
      setTimeout(() => get().remove(id), duration)
    }
    return id
  },

  remove: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  // Convenience helpers.
  success: (message, duration) => get().add(message, 'success', duration),
  error: (message, duration) => get().add(message, 'danger', duration),
  info: (message, duration) => get().add(message, 'info', duration),
}))

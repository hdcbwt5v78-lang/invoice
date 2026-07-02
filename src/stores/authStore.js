import { create } from 'zustand'
import { api, ApiError } from '../api/client'

export const useAuthStore = create((set) => ({
  authenticated: false,
  // `initializing` is true until the first checkAuth resolves so the router can
  // show a splash rather than briefly flashing the login page.
  initializing: true,
  loggingIn: false,
  error: null,

  checkAuth: async () => {
    try {
      const data = await api.checkAuth()
      set({ authenticated: !!data?.authenticated, initializing: false })
      return !!data?.authenticated
    } catch {
      set({ authenticated: false, initializing: false })
      return false
    }
  },

  login: async (password) => {
    set({ loggingIn: true, error: null })
    try {
      const data = await api.login(password)
      if (data?.success) {
        set({ authenticated: true, loggingIn: false, error: null })
        return { success: true }
      }
      const message = data?.error || 'Incorrect password. Please try again.'
      set({ loggingIn: false, error: message })
      return { success: false, error: message }
    } catch (err) {
      const message =
        err instanceof ApiError && err.isNetwork
          ? 'Could not connect to backend.'
          : err?.message || 'Something went wrong. Please try again.'
      set({ loggingIn: false, error: message })
      return { success: false, error: message }
    }
  },

  logout: async () => {
    try {
      await api.logout()
    } catch {
      // Even if the request fails, drop local auth so the user isn't stuck.
    } finally {
      set({ authenticated: false })
    }
  },

  // Called by the global `nexgen:unauthorized` handler when any request 401s.
  clearAuth: () => set({ authenticated: false }),
}))

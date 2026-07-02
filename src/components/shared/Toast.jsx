import { useEffect } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'
import { useToastStore } from '../../stores/toastStore'

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    ring: 'border-green-200 dark:border-green-900',
    iconColor: 'text-green-600 dark:text-green-400',
  },
  danger: {
    icon: AlertCircle,
    ring: 'border-red-200 dark:border-red-900',
    iconColor: 'text-red-600 dark:text-red-400',
  },
  info: {
    icon: Info,
    ring: 'border-brand-200 dark:border-brand-900',
    iconColor: 'text-brand-600 dark:text-brand-400',
  },
}

function ToastItem({ toast, onDismiss }) {
  const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info
  const Icon = style.icon

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg shadow-gray-900/5 animate-slide-in-right dark:bg-gray-900 dark:shadow-black/30 ${style.ring}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <p className="flex-1 text-sm leading-snug text-gray-700 dark:text-gray-200">
        {toast.message}
      </p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="rounded-md p-0.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts)
  const remove = useToastStore((s) => s.remove)

  // Dismiss the top toast with Escape for keyboard users.
  useEffect(() => {
    if (toasts.length === 0) return
    const onKey = (e) => {
      if (e.key === 'Escape') remove(toasts[toasts.length - 1].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toasts, remove])

  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={remove} />
      ))}
    </div>
  )
}

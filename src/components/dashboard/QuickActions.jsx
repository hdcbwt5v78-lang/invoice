import { useState } from 'react'
import { ShieldAlert, FileBarChart } from 'lucide-react'
import { api } from '../../api/client'
import { useToastStore } from '../../stores/toastStore'
import LoadingSpinner from '../shared/LoadingSpinner'

function ActionButton({ icon: Icon, title, description, onRun }) {
  const [loading, setLoading] = useState(false)
  const addToast = useToastStore((s) => s.add)

  const handleClick = async () => {
    setLoading(true)
    try {
      const data = await onRun()
      const message = data?.message || 'Done'
      addToast(message, data?.success === false ? 'danger' : 'success')
    } catch (err) {
      addToast(err?.message || 'Action failed', 'danger')
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      aria-busy={loading || undefined}
      className="group flex flex-1 items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-70 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-700 dark:hover:bg-brand-600/10"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500 transition-colors group-hover:bg-brand-100 group-hover:text-brand-600 dark:bg-gray-800 dark:text-gray-400 dark:group-hover:bg-brand-600/20 dark:group-hover:text-brand-300">
        {loading ? <LoadingSpinner size="md" /> : <Icon className="h-5 w-5" aria-hidden="true" />}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{description}</p>
      </div>
    </button>
  )
}

export default function QuickActions() {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Quick actions</h2>
      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
        Run an off-cycle check or generate a report on demand.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <ActionButton
          icon={ShieldAlert}
          title="Escalation check"
          description="Flag invoices that need escalation"
          onRun={() => api.escalationCheck()}
        />
        <ActionButton
          icon={FileBarChart}
          title="Weekly report"
          description="Email the outstanding-invoices summary"
          onRun={() => api.weeklyReport()}
        />
      </div>
    </section>
  )
}

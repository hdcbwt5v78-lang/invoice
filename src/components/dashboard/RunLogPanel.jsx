import { useEffect, useRef } from 'react'
import { Terminal, CheckCircle2, XCircle, MinusCircle } from 'lucide-react'
import { useRunStore } from '../../stores/runStore'
import { formatDateTime, formatRelative } from '../../utils/formatters'
import LoadingSpinner from '../shared/LoadingSpinner'

const LINE_STYLES = {
  send: 'text-green-600 dark:text-green-400',
  fail: 'text-red-600 dark:text-red-400',
  skip: 'text-gray-400 dark:text-gray-500',
  info: 'text-gray-600 dark:text-gray-300',
}

const LINE_GLYPH = {
  send: '＋',
  fail: '✕',
  skip: '−',
  info: '·',
}

function SummaryChip({ icon: Icon, label, value, tone }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label} {value}
    </span>
  )
}

export default function RunLogPanel() {
  const log = useRunStore((s) => s.log)
  const summary = useRunStore((s) => s.summary)
  const running = useRunStore((s) => s.running)
  const lastRunAt = useRunStore((s) => s.lastRunAt)
  const scrollRef = useRef(null)

  // Auto-scroll to the newest line whenever the log grows.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log])

  return (
    <section className="flex flex-col rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-gray-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
            <Terminal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Run log</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {running ? (
                <span className="inline-flex items-center gap-1.5">
                  <LoadingSpinner size="xs" /> Running the reminder cycle…
                </span>
              ) : lastRunAt ? (
                <>Last run {formatRelative(lastRunAt)} · {formatDateTime(lastRunAt)}</>
              ) : (
                'No runs yet in this session'
              )}
            </p>
          </div>
        </div>

        {summary && (
          <div className="flex flex-wrap items-center gap-1.5">
            {summary.dryRun && (
              <SummaryChip
                icon={MinusCircle}
                label="Dry run"
                value=""
                tone="bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
              />
            )}
            <SummaryChip
              icon={CheckCircle2}
              label="Sent"
              value={summary.sent}
              tone="bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300"
            />
            <SummaryChip
              icon={MinusCircle}
              label="Skipped"
              value={summary.skipped}
              tone="bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
            />
            <SummaryChip
              icon={XCircle}
              label="Errors"
              value={summary.errors}
              tone={
                summary.errors > 0
                  ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                  : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
              }
            />
          </div>
        )}
      </div>

      <div
        ref={scrollRef}
        className="scrollbar-thin h-72 overflow-y-auto bg-gray-50 px-4 py-3 font-mono text-xs leading-relaxed dark:bg-gray-950/50"
      >
        {log.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              {running ? 'Waiting for output…' : 'Run output will appear here'}
            </p>
            {!running && (
              <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                Press <span className="font-semibold">Run</span> to process due reminders.
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {log.map((line, i) => (
              <li key={i} className={`flex gap-2 ${LINE_STYLES[line.level] || LINE_STYLES.info}`}>
                <span className="select-none opacity-70" aria-hidden="true">
                  {LINE_GLYPH[line.level] || LINE_GLYPH.info}
                </span>
                <span className="whitespace-pre-wrap break-words">{line.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

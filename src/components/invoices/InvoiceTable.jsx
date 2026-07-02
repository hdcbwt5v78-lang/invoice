import InvoiceRow from './InvoiceRow'

const COLUMNS = [
  { key: 'invoice', label: 'Invoice #', align: 'left' },
  { key: 'client', label: 'Client', align: 'left' },
  { key: 'amount', label: 'Amount', align: 'right' },
  { key: 'due', label: 'Due date', align: 'left' },
  { key: 'status', label: 'Status', align: 'left' },
  { key: 'delivery', label: 'Delivery', align: 'left' },
  { key: 'actions', label: '', align: 'right' },
]

function SkeletonRow() {
  return (
    <tr>
      {COLUMNS.map((c) => (
        <td key={c.key} className="px-4 py-3">
          <div
            className={`h-4 animate-pulse rounded bg-gray-200 dark:bg-gray-800 ${
              c.key === 'client' ? 'w-40' : c.key === 'actions' ? 'ml-auto w-24' : 'w-20'
            }`}
          />
        </td>
      ))}
    </tr>
  )
}

export default function InvoiceTable({ invoices = [], loading = false, onAction }) {
  const showSkeleton = loading && invoices.length === 0

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[840px] border-collapse text-left">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-800">
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 ${
                    c.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {showSkeleton
              ? Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
              : invoices.map((invoice) => (
                  <InvoiceRow
                    key={invoice.row_index ?? invoice.invoice_number}
                    invoice={invoice}
                    onAction={onAction}
                  />
                ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

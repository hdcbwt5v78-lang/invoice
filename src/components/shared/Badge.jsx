import { BADGE_VARIANTS } from '../../utils/constants'

/**
 * Reusable pill.
 * @param {'success'|'warning'|'danger'|'info'|'muted'|'orange'} variant
 * @param {'sm'|'md'} size
 */
export default function Badge({ variant = 'muted', size = 'sm', className = '', children }) {
  const variantClasses = BADGE_VARIANTS[variant] || BADGE_VARIANTS.muted
  const sizeClasses = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-medium leading-none ${sizeClasses} ${variantClasses} ${className}`}
    >
      {children}
    </span>
  )
}

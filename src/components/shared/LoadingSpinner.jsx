import { Loader2 } from 'lucide-react'

const SIZES = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
}

export default function LoadingSpinner({ size = 'sm', className = '', label }) {
  return (
    <span role="status" className={`inline-flex items-center ${className}`}>
      <Loader2 className={`animate-spin ${SIZES[size] || SIZES.sm}`} aria-hidden="true" />
      <span className="sr-only">{label || 'Loading'}</span>
    </span>
  )
}

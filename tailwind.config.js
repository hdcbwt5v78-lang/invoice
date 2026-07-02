/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#2563EB',
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      keyframes: {
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.97)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.4s ease-out both',
        'fade-in': 'fade-in 0.25s ease-out both',
        'slide-in-right': 'slide-in-right 0.3s ease-out both',
        'scale-in': 'scale-in 0.18s ease-out both',
      },
    },
  },
  // Badge/tier colour classes are assembled from data at runtime, so Tailwind's
  // static scanner can't see them. Safelist the full set used by constants.js.
  safelist: [
    'bg-red-100', 'text-red-700', 'dark:bg-red-900/40', 'dark:text-red-300', 'border-red-200', 'dark:border-red-900',
    'bg-orange-100', 'text-orange-700', 'dark:bg-orange-900/40', 'dark:text-orange-300', 'border-orange-200', 'dark:border-orange-900',
    'bg-yellow-100', 'text-yellow-700', 'dark:bg-yellow-900/40', 'dark:text-yellow-300', 'border-yellow-200', 'dark:border-yellow-900',
    'bg-blue-100', 'text-blue-700', 'dark:bg-blue-900/40', 'dark:text-blue-300', 'border-blue-200', 'dark:border-blue-900',
    'bg-green-100', 'text-green-700', 'dark:bg-green-900/40', 'dark:text-green-300', 'border-green-200', 'dark:border-green-900',
    'bg-gray-100', 'text-gray-600', 'dark:bg-gray-800', 'dark:text-gray-400', 'border-gray-200', 'dark:border-gray-700',
    'bg-emerald-100', 'text-emerald-700', 'dark:bg-emerald-900/40', 'dark:text-emerald-300',
  ],
  plugins: [],
}

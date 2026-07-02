import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// The API now lives in this same project as Vercel serverless functions under
// /api, so in production the frontend and backend are the same origin (no CORS,
// no cross-site cookies).
//
// Local development:
//   • Recommended: `vercel dev` — runs Vite AND the /api functions together on
//     one origin, exactly like production. Nothing below is needed for this.
//   • Plain `npm run dev`: Vite alone can't run the functions. Set
//     VITE_API_TARGET to a deployed backend URL (e.g. your Vercel preview) and
//     the dev server will proxy /api there. If VITE_API_TARGET is unset, no
//     proxy is registered and /api calls will 404 under plain `npm run dev`.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_TARGET || ''

  return {
    plugins: [react()],
    server: {
      port: 3000,
      ...(target
        ? { proxy: { '/api': { target, changeOrigin: true, secure: true } } }
        : {}),
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          // Split heavy, independently-cacheable vendors into their own chunks
          // so a change to app code doesn't bust the whole bundle and the
          // charting library loads as its own file.
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            charts: ['recharts'],
            vendor: ['zustand', 'date-fns', 'lucide-react'],
          },
        },
      },
    },
  }
})

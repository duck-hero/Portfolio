import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Link previews need an absolute image address. Vercel provides the domain at build time.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
const site = host ? `https://${host}` : ''

export default defineConfig({
  plugins: [react(), { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site) }],
  build: { chunkSizeWarningLimit: 1300, manifest: true,
    // the styles are already inside index.html, so later chunks must not fetch them again
    modulePreload: { resolveDependencies: (_file, deps) => deps.filter((d) => !d.endsWith('.css')) } },
})

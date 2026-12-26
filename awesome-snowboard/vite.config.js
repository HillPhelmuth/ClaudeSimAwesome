import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { attach } from './server/relay.js'

// the shared mountain runs inside the dev and preview servers too
const mountain = () => ({ name: 'mountain', configureServer: (s) => { if (s.httpServer && !process.env.VITEST) attach(s.httpServer) }, configurePreviewServer: (s) => { attach(s.httpServer) } })

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), mountain()],
  server: { port: 5200, strictPort: true, watch: { ignored: ['**/assets-src/**', '**/.shots/**'], awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 30 } } },
  build: { chunkSizeWarningLimit: 3000 },
  test: { include: ['tests/**/*.test.js'], testTimeout: 60000 },
})

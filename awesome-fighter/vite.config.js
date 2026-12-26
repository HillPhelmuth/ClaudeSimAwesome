import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { attach } from './server/relay.js'

// the matchmaking server runs inside the dev and preview servers too
const meet = () => ({ name: 'meet', configureServer: (s) => { if (s.httpServer && !process.env.VITEST) attach(s.httpServer) }, configurePreviewServer: (s) => { attach(s.httpServer) } })

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), meet()],
  server: { port: 5220, strictPort: true, watch: { ignored: ['**/.shots/**'] } },
  build: { chunkSizeWarningLimit: 3000 },
  test: { include: ['tests/**/*.test.js'], testTimeout: 120000 },
})

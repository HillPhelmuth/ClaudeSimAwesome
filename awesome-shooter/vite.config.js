import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { port: 5230, strictPort: true, watch: { ignored: ['**/.shots/**'] } },
  preview: { port: 5231 },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.js'], testTimeout: 60000 },
})

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5250, strictPort: true, watch: { ignored: ['**/.shots/**', '**/assets-src/**'] } },
  preview: { port: 5251, strictPort: true },
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.js'], testTimeout: 60000 },
})

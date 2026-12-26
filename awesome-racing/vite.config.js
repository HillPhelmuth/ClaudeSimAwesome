import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  optimizeDeps: { include: ['three/webgpu', 'three-gpu-pathtracer', 'three-gpu-pathtracer/webgpu'] }, // loaded only for path-traced photographs
  plugins: [react()],
  server: { port: 5210, strictPort: true, watch: { ignored: ['**/assets-src/**', '**/.tools/**', '**/.shots/**'], awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 30 } } },
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.js'], testTimeout: 60000 },
})

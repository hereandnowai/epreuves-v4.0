import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Proxy /audio requests to backend for exam audio files
      '/audio': {
        target: 'http://localhost:5006',
        changeOrigin: true,
      },
      // Proxy /api requests to backend
      '/api': {
        target: 'http://localhost:5006',
        changeOrigin: true,
      }
    }
  }
})

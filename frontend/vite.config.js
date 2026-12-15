import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Gleiche Rolle wie nginx im Container: /api ans Backend weiterreichen.
    // changeOrigin: false behält den Host, denn die Subdomain (objekt.localhost:5173) legt die Rolle fest.
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: false }
    }
  }
})

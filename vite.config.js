import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The shop calls /api, and Vite passes those calls to the server in /server.
// The browser then sees one address, so the cart cookie works without extra setup.
const proxy = {
  '/api': {
    target: process.env.API_URL ?? 'http://localhost:4000',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
})

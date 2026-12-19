import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5000,
    watch: {
      ignored: ['**/tsconfig.tsbuildinfo'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:7000',
        ws: true,
        configure: (proxy) => {
          proxy.on('error', () => {
            // suppress transient EPIPE/ECONNRESET when client/daemon reconnects in dev
          })
        },
      },
    },
  },
})

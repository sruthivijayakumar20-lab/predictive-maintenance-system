import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev server proxies the API so you do not need CORS while developing:  npm run dev  ->  http://localhost:5173
const API = process.env.VITE_API_URL || 'http://localhost:8000'
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': API, '/health': API, '/alerts': API, '/feedback': API, '/monitor': API, '/readings': API } },
  build: { chunkSizeWarningLimit: 6000 },
})

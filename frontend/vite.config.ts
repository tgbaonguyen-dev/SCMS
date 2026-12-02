import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

import { mockIdentity } from './viteMockIdentity.ts'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => ({
  plugins: [react(), tailwindcss(), ...(command === 'serve' &&
    loadEnv(mode, process.cwd()).VITE_USE_MOCK_AUTH?.toLowerCase() !== 'false' ? [mockIdentity()] : [])],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))

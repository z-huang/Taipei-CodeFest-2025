import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    host: true, // 允許外部訪問
    proxy: {
      '/api': {
        target: 'https://codefest.mslab.csie.ntu.edu.tw',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})

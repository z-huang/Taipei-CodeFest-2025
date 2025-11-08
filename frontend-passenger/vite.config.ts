import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    https: {
      key: fs.existsSync(path.resolve(__dirname, 'localhost-key.pem'))
        ? fs.readFileSync(path.resolve(__dirname, 'localhost-key.pem'))
        : undefined,
      cert: fs.existsSync(path.resolve(__dirname, 'localhost.pem'))
        ? fs.readFileSync(path.resolve(__dirname, 'localhost.pem'))
        : undefined,
    },
    host: true, // 允許外部訪問
    proxy: {
      // 代理所有 /api 請求到 mock backend
      '/api': {
        target: (() => {
          // 從環境變數讀取，如果沒有則使用 localhost:3000
          const envUrl = process.env.VITE_API_BASE_URL || 'http://localhost:3000';
          // 確保有協議前綴
          if (envUrl.startsWith('http://') || envUrl.startsWith('https://')) {
            return envUrl;
          }
          return `http://${envUrl}`;
        })(),
        changeOrigin: true,
        secure: false,
      },
    },
  },
})

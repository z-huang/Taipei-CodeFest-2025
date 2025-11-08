import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 載入環境變數
  const env = loadEnv(mode, process.cwd(), '')
  
  // 設定 base URL，從環境變數讀取
  // 優先使用 VITE_BASE_PATH，如果沒有則使用 VITE_BASE_URL，最後預設為 '/'
  const basePath = env.VITE_BASE_PATH || env.VITE_BASE_URL || '/'
  
  return {
    plugins: [react(), tailwindcss()],
    // 設定 base URL
    // 如果應用部署在子路徑下（例如 /passenger/），請在 .env 中設定 VITE_BASE_PATH
    base: basePath,
    server: {
      port: 5174,
      host: true, // 允許外部訪問
      allowedHosts: ['codefest.mslab.csie.ntu.edu.tw'],
      // 啟用 HMR (Hot Module Replacement) - 存檔時自動刷新
      hmr: {
        overlay: true, // 顯示錯誤覆蓋層
      },
      watch: {
        // 監聽文件變化，自動刷新
        usePolling: false, // 在 Linux 上通常不需要 polling
      },
      proxy: {
        '/api': {
          target: 'https://codefest.mslab.csie.ntu.edu.tw',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    // 定義環境變數，讓應用程式可以訪問 BASE_PATH
    define: {
      'import.meta.env.VITE_BASE_PATH': JSON.stringify(basePath),
    },
  }
})

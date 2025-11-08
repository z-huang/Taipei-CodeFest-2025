## frontend-driver\n
\n
### 需求條件\n
- Node.js 18+（推薦 18 或 20）\n
- Yarn（或使用 npm 亦可）\n
\n
### 環境變數\n
本專案使用 Vite，前端會根據環境變數決定 API 位址與部署子路徑。\n
\n
- `VITE_API_BASE_URL`：後端 API 的完整位址（例如 `https://api.example.com` 或 `http://127.0.0.1:8000`）。\n
- `VITE_PUBLIC_BASE_PATH`：部署到子路徑時的公開路徑（例如部署到 `https://csie.ntu.edu.tw/~lslai/` 時，請設為 `/~lslai/`）。\n
\n
開發（dev）階段的行為：\n
- 程式碼在 dev 模式請求相對路徑 `/api/...`，由 Vite 開發伺服器代理到 `VITE_API_BASE_URL`，避免 CORS。\n
\n
正式（build/production）階段的行為：\n
- 程式碼會直接請求 `VITE_API_BASE_URL` 下的 `/api/...`（跨網域時請確保後端 CORS 設定正確）。\n
\n
---\n
\n
### 本地端開發（Dev）\n
1) 建立 `.env`（可由 `env.example` 複製）\n
\n
```bash\n
cd /Users/liang/Documents/test/frontend-driver\n
cp env.example .env\n
# 編輯 .env，將 VITE_API_BASE_URL 指向你的本機或遠端後端\n
```\n
\n
2) 安裝依賴並啟動開發伺服器\n
\n
```bash\n
cd /Users/liang/Documents/test/frontend-driver\n
yarn install --frozen-lockfile\n
yarn dev\n
# 開發伺服器預設位於 http://localhost:5174\n
```\n
\n
> 開發時請求 `/api/...` 會自動被代理到 `.env` 中的 `VITE_API_BASE_URL`（在 `vite.config.js` 已設定）。\n
\n
---\n
\n
### 正式建置（Build）\n
部署到 `https://csie.ntu.edu.tw/~lslai/` 這種子路徑時，請設定 `VITE_PUBLIC_BASE_PATH=/~lslai/`，確保打包後的靜態資產路徑正確。\n
\n
做法 A（推薦）：使用 `.env.production`\n
1) 建立 `frontend-driver/.env.production`\n
\n
```bash\n
VITE_API_BASE_URL=https://你的後端域名或IP:PORT\n
VITE_PUBLIC_BASE_PATH=/~lslai/\n
```\n
\n
2) 建置\n
\n
```bash\n
cd /Users/liang/Documents/test/frontend-driver\n
yarn install --frozen-lockfile\n
yarn build\n
# 產出在 dist/\n
```\n
\n
做法 B（不改檔案）：直接用 CLI 指定 base\n
\n
```bash\n
cd /Users/liang/Documents/test/frontend-driver\n
yarn install --frozen-lockfile\n
VITE_API_BASE_URL=https://你的後端域名或IP:PORT \\\n
yarn build --base /~lslai/\n
```\n
\n
---\n
\n
### 部署到 csie 使用者目錄（`/~lslai/`）\n
你的主機上放置 `index.html` 到 `/home/lslai/htdocs/` 時，會自動對外提供 `https://csie.ntu.edu.tw/~lslai`。\n
\n
將打包後整個 `dist` 內容複製過去（包含 `assets/`）：\n
\n
```bash\n
# 於本機打包後，上傳到遠端主機\n
cd /Users/liang/Documents/test/frontend-driver\n
scp -r dist/* <你的帳號>@csie.ntu.edu.tw:/home/lslai/htdocs/\n
\n
# 或在主機本機操作（若已在主機上打包）：\n
cp -r /path/to/frontend-driver/dist/* /home/lslai/htdocs/\n
```\n
\n
完成後以瀏覽器開啟：\n
- `https://csie.ntu.edu.tw/~lslai`\n
\n
---\n
\n
### CORS 注意事項（你是「直接打後端」）\n
- 後端必須允許 `Origin: https://csie.ntu.edu.tw`。\n
- 需正確回應預檢請求（OPTIONS），並設定 `Access-Control-Allow-Origin`、`Access-Control-Allow-Methods`、`Access-Control-Allow-Headers` 等。\n
- 若前端是 HTTPS，後端也建議使用 HTTPS，避免混合內容問題。\n
\n
---\n
\n
### 常見問題（Troubleshooting）\n
- 資產 404（CSS/JS 抓不到）：\n
  - 建置時未設定 `base` 導致路徑指向網站根目錄。請設 `VITE_PUBLIC_BASE_PATH=/~lslai/` 或使用 `yarn build --base /~lslai/` 後重傳 `dist/`。\n
- API 被瀏覽器擋下：\n
  - 後端未開放 CORS 或網域不吻合。請將允許的 `Origin` 設為 `https://csie.ntu.edu.tw`。\n
\n
---\n
\n
### 指令速查（Cheat Sheet）\n
```bash\n
# 安裝依賴\n
yarn install --frozen-lockfile\n
\n
# 開發\n
yarn dev\n
\n
# 預覽打包結果（本機）\n
yarn preview --port 5174\n
\n
# 正式建置（用 .env.production）\n
yarn build\n
\n
# 正式建置（臨時指定 base 與 API）\n
VITE_API_BASE_URL=https://你的後端域名或IP:PORT yarn build --base /~lslai/\n
\n
# 部署：將 dist 內容複製到主機的公開目錄\n
scp -r dist/* <你的帳號>@csie.ntu.edu.tw:/home/lslai/htdocs/\n
```\n
\n


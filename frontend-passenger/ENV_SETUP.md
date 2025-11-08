# 環境變數設定

請在專案根目錄創建 `.env` 文件，並設定以下環境變數：

```
# 前端應用 Base Path
# 如果應用被部署在子路徑下（例如 /passenger/），請設定此值
# 例如：VITE_BASE_PATH=/passenger/
# 如果部署在根路徑，請設為空字串或註解掉此行
# 注意：路徑必須以 / 開頭，如果設定子路徑，結尾也必須有 /
VITE_BASE_PATH=/passenger/

# 前端應用 Base URL（已棄用，建議使用 VITE_BASE_PATH）
# 保留此變數以向後兼容，但建議使用 VITE_BASE_PATH
VITE_BASE_URL=

# 後端 API Base URL
# 開發環境：使用相對路徑，讓 Vite proxy 處理（避免 CORS 和混合內容問題）
# 生產環境：使用環境變數中的完整 URL
VITE_API_BASE_URL=
```

## 環境變數說明

### VITE_BASE_PATH（推薦）
- **用途**：設定前端應用部署的基礎路徑
- **範例**：
  - 如果應用部署在根路徑：`VITE_BASE_PATH=/` 或留空
  - 如果應用部署在子路徑：`VITE_BASE_PATH=/passenger/`
- **注意**：路徑必須以 `/` 開頭，如果設定子路徑，結尾也必須有 `/`
- **在應用程式中使用**：可以透過 `import.meta.env.VITE_BASE_PATH` 訪問

### VITE_BASE_URL（已棄用）
- **用途**：與 VITE_BASE_PATH 相同，但已棄用
- **建議**：使用 VITE_BASE_PATH 替代

### VITE_API_BASE_URL
- **用途**：設定後端 API 的基礎 URL
- **開發環境**：建議留空，使用相對路徑透過 Vite proxy 處理
- **生產環境**：設定完整的 API URL，例如 `https://api.example.com`

## 注意事項

- `.env` 文件不應該提交到版本控制系統（已在 .gitignore 中排除）
- 環境變數必須以 `VITE_` 開頭才能在 Vite 中使用
- 修改環境變數後需要重新啟動開發伺服器


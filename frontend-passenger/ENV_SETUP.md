# 環境變數設定

請在專案根目錄創建 `.env` 文件，並設定以下環境變數：

```
VITE_API_BASE_URL=http://localhost:3000
```

預設值為 `http://localhost:3000`（對應 mock-backend 的預設端口）。將此值替換為您的實際後端 API 網址。

## 注意事項

- `.env` 文件不應該提交到版本控制系統（已在 .gitignore 中排除）
- 環境變數必須以 `VITE_` 開頭才能在 Vite 中使用
- 修改環境變數後需要重新啟動開發伺服器


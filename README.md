# MCP 查詢後台

依 MCP Toolbox 設定檔（`tools.yaml`）自動生成查詢畫面的 React 後台：左側依 toolset 列出工具，右側依工具類型與參數生成表單（SQL 編輯器、Redis key 選擇器、通用表單），結果自動呈現為表格 / 鍵值 / 清單 / 純值。

## 架構

```
Browser (React SPA, antd, MCP SDK Client)
  ├─ GET /config/mcpServers.json             → 靜態檔（Nginx / Vite 直接 serve）
  ├─ GET /config/servers/<name>/tools.yaml   → 靜態檔（同上）
  └─ MCP streamable HTTP (Authorization)     → /m/<server>-<env>/... → Vite proxy（dev）/ Nginx（prod）→ MCP Toolbox
```

- **純靜態設定**：`mcpServers.json` 與 `tools.yaml` 放在 `public/config/` 下，由 Nginx 或 Vite dev server 直接 serve，無須任何後端程序。
- **前端直連 MCP server**：`@modelcontextprotocol/sdk` streamable HTTP，瀏覽器自行帶 `Authorization: Bearer <token>`（token 在 build 時由 `VITE_MCP_TOKEN` 注入）。
- 瀏覽器只打同源 `/m/<server>/...`，由 proxy 轉到實際 URL，避免帶 `Authorization` 的 CORS preflight。
- `tools.yaml` 解析（`packages/core/`）在瀏覽器端執行；敏感欄位（資料庫帳密）本來就不在這份 YAML 裡。

## 目錄

```
packages/core/            解析 YAML、合併 MCP tools/list 的 inputSchema、生成表單欄位、驗證參數、正規化結果、SQL 唯讀檢查
apps/web/                 Vite + React + antd：版面、動態表單、SQL 編輯器、Key/Schema 抽屜、結果呈現、查詢紀錄
apps/web/public/config/   實際設定（git 忽略）——複製 examples/ 後依環境修改
examples/                 mcpServers.json 與 tools.yaml 範本（通用名稱，可提交）
```

線上環境由既有的 Nginx 設定提供：白名單、靜態檔 serve 與 `/m/<server>/` 同源 proxy（streamable HTTP 需要 `proxy_buffering off`、`proxy_http_version 1.1`）。

## 設定

**1. 建立設定目錄（git 忽略）**

```bash
mkdir -p apps/web/public/config/servers/<your-server>
cp examples/mcpServers.json apps/web/public/config/mcpServers.json
cp examples/servers/server1/tools.yaml apps/web/public/config/servers/<your-server>/tools.yaml
```

依實際環境編輯 `apps/web/public/config/mcpServers.json`：

```json
{
  "mcpServers": {
    "<your-server>": {
      "headers": { "Authorization": "Bearer ${MCP_TOKEN}" },
      "envs": {
        "staging": "http://10.0.1.10:19500/mcp/query-tools",
        "prod":    "http://10.0.2.10:19500/mcp/query-tools"
      }
    }
  }
}
```

`envs` 裡的第一個 key 為預設環境；切換環境只需改這份 JSON，刷頁面即可。

**2. 設定 `.env`（git 忽略）**

```bash
cp .env.example .env
# 填入實際 token
```

| 變數 | 說明 |
| --- | --- |
| `VITE_MCP_TOKEN` | `mcpServers.json` 中 `${MCP_TOKEN}` 的值，Vite build 時注入前端 |

**3. 新增 server**

在 `mcpServers.json` 加一個 entry，並建立對應的 `servers/<name>/tools.yaml`。設定變更後刷新頁面即可（前端每 30 秒及視窗聚焦時重新讀取靜態設定檔）。

## 開發

```bash
npm install
npm run dev      # Vite http://localhost:5173
```

Vite 的 `/m/<server>-<env>/` proxy 由 `vite.config.ts` 依 `public/config/mcpServers.json`（或 fallback 至 `examples/mcpServers.json`）動態產生，每個環境各有獨立的 proxy entry。

## 測試與建置

```bash
npm test         # core / web 的 vitest（共 68 個）
npm run typecheck
npm run build    # 產出 apps/web/dist
```

## 自動生成畫面的規則

- 參數以 YAML 的 `parameters` 為主，並併入 MCP `tools/list` 的 `inputSchema`（可補上 `mysql-execute-sql` 隱含的 `sql` 等）。
- `mysql-execute-sql`：SQL 編輯器（Ctrl/⌘+Enter 執行），「資料表」抽屜呼叫同來源的 `mysql_list_tables` 列出資料表/欄位，點擊插入；送出前擋下非唯讀語句。
- `mysql-list-tables`：一鍵執行。
- `type: redis`：依 `commands` 推導欄位順序與預設值（`SCAN` → cursor `0`、pattern `*`、count `100`；`LRANGE`/`ZRANGE` → start `0`、stop `-1`；`KEYS` → pattern `*`）；`key` 欄位可開啟 Key 選擇器（用 `redis_scan`，沒有時用 `redis_keys`）。
- 其他類型：只依 `parameters` 生成通用表單。

## 安全注意事項

- **無鑑權**：唯一存取控制是 Nginx 白名單。各 MCP Toolbox 的連接埠不對外開放，只讓 Nginx 經 `/m/<server>/` 存取。
- **Bearer token 在前端**：token 由 `VITE_MCP_TOKEN` 在 build 時注入 JS bundle，僅適合內部 / 本地環境。
- `mysql_execute_sql` 可執行任意 SQL；前端的唯讀語句檢查只是防誤操作，**真正的保護是唯讀資料庫帳號**。

# 密語聊天室

LINE 風格、聊天室需密碼才能進入的即時聊天網站。

## 本機執行
    npm install
    npm start
開啟 http://localhost:3000

## 上線（任一支援 Node.js + WebSocket 的平台，例如 Render、Railway、Fly.io）
- Build command: `npm install`
- Start command: `npm start`
- 平台會自動提供 HTTPS 與 PORT 環境變數
- 資料存在 data.json；若平台檔案系統為暫時性，請掛載永久磁碟並設定環境變數 DATA_FILE 指向它

## 說明
- 密碼以 scrypt 加鹽雜湊儲存，伺服器驗證後才會傳送歷史訊息與即時訊息
- 每個連線密碼錯誤 5 次後暫時封鎖，每次錯誤並延遲回應
- 每個房間保留最近 500 則訊息；訊息在伺服器上為明文，務必使用 HTTPS

# MR Legal Center

[服務目錄](https://ntustray.github.io/mr-legal/) · [English](https://ntustray.github.io/mr-legal/en/) · [隱私總覽](https://ntustray.github.io/mr-legal/zh-TW/dashboard/) · [發布紀錄](https://ntustray.github.io/mr-legal/zh-TW/history/)

以 Astro 靜態產生各站的繁中與英文文件。首頁支援搜尋及功能篩選，隱私總覽列出主機、供應商與 GA4 設定。此中心不載入追蹤，只在本機記住明暗主題。資料請求請寄 ntustray.opensource@gmail.com，請勿在公開 Issue 張貼個資。

## 開發

使用 Node 24、Bun 1.4.4。在專案根目錄執行下列指令。

```sh
bun install --frozen-lockfile
bun run dev
bun run check
bun run review
```

- `bun run check` 依序做 TypeScript、單元測試、Astro 靜態建置與 HTML 連結檢查。
- `bun run review` 產生 `review/MR-Legal-Review.html`，可離線切換 11 站與兩種語言。這份草稿不可發布。全站文案由 `src/content` 管理，所有雙語陣列依序為 zh-TW 和 en。
- Pull request 只執行驗證。推送 main 後通過檢查才會將 `dist/` 發布到 GitHub Pages，不會把 review 目錄上傳。

## 新增服務

1. 複製 `src/projects/shade-room.json`，以網址 slug 命名，例如 `my-app.json`。確認 slug 與檔名一致，並設定空陣列 `releases`。
2. 更新站名、HTTPS 網址、用途、處理流程、使用限制、供應商與功能標籤。標籤必須存在於 `src/content/settings.json`。請使用已核實的資料，勿提交非公開資訊。
3. `ga` 可設成 `configured`、`conditional` 或 `off`。新增專案務必清空 `gaCheckedOn` 和所有 `retention` 欄位。只有完成正式站與 GA4 後台核對後，才能填入測試日期和保存設定。停用分析會省略 GA 章節。
4. 執行 `bun run check` 並檢查 `/{slug}/zh-TW/privacy/` 和 `/{slug}/en/terms/`。所有正式 URL 都以 `/mr-legal` 開頭。新服務不必修改路由。

## 重跑正式站檢查

1. 在 [Check public analytics behaviour](https://github.com/ntustRay/mr-legal/actions/workflows/audit.yml) 選擇 Run workflow。更新測試腳本或該工作流程也會觸發。測試只瀏覽公開頁面，不登入、不提交表單、不讀取訪客資料。
2. 查看 observe 工作的 OBSERVATION 行。每個首頁都使用全新的 Chromium 環境分別測試一般、查詢參數、片段、DNT、GPC。其他指定路徑只測一般瀏覽。測試在 DOMContentLoaded 後觀察 4 秒，攔截 GA 收數和廣告請求。標記 local、session、indexed 僅表示此時有資料存在，沒有記錄內容。這無法涵蓋登入、互動、延遲載入或使用者撤回同意後的行為。
3. 比對 tag、ga-cookie、page_view 和 stream 指紋（Measurement ID 的 SHA-256 前 12 位），確認頁面與目標串流一致。collect-blocked 表示測試攔截請求。CI 通過不等於 GA4 已收數。一般瀏覽也可能因同意設定而完全沒有事件。
4. 在 GA4 管理介面核對資料串流、事件及使用者期限、新活動重設開關。只有首頁在尚未點選同意前已寫入 Cookie 且嘗試送出瀏覽事件，才可沿用本版「已實測」文案。修改追蹤、同意流程、網域或保存設定時先清除舊實測日期，重測後依觀察調整說明。不得將測試輸出當作合法依據或自動發布政策。

## 摘要與生效文件

沒有 release 時，公開頁面只提供資料使用說明與使用須知，標明正式文件尚未發布。各站現有條款仍由原站提供。正式發布前先核對實際服務行為、適用法律及業者設定。若需要使用者同意，必須在原站實作選擇與撤回。

1. 在 `src/content/settings.json` 確認可公開的營運者名稱 `operator`。依實際部署填妥各站 `retention` 中的處理地區、連線紀錄、GA、其他期限及依據欄位。每個欄位都是繁中、英文兩段文字。未使用的服務也要明確寫出不適用的原因。
2. 審閱中英全文後才執行以下指令。日期使用已生效的 UTC 日期，指令會新增本機版本與 SHA-256 快照。以下是參數格式。
   
```sh
bun scripts/release.ts <slug> <x.y.z> <YYYY-MM-DD> "<中文異動說明>" "<English change note>"
```

3. 對照 `src/history/` 與專案設定的差異。已發布版本不覆寫。共用文案變動會觸發所有受影響站點的摘要比對，需為已生效網站各自新增版本。執行 `bun run check` 後提交。
4. 在原站頁尾加入對應文件連結。Cookie 偏好留在原站，不能由集中頁替其他網域設定。舊政策網址應保留或轉址。

## 來源與維護

- [個人資料保護法](https://law.moj.gov.tw/LawClass/LawAll.aspx?Pcode=I0050021)
- [Google Analytics 使用條款](https://marketingplatform.google.com/about/analytics/terms/us/) · [Cookie](https://support.google.com/analytics/answer/11397207) · [資料保留](https://support.google.com/analytics/answer/7667196)
- [GitHub Actions](https://github.com/ntustRay/mr-legal/actions) · [開發注意事項](AGENTS.md)

# @ntustray/consent

[English](https://github.com/ntustRay/mr-legal/blob/main/packages/consent/README.md)

MR Studio 的網站分析選擇元件。支援繁中與英文、亮暗色、鍵盤及行動版。設定留在各網站，第一次造訪和未同意時都不啟動分析。MR Legal Center 只提供對應的資料使用說明和使用須知。

## 接入前

1. 移除原本的 GA、GTM、預先連線和框架自動注入的分析程式。這個套件只能控制透過它啟動的工作。外部留言、登入和嵌入內容要分開處理。
2. 核對各站的公開路徑、正式網域、Cookie 設定和隱私說明。不要收集含個人資料的 URL 或標題。使用自動路由的 SPA 須關閉 GA 後台的自動歷史變更追蹤，按原站規則逐頁處理。
3. 用正式的 slug、同意版本及串流 ID 代換範例。測試站與個人頁面預設不允許。

## 安裝

從 [npm](https://www.npmjs.com/package/@ntustray/consent) 安裝。只有使用 React 入口時才需要 React 18 以上版本。

```sh
npm install @ntustray/consent
```

## ESM、Astro

```ts
// consent-options.ts
import { ga4, type ConsentOptions } from '@ntustray/consent'

export const options: ConsentOptions = {
  site: 'mr-blog',
  version: '1',
  locale: 'zh-TW',
  theme: 'auto',
  analytics: ga4({
    measurementId: 'G-EXAMPLE',
    cookiePrefix: 'mr_blog',
    cookiePath: '/mr-blog/',
    allowPage: url => url.host === 'ntustray.github.io' && url.pathname === '/mr-blog/'
  })
}
```

```astro
<script>
  import { mountConsent } from '@ntustray/consent'
  import { options } from './consent-options'
  const consent = mountConsent(options)
  // 可從頁尾呼叫 consent.open()，或用 consent.revoke() 直接撤回。
</script>
```

一般 ESM 只需在 body 就緒後執行 script 內的程式。使用 Astro ClientRouter 時，請在 astro:before-swap 銷毀舊實例，並在 astro:page-load 掛載。每份文件只掛一次。

## React 18+、Next.js App Router

```tsx
'use client'
import { Consent } from '@ntustray/consent/react'
import { options } from './consent-options'

export function PrivacyControls() {
  return <Consent {...options} />
}
```

放在穩定的 layout 中，避免每次 render 建立新的 analytics 物件。在 Client Component 建立 callback，避免跨 Server Component 邊界傳遞函式。SSR 匯入時不存取瀏覽器。

## Vanilla JS

將套件內 dist/consent.global.js 複製到自己的靜態目錄。在 body 結尾載入，無需 React、CDN 或其他執行期依賴。

```html
<script src="/assets/consent.global.js"></script>
<script>
  const consent = MRConsent.mountConsent({
    site: 'mr-blog', version: '1', locale: 'en', theme: 'dark',
    analytics: MRConsent.ga4({
      measurementId: 'G-EXAMPLE', cookiePrefix: 'mr_blog', cookiePath: '/mr-blog/',
      allowPage: url => url.host === 'ntustray.github.io' && url.pathname === '/mr-blog/'
    })
  })
</script>
```

## 行為與限制

- `localStorage` 使用 `mr-consent:<site>`，只保存 version 和 decision。變更用途時更新 version，重新詢問。不同 origin 不同步。相同 origin 以 slug 分隔，仍可被同源腳本讀取。
- 「Cookie 設定」顯示已同意或已拒絕。已同意但受 DNT 或 GPC 限制時，會加註「瀏覽器阻擋中」。`getPreference()` 回傳已儲存的選擇，儲存失敗則為 `pending`。請用 `getDecision()` 判斷實際權限。可用 `onStatusChange(text)` 同步頁尾設定按鈕的文字。此狀態不代表實際傳輸情形。元件會讀回確認設定是否儲存，視窗重新取得焦點、頁面恢復可見，以及 GA4 傳送首次瀏覽事件前都會重新確認權限。
- 首次造訪會直接在畫面底部顯示「網站分析」勾選框，預設不勾選。按「儲存設定」或「拒絕分析」才寫入 localStorage。開啟 DNT 或 GPC 時仍可儲存選擇，隱私訊號生效期間不會載入分析。若已勾選同意，下次在未發送隱私訊號時造訪即可生效。
- 未選擇、損壞、版本不符、儲存失敗、DNT 或 GPC 都不會啟動分析。若瀏覽器完全拒絕寫入，無法保證下次造訪保留這次選擇。設定可隨時重開，同源其他分頁會接收 storage 變更。
- GA4 範例僅支援 HTTPS、無 query/hash、符合 cookiePath 及 allowPage 的初次頁面。`ga4()` 會先在專屬資料層排入 `send_page_view=false`，再載入 Google 代碼，確認同意仍有效後才手動送出一次 `page_view`。同頁撤回再接受時，同一個 adapter 不會重送。如果首屏由網站手動送出，也請在 GTM 對應代碼的配置設定中將 `send_page_view` 設為 `false`。仰賴自動首屏的網站請保留原設定。`mountSite` 的事件仍由站點自己的回呼控制。預設不自動追蹤 SPA 導航。若有 CSP，可分別傳入 nonce 給 mountConsent 和 ga4，並按站點配置允許來源。
- 撤回時停用該串流，移除 script 並清除本設定的 host-only GA Cookie。不能撤回已送出的事件、取消所有進行中的請求、卸載已執行的第三方程式或清除其他網域、舊路徑的 Cookie。舊站要另行盤點，尤其避免誤刪同網域其他產品的 Cookie。
- 自訂 analytics 需提供同步的 `start(signal)`，並在 signal abort 時停止工作。選用的 `clear()` 用於未獲授權時清理站點自己的資料。銷毀元件會 abort，保留使用者決定。不要在模組頂層載入分析服務。
- 透過 `mountConsent` 掛載的自訂 adapter 若要等待非同步工作，可使用 `start(signal, stillAllowed)`，傳送事件前先執行 `if (signal.aborted || stillAllowed?.() === false) return`。
- 這是同意介面和技術控制，未代替法律文件審閱或逐站驗收。

## 驗證與發版

在 packages/consent 使用 Node 24。測試攔截網路，以測試用 tag 模擬事件和 Cookie，不傳送任何 GA 資料。

```sh
npm ci
npx playwright install --with-deps chromium --only-shell
npm test
npm pack --ignore-scripts
```

[consent.yml](https://github.com/ntustRay/mr-legal/actions/workflows/consent.yml) 已綁定 npm Trusted Publishing，無須將 npm token 存到 GitHub。

main 中套件或其 workflow 的變更會先測試、打包、執行離線安裝，再由獨立 job 使用 OIDC 發布下一個 patch 版。套件目錄版號是建置基準，實際發布版以 npm latest 為準。PR 僅驗證。手動執行 main 的工作流程也會發版。

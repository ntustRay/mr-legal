import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Consent } from '../dist/react.js'
import { ga4 } from '../dist/index.js'

assert.equal(renderToString(createElement(Consent, {
  site: 'mr-blog', version: '1', analytics: ga4({measurementId:'G-TEST1',cookiePrefix:'mr_blog',allowPage:()=>true})
})), '')
const vanilla = await readFile('dist/consent.global.js', 'utf8')
console.log('Browser bundle SHA256', createHash('sha256').update(vanilla).digest('hex'))
// Export the public browser asset for the downstream site validation in this PR.
for (const chunk of Buffer.from(vanilla).toString('base64').match(/.{1,2048}/g)) console.log('BROWSER_JS', chunk)
const react = (await build({
  stdin: { contents: `
    import { createElement, StrictMode } from 'react'
    import { createRoot } from 'react-dom/client'
    import { Consent } from '@ntustray/consent/react'
    import { ga4 } from '@ntustray/consent'
    const root = createRoot(document.getElementById('app'))
    root.render(createElement(StrictMode, null, createElement(Consent, options(ga4))))
    window.unmount = () => root.unmount()
  `, resolveDir: process.cwd() },
  bundle: true, write: false
})).outputFiles[0].text
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const errors = []
const origin = 'https://example.test'
const home = origin + '/mr-blog/'
const network = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const context = await browser.newContext({ viewport: { width: 390, height: 780 } })
context.setDefaultTimeout(4000)
context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
let revision = '1'
let reactMode = false
let delayTag = false
let release
await context.route('**/*', async route => {
  const url = new URL(route.request().url())
  if (url.origin !== origin) {
    network.push(url.hostname)
    if (url.hostname !== 'www.googletagmanager.com') return route.fulfill({ status: 204 })
    if (delayTag) await new Promise(resolve => { release = resolve })
    // Simulate a destination that auto-fires during initialization, before onload.
    // Requests are intercepted above. Only count actual page_view commands.
    return route.fulfill({ contentType:'application/javascript', body: `
      (() => {
        const layer = window.mrLayer_mr_blog
        window.initialCommands = layer.map(args => Array.from(args))
        window.views = []
        function view(source) {
          if (window['ga-disable-G-TEST1']) return
          window.views.push(source)
          document.cookie = 'mr_blog_ga=1;path=/mr-blog/'
          document.cookie = 'mr_blog_ga_TEST1=1;path=/mr-blog/'
          fetch('https://www.google-analytics.com/g/collect?en=page_view').catch(() => {})
        }
        const first = layer[0]
        if (first?.[0] !== 'set' || first[1] !== 'send_page_view' || first[2] !== false) view('auto')
        layer.push = args => {
          if (args[0] === 'config' && args[2]?.send_page_view !== false) view('config')
          if (args[0] === 'event' && args[1] === 'page_view') view(args[2]?.send_to)
        }
      })()` })
  }
  if (url.pathname === '/client.js') return route.fulfill({ contentType: 'application/javascript', body: reactMode ? react : vanilla })
  return route.fulfill({ contentType:'text/html', body: `<!doctype html>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <body><div id="app"></div><script>
    function options(ga4) {
      const blog = location.pathname.startsWith('/mr-blog/')
      return { site: blog ? 'mr-blog' : 'mr-financial-blog', locale: blog ? 'zh-TW' : 'en',
        onStatusChange: text => { window.footerStatus = text },
        theme: blog ? 'light' : 'dark', version: '${revision}',
        analytics: ga4({measurementId:'G-TEST1', cookiePath:'/mr-blog/', cookiePrefix:'mr_blog',
          allowPage: url => url.host === 'example.test' && url.pathname === '/mr-blog/'}) }
    }</script><script src="/client.js"></script>
    ${reactMode ? '' : '<script>window.handle=MRConsent.mountConsent(options(MRConsent.ga4))</script>'}
  ` })
})
const opened = async (url = home, init) => {
  const page = await context.newPage()
  if (init) await page.addInitScript(init)
  await page.goto(url)
  await page.locator('[data-mr-consent]').waitFor({state:'attached'})
  return page
}
const off = page => page.waitForFunction(() => window['ga-disable-G-TEST1'] === true)
const checkFit = async page => {
  const box = await page.locator('section').boundingBox()
  assert.ok(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width)
  assert.equal(await page.locator('section').evaluate(el => el.scrollWidth === el.clientWidth), true)
}
try {
  const page = await opened()
  await checkFit(page)
  assert.equal(await page.locator('section a').first().getAttribute('href'),'https://ntustray.github.io/mr-legal/mr-blog/zh-TW/privacy/')
  const checkbox = tab => tab.getByRole('checkbox', {name:/Google Analytics/})
  const stored = tab => tab.evaluate(() => JSON.parse(localStorage.getItem('mr-consent:mr-blog')))
  const accept = async tab => {
    await checkbox(tab).check()
    await click(tab, '儲存設定')
  }
  const status = async (tab, preference, blocked = false) => {
    const accepted = preference === 'accepted'
    const expected = accepted ? '已同意分析' + (blocked ? ' · 瀏覽器阻擋中' : '') : '已拒絕分析'
    const launcher = button(tab, 'Cookie 設定')
    await launcher.getByText(expected, {exact:true}).waitFor()
    assert.equal(await launcher.getAttribute('aria-describedby'), 'analytics-status')
    assert.equal(await launcher.evaluate(el => el.scrollWidth <= el.clientWidth), true)
    assert.deepEqual(await tab.evaluate(() => [
      window.footerStatus, window.handle.getPreference(), window.handle.getDecision()
    ]), [expected, preference, blocked ? 'rejected' : preference])
    assert.equal((await stored(tab)).decision, preference)
  }
  assert.equal(await stored(page), null)
  assert.equal(await button(page, '儲存設定').isDisabled(), true)
  assert.equal(await page.evaluate(() => window.footerStatus), '')
  assert.equal(await checkbox(page).isChecked(), false)
  await checkbox(page).focus()
  await page.keyboard.press('Space')
  assert.equal(await checkbox(page).isChecked(), true)
  assert.deepEqual(network, [])
  await click(page, '拒絕分析')
  await status(page, 'rejected')
  assert.deepEqual(await stored(page), {version:'1', decision:'rejected'})
  await page.reload()
  await button(page, 'Cookie 設定').waitFor()
  assert.deepEqual(network, [])
  assert.deepEqual(await context.cookies(), [])
  console.log('PASS mobile, keyboard, first visit, reject and reload')
  const second = await opened()
  await click(page, 'Cookie 設定')
  assert.equal(await page.locator('dialog #choice').textContent(), '已拒絕分析')
  await checkbox(page).check()
  assert.equal(await page.locator('dialog #choice').textContent(), '儲存後將同意分析')
  await click(page, '取消')
  await status(page, 'rejected')
  await click(page, 'Cookie 設定')
  await checkbox(page).check()
  await page.keyboard.press('Escape')
  await click(page, 'Cookie 設定')
  assert.equal(await checkbox(page).isChecked(), false)
  await page.getByRole('checkbox', {name:/Google/}).check()
  await click(page, '儲存設定')
  for (const tab of [page,second]) await tab.waitForFunction(() => document.cookie.includes('mr_blog_ga_TEST1=1') && document.querySelector('script[src*="gtag"]'))
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/g/collect')))
  await second.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/g/collect')))
  for (const tab of [page, second]) {
    assert.deepEqual(await tab.evaluate(() => window.initialCommands), [['set', 'send_page_view', false]])
    assert.deepEqual(await tab.evaluate(() => window.views), ['G-TEST1'])
  }
  assert.equal(network.length,4)
  console.log('PASS one manual page_view per document with early Google tag initialization')
  for (const tab of [page, second]) await status(tab, 'accepted')
  await page.evaluate(() => {document.cookie='other_ga=keep;path=/'})
  await second.evaluate(() => window.handle.revoke())
  await off(page)
  assert.deepEqual((await context.cookies()).map(c=>c.name), ['other_ga'])
  for (const tab of [page, second]) await status(tab, 'rejected')
  await second.close()
  await page.reload()
  assert.equal(network.length,4)
  console.log('PASS custom opt-in, one tag per tab, cross-tab revoke, isolated cleanup')
  const sibling = await opened(origin + '/mr-financial-blog/')
  await sibling.setViewportSize({width:1280,height:800})
  await checkFit(sibling)
  assert.equal(await sibling.locator('section a').last().getAttribute('href'),'https://ntustray.github.io/mr-legal/mr-financial-blog/en/terms/')
  assert.equal(await sibling.locator('section').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(29, 32, 37)')
  await click(sibling, 'Decline analytics')
  await sibling.getByText('Analytics declined', {exact:true}).waitFor()
  await click(sibling, 'Cookie settings')
  await checkbox(sibling).check()
  await click(sibling, 'Save settings')
  await sibling.getByText('Analytics accepted', {exact:true}).waitFor()
  await sibling.close()
  await page.evaluate(() => localStorage.setItem('mr-consent:mr-blog','{bad'))
  await page.reload()
  await accept(page)
  await page.waitForFunction(() => document.cookie.includes('mr_blog_ga=1'))
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(e=>e.name.includes('/g/collect')))
  await page.close()
  const before = network.length
  for (const url of [home+'?q=x',home+'#hidden',home+'private/']) {
    const guarded = await opened(url)
    await guarded.close()
  }
  for (const init of [
    () => Object.defineProperty(navigator, 'globalPrivacyControl', {value:true}),
    () => Object.defineProperty(navigator, 'doNotTrack', {value:'1'})
  ]) {
    const tab = await opened(home, init)
    await status(tab, 'accepted', true)
    await click(tab, 'Cookie 設定')
    assert.ok(await checkbox(tab).isChecked())
    assert.ok(await checkbox(tab).isEnabled())
    assert.equal(await tab.evaluate(() => window.handle.getDecision()), 'rejected')
    await tab.evaluate(() => localStorage.removeItem('mr-consent:mr-blog'))
    await tab.reload()
    await checkFit(tab)
    await tab.getByText(/瀏覽器已啟用/).waitFor()
    assert.equal(await checkbox(tab).isChecked(), false)
    assert.equal(await stored(tab), null)
    await accept(tab)
    assert.deepEqual(await stored(tab), {version:'1',decision:'accepted'})
    await status(tab, 'accepted', true)
    await tab.reload()
    await status(tab, 'accepted', true)
    assert.equal(await tab.locator('section').isVisible(), false)
    await click(tab, 'Cookie 設定')
    assert.ok(await checkbox(tab).isChecked())
    await checkbox(tab).uncheck()
    assert.equal(await tab.locator('dialog #choice').textContent(), '儲存後將拒絕分析')
    await click(tab,'儲存設定')
    await status(tab, 'rejected', true)
    assert.deepEqual(await stored(tab), {version:'1',decision:'rejected'})
    await tab.reload()
    await status(tab, 'rejected', true)
    await click(tab,'Cookie 設定')
    assert.equal(await checkbox(tab).isChecked(), false)
    await checkbox(tab).check()
    await click(tab,'儲存設定')
    await status(tab, 'accepted', true)
    assert.equal(network.length,before)
    await tab.close()
  }
  const denied = await opened(home, () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked') } })
    Object.defineProperty(document, 'cookie', { get() { throw new DOMException('denied', 'SecurityError') } })
  })
  await accept(denied)
  await button(denied, '設定未儲存，分析已停用').waitFor()
  assert.equal(await denied.evaluate(() => window.handle.getPreference()), 'pending')
  assert.equal(await denied.evaluate(() => window.footerStatus), '設定未儲存，分析已停用')
  await denied.close()
  assert.equal(network.length,before)
  console.log('PASS desktop, dark, English links, sibling isolation, corrupt storage, URL/DNT/GPC/storage guards')
  reactMode = true
  const app = await opened()
  await app.waitForFunction(() => performance.getEntriesByType('resource').some(e=>e.name.includes('/g/collect')))
  assert.equal(network.length,before+2)
  await app.evaluate(() => window.unmount())
  await off(app)
  assert.equal(await app.locator('[data-mr-consent]').count(),0)
  await app.close()
  console.log('PASS React SSR import, StrictMode, persisted acceptance and cleanup')
  reactMode = false
  revision = '2'
  const updated = await opened()
  await checkbox(updated).waitFor()
  assert.equal(network.length,before+2)
  delayTag = true
  const requested = updated.waitForRequest('**/gtag/js*')
  await accept(updated)
  await requested
  await click(updated,'Cookie 設定')
  await updated.getByRole('checkbox',{name:/Google/}).uncheck()
  await click(updated,'儲存設定')
  await off(updated)
  release()
  await updated.waitForLoadState('networkidle')
  assert.equal(network.length,before+3)
  await updated.close()
  const silent = await opened(home, () => {
    Storage.prototype.setItem = () => {}
  })
  await click(silent, 'Cookie 設定')
  await accept(silent)
  await button(silent, '設定未儲存，分析已停用').waitFor()
  assert.equal(await silent.evaluate(() => window.handle.getDecision()), 'rejected')
  assert.equal(await stored(silent), null)
  await silent.close()
  assert.equal(network.length,before+3)
  const delayed = await opened()
  const load = delayed.waitForRequest('**/gtag/js*')
  await accept(delayed)
  await load
  // Same-document changes don't trigger a storage event.
  await delayed.evaluate(() => localStorage.removeItem('mr-consent:mr-blog'))
  release()
  await delayed.waitForLoadState('networkidle')
  await off(delayed)
  await checkbox(delayed).waitFor()
  assert.equal(await delayed.evaluate(() => window.handle.getDecision()), 'pending')
  assert.equal(network.length,before+4)
  delayTag = false
  await accept(delayed)
  await delayed.waitForFunction(() => document.cookie.includes('mr_blog_ga_TEST1=1'))
  await delayed.evaluate(() => {
    Object.defineProperty(navigator, 'globalPrivacyControl', {value:true})
    window.dispatchEvent(new Event('focus'))
  })
  await off(delayed)
  await delayed.getByText('已同意分析 · 瀏覽器阻擋中', {exact:true}).waitFor()
  assert.equal(await delayed.evaluate(() => window.handle.getDecision()), 'rejected')
  assert.equal((await stored(delayed)).decision, 'accepted')
  assert.ok(!(await delayed.evaluate(() => document.cookie)).includes('mr_blog_ga'))
  await delayed.evaluate(() => {
    Storage.prototype.setItem = () => {}
    window.handle.revoke()
  })
  assert.equal(await stored(delayed), null)
  await button(delayed, '設定未儲存，分析已停用').waitFor()
  await delayed.close()
  console.log('PASS silent write failures, consent recheck during tag load, privacy updates on focus')
  const launcher = await opened()
  await launcher.evaluate(() => {
    window.handle.destroy()
    // Isolate this adapter from the first mount's explicit GA opt-out.
    delete window['ga-disable-G-TEST1']
    localStorage.removeItem('mr-consent:mr-blog')
    document.cookie = 'mr_blog_ga=old;path=/'
    document.cookie = 'mr_blog_ga_TEST1=old;path=/'
    window.handle = MRConsent.mountSite('mr-blog','G-TEST1',signal => {
      window.started = true
      signal.onabort = () => { window.started = false }
    })
  })
  assert.equal(await launcher.evaluate(() => Boolean(window.started)),false)
  await accept(launcher)
  await launcher.waitForFunction(() => window.started === true)
  await launcher.evaluate(() => window.handle.revoke())
  await off(launcher)
  assert.equal(await launcher.evaluate(() => window.started),false)
  assert.ok(!(await launcher.evaluate(() => document.cookie)).includes('mr_blog_ga'))
  await launcher.evaluate(() => {
    window.handle.destroy()
    window.handle = MRConsent.mountSite('mr-blog','G-TEST1', () => { window.started = true })
  })
  await click(launcher, 'Cookie 設定')
  await accept(launcher)
  assert.equal(await launcher.evaluate(() => window.started), true)
  await launcher.close()

  const again = await opened()
  await again.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/g/collect')))
  await status(again, 'accepted')
  await click(again, 'Cookie 設定')
  await checkbox(again).uncheck()
  await click(again, '儲存設定')
  await status(again, 'rejected')
  await off(again)
  await click(again, 'Cookie 設定')
  await accept(again)
  await status(again, 'accepted')
  await again.waitForLoadState('networkidle')
  assert.equal(await again.evaluate(() => performance.getEntriesByType('resource').filter(e => e.name.includes('/g/collect')).length), 1)
  await again.close()
  console.log('PASS choice, footer, permission, DNT/GPC, remount and same-page re-consent')
  assert.deepEqual(errors,[])
  console.log('PASS revision change, revoke during tag load, no uncaught exceptions')
} finally {
  await browser.close()
}

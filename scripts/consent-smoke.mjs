import { chromium } from 'playwright'
import { checkPageViews } from './check-page-views.mjs'
import { readdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const projects = readdirSync('src/projects').filter(file => file.endsWith('.json'))
  .map(file => JSON.parse(readFileSync('src/projects/' + file, 'utf8')))
  .filter(site => site.ga === 'configured')
// This site hosts its own bilingual notices.
const monitor = 'taiwan-strait-risk-monitor'
if (!projects.some(site => site.slug === monitor)) {
  projects.push({slug: monitor, urls: ['https://taiwan-strait-risk-monitor.pages.dev/', 'https://taiwan-strait-risk-monitor.pages.dev/en/']})
}
const queue = projects.flatMap(site => site.urls.flatMap((url, i) =>
  ['plain', 'dnt', 'gpc'].map(mode => ({site, url, i, mode}))))
const browser = await chromium.launch()
async function check({site, url, i, mode}) {
  const label = site.slug + '-' + (i + 1) + ' ' + mode
  const context = await browser.newContext({
    viewport: i === 0 && mode !== 'dnt' ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    serviceWorkers: 'block', acceptDownloads: false
  })
  let stage = 'load'
  let tags = 0, events = 0
  try {
    await context.route('**/*', route => {
      const request = route.request()
      const {hostname, pathname} = new URL(request.url())
      if (hostname === 'www.googletagmanager.com') {
        tags++
        return route.fulfill({ contentType: 'application/javascript', body: '' })
      }
      if (/(^|\.)(google-analytics\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com)$/.test(hostname) || pathname.endsWith('/collect')) {
        events++
        return route.abort()
      }
      if (!['GET','HEAD','OPTIONS'].includes(request.method())) return route.abort()
      return route.continue()
    })
    if (mode !== 'plain') {
      await context.addInitScript(signal => {
        const key = signal === 'dnt' ? 'doNotTrack' : 'globalPrivacyControl'
        Object.defineProperty(navigator, key, {value: signal === 'dnt' ? '1' : true})
      }, mode)
    }
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    const response = await page.goto(url, {waitUntil:'domcontentloaded',timeout:30000})
    assert.ok(response?.ok())
    assert.ok(site.urls.some(link => new URL(link).origin === new URL(page.url()).origin))
    const host = page.locator('[data-mr-consent="' + site.slug + '"]')
    const banner = host.locator('section')
    const settings = host.locator('button.launcher')
    const toggle = host.getByRole('checkbox', {name:/Google Analytics/})
    const save = host.getByRole('button', {name:/儲存設定|Save settings/})
    const silent = async () => {
      assert.equal(tags,0)
      assert.equal(events,0)
      assert.ok(!(await context.cookies()).some(c => /(^|_)_?ga($|_)/i.test(c.name)))
    }
    const preference = () => page.evaluate(slug => {
      const raw = localStorage.getItem('mr-consent:' + slug)
      return raw === null ? null : JSON.parse(raw).decision
    }, site.slug)
    const verify = async decision => {
      await settings.waitFor()
      const en = await host.getAttribute('lang') === 'en'
      const accepted = decision === 'accepted'
      const choice = accepted ? (en ? 'Analytics accepted' : '已同意分析') : (en ? 'Analytics declined' : '已拒絕分析')
      const suffix = accepted && mode !== 'plain' ? (en ? ' · Blocked by browser' : ' · 瀏覽器阻擋中') : ''
      const status = settings.locator('#analytics-status')
      assert.ok(await status.isVisible())
      assert.equal(await status.innerText(), choice + suffix)
      assert.equal(await preference(), decision)
      assert.ok(await settings.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      if (site.slug === monitor) {
        const footer = page.locator('#analytics-settings')
        assert.ok(await footer.isVisible())
        assert.ok((await footer.innerText()).includes(choice + suffix))
      }
    }
    stage = 'banner'
    await banner.waitFor()
    await toggle.waitFor()
    assert.ok(await toggle.isEnabled())
    assert.equal(await toggle.isChecked(),false)
    assert.equal(await preference(),null)
    assert.equal(await save.isDisabled(),true)
    await page.waitForTimeout(200)
    const box = await banner.boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1)
    assert.ok(box.y + box.height <= page.viewportSize().height + 1)
    stage = 'links'
    for (const route of ['privacy','terms']) {
      const link = banner.locator(site.slug === monitor ? 'a[href$="#' + route + '"]' : 'a[href$="/' + route + '/"]')
      assert.ok(await link.isVisible())
      const language = await host.getAttribute('lang')
      const expected = site.slug === monitor ? (language === 'en' ? '/en' : '') + '/methodology#' + route :
        'https://ntustray.github.io/mr-legal/' + site.slug + '/' + language + '/' + route + '/'
      assert.equal(await link.getAttribute('href'), expected)
    }
    stage = 'before-choice'
    await page.waitForTimeout(1200)
    await silent()
    if (mode !== 'plain') {
      stage = 'save-with-signal'
      await toggle.check()
      assert.equal(await preference(),null)
      await save.click()
      await settings.waitFor()
      await verify('accepted')
      await page.reload({waitUntil:'domcontentloaded',timeout:30000})
      await verify('accepted')
      await settings.click()
      assert.ok(await toggle.isChecked())
      await silent()
      stage = 'revoke-with-signal'
      await toggle.uncheck()
      await save.click()
      await verify('rejected')
      await page.reload({waitUntil:'domcontentloaded',timeout:30000})
      await verify('rejected')
      await settings.click()
      assert.equal(await toggle.isChecked(),false)
      await toggle.check()
      await save.click()
      await verify('accepted')
      await silent()
      console.log('CONSENT PASS',label,'saved=1 restored=1 revoked=1 tags=0')
      return
    }
    stage = 'decline'
    await banner.getByRole('button',{name:/拒絕分析|Decline analytics/}).click()
    stage = 'declined-settings'
    await settings.waitFor()
    await verify('rejected')
    stage = 'declined-reload'
    await page.reload({waitUntil:'domcontentloaded',timeout:30000})
    stage = 'reopen-settings'
    await verify('rejected')
    if (site.slug === monitor) await page.locator('#analytics-settings').click()
    else await settings.click()
    await toggle.check()
    assert.match(await host.locator('dialog #choice').innerText(), /儲存後將同意分析|Save to accept analytics/)
    await host.getByRole('button',{name:/取消|Cancel/}).click()
    await verify('rejected')
    await settings.click()
    assert.equal(await toggle.isChecked(),false)
    await silent()
    stage = 'allow'
    await toggle.check()
    // The toolbox isolates its tag in a child frame.
    await Promise.all([page.waitForRequest('**/gtag/js*'), save.click()])
    await verify('accepted')
    await page.waitForTimeout(500)
    assert.equal(tags,1)
    assert.equal(events,0)
    stage = 'withdraw'
    await settings.click()
    await toggle.uncheck()
    await save.click()
    await verify('rejected')
    assert.equal(await page.locator('script[src*="googletagmanager.com/gtag/js"]').count(),0)
    await page.reload({waitUntil:'domcontentloaded',timeout:30000})
    await settings.waitFor()
    await verify('rejected')
    await page.waitForTimeout(700)
    assert.equal(tags,1)
    assert.equal(events,0)
    console.log('CONSENT PASS',label,'initial=0 decline=0 accepted=1 revoked=0')
  } catch (error) {
    console.log('CONSENT FAIL',label,stage,error.name,'tags='+tags,'events='+events)
    process.exitCode=1
  } finally {
    await context.close()
  }
}
async function worker() {
  while (queue.length) await check(queue.shift())
}
try {
  await checkPageViews(browser, projects)
  await Promise.all([worker(), worker(), worker(), worker()])
} finally { await browser.close() }

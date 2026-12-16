import { chromium } from 'playwright'
import { readdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const projects = readdirSync('src/projects').filter(file => file.endsWith('.json'))
  .map(file => JSON.parse(readFileSync('src/projects/' + file, 'utf8')))
  .filter(site => site.ga === 'configured')
const queue = projects.flatMap(site => site.urls.map((url, i) => ({site, url, i})))
const browser = await chromium.launch()
async function check({site, url, i}) {
  const label = site.slug + '-' + (i + 1)
  const context = await browser.newContext({
    viewport: i === 0 ? { width: 390, height: 844 } : { width: 1280, height: 800 },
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
    stage = 'banner'
    await banner.waitFor()
    const box = await banner.boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1)
    assert.ok(box.y + box.height <= page.viewportSize().height + 1)
    stage = 'links'
    for (const route of ['privacy','terms']) {
      const link = banner.locator('a[href$="/' + route + '/"]')
      assert.ok(await link.isVisible())
      const language = await host.getAttribute('lang')
      assert.equal(await link.getAttribute('href'), 'https://ntustray.github.io/mr-legal/' + site.slug + '/' + language + '/' + route + '/')
    }
    stage = 'before-choice'
    await page.waitForTimeout(1200)
    await silent()
    stage = 'decline'
    await banner.getByRole('button',{name:/拒絕分析|Decline analytics/}).click()
    stage = 'declined-settings'
    await settings.waitFor()
    stage = 'declined-reload'
    await page.reload({waitUntil:'domcontentloaded',timeout:30000})
    stage = 'reopen-settings'
    await settings.click()
    assert.equal(await toggle.isChecked(),false)
    await silent()
    stage = 'allow'
    await toggle.check()
    await save.click()
    await page.waitForFunction(() => Boolean(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')))
    await page.waitForTimeout(500)
    assert.equal(tags,1)
    assert.equal(events,0)
    stage = 'withdraw'
    await settings.click()
    await toggle.uncheck()
    await save.click()
    assert.equal(await page.locator('script[src*="googletagmanager.com/gtag/js"]').count(),0)
    await page.reload({waitUntil:'domcontentloaded',timeout:30000})
    await settings.waitFor()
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
try { await Promise.all([worker(), worker(), worker(), worker()]) }
finally { await browser.close() }

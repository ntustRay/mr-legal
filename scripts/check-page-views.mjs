import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Exercise the published bundle inside a disposable browser page. Never install
// dependencies, run package lifecycle scripts or execute the bundle in Node.
function publishedBundle() {
  const cwd = mkdtempSync(join(tmpdir(), 'consent-check-'))
  try {
    const [pkg] = JSON.parse(execFileSync('npm', [
      'pack', '@ntustray/consent@latest', '--registry=https://registry.npmjs.org/',
      '--prefer-online', '--ignore-scripts', '--json'
    ], { cwd, encoding: 'utf8' }))
    assert.equal(pkg.name, '@ntustray/consent')
    console.log('NPM', pkg.name, pkg.version, pkg.integrity)
    return execFileSync('tar', ['-xOzf', pkg.filename, 'package/dist/consent.global.js'],
      { cwd, encoding: 'utf8' })
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

// Run separately from the mocked consent checks. Load the production Google tag
// with an empty cache and intercept hits locally, including those from frames.
// Do not log tag IDs, URLs, request bodies, or cookie values.
export async function checkPageViews(browser, projects) {
  // Use a destination with automatic initialization enabled for the package
  // check, so a destination-level opt-out cannot hide an SDK regression.
  const fixture = 'https://example.test/'
  const bundle = publishedBundle()
  console.log('Browser bundle SHA256', createHash('sha256').update(bundle).digest('hex'))
  // Also exercise a failed first tag load on both SPAs in fresh contexts.
  const retries = projects.filter(site => ['engineer-stock-web', 'visual-regression-hub'].includes(site.slug))
  const queue = [...projects, ...retries.map(site => ({...site, retry:true}))]
  let autoDestination
  async function worker() {
    while (queue.length) {
      const { slug, urls: [home], retry } = queue.shift()
      const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false })
      const isFixture = home === fixture
      let stage = 'load'
      let tags = 0
      const views = []
      let id
      try {
        if (isFixture) {
          await context.route(fixture + 'consent.js', route => route.fulfill({
            contentType: 'application/javascript', body: bundle
          }))
          await context.route(fixture, route => route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><html lang="en"><body><script src="/consent.js"></script>
              <script>
              MRConsent.mountConsent({
                site: 'package-test', version: '1', locale: 'en',
                analytics: MRConsent.ga4({
                  measurementId: '${autoDestination}', cookiePrefix: 'package_test',
                  allowPage: url => url.href === 'https://example.test/'
                })
              })
              </script></body></html>`
          }))
        }
        await context.route('**/*', route => {
          const request = route.request()
          const { hostname, pathname, searchParams } = new URL(request.url())
          if (isFixture && hostname === 'example.test') return route.fallback()
          if (hostname === 'www.googletagmanager.com' && pathname === '/gtag/js') {
            tags++
            if (retry && tags === 1) return route.abort()
            id = searchParams.get('id')
          }
          if (/(^|\.)google-analytics\.com$/.test(hostname) || pathname.endsWith('/collect')) {
            const body = request.postData() || ''
            const events = searchParams.has('en') ? [searchParams] :
              body.split(/\r?\n/).map(line => new URLSearchParams(line))
            for (const event of events) {
              if (event.get('en') === 'page_view') {
                views.push({
                  stream: event.get('tid') ?? searchParams.get('tid'),
                  url: event.get('dl') ?? searchParams.get('dl')
                })
              }
            }
            return route.fulfill({ status: 204 })
          }
          if (/(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com)$/.test(hostname) ||
              !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.abort()
          return route.continue()
        })
        const page = await context.newPage()
        page.setDefaultTimeout(12000)
        let asset
        page.on('response', response => {
          const path = new URL(response.url()).pathname
          if (/\/(?:mr-consent-[\d.]+|consent\.global)\.js$/.test(path)) asset = response
        })
        const response = await page.goto(home, { waitUntil: 'domcontentloaded', timeout: 30000 })
        assert.ok(response?.ok())
        assert.equal(page.url(), home)
        const host = page.locator('[data-mr-consent="' + slug + '"]')
        await host.getByRole('checkbox', { name: /Google Analytics/ }).check()
        if (!isFixture) {
          stage = 'deployed-bundle'
          // Parking Lab embeds the distribution in the page for the online build.
          if (slug === 'parallel-parking-lab') assert.ok((await response.text()).includes(bundle.trim()))
          else {
            assert.ok(asset?.ok())
            assert.ok((await asset.text()).trim() === bundle.trim())
          }
          if (!retry) console.log('BUNDLE PASS', slug)
        }
        assert.equal(tags, 0)
        assert.equal(views.length, 0)
        if (retry) {
          stage = 'retry'
          const save = host.getByRole('button', { name: /儲存設定|Save settings/ })
          const open = host.locator('button.launcher')
          const toggle = host.getByRole('checkbox', { name: /Google Analytics/ })
          await Promise.all([page.waitForEvent('requestfailed', r => new URL(r.url()).pathname === '/gtag/js'), save.click()])
          await open.click()
          await toggle.uncheck()
          await save.click()
          assert.equal(views.length, 0)
          await open.click()
          await toggle.check()
        }
        for (const step of ['accept', 'reload']) {
          stage = step
          const tag = page.waitForResponse(response => {
            const url = new URL(response.url())
            return url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js'
          })
          const action = step === 'accept'
            ? host.getByRole('button', { name: /儲存設定|Save settings/ }).click()
            : page.reload({ waitUntil: 'domcontentloaded' })
          const [result] = await Promise.all([tag, action])
          assert.ok(result.ok())
          await result.finished()
          // GA4 may flush the second event in a batch roughly five seconds later.
          await page.waitForTimeout(8500)
          const count = step === 'accept' ? 1 : 2
          assert.equal(tags, count + (retry ? 1 : 0))
          assert.match(id, /^G-[A-Z0-9]+$/)
          assert.equal(views.length, count)
          assert.deepEqual(views.at(-1), { stream: id, url: home })
        }
        stage = 're-consent'
        const settings = host.locator('button.launcher')
        const toggle = host.getByRole('checkbox', { name: /Google Analytics/ })
        const save = host.getByRole('button', { name: /儲存設定|Save settings/ })
        await settings.click()
        assert.ok(await toggle.isChecked())
        await toggle.uncheck()
        await save.click()
        const disabled = () => page.evaluate(id => window['ga-disable-' + id] === true, id)
        assert.equal(await disabled(), true)
        await settings.click()
        assert.equal(await toggle.isChecked(), false)
        await toggle.check()
        await save.click()
        await settings.waitFor()
        assert.equal(await disabled(), false)
        await page.waitForTimeout(8500)
        assert.equal(views.length, 2)
        if (slug === 'mr-blog') autoDestination = id
        console.log(retry ? 'RETRY PASS' : 'PAGE_VIEW PASS', slug, 'before=0 accept=1 reload=1 reaccept=0')
      } catch (error) {
        console.log(retry ? 'RETRY FAIL' : 'PAGE_VIEW FAIL', slug, stage, error.name, 'tags=' + tags, 'views=' + views.length)
        process.exitCode = 1
      } finally {
        await context.close()
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (!autoDestination) {
    console.log('PAGE_VIEW SKIP package-test: no verified automatic destination')
    process.exitCode = 1
    return
  }
  queue.push({ slug: 'package-test', urls: [fixture] })
  await worker()
}

import assert from 'node:assert/strict'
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
  const queue = [...projects]
  let autoDestination
  async function worker() {
    while (queue.length) {
      const { slug, urls: [home] } = queue.shift()
      const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false })
      const isFixture = home === fixture
      let stage = 'load'
      let tags = 0
      const views = []
      let id
      try {
        if (isFixture) {
          const bundle = publishedBundle()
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
        const response = await page.goto(home, { waitUntil: 'domcontentloaded', timeout: 30000 })
        assert.ok(response?.ok())
        assert.equal(page.url(), home)
        const host = page.locator('[data-mr-consent="' + slug + '"]')
        await host.getByRole('checkbox', { name: /Google Analytics/ }).check()
        assert.equal(tags, 0)
        assert.equal(views.length, 0)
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
          assert.equal(tags, count)
          assert.match(id, /^G-[A-Z0-9]+$/)
          assert.equal(views.length, count)
          assert.deepEqual(views.at(-1), { stream: id, url: home })
        }
        if (slug === 'mr-blog') autoDestination = id
        console.log('PAGE_VIEW PASS', slug, 'before=0 accept=1 reload=1')
      } catch (error) {
        console.log('PAGE_VIEW FAIL', slug, stage, error.name, 'tags=' + tags, 'views=' + views.length)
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

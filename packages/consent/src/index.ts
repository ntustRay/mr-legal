import * as z from 'zod/mini'
import { createPanel } from './panel.js'
export { ga4 } from './ga4.js'

export type Decision = 'pending' | 'accepted' | 'rejected'
export interface Analytics {
  /** Recheck permission before dispatching work after an asynchronous delay. */
  start(signal: AbortSignal, stillAllowed?: () => boolean): void
  clear?(): void
}
export interface ConsentOptions {
  site: string
  version: string
  locale?: 'zh-TW' | 'en'
  theme?: 'auto' | 'light' | 'dark'
  analytics: Analytics
  nonce?: string
  /** Localized label for a second settings button. Empty before a choice. */
  onStatusChange?: (status: string) => void
}

const slug = z.string().check(z.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/))
const revision = z.string().check(z.regex(/^[a-zA-Z0-9._-]{1,64}$/))
const record = z.strictObject({
  version: revision,
  decision: z.enum(['accepted', 'rejected'])
})

export function mountConsent(options: ConsentOptions) {
  const site = slug.parse(options.site)
  const version = revision.parse(options.version)
  const { analytics } = options
  const key = 'mr-consent:' + site
  if (document.querySelector('[data-mr-consent]')) throw new Error('Mount consent once per document')
  const panel = createPanel(options, choose)
  let decision: Decision = 'pending'
  let blocked = false
  let session: AbortController | null = null
  let disposed = false
  let writeFailed = false

  function privacySignal() {
    return navigator.doNotTrack === '1' ||
      ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true)
  }

  function read(): Decision {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return 'pending'
      const result = record.safeParse(JSON.parse(raw))
      return result.success && result.data.version === version ? result.data.decision : 'pending'
    } catch {
      return 'pending'
    }
  }

  function apply(next: Decision, failed = false) {
    writeFailed = failed
    blocked = privacySignal()
    decision = next
    const label = panel.render(decision, blocked, failed)
    if (blocked || decision !== 'accepted') {
      session?.abort()
      session = null
      analytics.clear?.()
    } else if (!session) {
      const controller = new AbortController()
      session = controller
      function stillAllowed() {
        if (controller.signal.aborted || disposed) return false
        sync()
        return !controller.signal.aborted
      }
      // React StrictMode can dispose an effect before this microtask runs.
      queueMicrotask(() => {
        if (stillAllowed()) analytics.start(controller.signal, stillAllowed)
      })
    }
    // A host's optional status display must never interrupt revocation.
    options.onStatusChange?.(label)
  }

  function choose(next: 'accepted' | 'rejected') {
    if (disposed) return
    try {
      localStorage.setItem(key, JSON.stringify({ version, decision: next }))
      // Treat a silently ignored write like a quota error, including stale grants.
      if (read() !== next) throw new Error('Consent was not persisted')
    } catch {
      // A quota error can prevent overwriting a previous grant.
      try {
        localStorage.removeItem(key)
      } catch {
        // Access denied. Do not rely on the stored value for this document.
      }
      apply('rejected', true)
      return
    }
    apply(next)
  }

  function sync() {
    if (disposed || writeFailed) return
    const next = read()
    if (next !== decision || blocked !== privacySignal()) apply(next)
  }
  function storage(event: StorageEvent) {
    if (event.key === key || event.key === null) sync()
  }
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') sync()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('pageshow', sync)
  window.addEventListener('focus', sync)
  document.addEventListener('visibilitychange', onVisibilityChange)
  apply(read())
  return {
    // Keep the effective permission separate from the stored preference.
    getDecision: (): Decision => blocked && decision === 'accepted' ? 'rejected' : decision,
    getPreference: (): Decision => writeFailed ? 'pending' : decision,
    open: panel.open,
    revoke: () => choose('rejected'),
    destroy() {
      if (disposed) return
      disposed = true
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      session?.abort()
      panel.remove()
    }
  }
}

// Remember only flags set by this module. A pre-existing external opt-out wins.
const disabledBySite = new Set<string>()

/** Adapter for sites with their own URL filters, cookie paths and GA4 page views. */
export function mountSite(site: string, measurementId: string, start: Analytics['start']) {
  const id = z.string().check(z.regex(/^G-[A-Z0-9]+$/)).parse(measurementId)
  const flag = 'ga-disable-' + id
  const path = location.hostname === 'ntustray.github.io' ? '/' + site + '/' : '/'
  const prefix = site === 'mr-blog' || site === 'mr-financial-blog' ? site.replaceAll('-', '_') : ''
  const theme = document.documentElement.dataset.theme
  const optedOut = Reflect.get(window, flag) === true && !disabledBySite.has(flag)
  function disable() {
    if (!optedOut) disabledBySite.add(flag)
    Reflect.set(window, flag, true)
    for (const script of document.scripts) {
      if (script.src === 'https://www.googletagmanager.com/gtag/js?id=' + id) script.remove()
    }
  }
  return mountConsent({
    site, version: '1',
    locale: /^en($|-)/i.test(document.documentElement.lang) ? 'en' : 'zh-TW',
    theme: theme === 'dark' || theme === 'light' ? theme : 'auto',
    analytics: {
      start(signal, stillAllowed) {
        if (optedOut) return
        disabledBySite.delete(flag)
        Reflect.set(window, flag, false)
        signal.addEventListener('abort', disable, { once: true })
        start(signal, stillAllowed)
      },
      clear() {
        disable()
        try {
          const cookies = document.cookie.split(';').map(pair => pair.trim().split('=')[0])
          for (const suffix of ['_ga', '_ga_' + id.slice(2)]) {
            const name = prefix + suffix
            if (!cookies.includes(name)) continue
            for (const domain of ['', '; Domain=' + location.hostname]) {
              document.cookie = name + '=; Max-Age=0; Path=' + path + domain
            }
          }
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
        }
      }
    }
  })
}

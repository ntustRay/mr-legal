import * as z from 'zod/mini'
import type { Analytics } from './index.js'

interface GA4Options {
  measurementId: string
  /** Return true only for approved public routes and hosts. */
  allowPage(url: URL): boolean
  cookiePrefix: string
  cookiePath?: string
  nonce?: string
}

export function ga4(options: GA4Options): Analytics {
  const id = z.string().check(z.regex(/^G-[A-Z0-9]+$/)).parse(options.measurementId)
  const prefix = z.string().check(z.regex(/^[a-zA-Z0-9_]+$/)).parse(options.cookiePrefix)
  const path = z.string().check(z.regex(/^\/(?:[a-zA-Z0-9_-]+\/)*$/)).parse(options.cookiePath ?? '/')
  const flag = 'ga-disable-' + id
  const layer = 'mrLayer_' + prefix
  // Changing a preference is not a navigation. Retry an interrupted load, but
  // never count a second view of the same document after re-consent.
  let counted = false
  const allowed = () => {
    const url = new URL(location.href)
    return url.protocol === 'https:' && !url.search && !url.hash &&
      url.pathname.startsWith(path) && options.allowPage(url) === true
  }

  return {
    start(signal, stillAllowed) {
      if (signal.aborted || !allowed()) return
      const script = document.createElement('script')
      script.async = true
      script.referrerPolicy = 'no-referrer'
      if (options.nonce) script.nonce = options.nonce
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id + '&l=' + layer
      Reflect.set(window, flag, false)
      const queue: IArguments[] = []
      Reflect.set(window, layer, queue)
      function tag(..._args: unknown[]) {
        queue.push(arguments)
      }
      // A managed Google tag can fire on initialization, before onload or config.
      // Queue only the opt-out here. Keep all measurement behind the consent recheck.
      tag('set', 'send_page_view', false)
      signal.addEventListener('abort', () => {
        Reflect.set(window, flag, true)
        script.remove()
        script.onload = null
        queue.length = 0
      }, { once: true })
      script.onload = () => {
        script.onload = null
        if (signal.aborted || stillAllowed?.() === false || !allowed()) return
        tag('js', new Date())
        tag('config', id, {
          cookie_domain: 'none', cookie_path: path, cookie_prefix: prefix,
          allow_google_signals: false, allow_ad_personalization_signals: false,
          page_location: location.origin + location.pathname, page_referrer: '',
          send_page_view: false
        })
        if (!counted) {
          counted = true
          tag('event', 'page_view', { send_to: id })
        }
      }
      document.head.append(script)
    },
    clear() {
      Reflect.set(window, flag, true)
      // Only delete this adapter's host-only cookies at the configured path.
      try {
        const names = document.cookie.split(';').map(pair => pair.trim().split('=')[0])
        for (const suffix of ['_ga', '_ga_' + id.slice(2)]) {
          const name = prefix + suffix
          if (names.includes(name)) document.cookie = name + '=; Max-Age=0; Path=' + path + '; SameSite=Lax'
        }
      } catch (error) {
        // Sandboxed frames may deny cookie access. Keep the kill switch on.
        if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
      }
    }
  }
}

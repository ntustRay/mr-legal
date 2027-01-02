# @ntustray/consent

[繁體中文](https://github.com/ntustRay/mr-legal/blob/main/packages/consent/docs/zh-TW.md)

Ask visitors before loading Google Analytics 4. On the first visit, the bottom panel shows an unchecked **Site analytics** checkbox. Select it and choose **Save settings** to opt in, or choose **Decline analytics** to opt out. Visitors can reopen Cookie settings at any time to withdraw consent.

Built for MR Studio sites using React, Next.js, Astro, or vanilla JavaScript. Each site stores its own choice and links to its own [MR Legal Center](https://ntustray.github.io/mr-legal/en/) pages.

## Install

```sh
npm install @ntustray/consent
```

Only the React entry point requires React 18 or later. The core works without a framework.

## Quick start

Remove existing analytics scripts, tag manager snippets, preconnects, and framework integrations that load analytics independently. The consent controller can only gate work started through its adapter.

Replace the example measurement ID, site slug, cookie settings, and allowed URL with the values for your site. The example allows only the public homepage. Keep private routes, preview hosts, and pages with sensitive URLs or titles off the allowlist.

```ts
// consent-options.ts
import { ga4, type ConsentOptions } from '@ntustray/consent'

export const options: ConsentOptions = {
  site: 'mr-blog',
  version: '1',
  locale: 'en',
  theme: 'auto',
  analytics: ga4({
    measurementId: 'G-EXAMPLE',
    cookiePrefix: 'mr_blog',
    cookiePath: '/mr-blog/',
    allowPage: url => url.host === 'ntustray.github.io' && url.pathname === '/mr-blog/'
  })
}
```

Mount once after the document body is available. In Astro, place this script in your layout. In a bundled app, use the same imports and initialization in your client entry point.

```astro
<script>
  import { mountConsent } from '@ntustray/consent'
  import { options } from './consent-options'
  const consent = mountConsent(options)
  // Use consent.open() for a footer link or consent.revoke() to opt out.
</script>
```

With Astro ClientRouter, call `consent.destroy()` on `astro:before-swap` and mount on `astro:page-load`.

## React and Next.js App Router

```tsx
'use client'
import { Consent } from '@ntustray/consent/react'
import { options } from './consent-options'

export function PrivacyControls() {
  return <Consent {...options} />
}
```

Mount this component in a persistent layout. Keep the analytics object stable across renders. In Next.js, define callbacks in a client module so functions never cross a Server Component boundary. Importing the module during server rendering is safe.

## Vanilla JavaScript

Copy `dist/consent.global.js` from the installed package to your site’s static assets. Load it at the end of the body.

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

## Sites with an existing analytics adapter

For MR Studio sites that already filter routes and handle page views, call `mountSite(site, measurementId, start)` once after the body is ready. Load the analytics script inside `start(signal)`. Stop your route listeners on abort. The adapter reads the document language, links the terms summary and privacy notice, and disables the stream on withdrawal. Existing site code must still enforce its route and referrer checks.

## Preferences

| Option | Behavior |
| --- | --- |
| `site` | Use the MR Legal Center slug for the site. It selects the document links and the storage key. |
| `version` | Change this string when the purpose changes to request a new decision. It is independent of the npm version. |
| `locale` | Use `'en'` for English or `'zh-TW'` for Traditional Chinese. The default is `'zh-TW'`. |
| `theme` | Choose `'light'`, `'dark'`, or `'auto'` (default). |
| `analytics` | Provide the GA4 adapter or your own object with a synchronous `start(signal)` method. |
| `nonce` | For a Content Security Policy, pass the appropriate nonce to both `mountConsent` and `ga4`. Configure allowed sources on the site. |

- **Storage.** The key `mr-consent:<site>` in localStorage contains only the version and decision. Same-origin tabs receive updates. Site keys separate choices but remain readable to scripts on the same origin.
- **Status.** Cookie settings shows the saved choice and flags a browser block separately. `getPreference()` returns the saved choice (`pending` if saving failed). Only `getDecision()` reflects effective permission after DNT/GPC. An optional `onStatusChange(text)` mirrors the localized status in a second settings button. This reflects permission, not actual network activity. The controller verifies writes, rechecks permission when the window regains focus or the page becomes visible, and checks again before GA4 sends its first page view.
- **Opt-in.** Analytics stays off when the decision is missing, invalid, outdated, or cannot be saved. With Do Not Track or Global Privacy Control enabled, the panel still displays and saves the preference. Analytics remains off while either signal is active. A saved opt-in can take effect on a later visit without these signals. If the browser blocks writes, a new choice may not persist across visits.
- **Page views.** The GA4 adapter checks HTTPS, cookie path, and `allowPage` before loading. It skips URLs with a query string or fragment. It queues `send_page_view=false` on its own layer before loading the Google tag, rechecks consent on load and sends one manual `page_view` per adapter, even if a visitor withdraws and accepts again on that page. If you use a managed Google tag, also set `send_page_view` to `false` in that destination’s configuration when your site owns the initial view. Keep automatic views enabled for sites that rely on them. `mountSite` leaves event dispatch to your own callback. For single-page apps, disable automatic history tracking in GA4 and check consent and route eligibility for each navigation.
- **Withdrawal.** The adapter disables the stream, removes the script element, and clears its host-only cookies at the configured path. It cannot retract sent events, cancel every pending request, unload executed code, or clear cookies from other domains and paths. Review legacy cookies separately.
- **Custom adapters.** Load analytics inside `start(signal)` and stop work when the signal aborts. Use the optional `clear()` method to remove site-specific data when permission is absent. Calling `destroy()` stops the session and preserves the saved decision.
  If a `mountConsent` adapter waits for an asynchronous operation, use `start(signal, stillAllowed)` and check `if (signal.aborted || stillAllowed?.() === false) return` before sending events.

Review embedded content, sign-in, third-party comments, and each site's disclosures separately. Test the deployed site before relying on the integration.

## Development

Run these commands in `packages/consent` with Node.js 24. Browser tests intercept network requests and simulate the analytics tag and cookies locally.

```sh
npm ci
npx playwright install --with-deps chromium --only-shell
npm test
npm pack --ignore-scripts
```

[GitHub Actions](https://github.com/ntustRay/mr-legal/actions/workflows/consent.yml) tests the package, builds the tarball, and checks an offline installation. Pull requests run verification only. Changes to the package or its workflow on `main` publish the next patch through npm Trusted Publishing. A manual run on `main` also publishes. The release job calculates the version from npm’s `latest` tag.

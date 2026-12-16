import type { ConsentOptions, Decision } from './index.js'
import { styles } from './styles.js'

export function createPanel(options: ConsentOptions, choose: (next: 'accepted' | 'rejected') => void) {
  const locale = options.locale === 'en' ? 'en' : 'zh-TW'
  const t = (zh: string, en: string) => locale === 'en' ? en : zh
  const base = 'https://ntustray.github.io/mr-legal/' + options.site + '/' + locale + '/'
  const host = document.createElement('div')
  host.lang = locale
  host.dataset.mrConsent = options.site
  host.dataset.theme = options.theme === 'light' || options.theme === 'dark' ? options.theme : 'auto'
  const root = host.attachShadow({mode: 'open'})
  const sheet = document.createElement('style')
  if (options.nonce) sheet.nonce = options.nonce
  sheet.textContent = styles
  root.append(sheet)
  const settings = t('Cookie 設定', 'Cookie settings')
  const blurb = t(
    '請先查看本站的使用條款摘要與隱私權說明。只有你同意後，我們才會使用 Google Analytics 統計瀏覽情形。拒絕不影響使用，隨時可在 Cookie 設定更改。',
    'Review the terms summary and privacy notice. We use Google Analytics only with your permission. You can decline and still use the site. Change your choice anytime in Cookie settings.'
  )
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
    const node = document.createElement(tag)
    node.textContent = text
    return node
  }
  function button(text: string, click: () => void) {
    const node = element('button', text)
    node.type = 'button'
    node.onclick = click
    return node
  }
  function links() {
    const row = element('div')
    row.className = 'links'
    for (const [route, label] of [['privacy', t('查看隱私權說明', 'View privacy notice')], ['terms', t('查看使用條款摘要', 'View terms summary')]]) {
      const a = element('a', label)
      a.href = base + route + '/'
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      row.append(a)
    }
    return row
  }
  let accepted = false
  const banner = element('section')
  banner.setAttribute('aria-labelledby', 'prompt')
  const title = element('h2', t('使用條款與隱私權', 'Terms and privacy'))
  title.id = 'prompt'
  const actions = element('div')
  actions.className = 'actions'
  const reject = button(t('拒絕分析', 'Decline analytics'), () => choose('rejected'))
  const accept = button(t('同意分析', 'Allow analytics'), () => choose('accepted'))
  const customize = button(t('自訂', 'Customize'), open)
  customize.className = 'subtle'
  actions.append(customize, reject, accept)
  banner.append(title, element('p', blurb), links(), actions)
  const launcher = button(settings, open)
  launcher.className = 'launcher'
  const dialog = element('dialog')
  dialog.setAttribute('aria-labelledby', 'settings')
  const heading = element('h2', settings)
  heading.id = 'settings'
  const necessary = element('input')
  necessary.type = 'checkbox'
  necessary.checked = true
  necessary.disabled = true
  const essential = element('label')
  essential.append(necessary, t('記住偏好（必要）', 'Remember preferences (required)'))
  const analytics = element('input')
  analytics.type = 'checkbox'
  const optional = element('label')
  optional.append(analytics, t('網站分析（Google Analytics）', 'Site analytics (Google Analytics)'))
  const reason = element('p')
  const save = button(t('儲存設定', 'Save settings'), () => choose(analytics.checked ? 'accepted' : 'rejected'))
  const cancel = button(t('取消', 'Cancel'), () => dialog.close())
  cancel.className = 'subtle'
  const controls = element('div')
  controls.className = 'actions'
  controls.append(cancel, save)
  dialog.append(heading, element('p', blurb), essential, optional, reason, links(), controls)
  root.append(banner, launcher, dialog)
  document.body.append(host)

  function open() {
    if (!host.isConnected || dialog.open) return
    analytics.checked = accepted
    dialog.showModal()
  }
  return {
    open,
    remove: () => host.remove(),
    render(decision: Decision, blocked: boolean, failed: boolean) {
      const focus = Boolean(root.activeElement)
      if (dialog.open) dialog.close()
      accepted = decision === 'accepted'
      banner.hidden = decision !== 'pending'
      launcher.hidden = !banner.hidden
      launcher.textContent = failed ? t('設定未儲存，分析已停用', 'Settings not saved · Analytics off') : settings
      analytics.disabled = blocked
      reason.hidden = !blocked && !failed
      reason.textContent = blocked
        ? t('瀏覽器已啟用 DNT 或 GPC，網站分析已停用。', 'Your browser signals DNT or GPC. Analytics is off.')
        : t('無法儲存偏好，網站分析已停用。', 'Storage unavailable. Analytics is off.')
      if (focus) (banner.hidden ? launcher : customize).focus()
    }
  }
}

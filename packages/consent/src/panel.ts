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
    '是否允許本站使用 Google Analytics 統計瀏覽情形？不勾選也能使用本站。選擇會保存在這個瀏覽器，隨時可在「Cookie 設定」更改。',
    'May we use Google Analytics to measure visits? You can use the site without it. This browser remembers your choice. Change it anytime in Cookie settings.'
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
  const banner = element('section')
  banner.setAttribute('role', 'dialog')
  banner.setAttribute('aria-labelledby', 'prompt')
  const title = element('h2', t('使用條款與隱私權', 'Terms and privacy'))
  title.id = 'prompt'
  const launcher = button(settings, open)
  launcher.className = 'launcher'
  launcher.setAttribute('aria-haspopup', 'dialog')
  const status = element('span')
  status.setAttribute('role', 'status')
  status.className = 'status'
  const dialog = element('dialog')
  dialog.setAttribute('aria-labelledby', 'settings')
  const heading = element('h2', settings)
  heading.id = 'settings'

  // Share one checkbox between the first visit and the settings dialog.
  const form = element('div')
  const analytics = element('input')
  analytics.type = 'checkbox'
  const optional = element('label')
  optional.append(analytics, t('網站分析（Google Analytics）', 'Site analytics (Google Analytics)'))
  const choice = element('p')
  choice.id = 'choice'
  choice.setAttribute('role', 'status')
  const reason = element('p')
  reason.id = 'notice'
  reason.setAttribute('role', 'status')
  const reject = button(t('拒絕分析', 'Decline analytics'), () => choose('rejected'))
  const save = button(t('儲存設定', 'Save settings'), () => choose(analytics.checked ? 'accepted' : 'rejected'))
  const cancel = button(t('取消', 'Cancel'), () => dialog.close())
  cancel.className = 'subtle'
  const controls = element('div')
  controls.className = 'actions'
  controls.append(reject, cancel, save)
  form.append(element('p', blurb), links(), optional, choice, reason, controls)
  banner.append(title)
  dialog.append(heading)
  root.append(banner, launcher, dialog)
  document.body.append(host)

  let accepted = false
  let saved = ''
  function preview() {
    const checked = analytics.checked
    save.disabled = !banner.hidden && !checked
    choice.textContent = save.disabled
      ? t('勾選後按「儲存設定」即可同意分析。', 'Select the checkbox and save to allow analytics.')
      : saved && checked === accepted ? saved
      : checked ? t('儲存後將同意分析', 'Save to accept analytics')
      : t('儲存後將拒絕分析', 'Save to decline analytics')
  }
  analytics.onchange = preview
  function open() {
    if (!host.isConnected || dialog.open) return
    if (!banner.hidden) {
      analytics.focus({preventScroll: true})
      return
    }
    analytics.checked = accepted
    preview()
    dialog.showModal()
  }
  return {
    open,
    remove: () => host.remove(),
    render(decision: Decision, blocked: boolean, failed: boolean) {
      const focus = Boolean(root.activeElement)
      if (dialog.open) dialog.close()
      accepted = decision === 'accepted'
      analytics.checked = accepted
      const firstVisit = decision === 'pending'
      banner.hidden = !firstVisit
      launcher.hidden = firstVisit
      reject.hidden = !firstVisit
      cancel.hidden = firstVisit
      const target = firstVisit ? banner : dialog
      if (form.parentNode !== target) target.append(form)
      const failure = t('設定未儲存，分析已停用', 'Settings not saved · Analytics off')
      const preference = accepted ? t('已同意分析', 'Analytics accepted') : t('已拒絕分析', 'Analytics declined')
      const restriction = blocked && accepted ? t(' · 瀏覽器阻擋中', ' · Blocked by browser') : ''
      saved = firstVisit ? '' : failed ? failure : preference + restriction
      preview()
      launcher.textContent = failed ? failure : settings
      if (!failed && !firstVisit) {
        status.textContent = saved
        launcher.append(status)
        launcher.setAttribute('aria-label', settings)
        status.id = 'analytics-status'
        launcher.setAttribute('aria-describedby', status.id)
      } else {
        launcher.removeAttribute('aria-label')
        launcher.removeAttribute('aria-describedby')
      }
      reason.hidden = !blocked && !failed
      reason.textContent = failed
        ? t('無法儲存偏好，網站分析已停用。', 'Storage unavailable. Analytics is off.')
        : t('瀏覽器已啟用 DNT 或 GPC。你可以儲存選擇，隱私訊號開啟期間不會載入分析。', 'DNT or GPC is on. You can save your choice. Analytics stays off while the browser signal is on.')
      if (reason.hidden) analytics.removeAttribute('aria-describedby')
      else analytics.setAttribute('aria-describedby', reason.id)
      if (focus) (firstVisit ? analytics : launcher).focus({preventScroll: true})
      return saved
    }
  }
}

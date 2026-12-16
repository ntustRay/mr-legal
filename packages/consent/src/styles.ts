export const styles = `
:host {
  all: initial; color-scheme: light dark; font: 15px/1.55 system-ui, sans-serif;
  --paper: light-dark(#fff, #1d2025); --ink: light-dark(#1c2229, #f7f8fa);
  --copy: light-dark(#47505e, #c5ccd6); --rule: light-dark(#d9dee4, #434951);
  --accent: light-dark(#00695b, #83e4cf); --edge: max(14px, env(safe-area-inset-bottom));
}
:host([data-theme=light]) { color-scheme: light }
:host([data-theme=dark]) { color-scheme: dark }
* { box-sizing: border-box }
[hidden] { display: none }
section, dialog, .launcher {
  position: fixed; z-index: 2147483646; background: var(--paper); color: var(--ink);
  border: 1px solid var(--rule); border-radius: 18px; box-shadow: 0 8px 36px #10182824;
}
section, dialog {
  width: min(510px, 100vw - 28px); padding: 22px; max-height: calc(100dvh - 2 * var(--edge)); overflow: auto;
}
dialog { margin: auto; font: inherit; color-scheme: inherit }
dialog::backdrop { background: #0a122070 }
section, .launcher { bottom: var(--edge); left: max(14px, env(safe-area-inset-left)) }
h2 { font-size: 1.27em; line-height: 1.3; letter-spacing: -.015em; margin: 0 }
p { color: var(--copy); margin: 10px 0 14px }
.links, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px }
.links { gap: 6px 16px; margin-top: 12px }
a { color: var(--accent); font-size: 14px; text-underline-offset: 4px; padding-block: 5px }
.actions { margin-top: 16px }
button { font: inherit; font-weight: 600; cursor: pointer; padding: 8px 13px; min-height: 44px;
  border-radius: 10px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); flex: 1 1 auto }
button:hover { opacity: .84 }
button.subtle { background: transparent; color: var(--ink); border-color: var(--rule) }
.launcher { border-radius: 24px; font-size: 13px; padding-inline: 16px; max-width: calc(100vw - 28px) }
label { display: flex; gap: 10px; align-items: center; padding: 11px 0; border-top: 1px solid var(--rule) }
input { width: 18px; height: 18px; accent-color: var(--accent); margin: 0; flex-shrink: 0 }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px }
@media(max-width: 480px) {
  section, dialog { padding: 18px }
  section .subtle { flex-basis: 100% }
  button { padding-inline: 6px }
}
`

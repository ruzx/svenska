import { h } from './core/ui.js';
import { t } from './i18n.js';

/** Registers the service worker. A new version waits until the learner taps the note (or closes the app), so it never
 *  reloads the page in the middle of a task; practice pages do not show the note at all. */
export function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const sw = navigator.serviceWorker; let asked = false;
  sw.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  const note = (reg) => {
    if (!reg.waiting || !sw.controller || document.body.classList.contains('page-play') || document.querySelector('.newver')) return;
    document.body.append(h('div', { class: 'newver', role: 'status' }, h('span', {}, t('newVersion')),
      h('button', { class: 'btn small primary', onclick: () => { asked = true; reg.waiting?.postMessage('activate'); } }, t('reload'))));
  };
  sw.register(new URL('../sw.js', import.meta.url), { scope: new URL('../', import.meta.url).pathname, updateViaCache: 'none' }).then((reg) => {
    const watch = () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') note(reg); }); };
    note(reg); watch();                                // the browser may have started the update before we got here
    reg.addEventListener('updatefound', watch);
    return reg.update();
  }).catch((e) => console.warn('SW failed', e));
}
export function setupInstallButton(btn) {
  if (!btn) return; let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; btn.hidden = true; });
}

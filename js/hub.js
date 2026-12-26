// Home page: start button, level path, streak, recommended text.
import { loadHome, loadData } from './core/data.js';
import { model, knownCount, streak, weekMinutes, dueCount, pKnown } from './core/model.js';
import { getSettings, saveSettings } from './core/storage.js';
import { h } from './core/ui.js';
import { t, applyI18n } from './i18n.js';
import { registerSW, setupInstallButton } from './pwa.js';
import { pathEl } from './path.js';
import { fitOf } from './fit.js';
import { fetchQuietly } from './core/offline.js';

registerSW(); applyI18n(); setupInstallButton(document.getElementById('install'));
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
  saveSettings({ ui: b.dataset.lang, gloss: b.dataset.lang }); location.reload();
}));
const app = document.getElementById('app');
(async () => {
  const D = await loadHome(); const m = model(); const st = getSettings();
  const due = dueCount();
  const start = h('a', { class: 'btn primary huge', href: 'play.html' }, '▶ ', m.placed ? t('start') : t('startFirst'), h('small', {}, t('minutes', { n: st.minutes })));
  const meta = h('p', { class: 'muted center' }, [m.placed && streak() ? '🔥 ' + t('streak', { n: streak() }) : null, m.placed ? '⏱ ' + t('thisWeek', { n: weekMinutes() }) : null, due ? '🔁 ' + t('due', { n: due }) : null].filter(Boolean).join('   '));
  // recommended text: best fit not read yet
  let rec = null;
  if (m.placed) {
    const known = (l) => pKnown(D, 'l:' + l) >= 0.5;
    const list = D.texts.map((x) => ({ x, f: fitOf(x, known) })).filter((o) => !m.read[o.x.id]).sort((a, b) => Math.abs(a.f.c - 0.965) - Math.abs(b.f.c - 0.965));
    if (list.length) rec = list[0];
  }
  const ru = st.ui === 'ru';
  app.replaceChildren(
    h('section', { class: 'hero' }, m.placed ? null : h('p', { class: 'tagline' }, t('tagline')), start, meta),
    m.placed ? pathEl(m.theta, { words: knownCount(D) }) : null,
    h('nav', { class: 'tiles' },
      h('a', { class: 'tile-link', href: 'read.html' }, h('span', { class: 'ico' }, '📖'), h('b', {}, t('read')),
        rec ? h('small', {}, `${rec.x.title} · ${t(rec.f.key)}`) : h('small', {}, ru ? '30 текстов, 10 тем' : '30 texts, 10 topics')),
      h('a', { class: 'tile-link', href: 'course.html' }, h('span', { class: 'ico' }, '📘'), h('b', {}, t('courseNav')), h('small', {}, t('courseTile'))),
      h('a', { class: 'tile-link', href: 'talk.html' }, h('span', { class: 'ico' }, '💬'), h('b', {}, t('talkNav')), h('small', {}, t('talkTile'))),
      h('a', { class: 'tile-link', href: 'listen.html' }, h('span', { class: 'ico' }, '🎧'), h('b', {}, t('listenNav')), h('small', {}, t('listenTile'))),
      h('a', { class: 'tile-link', href: 'book.html' }, h('span', { class: 'ico' }, '📚'), h('b', {}, t('bookNav')), h('small', {}, t('bookTile'))),
      h('a', { class: 'tile-link', href: 'drill.html' }, h('span', { class: 'ico' }, '🗣️'), h('b', {}, t('drillNav')), h('small', {}, t('drillTile'))),
      h('a', { class: 'tile-link', href: 'desk.html' }, h('span', { class: 'ico' }, '⌨️'), h('b', {}, t('deskNav')), h('small', {}, t('deskTile'))),
      h('a', { class: 'tile-link', href: 'settings.html' }, h('span', { class: 'ico' }, '📈'), h('b', {}, t('progress')), h('small', {}, t('focus')))),
  );
  setTimeout(() => fetchQuietly(loadData, { minGapMin: 20 }), 3000);   // loads the sentences only if it is time to prefetch
})().catch((e) => { console.error(e); app.append(h('p', { class: 'err' }, String(e))); });

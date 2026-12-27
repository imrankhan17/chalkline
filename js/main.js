import { db, load, hooks } from './store.js';
import { reindex, clock } from './calc.js';
import { h, icon, toast } from './ui.js';
import { train } from './train.js';
import { diary } from './diary.js';
import { lifts } from './lifts.js';
import { body } from './body.js';
import { openLive, elapsed, restTick, keepAwake } from './editor.js';
const TABS = { train: ['Train', train], diary: ['Diary', diary], lifts: ['Lifts', lifts], body: ['Body', body] };
const $ = id => document.getElementById(id); let tab = 'train';
export function refresh() {
  const y = scrollY; $('view').replaceChildren(...TABS[tab][1]().flat(Infinity).filter(Boolean)); scrollTo(0, y);
  $('tabs').hidden = !db.exercises.length;
  $('tabs').replaceChildren(...Object.entries(TABS).map(([k, [t]]) => h('button', { type: 'button', 'aria-current': k === tab ? 'page' : null, onclick: () => { const same = tab === k; tab = k; refresh(); scrollTo({ top: 0, behavior: same ? 'smooth' : 'instant' }); } }, icon(k), t)));
  mini();
}
function mini() {
  const m = $('mini'); m.hidden = !db.live; document.body.classList.toggle('haslive', !!db.live); if (!db.live) return m.replaceChildren();
  const left = restTick(), t = left == null ? clock(elapsed()) : left > 0 ? `Rest ${clock(Math.ceil(left))}` : 'Rest over';
  if (!m.firstChild) m.append(h('button', { type: 'button', onclick: openLive }, h('b'), h('span')));
  m.querySelector('b').textContent = db.live.name; m.querySelector('span').textContent = t;
}
hooks(() => toast('That couldn’t be saved. Check the phone’s free storage.'), reindex);
try { await load(); refresh(); if (db.live) { mini(); keepAwake(); } } catch { $('view').append(h('p', { class: 'empty' }, 'Chalkline couldn’t open its storage. Private browsing blocks it, so try a normal window.')); }
setInterval(() => { if (db.live && !$('mini').inert) mini(); }, 500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); if (db.live) mini(); } });
if (db.workouts.length) navigator.storage?.persist?.();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

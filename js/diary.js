import { db, dropWorkout, save, uid } from './store.js';
import * as C from './calc.js';
import { h, icon, btn, iconBtn, page, menu, confirm, toast } from './ui.js';
import { start, openLog, stat } from './editor.js';
import { openLift } from './lifts.js';
import { refresh } from './main.js';
let at = null;
export function diary() {
  const last = db.workouts.at(-1); at ||= new Date(last ? last.start : Date.now()); const y = at.getFullYear(), m = at.getMonth(), key = `${y}-${String(m + 1).padStart(2, '0')}`;
  const list = db.workouts.filter(w => w.start.startsWith(key)).reverse(), days = new Map(); list.forEach(w => { const d = +w.start.slice(8, 10); days.set(d, [...(days.get(d) || []), w]); });
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, len = new Date(y, m + 1, 0).getDate(), today = C.iso().slice(0, 10), go = d => { at = new Date(y, m + d, 1); refresh(); };
  return [h('header', { class: 'top' }, h('div', {}, h('p', { class: 'soft' }, `${db.workouts.length} ${db.workouts.length === 1 ? 'session' : 'sessions'} logged`), h('h1', {}, 'Diary'))),
    h('section', { class: 'cal' }, h('div', { class: 'calh' }, iconBtn('back', 'Previous month', () => go(-1)), h('h2', { 'aria-live': 'polite' }, at.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })), iconBtn('next', 'Next month', () => go(1))),
      h('div', { class: 'days' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => h('span', { class: 'dn', 'aria-hidden': 'true' }, d)), Array.from({ length: lead }, () => h('span')), Array.from({ length: len }, (_, i) => { const d = i + 1, ws = days.get(d), now = `${key}-${String(d).padStart(2, '0')}` === today; return ws ? h('button', { type: 'button', class: `d on${now ? ' now' : ''}`, 'aria-label': `${d}, ${ws.map(w => w.name).join(' and ')}`, onclick: () => ws.length === 1 ? openWorkout(ws[0]) : menu(C.day(ws[0].start), ws.map(w => [w.name, () => openWorkout(w)])) }, d) : h('span', { class: `d${now ? ' now' : ''}` }, d); }))),
    list.length ? h('div', { class: 'rows' }, list.map(w => h('button', { type: 'button', class: 'row tall', onclick: () => openWorkout(w) }, h('span', { class: 'date' }, h('b', {}, String(+w.start.slice(8, 10))), h('small', {}, C.day(w.start, { weekday: 'short' }))), h('span', { class: 'rt' }, h('b', {}, w.name), h('small', {}, w.items.map(i => C.lift(i.ex).name).join(', '))), h('span', { class: 'rr' }, C.span(w.dur), h('small', {}, `${C.n(Math.round(C.volume(w)))} kg`)))))
      : h('div', { class: 'empty' }, h('p', {}, 'No sessions this month.'), last && btn('Go to the latest one', () => { at = new Date(last.start); refresh(); }, 'quiet'))];
}
export function openWorkout(w) {
  const best = C.beaten(w), sets = w.items.reduce((a, i) => a + i.sets.length, 0);
  const again = () => { me.close(); start(w.name, w.items.map(({ note, ...i }) => i), w.plan); };
  const me = page(w.name, [h('p', { class: 'soft' }, new Date(w.start).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })), h('div', { class: 'trio' }, stat(C.span(w.dur), 'long'), stat(C.n(Math.round(C.volume(w))), 'kg lifted'), stat(sets, sets === 1 ? 'set' : 'sets')), w.note && h('p', { class: 'note' }, w.note),
    best.length > 0 && h('p', { class: 'bests' }, `${best.length} new ${best.length === 1 ? 'best' : 'bests'}: ${[...new Set(best.map(b => C.lift(b.id).name))].join(', ')}`),
    w.items.map(i => { let k = 0; return h('section', { class: 'wl' }, h('button', { type: 'button', class: 'wn', onclick: () => openLift(i.ex) }, C.lift(i.ex).name), i.note && h('p', { class: 'note' }, i.note), h('ol', { class: 'wsets' }, i.sets.map(s => h('li', {}, h('span', { class: `kind k-${s.t}` }, s.t === 'w' ? 'W' : (k++, s.t === 'n' ? k : s.t.toUpperCase())), h('span', {}, C.say(i.ex, s)))))); }),
    h('div', { class: 'stackbtn' }, btn('Do this again', again, 'main'))],
  iconBtn('more', 'Session options', () => menu(w.name, [['Edit', () => { me.close(); openLog(w); }], ['Save as a plan', () => { db.templates.push({ id: uid('p'), name: w.name, group: db.groups[0]?.id || null, last: w.start.slice(0, 10), items: structuredClone(w.items).map(({ note, ...i }) => i) }); save('templates'); refresh(); toast('Added to your plans.'); }],
    ['Delete session', () => confirm('Delete this session?', `${w.name}, ${C.day(w.start)}. This can’t be undone.`, 'Delete session', () => { dropWorkout(w.id); me.close(); refresh(); toast('Session deleted.'); }), 'bad']])));
}

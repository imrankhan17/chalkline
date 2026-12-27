import { db, save, backup, check, bringIn, wipe } from './store.js';
import * as C from './calc.js';
import { h, icon, btn, page, sheet, menu, confirm, download, toast } from './ui.js';
import { restSheet, keepAwake } from './editor.js';
import { refresh } from './main.js';
const stamp = () => C.iso().slice(0, 10);
export function chooseFile() {
  const f = h('input', { type: 'file', accept: '.json,application/json', id: 'filepick', hidden: true, onchange: async () => { const file = f.files[0]; f.remove(); if (!file) return; try { let d; try { d = JSON.parse(await file.text()); } catch { throw new Error('This file can’t be read as a Chalkline file.'); } offer(check(d)); } catch (e) { toast(e.message); } } });
  document.body.append(f); f.click();
}
function offer(d) {
  const run = async rep => { me.close(); const a = await bringIn(d, rep); if (a) { refresh(); toast(`Added ${C.n(a.workouts)} sessions, ${a.templates} plans and ${a.exercises} lifts.`); } };
  const has = db.exercises.length || db.workouts.length;
  const me = sheet('Bring in this file?', [h('p', { class: 'soft' }, `It holds ${C.n(d.workouts.length)} sessions, ${d.templates.length} plans, ${d.exercises.length} lifts and ${d.body.length} body weights.`), h('div', { class: 'stackbtn' }, has ? [btn('Add what’s missing', () => run(false), 'main'), btn('Replace everything here', () => { me.close(); confirm('Replace everything?', `The ${C.n(db.workouts.length)} sessions on this phone will be swapped for the file’s.`, 'Replace', () => run(true)); }, 'danger')] : btn('Bring it in', () => run(true), 'main'))]);
}
const csv = () => { const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && Number.isNaN(+s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }; return ['date,session,minutes,lift,set,type,kg,reps,km,seconds,lift note,session note', ...db.workouts.flatMap(w => w.items.flatMap(i => i.sets.map((s, k) => [w.start.replace('T', ' '), w.name, Math.round(w.dur / 60), C.lift(i.ex).name, k + 1, C.TYPES[s.t], s.w, s.r, s.d, s.s, i.note, w.note].map(q).join(','))))].join('\n'); };
export function openSettings() {
  const box = h('div'), row = (t, v, fn) => h('button', { type: 'button', class: 'row', onclick: fn }, h('span', { class: 'rt' }, h('b', {}, t)), h('span', { class: 'rr' }, v, ' '), icon('next', 16));
  const sw = (t, sub, k) => h('label', { class: 'row' }, h('span', { class: 'rt' }, h('b', {}, t), h('small', { class: 'wrap' }, sub)), h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: db.settings[k], onchange: e => { db.settings[k] = e.target.checked; save('settings'); keepAwake(); } }));
  const set = (k, v) => { db.settings[k] = v; save('settings'); draw(); refresh(); };
  const draw = async () => {
    box.replaceChildren(h('h3', { class: 'h3' }, 'Training'), h('div', { class: 'rows' }, row('Usual rest', db.settings.rest ? C.clock(db.settings.rest) : 'None', () => restSheet(db.settings.rest, v => set('rest', v))), row('Weekly goal', `${db.settings.goal} sessions`, () => menu('Sessions a week', [1, 2, 3, 4, 5, 6, 7].map(x => [String(x), () => set('goal', x)]))),
      row('“Last time” comes from', db.settings.prev === 'plan' ? 'Same plan' : 'Any session', () => menu('“Last time” comes from', [['The same plan, if it has the lift', () => set('prev', 'plan')], ['Any session', () => set('prev', 'any')]])), sw('Keep the screen on', 'While a session is running', 'awake'), sw('Sound when rest ends', 'Only while Chalkline is open on screen', 'sound')),
    h('h3', { class: 'h3' }, 'Your data'), h('div', { class: 'rows' }, row('Back up to a file', '', () => download(`chalkline-${stamp()}.json`, JSON.stringify(backup()), 'application/json')), row('Bring in a file', '', chooseFile), row('Export a spreadsheet', '', () => download(`chalkline-${stamp()}.csv`, csv(), 'text/csv'))),
    h('p', { class: 'soft pad', id: 'keepnote' }, 'Everything is stored on this device only. Back up now and then: deleting the app deletes its data.'),
    h('div', { class: 'stackbtn' }, btn('Erase everything', () => confirm('Erase everything?', 'All sessions, plans, lifts and body weights on this device will be deleted. Back up first if you want them later.', 'Erase', async () => { if (await wipe()) { me.close(); refresh(); } }), 'link bad')));
  };
  draw(); const me = page('Settings', box);
}

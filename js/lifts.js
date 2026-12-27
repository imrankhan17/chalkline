import { db, save, uid } from './store.js';
import * as C from './calc.js';
import { h, btn, iconBtn, page, menu, confirm, seg, chart, toast } from './ui.js';
import { restSheet, stat } from './editor.js';
import { openWorkout } from './diary.js';
import { refresh } from './main.js';
let q = '', part = 'All', order = 'recent';
function browser(onpick, extra) {
  const list = h('div', { class: 'rows' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Body part' }), st = onpick ? { q: '', part: 'All' } : { q, part };
  const draw = () => {
    if (!onpick) ({ q, part } = st);
    chips.replaceChildren(...['All', ...C.PARTS.filter(p => db.exercises.some(e => e.part === p))].map(p => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(p === st.part), onclick: () => { st.part = p; draw(); } }, p)));
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean), when = e => C.past(e.id)[0]?.w.start || '';
    const hit = db.exercises.filter(e => (st.part === 'All' || e.part === st.part) && words.every(x => e.name.toLowerCase().includes(x))).sort((a, b) => order === 'recent' ? (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : a.name.localeCompare(b.name)) : a.name.localeCompare(b.name));
    list.replaceChildren(...hit.map(e => { const p = C.past(e.id)[0], b = p && C.top(e.id, p.sets); return h('button', { type: 'button', class: 'row', onclick: () => (onpick || openLift)(e.id) }, h('span', { class: 'rt' }, h('b', {}, e.name), h('small', {}, e.part, e.custom ? ' · yours' : '')), h('span', { class: 'rr' }, b ? C.say(e.id, b) : '', h('small', {}, p ? C.ago(p.w.start) : 'not done yet'))); }));
    if (!hit.length) list.append(h('div', { class: 'empty' }, h('p', {}, 'No lifts match.'), btn('Add a new lift', () => editLift(null, st.q, extra), 'quiet')));
  };
  draw(); return [h('input', { type: 'search', class: 'search', placeholder: 'Find a lift', 'aria-label': 'Find a lift', value: st.q, oninput: e => { st.q = e.target.value; draw(); } }), chips, list];
}
export function lifts() {
  return [h('header', { class: 'top' }, h('div', {}, h('p', { class: 'soft' }, `${db.exercises.length} lifts`), h('h1', {}, 'Lifts')), btn('New', () => editLift(), 'link')), h('div', { class: 'sortrow' }, seg([['recent', 'Recent'], ['az', 'A to Z']], order, v => { order = v; refresh(); }, 'Order')), browser()];
}
export function pickLift(fn) { const pick = id => { me.close(); fn(id); }, me = page('Choose a lift', h('div', {}, browser(pick, pick)), btn('New', () => editLift(null, '', pick), 'link')); }
export function openLift(id) {
  const e = C.lift(id), M = C.METRICS[e.kind], rows = C.past(id), body = h('div'); let mi = 0, range = 'year', more = 15;
  const draw = () => {
    const [label, f, unit, low] = M[mi], from = range === 'all' ? '' : C.iso(new Date(Date.now() - (range === 'quarter' ? 91 : 365) * 864e5));
    const pts = [...rows].reverse().filter(r => r.w.start >= from).map(r => ({ x: +new Date(r.w.start), y: f(r.sets.filter(s => s.t !== 'w')), label: C.day(r.w.start, { day: 'numeric', month: 'short', year: '2-digit' }) })).filter(p => Number.isFinite(p.y) && (low || p.y > 0));
    const rec = C.records(id);
    body.replaceChildren(h('p', { class: 'soft' }, `${e.part} · ${C.KINDS[e.kind].toLowerCase()} · ${rows.length} ${rows.length === 1 ? 'session' : 'sessions'}`), ...(e.note ? [h('p', { class: 'note' }, e.note)] : []),
      ...(rec.length ? [h('div', { class: 'trio' }, rec.map(r => h('div', { class: 'stat' }, h('b', {}, `${C.n(Math.round(r.v * 10) / 10)}`), h('span', {}, `${r.label.toLowerCase()}, ${r.unit}`), h('small', {}, C.day(r.when)))))] : []),
      ...(rows.length ? [h('section', { class: 'panelbox' }, M.length > 1 ? seg(M.map((x, i) => [i, x[0]]), mi, v => { mi = v; draw(); }, 'Measure') : h('h3', {}, label), chart(pts, v => `${C.n(Math.round(v * 10) / 10)} ${unit}`, `${e.name}, ${label}`), seg([['quarter', '3 months'], ['year', '1 year'], ['all', 'All']], range, v => { range = v; draw(); }, 'Range')), h('h3', { class: 'h3' }, 'Every session')] : [h('div', { class: 'empty' }, h('p', {}, 'You haven’t logged this one yet.'))]),
      h('div', { class: 'rows' }, rows.slice(0, more).map(r => h('button', { type: 'button', class: 'row', onclick: () => openWorkout(r.w) }, h('span', { class: 'rt' }, h('b', {}, C.day(r.w.start)), h('small', { class: 'wrap' }, r.sets.map(s => `${s.t === 'w' ? 'warm-up ' : ''}${C.say(id, s)}`).join(', ')))))), ...(rows.length > more ? [btn(`Show ${Math.min(30, rows.length - more)} more`, () => { more += 30; draw(); }, 'quiet')] : []));
  };
  draw(); const me = page(e.name, body, iconBtn('more', 'Lift options', () => menu(e.name, [['Edit', () => { me.close(); editLift(e); }], ['Rest time', () => restSheet(e.rest ?? db.settings.rest, v => { e.rest = v; save('exercises'); toast('Rest time saved.'); })],
    ['Delete lift', () => { const used = rows.length || db.templates.some(t => t.items.some(i => i.ex === id)) || db.live?.items.some(i => i.ex === id); used ? toast('It’s in your sessions or plans, so it can’t be deleted.') : confirm(`Delete “${e.name}”?`, 'This can’t be undone.', 'Delete lift', () => { db.exercises = db.exercises.filter(x => x.id !== id); save('exercises'); me.close(); refresh(); }); }, 'bad']])));
}
function editLift(e, name = '', then) {
  const used = e && C.past(e.id).length, f = { name: h('input', { value: e?.name ?? name, maxlength: 80, required: true, 'data-focus': true }), part: h('select', {}, C.PARTS.map(p => h('option', {}, p))), kind: h('select', { disabled: !!used }, Object.entries(C.KINDS).map(([k, v]) => h('option', { value: k }, v))), note: h('textarea', { rows: 3, maxlength: 600, value: e?.note || '', placeholder: 'Grip, setup, cues. Shown every time.' }) };
  f.part.value = e?.part || 'Chest'; f.kind.value = e?.kind || 'weight';
  const me = page(e ? 'Edit lift' : 'New lift', h('form', { class: 'form', onsubmit: ev => {
    ev.preventDefault(); const nm = f.name.value.trim(); if (!nm) return; if (db.exercises.some(x => x !== e && x.name.toLowerCase() === nm.toLowerCase())) return toast('You already have a lift with that name.');
    const v = { name: nm, part: f.part.value, kind: f.kind.value, note: f.note.value.trim() || undefined }, it = e || { id: uid('e'), custom: true }; Object.assign(it, v); if (!e) db.exercises.push(it); save('exercises'); me.close(); refresh(); then?.(it.id);
  } }, h('label', {}, 'Name', f.name), h('label', {}, 'Body part', f.part), h('label', {}, 'What you record', f.kind, used ? h('small', { class: 'soft' }, 'Fixed, because you have sessions logged with it.') : null), h('label', {}, 'Standing note', f.note), h('button', { class: 'btn main' }, 'Save lift')));
}

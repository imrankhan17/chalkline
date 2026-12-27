import { db, save, uid } from './store.js';
import * as C from './calc.js';
import { h, btn, menu, confirm, seg, chart, sheet, toast } from './ui.js';
import { refresh } from './main.js';
let range = 'year';
export function body() {
  const b = db.body, last = b.at(-1), from = range === 'all' ? '' : C.iso(new Date(Date.now() - (range === 'quarter' ? 91 : 365) * 864e5));
  return [h('header', { class: 'top' }, h('div', {}, h('p', { class: 'soft' }, last ? `Last weighed ${C.ago(last.date)}` : 'Body weight'), h('h1', {}, last ? `${C.n(last.kg)} kg` : 'Body')), btn('Log weight', () => edit(), 'main small')),
    b.length ? [h('section', { class: 'panelbox' }, chart(b.filter(x => x.date >= from).map(x => ({ x: +new Date(x.date), y: x.kg, label: C.day(x.date, { day: 'numeric', month: 'short', year: '2-digit' }) })), v => `${C.n(v)} kg`, 'Body weight'), seg([['quarter', '3 months'], ['year', '1 year'], ['all', 'All']], range, v => { range = v; refresh(); }, 'Range')),
      h('div', { class: 'rows' }, [...b].reverse().map((x, i, a) => { const d = a[i + 1] && Math.round((x.kg - a[i + 1].kg) * 10) / 10; return h('button', { type: 'button', class: 'row', onclick: () => menu(C.day(x.date), [['Edit', () => edit(x)], ['Delete', () => confirm('Delete this entry?', `${C.n(x.kg)} kg on ${C.day(x.date)}.`, 'Delete', () => { db.body = db.body.filter(y => y !== x); save('body'); refresh(); }), 'bad']]) }, h('span', { class: 'rt' }, h('b', {}, `${C.n(x.kg)} kg`), h('small', {}, C.day(x.date))), h('span', { class: 'rr' }, d ? `${d > 0 ? '+' : '−'}${C.n(Math.abs(d))} kg` : '')); }))]
      : h('div', { class: 'empty' }, h('p', {}, 'Log your weight to see the trend. It also lets push-ups, dips and pull-ups count towards the kilos you lift.'))];
}
function edit(x) {
  const kg = h('input', { type: 'text', inputmode: 'decimal', value: x ? String(x.kg) : '', placeholder: 'kg', required: true, 'aria-label': 'Weight in kilograms', 'data-focus': true }), on = h('input', { type: 'date', value: x?.date || C.iso().slice(0, 10), max: C.iso().slice(0, 10), required: true, 'aria-label': 'Date' });
  const me = sheet(x ? 'Edit weight' : 'Log weight', h('form', { class: 'form', onsubmit: e => {
    e.preventDefault(); const v = parseFloat(kg.value.replace(',', '.')); if (!(v >= 20 && v <= 400)) return toast('Enter a weight between 20 and 400 kg.');
    db.body = db.body.filter(y => y !== x && y.date !== on.value); db.body.push({ id: x?.id || uid('b'), date: on.value, kg: Math.round(v * 100) / 100 }); db.body.sort((a, b) => a.date < b.date ? -1 : 1); save('body'); me.close(); refresh();
  } }, h('label', {}, 'Weight', kg), h('label', {}, 'Date', on), h('button', { class: 'btn main' }, 'Save')));
}

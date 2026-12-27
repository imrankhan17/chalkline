export const h = (tag, a, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return e;
};
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };
const PATHS = {
  train: 'M4 17 20 7M7 20l-3-6M20 10l-3-6', diary: 'M6 4h12v16H6zM9 9h6M9 13h4', lifts: 'M4 19V9M10 19V5M16 19v-7M22 19H2', body: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 12l3-4',
  order: 'M8 19V5M4.5 8.5 8 5l3.5 3.5M16 5v14M12.5 15.5 16 19l3.5-3.5', grip: 'M5 9h14M5 15h14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', close: 'M6 6l12 12M18 6 6 18', back: 'M14 5l-7 7 7 7', next: 'M10 5l7 7-7 7', down: 'M5 9l7 7 7-7', tick: 'M5 13l4.5 4.5L19 7', plus: 'M12 5v14M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 20 20', erase: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4'
};
export const icon = (name, size = 22) => svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? 3.2 : 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));
export const btn = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...more }, label);
export const iconBtn = (name, label, onclick, cls = '') => h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': label, onclick }, icon(name));
const stack = [];
function layer(kind, node, onclose) {
  const from = document.activeElement, box = h('div', { class: `layer ${kind}`, role: 'dialog', 'aria-modal': 'true' }, node);
  const me = { box, close(v) { const i = stack.indexOf(me); if (i < 0) return; stack.splice(i, 1); box.remove(); sync(); from?.isConnected && from.focus({ preventScroll: true }); onclose?.(v); } };
  if (kind === 'sheet') box.addEventListener('click', e => { if (e.target === box) me.close(); });
  stack.push(me); document.getElementById('layers').append(box); sync();
  (box.querySelector('[data-focus]') || box.querySelector('button, input'))?.focus({ preventScroll: true });
  return me;
}
const sync = () => { document.body.classList.toggle('locked', stack.length > 0); for (const id of ['view', 'tabs', 'mini']) document.getElementById(id).inert = stack.length > 0; stack.forEach((l, i) => { l.box.inert = i < stack.length - 1; }); };
addEventListener('keydown', e => { if (e.key === 'Escape') stack.at(-1)?.close(); });
export function page(title, body, right, onclose) {
  const head = h('header', { class: 'phead' }, iconBtn('back', 'Back', () => me.close()), h('h2', {}, title), h('div', { class: 'pright' }, right));
  const me = layer('page', h('div', { class: 'pagein' }, head, h('div', { class: 'pbody' }, body)), onclose); return me;
}
export const full = (node, onclose) => layer('page', node, onclose);
export function sheet(title, body, onclose) { const me = layer('sheet', h('div', { class: 'card sheetin' }, h('div', { class: 'shead' }, h('h3', {}, title), iconBtn('close', 'Close', () => me.close())), body), onclose); return me; }
export const menu = (title, items) => { const me = sheet(title, h('div', { class: 'menu' }, items.filter(Boolean).map(([label, fn, cls]) => h('button', { type: 'button', class: cls || '', onclick: () => { me.close(); fn(); } }, label)))); return me; };
export const confirm = (title, text, yes, fn, cls = 'danger') => { const me = sheet(title, [h('p', { class: 'soft' }, text), h('div', { class: 'stackbtn' }, btn(yes, () => { me.close(); fn(); }, cls), btn('Go back', () => me.close(), 'quiet'))]); return me; };
export function ask(title, value, fn, opt = {}) {
  const input = h(opt.long ? 'textarea' : 'input', { value, placeholder: opt.hint, maxlength: opt.long ? 600 : 80, 'aria-label': title, 'data-focus': true, rows: opt.long ? 4 : null });
  const me = sheet(title, h('form', { onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (!v && !opt.empty) return; me.close(); fn(v); } }, input, h('div', { class: 'stackbtn' }, h('button', { class: 'btn main' }, 'Save')))); return me;
}
let tt; export function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
export const seg = (items, now, fn, label) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, items.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === now), onclick: () => fn(v) }, t)));
export function download(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) return navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') toast('Couldn’t share the file.'); });
  const a = h('a', { href: URL.createObjectURL(file), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/** One-series line chart. pts: [{x: ms, y, label}] oldest first. The list under it is the table view. */
export function chart(pts, fmt, name) {
  const W = 340, H = 170, L = 6, R = 46, T = 14, B = 22, wrap = h('div', { class: 'chart' });
  if (pts.length < 2) { wrap.append(h('p', { class: 'soft pad' }, pts.length ? 'One entry so far. The line starts with your second.' : 'Nothing in this range yet.')); return wrap; }
  let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)); if (lo === hi) { lo -= 1; hi += 1; }
  const step = [1, 2, 2.5, 5, 10].map(m => m * 10 ** Math.floor(Math.log10((hi - lo) / 2))).find(s => (hi - lo) / s <= 3) || (hi - lo) / 2;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x0 = pts[0].x, x1 = pts.at(-1).x, X = p => L + (p.x - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name}: from ${fmt(pts[0].y)} on ${pts[0].label} to ${fmt(pts.at(-1).y)} on ${pts.at(-1).label}` });
  const text = (x, y, s, a = 'start') => { const t = svg('text', { x, y, 'text-anchor': a, class: 'tick' }); t.textContent = s; return t; };
  for (let v = lo; v <= hi + step / 9; v += step) g.append(svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }), text(W - R + 8, Y(v) + 4, (Math.round(v * 100) / 100).toLocaleString('en-GB')));
  g.append(text(L, H - 4, pts[0].label), text(W - R, H - 4, pts.at(-1).label, 'end'));
  g.append(svg('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''), class: 'line' }));
  const rule = svg('line', { y1: T, y2: H - B, class: 'rule' }), dot = svg('circle', { r: 4.5, class: 'dot' }), tip = h('div', { class: 'tip' }); g.append(rule, dot);
  const show = (p, on) => { rule.setAttribute('x1', X(p)); rule.setAttribute('x2', X(p)); rule.style.opacity = on ? 1 : 0; dot.setAttribute('cx', X(p)); dot.setAttribute('cy', Y(p.y)); tip.replaceChildren(h('b', {}, fmt(p.y)), ' ', p.label); };
  const move = e => { const b = g.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; show(pts.reduce((a, p) => Math.abs(X(p) - x) < Math.abs(X(a) - x) ? p : a), true); };
  g.addEventListener('pointerdown', move); g.addEventListener('pointermove', move); g.addEventListener('pointerleave', () => show(pts.at(-1), false));
  show(pts.at(-1), false); wrap.append(tip, g); return wrap;
}

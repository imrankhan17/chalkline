// One editor for three jobs: a live session, a past session ("log") and a plan.
import { db, save, putWorkout, uid } from './store.js';
import * as C from './calc.js';
import { h, icon, btn, iconBtn, full, sheet, menu, confirm, ask, toast } from './ui.js';
import { pickLift, openLift } from './lifts.js';
import { refresh } from './main.js';
const BLANK = { w: 0, r: 0, d: 0, s: 0 }, STEP = { w: 2.5, r: 1, d: 0.1, s: 15 };
const HEAD = { w: k => k === 'bodyweight' ? '+ kg' : k === 'assisted' ? 'help kg' : 'kg', r: () => 'reps', d: () => 'km', s: () => 'time' };
export const newSet = (id, t = 'n') => { const s = { t }; for (const f of C.FIELDS[C.lift(id).kind]) s[f] = 0; return s; };
const clean = s => { const { done, ...x } = s; return x; };
export const newItem = id => { const p = C.past(id)[0]; return { ex: id, sets: p ? p.sets.filter(s => s.t !== 'w').map(clean) : [1, 2, 3].map(() => newSet(id)) }; };

export function start(name, items = [], plan) {
  const go = () => {
    db.live = { id: uid('w'), name, start: C.iso(), plan, at: 0, items: items.map(i => ({ ...i, sets: i.sets.map(s => ({ ...clean(s), done: false })) })) };
    save('live'); refresh(); openLive();
  };
  if (!db.live) return go();
  confirm('A session is already running', `“${db.live.name}” is still open. Starting another discards it.`, 'Discard it and start', go);
}
export const elapsed = () => db.live ? (Date.now() - new Date(db.live.start)) / 1000 : 0;
let audio, lock;
const wakeAudio = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch { /* no sound available */ } };
function chime() {
  if (!db.settings.sound || audio?.state !== 'running') return;
  [0, .22, .44].forEach((t, i) => { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + t; o.frequency.value = [523, 659, 784][i]; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.35, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .2); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + .22); });
}
export async function keepAwake() {
  const want = db.live && db.settings.awake && document.visibilityState === 'visible';
  try { if (want && !lock) { lock = await navigator.wakeLock?.request('screen') ?? null; lock?.addEventListener('release', () => { lock = null; }); } else if (!want && lock) { await lock.release(); lock = null; } } catch { lock = null; }
}
export function restTick() {
  const l = db.live; if (!l?.restEnd) return null;
  const left = (l.restEnd - Date.now()) / 1000;
  if (left <= 0 && !l.rang) { l.rang = true; save('live'); if (left > -3) { chime(); navigator.vibrate?.([200, 100, 200]); } }
  if (left < -600) { l.restEnd = null; save('live'); return null; }
  return left;
}
export const openLive = () => openEditor(db.live, 'live');
export const openLog = w => openEditor(structuredClone({ ...w, at: 0 }), 'log');
export const openPlan = t => openEditor(structuredClone({ ...t, at: 0 }), 'plan');

function openEditor(m, mode) {
  const live = mode === 'live', plan = mode === 'plan';
  let cell = null, text = '', fresh = true, dirty = false, timer;
  const rail = h('div', { class: 'rail', role: 'group', 'aria-label': 'Lifts in this session' }), orderBtn = iconBtn('order', 'Change order', orderSheet), panel = h('div', { class: 'panel' }), rest = h('div', { class: 'rest', hidden: true }), pad = h('div', { class: 'keys', hidden: true });
  const clockEl = h('span', { class: 'elapsed' }), title = h('button', { type: 'button', class: 'ename', onclick: () => ask('Name', m.name, v => { m.name = v; touch(); title.textContent = v; }) }, m.name);
  const leave = () => { if (!live && dirty) confirm('Leave without saving?', 'Your changes here will be lost.', 'Leave', () => me.close()); else me.close(); };
  const node = h('div', { class: 'pagein editor' },
    h('header', { class: 'ehead' }, iconBtn(live ? 'down' : 'back', live ? 'Minimise session' : 'Back', leave), h('div', { class: 'etitle' }, title, clockEl),
      btn(live ? 'Finish' : 'Save', live ? finish : keep, 'main small')),
    h('div', { class: 'railrow' }, rail, orderBtn), h('div', { class: 'escroll' }, panel), rest, pad);
  const touch = () => { dirty = true; if (live) save('live'); };
  const it = () => m.items[m.at];
  const count = i => i.sets.filter(s => s.done).length;
  function drawRail() {
    orderBtn.hidden = m.items.length < 2;
    rail.replaceChildren(...m.items.map((i, k) => {
      const all = live && i.sets.length && count(i) === i.sets.length;
      return h('button', { type: 'button', class: `chip${all ? ' full' : ''}`, 'aria-current': k === m.at ? 'true' : null, onclick: () => goto(k) }, h('span', {}, C.lift(i.ex).name), h('small', {}, live ? `${count(i)}/${i.sets.length}` : `${i.sets.length}`));
    }), h('button', { type: 'button', class: 'chip add', onclick: add }, icon('plus', 18), 'Lift'));
    const now = rail.querySelector('[aria-current]'); if (now) rail.scrollLeft = now.offsetLeft - 20;
  }
  const goto = k => { closePad(); m.at = k; if (live) save('live'); draw(); panel.parentElement.scrollTop = 0; };
  const add = () => pickLift(id => { m.items.push(newItem(id)); if (live) m.items.at(-1).sets.forEach(s => { s.done = false; }); touch(); goto(m.items.length - 1); });
  const show = (f, v) => f === 's' ? C.clock(v || 0) : C.n(v || 0);
  function draw() {
    drawRail(); const i = it();
    if (!i) { panel.replaceChildren(h('div', { class: 'empty' }, h('p', {}, plan ? 'This plan has no lifts yet.' : 'Nothing here yet.'), btn('Add a lift', add, 'main')), foot()); return; }
    const L = C.lift(i.ex), F = C.FIELDS[L.kind], prev = C.previous(i.ex, plan ? m.id : m.plan); let k = 0;
    panel.replaceChildren(...[
      h('div', { class: 'ltop' }, h('div', {}, h('button', { type: 'button', class: 'lname', onclick: () => openLift(i.ex) }, L.name), h('p', { class: 'soft' }, prev ? `Last done ${C.ago(prev.w.start)}` : 'First time', ` · rest ${C.clock(i.rest ?? L.rest ?? db.settings.rest)}`)), iconBtn('more', `Options for ${L.name}`, liftMenu)),
      L.note && h('p', { class: 'note' }, L.note), i.note && h('p', { class: 'note' }, i.note),
      h('div', { class: `sets f${F.length}` },
        h('div', { class: 'srow shead2', 'aria-hidden': 'true' }, h('span', {}, 'Set'), F.map(f => h('span', {}, HEAD[f](L.kind))), h('span')),
        i.sets.map((s, si) => {
          if (s.t !== 'w') k++;
          const p = C.match(prev, i.sets, si), label = s.t === 'n' ? String(k) : { w: 'W', d: 'D', f: 'F' }[s.t];
          const use = () => { for (const f of F) s[f] = p[f] || 0; touch(); draw(); };
          return h('div', { class: `sbox${s.done ? ' done' : ''}` }, h('div', { class: 'srow' },
            h('button', { type: 'button', class: `kind k-${s.t}`, 'aria-label': `Set ${si + 1}, ${C.TYPES[s.t]}. Change type`, onclick: () => setMenu(si) }, label),
            F.map(f => h('button', { type: 'button', class: 'val', 'data-c': `${si}.${f}`, 'aria-label': `Set ${si + 1} ${HEAD[f](L.kind)}, ${show(f, s[f])}`, onclick: () => openPad(si, f) }, show(f, s[f]))),
            live ? h('button', { type: 'button', class: 'tick', 'aria-pressed': String(!!s.done), 'aria-label': `Set ${si + 1} done`, onclick: () => tick(si) }, icon('tick')) : iconBtn('close', `Remove set ${si + 1}`, () => { i.sets.splice(si, 1); touch(); closePad(); draw(); }, 'quietib')),
            p && h('button', { type: 'button', class: 'was', onclick: use }, `Last time ${C.say(i.ex, p)}${p.t === 'f' ? ', to failure' : ''}`));
        })),
      h('div', { class: 'two' }, btn('Add a set', () => { const l = i.sets.at(-1); i.sets.push(l ? { ...clean(l), t: l.t === 'w' ? 'n' : l.t, ...(live && { done: false }) } : newSet(i.ex)); touch(); draw(); }, 'quiet'),
        m.at < m.items.length - 1 ? btn(['Next: ', C.lift(m.items[m.at + 1].ex).name], () => goto(m.at + 1), 'quiet nextl') : btn('Add a lift', add, 'quiet')),
      foot()].filter(Boolean));
  }
  const foot = () => h('div', { class: 'foot' }, m.note && h('p', { class: 'note' }, m.note), btn(m.note ? 'Edit session note' : plan ? 'Add a note to this plan' : 'Add a session note', () => ask('Note', m.note || '', v => { m.note = v || undefined; touch(); draw(); }, { long: true, empty: true }), 'link'),
    live && btn('Discard session', () => confirm('Discard this session?', 'Nothing from it will be saved.', 'Discard', () => { db.live = null; save('live'); me.close(); refresh(); }), 'link bad'));
  function liftMenu() {
    const i = it(), at = m.at, L = C.lift(i.ex), move = d => { m.items.splice(at, 1); m.items.splice(at + d, 0, i); m.at = at + d; touch(); draw(); };
    menu(L.name, [
      ['Note for today', () => ask('Note', i.note || '', v => { i.note = v || undefined; touch(); draw(); }, { long: true, empty: true })],
      ['Rest time', () => restSheet(i.rest ?? L.rest ?? db.settings.rest, v => { i.rest = v; touch(); draw(); })],
      L.kind === 'weight' && ['Add warm-up sets', () => { const top = i.sets.find(s => s.t !== 'w')?.w || 0; if (!top) return toast('Enter a working weight first.'); i.sets = [...[[.5, 8], [.7, 5], [.85, 3]].map(([p, r]) => ({ t: 'w', w: Math.round(top * p / 2.5) * 2.5, r, ...(live && { done: false }) })), ...i.sets.filter(s => s.t !== 'w' || s.done)]; touch(); draw(); }],
      ['Swap for another lift', () => pickLift(id => { const nu = newItem(id); if (live) nu.sets.forEach(s => { s.done = false; }); m.items[at] = nu; touch(); draw(); })],
      m.items.length > 1 && ['Change order', orderSheet],
      at > 0 && ['Move earlier', () => move(-1)], at < m.items.length - 1 && ['Move later', () => move(1)],
      ['Remove from session', () => { m.items.splice(at, 1); m.at = Math.max(0, Math.min(at, m.items.length - 1)); touch(); draw(); }, 'bad']]);
  }
  /** Drag a handle to reorder; arrow keys on a handle do the same. Changes apply as each lift is dropped. */
  function orderSheet() {
    closePad(); const cur = it(), list = h('ol', { class: 'order' });
    const place = (row, from, to) => {
      if (to === from) return;
      list.insertBefore(row, list.children[to > from ? to + 1 : to] || null);
      m.items.splice(to, 0, m.items.splice(from, 1)[0]); m.at = m.items.indexOf(cur); touch(); draw();
    };
    function grab(e, row) {
      if (e.button || list.classList.contains('moving')) return; e.preventDefault();
      const grip = e.currentTarget, rows = [...list.children], from = rows.indexOf(row), box = list.closest('.sheetin'), y0 = e.clientY, s0 = box.scrollTop, stop = new AbortController();
      const tops = rows.map(r => r.offsetTop), size = rows.map(r => r.offsetHeight), last = rows.length - 1, step = size[from] + 6; let to = from, y = y0, raf;
      const lay = () => {
        const dy = Math.max(tops[0] - tops[from], Math.min(tops[last] + size[last] - tops[from] - size[from], y - y0 + box.scrollTop - s0)), a = tops[from] + dy, b = a + size[from];
        to = rows.filter((_, i) => i !== from && (i < from ? a : b) > tops[i] + size[i] / 2).length;
        rows.forEach((r, i) => { const by = i === from ? dy : i > from && i <= to ? -step : i < from && i >= to ? step : 0; r.style.transform = by ? `translateY(${by}px)` : ''; });
      };
      const edge = () => { const r = box.getBoundingClientRect(), v = Math.abs(y - y0) < 8 ? 0 : y < r.top + 60 ? -7 : y > r.bottom - 60 ? 7 : 0; if (v) { box.scrollTop += v; lay(); } raf = requestAnimationFrame(edge); };
      const end = ev => { if (ev.pointerId !== e.pointerId) return; stop.abort(); cancelAnimationFrame(raf); list.classList.remove('moving'); row.classList.remove('held'); rows.forEach(r => { r.style.transform = ''; }); if (ev.type === 'pointerup') place(row, from, to); };
      grip.setPointerCapture(e.pointerId); list.classList.add('moving'); row.classList.add('held'); raf = requestAnimationFrame(edge);
      grip.addEventListener('pointermove', ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; lay(); } }, { signal: stop.signal });
      for (const t of ['pointerup', 'pointercancel']) grip.addEventListener(t, end, { signal: stop.signal });
    }
    m.items.forEach(i => {
      const name = C.lift(i.ex).name, row = h('li', {}, h('span', { class: 'rt' }, h('b', {}, name), h('small', {}, `${i.sets.length} ${i.sets.length === 1 ? 'set' : 'sets'}`)));
      row.append(h('button', { type: 'button', class: 'grip', 'aria-label': `Move ${name}. Drag, or use the up and down arrow keys`, onpointerdown: e => grab(e, row), onkeydown: e => {
        const d = { ArrowUp: -1, ArrowDown: 1 }[e.key], from = [...list.children].indexOf(row), to = from + d; if (!d) return; e.preventDefault();
        if (to < 0 || to >= list.children.length) return; place(row, from, to); e.currentTarget.focus(); toast(`${name} is now ${to + 1} of ${list.children.length}`);
      } }, icon('grip')));
      list.append(row);
    });
    const s = sheet('Change order', [h('p', { class: 'soft' }, 'Drag the handles.'), list, h('div', { class: 'stackbtn sticky' }, btn('Done', () => s.close(), 'main'))]);
  }
  function setMenu(si) { const i = it(), s = i.sets[si]; closePad(); menu(`Set ${si + 1}`, [...Object.entries(C.TYPES).map(([t, name]) => [`${name}${s.t === t ? ' (now)' : ''}`, () => { s.t = t; touch(); draw(); }]), ['Remove this set', () => { i.sets.splice(si, 1); touch(); draw(); }, 'bad']]); }
  function tick(si) {
    const i = it(), s = i.sets[si]; wakeAudio(); closePad(); s.done = !s.done;
    if (s.done && s.t !== 'w') { const r = i.rest ?? C.lift(i.ex).rest ?? db.settings.rest; if (r > 0) { m.restEnd = Date.now() + r * 1000; m.restTotal = r; m.rang = false; } }
    touch(); draw(); drawRest();
  }
  // ---- number keys
  const commit = () => { const [si, f] = cell, s = it().sets[si], v = f === 's' ? secs(text) : Math.min(99999, parseFloat(text) || 0); s[f] = v; touch(); };
  const secs = t => { const d = t.padStart(5, '0'); return +d.slice(0, -4) * 3600 + +d.slice(-4, -2) * 60 + +d.slice(-2); };
  const el = () => cell && panel.querySelector(`[data-c="${cell[0]}.${cell[1]}"]`);
  const paint = () => { const [si, f] = cell; el().textContent = f === 's' ? C.clock(it().sets[si].s || 0) : text || '0'; };
  function openPad(si, f) {
    el()?.classList.remove('on'); cell = [si, f]; const v = it().sets[si][f] || 0; text = f === 's' ? '' : String(v); fresh = true;
    pad.hidden = false; rest.classList.add('up'); el().classList.add('on'); el().scrollIntoView({ block: 'center', behavior: 'smooth' });
    const key = (l, fn, cls = '', aria) => h('button', { type: 'button', class: 'key ' + cls, 'aria-label': aria, onclick: fn }, l), digit = d => key(d, () => press(d));
    pad.replaceChildren(...'123'.split('').map(digit), key('Done', closePad, 'side'), ...'456'.split('').map(digit), key(`+${f === 's' ? '15s' : STEP[f]}`, () => bump(1), 'side'), ...'789'.split('').map(digit), key(`−${f === 's' ? '15s' : STEP[f]}`, () => bump(-1), 'side'),
      key(f === 'w' || f === 'd' ? '.' : '', () => (f === 'w' || f === 'd') && press('.'), f === 'w' || f === 'd' ? '' : 'none'), digit('0'), key(icon('erase'), () => { text = fresh ? '' : text.slice(0, -1); fresh = false; commit(); paint(); }, '', 'Delete'), key('Next', next, 'side go'));
  }
  const press = c => { if (fresh) { text = ''; fresh = false; } if (c === '.' && text.includes('.')) return; if (text.length > 6) return; text += c === '.' && !text ? '0.' : c; commit(); paint(); };
  const bump = d => { const [si, f] = cell, s = it().sets[si]; s[f] = Math.max(0, Math.round(((s[f] || 0) + d * STEP[f]) * 100) / 100); text = String(s[f]); fresh = true; touch(); f === 's' ? (text = '', el().textContent = C.clock(s.s)) : paint(); };
  function next() { const F = C.FIELDS[C.lift(it().ex).kind], [si, f] = cell, k = F.indexOf(f); if (k < F.length - 1) openPad(si, F[k + 1]); else if (si < it().sets.length - 1) openPad(si + 1, F[0]); else closePad(); }
  function closePad() { if (!cell) return; const e = el(), [si, f] = cell; if (e) { e.classList.remove('on'); e.textContent = show(f, it().sets[si]?.[f]); } cell = null; pad.hidden = true; rest.classList.remove('up'); }
  // ---- rest bar
  function drawRest() {
    if (!live || db.live !== m) return; clockEl.textContent = C.clock(elapsed());
    const left = restTick(); if (left == null) { rest.hidden = true; rest.replaceChildren(); return; }
    if (rest.hidden || !rest.firstChild) {
      const shift = d => { m.restEnd = Math.max(Date.now(), m.restEnd) + d * 1000; m.restTotal = Math.max(15, m.restTotal + d); m.rang = false; save('live'); drawRest(); };
      rest.replaceChildren(h('i', { class: 'fill' }), h('button', { type: 'button', onclick: () => shift(-15), 'aria-label': 'Take 15 seconds off' }, '−15'), h('strong', { role: 'timer' }), h('button', { type: 'button', onclick: () => shift(15), 'aria-label': 'Add 15 seconds' }, '+15'), h('button', { type: 'button', onclick: () => { m.restEnd = null; save('live'); drawRest(); } }, 'Skip')); rest.hidden = false;
    }
    rest.classList.toggle('over', left <= 0); rest.querySelector('strong').textContent = left > 0 ? C.clock(Math.ceil(left)) : `Rest over ${C.clock(-left)} ago`; rest.querySelector('.fill').style.width = `${Math.max(0, Math.min(1, left / m.restTotal)) * 100}%`;
  }
  // ---- saving
  function keep() {
    closePad(); const { at, ...out } = m; out.items = out.items.filter(i => i.sets.length).map(i => ({ ...i, sets: i.sets.map(clean) })); if (!out.items.length) return toast('Add at least one lift first.');
    if (plan) { const k = db.templates.findIndex(t => t.id === out.id); if (k < 0) db.templates.push(out); else db.templates[k] = out; save('templates'); } else putWorkout(out);
    dirty = false; me.close(); refresh(); toast('Saved.');
  }
  function finish() {
    closePad(); const items = m.items.map(i => ({ ...i, sets: i.sets.filter(s => s.done).map(clean) })).filter(i => i.sets.length), total = m.items.reduce((a, i) => a + i.sets.length, 0), done = items.reduce((a, i) => a + i.sets.length, 0);
    if (!done) return toast('Tick at least one set before finishing.');
    const p = db.templates.find(t => t.id === m.plan), box = h('input', { type: 'checkbox' });
    const s = sheet('Finish session?', [h('p', { class: 'soft' }, done < total ? `${done} of ${total} sets are ticked. The rest won’t be saved.` : `All ${total} sets are done.`),
      h('label', { class: 'check' }, box, p ? `Update “${p.name}” with today’s sets` : 'Save this as a new plan too'),
      h('div', { class: 'stackbtn' }, btn('Finish and save', async e => {
        const b = e.currentTarget; if (b.disabled) return; b.disabled = true;
        const w = { id: m.id, name: m.name, start: m.start, dur: Math.round(elapsed()), items, ...(m.plan && { plan: m.plan }), ...(m.note && { note: m.note }) };
        const best = C.beaten(w), ok = await putWorkout(w); if (!ok) { b.disabled = false; return; }
        if (box.checked) {
          const fresh = items.map(({ note, ...i }) => i);
          if (p) p.items = fresh; else { const id = uid('p'); db.templates.push({ id, name: m.name, group: db.groups[0]?.id || null, last: null, items: fresh }); w.plan = id; putWorkout(w); }
          save('templates');
        }
        db.live = null; save('live'); keepAwake(); s.close(); me.close(); refresh(); summary(w, best);
      }, 'main'), btn('Keep going', () => s.close(), 'quiet'))]);
  }
  const me = full(node, () => { clearInterval(timer); refresh(); });
  if (live) { timer = setInterval(drawRest, 500); drawRest(); keepAwake(); } else clockEl.textContent = plan ? 'Plan' : C.day(m.start);
  draw();
}
function summary(w, best) {
  sheet('Session saved', [h('div', { class: 'trio' }, stat(C.span(w.dur), 'long'), stat(C.n(Math.round(C.volume(w))), 'kg lifted'), stat(w.items.reduce((a, i) => a + i.sets.length, 0), 'sets')),
    best.length ? [h('h4', {}, best.length === 1 ? 'A new best' : `${best.length} new bests`), h('ul', { class: 'plain' }, best.map(b => h('li', {}, h('span', {}, `${C.lift(b.id).name}, ${b.label.toLowerCase()}`), h('b', {}, `${C.n(Math.round(b.v * 10) / 10)} ${b.unit}`))))] : h('p', { class: 'soft' }, 'In the diary. No new bests this time.')]);
}
export const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, String(v)), h('span', {}, l));
export function restSheet(now, fn) { const me = sheet('Rest after each set', h('div', { class: 'grid4' }, [0, 30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360].map(v => h('button', { type: 'button', class: 'btn quiet', 'aria-pressed': String(v === now), onclick: () => { me.close(); fn(v); } }, v ? C.clock(v) : 'None')))); }

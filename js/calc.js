import { db } from './store.js';
export const PARTS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Full Body', 'Olympic', 'Cardio', 'Other'];
export const KINDS = { weight: 'Weight and reps', bodyweight: 'Body weight, plus extra', assisted: 'Assisted body weight', reps: 'Reps only', cardio: 'Distance and time', time: 'Time only' };
export const FIELDS = { weight: ['w', 'r'], bodyweight: ['w', 'r'], assisted: ['w', 'r'], reps: ['r'], cardio: ['d', 's'], time: ['s'] };
export const TYPES = { n: 'Working', w: 'Warm-up', d: 'Drop', f: 'To failure' };
let ex = new Map(), hist = new Map(), byPlan = new Map();
export function reindex() {
  ex = new Map(db.exercises.map(e => [e.id, e])); hist = new Map(); byPlan = new Map();
  for (let i = db.workouts.length - 1; i >= 0; i--) {
    const w = db.workouts[i];
    if (w.plan) byPlan.has(w.plan) ? byPlan.get(w.plan).push(w) : byPlan.set(w.plan, [w]);
    const seen = new Map();
    for (const it of w.items) {
      if (seen.has(it.ex)) { seen.get(it.ex).sets.push(...it.sets); continue; }
      const row = { w, sets: [...it.sets], note: it.note }; seen.set(it.ex, row);
      hist.has(it.ex) ? hist.get(it.ex).push(row) : hist.set(it.ex, [row]);
    }
  }
}
export const lift = id => ex.get(id) || { id, name: 'Removed lift', part: 'Other', kind: 'weight' };
export const past = id => hist.get(id) || [];
export const planLast = t => byPlan.get(t.id)?.[0]?.start || t.last || null;
export const n = x => (Math.round(x * 100) / 100).toLocaleString('en-GB');
export const clock = s => { s = Math.max(0, Math.round(s)); const H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, S = String(s % 60).padStart(2, '0'); return H ? `${H}:${String(M).padStart(2, '0')}:${S}` : `${M}:${S}`; };
export const span = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
export const iso = (d = new Date()) => { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
export const day = (s, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('en-GB', o);
export function ago(s) {
  const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(s.length === 10 ? s + 'T00:00:00' : s); b.setHours(0, 0, 0, 0);
  const d = Math.round((a - b) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : d < 700 ? `${Math.round(d / 30.4)} months ago` : `${Math.floor(d / 365)} years ago`;
}
export const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
export const say = (id, s) => words(id, s).replaceAll(' ', '\u00a0');
function words(id, s) {
  const k = lift(id).kind;
  if (k === 'cardio') return `${n(s.d || 0)} km in ${clock(s.s || 0)}`;
  if (k === 'time') return clock(s.s || 0);
  if (k === 'reps' || (k === 'bodyweight' && !s.w)) return `${n(s.r || 0)} reps`;
  return `${k === 'bodyweight' ? '+' : k === 'assisted' ? '−' : ''}${n(s.w || 0)} kg × ${n(s.r || 0)}`;
}
export const bodyAt = when => { let v = 0; for (const b of db.body) if (b.date <= when.slice(0, 10)) v = b.kg; else break; return v; };
export function load(id, s, bw) {
  const k = lift(id).kind, w = s.w || 0;
  return (k === 'weight' ? w : k === 'bodyweight' ? w + bw : k === 'assisted' ? Math.max(0, bw - w) : 0) * (s.r || 0);
}
export const volume = w => { const bw = bodyAt(w.start); return w.items.reduce((a, i) => a + i.sets.reduce((b, s) => b + load(i.ex, s, bw), 0), 0); };
export const e1 = s => !s.w || !s.r || s.r > 15 ? 0 : s.r === 1 ? s.w : s.w * (1 + s.r / 30);
export const rank = (id, s) => ({ weight: () => e1(s) || (s.w || 0), bodyweight: () => (s.w || 0) * 1000 + (s.r || 0), assisted: () => -(s.w || 0) * 1000 + (s.r || 0), reps: () => s.r || 0, cardio: () => s.d || 0, time: () => s.s || 0 })[lift(id).kind]();
export const top = (id, sets) => sets.filter(s => s.t !== 'w').reduce((a, s) => !a || rank(id, s) > rank(id, a) ? s : a, null) || sets[0];
export const METRICS = {
  weight: [['Est. max', s => Math.max(0, ...s.map(e1)), 'kg'], ['Heaviest', s => Math.max(0, ...s.filter(x => x.r).map(x => x.w || 0)), 'kg'], ['Volume', s => s.reduce((a, x) => a + (x.w || 0) * (x.r || 0), 0), 'kg']],
  bodyweight: [['Most reps', s => Math.max(0, ...s.map(x => x.r || 0)), 'reps'], ['Total reps', s => s.reduce((a, x) => a + (x.r || 0), 0), 'reps']],
  assisted: [['Most reps', s => Math.max(0, ...s.map(x => x.r || 0)), 'reps'], ['Assistance', s => Math.min(...s.map(x => x.w || 0)), 'kg', true]],
  reps: [['Most reps', s => Math.max(0, ...s.map(x => x.r || 0)), 'reps'], ['Total reps', s => s.reduce((a, x) => a + (x.r || 0), 0), 'reps']],
  cardio: [['Distance', s => s.reduce((a, x) => a + (x.d || 0), 0), 'km'], ['Time', s => s.reduce((a, x) => a + (x.s || 0), 0) / 60, 'min']],
  time: [['Longest', s => Math.max(0, ...s.map(x => x.s || 0)) / 60, 'min']]
};
export function records(id, rows = past(id)) {
  return METRICS[lift(id).kind].map(([label, f, unit, low]) => {
    let best = null;
    for (const r of rows) { const v = f(r.sets.filter(s => s.t !== 'w')); if (Number.isFinite(v) && (low || v > 0) && (!best || (low ? v < best.v : v >= best.v))) best = { label, v, unit, when: r.w.start }; }
    return best;
  }).filter(Boolean);
}
export function beaten(w) {
  const out = [];
  for (const id of new Set(w.items.map(i => i.ex))) {
    const before = past(id).filter(r => r.w.start < w.start); if (!before.length) continue;
    const mine = [{ w, sets: w.items.filter(i => i.ex === id).flatMap(i => i.sets) }], old = records(id, before);
    for (const r of records(id, mine)) { const o = old.find(x => x.label === r.label); if (o && r.label !== 'Assistance' && r.v > o.v + 1e-6) out.push({ id, ...r }); }
  }
  return out;
}
export function previous(id, plan) {
  const rows = past(id);
  return (db.settings.prev === 'plan' && plan && rows.find(r => r.w.plan === plan)) || rows[0] || null;
}
export const match = (prev, sets, i) => { if (!prev) return null; const warm = sets[i].t === 'w', k = sets.slice(0, i).filter(s => (s.t === 'w') === warm).length; return prev.sets.filter(s => (s.t === 'w') === warm)[k] || null; };

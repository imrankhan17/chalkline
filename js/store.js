// Everything lives in IndexedDB on this device. Nothing is ever sent anywhere.
const DEFAULTS = { rest: 120, goal: 4, awake: true, sound: true, prev: 'plan' };
export const db = { exercises: [], groups: [], templates: [], workouts: [], body: [], settings: { ...DEFAULTS }, live: null };
const KV = ['exercises', 'groups', 'templates', 'body', 'settings', 'live'];
let idb, onError = () => {}, onChange = () => {};
export const hooks = (err, change) => { onError = err; onChange = change; };
const ask = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const write = fn => new Promise((ok, no) => {
  const t = idb.transaction(['kv', 'workouts'], 'readwrite');
  t.oncomplete = () => ok(true); t.onerror = t.onabort = () => no(t.error);
  fn(t.objectStore('kv'), t.objectStore('workouts'));
}).catch(e => { onError(e); return false; });
const sortW = () => db.workouts.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
export async function load() {
  const q = indexedDB.open('chalkline', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('workouts', { keyPath: 'id' }); };
  idb = await ask(q);
  const t = idb.transaction(['kv', 'workouts']), kv = t.objectStore('kv');
  const got = await Promise.all([...KV.map(k => ask(kv.get(k))), ask(t.objectStore('workouts').getAll())]);
  KV.forEach((k, i) => { if (got[i] != null) db[k] = k === 'settings' ? { ...DEFAULTS, ...got[i] } : got[i]; });
  db.workouts = got[KV.length]; sortW(); onChange();
}
export const save = (...keys) => { const p = write(kv => keys.forEach(k => kv.put(db[k], k))); if (keys.some(k => k !== 'live')) onChange(); return p; };
export function putWorkout(w) {
  const i = db.workouts.findIndex(x => x.id === w.id);
  if (i < 0) db.workouts.push(w); else db.workouts[i] = w;
  sortW(); onChange(); return write((_, s) => s.put(w));
}
export function dropWorkout(id) { db.workouts = db.workouts.filter(w => w.id !== id); onChange(); return write((_, s) => s.delete(id)); }
export const backup = () => ({ app: 'chalkline', version: 1, made: new Date().toISOString(), ...Object.fromEntries(['exercises', 'groups', 'templates', 'workouts', 'body', 'settings'].map(k => [k, db[k]])) });
export function check(d) {
  if (!d || d.app !== 'chalkline') throw new Error('This isn’t a Chalkline file.');
  if (d.version > 1) throw new Error('This file comes from a newer version of Chalkline.');
  for (const k of ['exercises', 'groups', 'templates', 'workouts', 'body']) if (!Array.isArray(d[k])) throw new Error(`The file is missing its ${k}.`);
  const ids = new Set(d.exercises.map(e => e.id)), all = [...d.workouts, ...d.templates];
  for (const w of all) for (const it of w.items) if (!ids.has(it.ex) || !Array.isArray(it.sets)) throw new Error(`“${w.name}” uses a lift that isn’t in the file.`);
  return d;
}
export async function bringIn(d, replace) {
  check(d);
  const added = {};
  for (const k of ['exercises', 'groups', 'templates', 'workouts', 'body']) {
    const have = replace ? new Set() : new Set(db[k].map(x => x.id)), fresh = d[k].filter(x => !have.has(x.id));
    db[k] = replace ? fresh : [...db[k], ...fresh]; added[k] = fresh.length;
  }
  if (replace && d.settings) db.settings = { ...DEFAULTS, ...d.settings };
  sortW();
  const ok = await write((kv, s) => { if (replace) s.clear(); KV.filter(k => k !== 'live').forEach(k => kv.put(db[k], k)); db.workouts.forEach(w => s.put(w)); });
  onChange(); return ok && added;
}
export async function wipe() { Object.assign(db, { exercises: [], groups: [], templates: [], workouts: [], body: [], live: null, settings: { ...DEFAULTS } }); const ok = await write((kv, s) => { kv.clear(); s.clear(); }); onChange(); return ok; }
export const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

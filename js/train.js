import { db, save, uid } from './store.js';
import * as C from './calc.js';
import { h, icon, btn, iconBtn, sheet, menu, confirm, ask, toast } from './ui.js';
import { start, openPlan } from './editor.js';
import { openSettings, chooseFile } from './settings.js';
import { refresh } from './main.js';
const begin = t => start(t.name, t.items, t.id);
const lifts = t => t.items.map(i => C.lift(i.ex).name).join(', ');
export function train() {
  if (!db.exercises.length) return [h('header', { class: 'top' }, h('h1', {}, 'Chalkline')), h('section', { class: 'welcome' }, h('p', { class: 'big' }, 'Your training log, kept on this phone and nowhere else.'), h('p', { class: 'soft' }, 'Load your Chalkline file to bring in your sessions, plans and lifts.'), btn('Load my file', chooseFile, 'main'), btn('Start from scratch', () => { db.exercises = [['Back squat', 'Legs'], ['Bench press', 'Chest'], ['Deadlift', 'Back'], ['Overhead press', 'Shoulders'], ['Barbell row', 'Back']].map(([name, part]) => ({ id: uid('e'), name, part, kind: 'weight', custom: true })); db.groups = [{ id: 'mine', name: 'My plans' }]; save('exercises', 'groups'); refresh(); }, 'quiet'))];
  const now = C.monday(new Date()), weeks = Array.from({ length: 12 }, (_, i) => { const a = new Date(now); a.setDate(a.getDate() - 7 * (11 - i)); const b = new Date(a); b.setDate(b.getDate() + 7); const x = C.iso(a), y = C.iso(b); return { a, c: db.workouts.filter(w => w.start >= x && w.start < y).length }; });
  const goal = db.settings.goal, c = weeks[11].c, lastPlan = [...db.workouts].reverse().find(w => w.plan && db.templates.some(t => t.id === w.plan)), grp = db.templates.find(t => t.id === lastPlan?.plan)?.group;
  const up = db.templates.filter(t => t.group === grp).sort((a, b) => (C.planLast(a) || '') < (C.planLast(b) || '') ? -1 : 1)[0] || db.templates[0];
  return [
    h('header', { class: 'top' }, h('div', {}, h('p', { class: 'soft' }, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })), h('h1', {}, 'Train')), iconBtn('gear', 'Settings', openSettings)),
    h('section', { class: 'week' }, h('div', { class: 'weekt' }, h('b', {}, `${c} of ${goal}`), h('span', { class: 'soft' }, 'sessions this week')),
      h('div', { class: 'marks', role: 'img', 'aria-label': `Sessions in each of the last 12 weeks: ${weeks.map(w => w.c).join(', ')}` }, weeks.map(w => h('span', { class: w.c >= goal ? 'hit' : '' }, h('i', { style: `height:${Math.min(w.c, 7) / 7 * 100}%` }), h('em', {}, w.c || ''))))),
    up && h('section', { class: 'hero' }, h('p', {}, 'Up next'), h('h2', {}, up.name), h('p', { class: 'herol' }, lifts(up)), h('div', { class: 'two' }, btn('Start session', () => begin(up), 'main'), btn('Blank session', blank, 'ghost'))),
    !up && btn('Blank session', blank, 'main'),
    h('div', { class: 'sech' }, h('h2', {}, 'Plans'), btn('New', () => menu('New', [['New plan', () => ask('Plan name', '', v => openPlan({ id: uid('p'), name: v, group: db.groups[0]?.id || null, last: null, items: [] }))], ['New group', () => ask('Group name', '', v => { db.groups.push({ id: uid('g'), name: v }); save('groups'); refresh(); })]]), 'link')),
    [...db.groups, { id: null, name: 'Ungrouped' }].map(g => {
      const mine = db.templates.filter(t => g.id ? t.group === g.id : !db.groups.some(x => x.id === t.group)); if (!g.id && !mine.length) return null;
      return h('section', { class: 'group' }, h('div', { class: 'gh' }, h('button', { type: 'button', class: 'gt', 'aria-expanded': String(!g.shut), onclick: () => { if (!g.id) return; g.shut = !g.shut; save('groups'); refresh(); } }, icon(g.shut ? 'next' : 'down', 18), g.name, h('small', {}, String(mine.length))),
        g.id && iconBtn('more', `Options for ${g.name}`, () => groupMenu(g, mine), 'quietib')),
      !g.shut && h('div', { class: 'rows' }, mine.length ? mine.map(t => { const l = C.planLast(t); return h('button', { type: 'button', class: 'row', onclick: () => planSheet(t) }, h('span', { class: 'rt' }, h('b', {}, t.name), h('small', {}, lifts(t))), h('span', { class: 'rr' }, l ? C.ago(l) : 'not done yet')); }) : h('p', { class: 'soft pad' }, 'No plans in this group.')));
    })];
}
const blank = () => { const hr = new Date().getHours(); start(hr < 12 ? 'Morning session' : hr < 17 ? 'Afternoon session' : 'Evening session'); };
function groupMenu(g, mine) {
  const at = db.groups.indexOf(g), move = d => { db.groups.splice(at, 1); db.groups.splice(at + d, 0, g); save('groups'); refresh(); };
  menu(g.name, [['Rename', () => ask('Group name', g.name, v => { g.name = v; save('groups'); refresh(); })], at > 0 && ['Move up', () => move(-1)], at < db.groups.length - 1 && ['Move down', () => move(1)],
    ['Remove group', () => mine.length ? toast('Move or delete its plans first.') : (db.groups.splice(at, 1), save('groups'), refresh()), 'bad']]);
}
function planSheet(t) {
  const l = C.planLast(t);
  const me = sheet(t.name, [h('p', { class: 'soft' }, l ? `Last done ${C.day(l)}` : 'Not done yet'), h('ul', { class: 'plain' }, t.items.map(i => { const w = i.sets.filter(s => s.t === 'w').length, k = i.sets.length - w; return h('li', {}, h('span', {}, C.lift(i.ex).name), h('b', {}, `${k} ${k === 1 ? 'set' : 'sets'}${w ? ` + ${w} warm-up` : ''}`)); })),
    h('div', { class: 'stackbtn sticky' }, btn('Start session', () => { me.close(); begin(t); }, 'main'), h('div', { class: 'two' }, btn('Edit', () => { me.close(); openPlan(t); }, 'quiet'), btn('More', () => { me.close(); menu(t.name, [
      ['Duplicate', () => { db.templates.splice(db.templates.indexOf(t) + 1, 0, { ...structuredClone(t), id: uid('p'), name: `${t.name} copy`, last: null }); save('templates'); refresh(); }],
      ['Move to another group', () => menu('Move to', db.groups.filter(g => g.id !== t.group).map(g => [g.name, () => { t.group = g.id; save('templates'); refresh(); }]))],
      ['Delete plan', () => confirm(`Delete “${t.name}”?`, 'Sessions you’ve logged with it stay in the diary.', 'Delete plan', () => { db.templates = db.templates.filter(x => x !== t); save('templates'); refresh(); }), 'bad']]); }, 'quiet')))]);
}

// Данные: локальная копия, очередь изменений и синхронизация с сервером.
import { today, add, weekStart, nowMin } from './dates.js';
import { occurs } from './recur.js';
import { CITIES, HOME } from './cities.js';
import { setDemoPhoto } from './photos.js';
import { scene } from './scenes.js';

export const DEMO = !!globalThis.NEBO_DEMO;
const KEY = 'nebo';
const listeners = new Set();
export const S = { docs: new Map(), out: new Set(), rev: 0, letters: [], me: null, online: true, error: '', toast: null, v: 0 };
let cache = {};

export const subscribe = f => (listeners.add(f), () => listeners.delete(f));
export function changed() { S.v++; cache = {}; listeners.forEach(f => f()); }

const save = () => {
  if (DEMO) return;
  try { localStorage.setItem(KEY, JSON.stringify({ docs: [...S.docs.values()], out: [...S.out], rev: S.rev, letters: S.letters, me: S.me })); }
  catch { S.error = 'В браузере закончилось место. Записи сохраняются только на сервере.'; }
};
export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d) { S.docs = new Map(d.docs.map(x => [x.id, x])); S.out = new Set(d.out); S.rev = d.rev; S.letters = d.letters || []; S.me = d.me; }
  } catch {}
}
export function wipe() { S.docs.clear(); S.out.clear(); S.rev = 0; S.letters = []; S.me = null; try { localStorage.removeItem(KEY); } catch {} changed(); }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ── запись ──
export function put(kind, id, data) {
  const old = S.docs.get(id);
  S.docs.set(id, { id, kind, data, updated: Math.max(Date.now(), (old?.updated || 0) + 1), deleted: 0 });
  S.out.add(id); changed(); save(); soon();
}
export const patch = (id, p) => { const d = S.docs.get(id); if (d) put(d.kind, id, { ...d.data, ...p }); };
export function del(id, undoText) {
  const d = S.docs.get(id); if (!d || d.deleted) return;
  S.docs.set(id, { ...d, data: {}, deleted: 1, updated: Math.max(Date.now(), d.updated + 1) });
  S.out.add(id); save(); soon();
  if (undoText) toast(undoText, 'Вернуть', () => put(d.kind, id, d.data)); else changed();
}
let toastT;
export function toast(text, action, fn) {
  S.toast = { text, action, fn: fn && (() => { S.toast = null; fn(); changed(); }) }; changed();
  clearTimeout(toastT); toastT = setTimeout(() => { S.toast = null; changed(); }, fn ? 7000 : 4000);
}

// ── чтение ──
export const get = id => { const d = S.docs.get(id); return d && !d.deleted ? d.data : null; };
export const all = kind => cache[kind] ||= [...S.docs.values()].filter(d => d.kind === kind && !d.deleted).map(d => ({ ...d.data, id: d.id, updated: d.updated }));
export const settings = () => ({ from: 7, to: 24, theme: 'auto', remind: 15, morning: '', evening: '', name: '', sound: true, volume: 0.5, soundSet: 'bells', bg: null, veil: 0.25, ...get(SID()) });
export const setSettings = p => put('settings', SID(), { ...get(SID()), ...p });
export const cityPlace = n => { const c = CITIES.find(c => c[0] === n); return c && { city: c[0], lat: c[1], lon: c[2] }; };
export const place = () => settings().place || cityPlace(HOME);
export const me = () => S.me?.role || 'her';
export const isHer = () => me() === 'her';
const SID = () => isHer() ? 'settings' : 'settings:his';

export const doneId = (id, date) => `d:${id}:${date || 'none'}`;
export const isDone = (id, date) => !!get(doneId(id, date));
export const toggleDone = (id, date) => isDone(id, date) ? del(doneId(id, date)) : put('done', doneId(id, date), { at: Date.now(), ...(get(id)?.shared ? { shared: true } : {}) });

export function itemsOn(date) {
  const k = 'on' + date;
  return cache[k] ||= all('item').filter(i => occurs(i, date)).sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || (a.id < b.id ? -1 : 1));
}
export const overdue = t => all('item').filter(i => i.date && !i.repeat && i.start == null && i.date < t && !isDone(i.id, i.date)).sort((a, b) => a.date < b.date ? -1 : 1);
export const someday = () => all('item').filter(i => !i.date);
export const newLetters = () => S.letters.filter(l => !l.locked && !l.readAt);

// ── сеть ──
export async function api(path, body, method) {
  const r = await fetch('/api' + path, body === undefined && !method ? {} : { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Сервер не ответил. Попробуй ещё раз.'), { status: r.status });
  return d;
}

let timer, busy = false, again = false;
const soon = () => { if (DEMO) return; clearTimeout(timer); timer = setTimeout(sync, 700); };
export async function sync() {
  if (DEMO || !S.me) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false;
      const batch = [...S.out].slice(0, 100).map(id => S.docs.get(id)).filter(Boolean);
      const r = await api('/sync', { since: S.rev, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: -new Date().getTimezoneOffset(), changes: batch });
      for (const c of batch) if (S.docs.get(c.id)?.updated === c.updated) S.out.delete(c.id);
      let fresh = false;
      for (const d of r.docs) {
        const mine = S.docs.get(d.id);
        if (S.out.has(d.id) && mine.updated > d.updated) continue;
        if (mine?.updated !== d.updated || mine.deleted !== d.deleted) { S.docs.set(d.id, d); fresh = true; }
        S.out.delete(d.id);
      }
      const l = JSON.stringify(r.letters) !== JSON.stringify(S.letters);
      S.rev = r.rev; S.letters = r.letters;
      const was = S.online; S.online = true; S.error = '';
      if (fresh || l || !was) changed();
      save();
      if (S.out.size) again = true;
    } while (again);
  } catch (e) {
    if (e.status === 401) { S.me = null; save(); changed(); }
    else if (e.status && e.status < 500) { if (S.error !== e.message) { S.error = e.message; changed(); } }
    else if (S.online) { S.online = false; changed(); }
  }
  busy = false;
}
export function startSync() {
  if (DEMO) return;
  sync();
  setInterval(() => document.visibilityState === 'visible' && sync(), 20000);
  addEventListener('online', sync); addEventListener('focus', sync);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? sync() : S.out.size && sync());
}

// ── пример для предпросмотра ──
export function seedDemo(role = 'her') {
  S.docs.clear();
  const t = today(), w = weekStart(t), P = (k, id, d) => S.docs.set(id, { id, kind: k, data: d, updated: Date.now(), deleted: 0 });
  const I = (id, title, date, start, dur, color, x = {}) => P('item', id, { title, date, start, dur, color, repeat: '', days: [], skips: [], until: '', remind: start == null ? null : 15, note: '', steps: [], ...x });
  I('i1', 'Йога', w, 480, 60, 'dusk', { repeat: 'week', days: [0, 2, 4] });
  I('i2', 'Английский', add(w, 1), 1080, 90, 'noon', { repeat: 'week', days: [1, 3] });
  I('i3', 'Кофе с Асель', t, 690, 60, 'sunset');
  I('i4', 'Маникюр', t, 900, 90, 'dawn', { note: 'Показать мастеру фото' });
  I('i5', 'Созвон', t, 930, 45, 'noon');
  I('i6', 'Кино вдвоём', t, 1200, 135, 'dusk', { shared: true, by: 'his' });
  I('i7', 'Купить подарок маме', t, null, 60, 'dawn', { steps: [{ t: 'Выбрать шарф', done: true }, { t: 'Упаковка и открытка', done: false }] });
  I('i8', 'Ответить на письма', t, null, 60, 'noon');
  I('i9', 'Полить цветы', add(w, -7), null, 60, 'meadow', { repeat: 'day' });
  I('i10', 'Обед у бабушки', add(w, 6), 780, 120, 'sunset', { repeat: 'week', days: [6] });
  I('i11', 'Зубной', add(w, 3), 660, 45, 'sun'); I('i12', 'Рынок', add(w, 5), 600, 90, 'meadow'); I('i13', 'Каток на Медеу', add(w, 5), 1140, 150, 'dawn', { shared: true, by: 'her' });
  I('i14', 'Разобрать фото с отпуска', null, null, 60, 'noon');
  P('done', doneId('i9', t), {}); if (nowMin() > 750) P('done', doneId('i3', t), {});
  P('habit', 'h1', { name: 'Вода', icon: 'droplet', color: 'noon', days: [], at: 1 }); P('habit', 'h2', { name: 'Чтение', icon: 'book-open', color: 'dusk', days: [], at: 2 }); P('habit', 'h3', { name: 'Прогулка', icon: 'footprints', color: 'meadow', days: [], at: 3 }); P('habit', 'h4', { name: 'Без телефона', icon: 'moon', color: 'dawn', days: [], at: 4 });
  const m = ['clear', 'clouds', 'clear', 'rainbow', 'rain', 'clouds', 'clear', 'fog', 'clear', 'storm', 'clouds', 'rainbow'];
  for (let i = 1; i < 340; i++) { const d = add(t, -i), r = (i * 7919 + (i * i) % 31) % 97; if (r < 84) P('mood', 'm:' + d, { mood: m[r % 12], text: i === 1 ? 'Долго гуляли, замёрзли и пили какао' : '' }); ['h1', 'h2', 'h3', 'h4'].forEach((h, k) => { if ((r + k * 31) % 97 < 62 - k * 9 && i < 60) P('hlog', `h:${h}:${d}`, {}); }); }
  P('hlog', `h:h1:${t}`, {}); P('hlog', `h:h3:${t}`, {});
  P('note', 'n1', { title: 'Куда поехать весной', body: 'Стамбул, если будут билеты. Ещё хочу в горы на пару дней, без ноутбука.', items: [], color: 'noon', pinned: true });
  P('note', 'n2', { title: 'Продукты', body: '', items: [{ t: 'Авокадо', done: true }, { t: 'Лаваш', done: false }, { t: 'Творог', done: false }, { t: 'Мандарины', done: false }], color: 'sunset', pinned: true });
  P('note', 'n3', { title: 'Идеи для комнаты', body: 'Тёплая лампа у кровати, полка над столом, лён вместо хлопка.', items: [], color: 'meadow' });
  P('note', 'n4', { title: '', body: 'Спросить у Мадины рецепт того пирога с грушей', items: [], color: 'dawn' });
  P('note', 'n5', { title: 'Посмотреть', body: '', items: [{ t: 'Сериал, который советовала Аля', done: false }, { t: 'Документалка про океан', done: false }], color: 'dusk' });
  P('date', 't1', { title: 'Годовщина', date: add(t, 14), yearly: true, icon: 'heart' }); P('date', 't2', { title: 'День рождения мамы', date: add(t, 41), yearly: true, icon: 'cake' }); P('date', 't3', { title: 'Отпуск', date: add(t, 96), yearly: false, icon: 'plane' });
  P('wish', 'w1', { title: 'Тёплый плед', price: '18 000', link: '', shared: true }); P('wish', 'w2', { title: 'Курс керамики', price: '', link: '', shared: true }); P('wish', 'w3', { title: 'Плёночная камера', price: '', link: '', shared: false });
  const F = (k, id, title, want, x = {}) => P(k, id, { title, note: '', link: '', seen: false, rate: {}, want, by: 'her', at: Date.now(), ...x }), both = { her: true, his: true };
  F('film', 'f1', 'Фильм, который советовала Аля', both); F('film', 'f2', 'Мультик на вечер', { her: true }); F('film', 'f3', 'Старая комедия', both, { note: 'Говорят, очень смешно' }); F('film', 'f4', 'Документалка про океан', { his: true }); F('film', 'f5', 'Детектив в поезде', {}, { seen: true, rate: { her: 5, his: 4 } });
  F('place', 'p1', 'Кафе с видом на горы', both, { note: 'Взять столик у окна' }); F('place', 'p2', 'Выставка керамики', { her: true }); F('place', 'p3', 'Кок-Тобе вечером', both, { lat: 43.233, lon: 76.976 }); F('place', 'p4', 'Ботанический сад', {}, { seen: true, rate: { her: 5, his: 5 }, lat: 43.2205, lon: 76.913, seenAt: t.slice(0, 4) + '-05-17', photos: ['dl'] }); F('place', 'p5', 'Каток Медеу', {}, { seen: true, lat: 43.1575, lon: 77.059, seenAt: add(t, -9), photos: ['dp'], rate: { her: 5 } }); F('place', 'p6', 'Арбат', {}, { seen: true, lat: 43.2622, lon: 76.9415, seenAt: t.slice(0, 4) + '-08-02' });
  P('couple', 'couple', { since: add(t, -412) }); P('seal', `seal:${t.slice(0, 4) - 1}`, { text: 'Пример письма: надеюсь, ты всё-таки съездила к морю и научилась кататься на коньках.' });
  P('settings', 'settings', { name: '', morning: '08:30', evening: '21:30' });
  for (const [id, k] of [['dp', 'mountains'], ['dl', 'lavender'], ['ds', 'sea'], ['dk', 'sakura'], ['dt', 'steppe']]) setDemoPhoto(id, scene(k));
  const Y = t.slice(0, 4); for (const [d, mood, text, ph] of [['04-19', 'rainbow', 'Ездили смотреть тюльпаны', 'dt'], ['07-11', 'clear', 'Весь день у воды', 'ds'], ['03-22', 'rainbow', 'Зацвёл весь двор', 'dk'], ['09-06', 'clear', 'Пекли пирог с Мадиной', '']]) if (Y + '-' + d < t) P('mood', `m:${Y}-${d}`, { mood, text, photos: ph ? [ph] : [] });
  for (let i = 5; i < 200; i += 2) P('done', doneId(i % 3 ? 'i9' : 'i1', add(t, -i)), { at: Date.now() - i * 864e5 });
  S.letters = [
    { id: 'l1', text: 'Это пример записки. Здесь будет то, что ты напишешь со своего входа: пара слов на удачу или приглашение на вечер, а ещё фото.', photos: ['dp'], openAt: t + 'T08:00', readAt: null, heart: 0 },
    { id: 'l2', openAt: add(t, 14) + 'T09:00', locked: true }];
  S.me = { role };
  // Второй вход видит только общее
  if (role === 'his') for (const [id, d] of S.docs) if (!(d.kind === 'film' || d.kind === 'place' || d.kind === 'couple' || d.data.shared)) S.docs.delete(id);
}

// ── открытые листы и переходы ──
export const openSheet = (type, props = {}) => { S.toast = null; S.sheet = { type, props, key: uid() }; changed(); };
export const closeSheet = () => { S.sheet = null; changed(); };
export const go = h => { location.hash = h; };

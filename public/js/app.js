import { html, render, useState, useEffect, Icon, Ask, cx } from './ui.js';
import { S, DEMO, subscribe, changed, load, seedDemo, startSync, sync, api, openSheet, closeSheet, go, settings, place, get, wipe, newLetters, isHer } from './store.js';
import { Together, SpotSheet, PickSheet, CoupleSheet } from './together.js';
import { Places } from './map.js';
import { Capsule, capsuleYear } from './capsule.js';
import { Look } from './look.js';
import { MenuSheet, CopySheet } from './copy.js';
import { SCENES, scene } from './scenes.js';
import { photo } from './photos.js';
import { today, weekStart, parts, nowMin } from './dates.js';
import { altAt, colorAt, mix } from './sky.js';
import { ItemEditor, ItemPeek } from './editor.js';
import { Today } from './today.js';
import { Week } from './week.js';
import { Month, MoodSheet } from './month.js';
import { Notes, NoteSheet } from './notes.js';
import { More, Habits, HabitSheet, Dates, DateSheet, Wishes, WishSheet, Letters, LetterSheet, Focus, Settings, finish } from './more.js';
import { Author } from './author.js';
import { refresh } from './push.js';

const SHEETS = { item: ItemEditor, peek: ItemPeek, mood: MoodSheet, note: NoteSheet, habit: HabitSheet, date: DateSheet, wish: WishSheet, letter: LetterSheet, spot: SpotSheet, pick: PickSheet, couple: CoupleSheet, menu: MenuSheet, copy: CopySheet, ask: p => html`<${Ask} ...${p} onClose=${closeSheet} />` };
const NAV = [['today', 'sun', 'Сегодня'], ['week', 'calendar-range', 'Неделя'], ['month', 'calendar-days', 'Месяц'], ['notes', 'notebook-pen', 'Заметки'], ['more', 'ellipsis', 'Ещё']];
const NAV_HIS = [['week', 'calendar-range', 'Неделя'], ['month', 'calendar-days', 'Месяц'], ['together', 'heart-handshake', 'Вместе'], ['letters', 'mail', 'Записки'], ['options', 'settings', 'Настройки']];
const HIS = { together: Together, map: Places, letters: Author, options: Settings, look: Look };
const PAGES = { together: Together, map: Places, look: Look, notes: Notes, more: More, habits: Habits, dates: Dates, wishes: Wishes, letters: Letters, focus: Focus, options: Settings };

// Фон приложения берёт цвет настоящего неба прямо сейчас
function paint() {
  const s = settings(), bg = s.bg, sc = bg?.type === 'scene' && SCENES[bg.id], pic = sc ? scene(bg.id) : bg?.type === 'photo' ? photo(bg.id) : '';
  const p = place(), t = today(), m = nowMin(), th = s.theme, alt = altAt(t, m, p);
  const dark = th === 'dark' || (th === 'auto' && (sc ? sc[1] === 'dark' : alt < -1.5)), r = document.documentElement;
  const c = dark ? '#1B2452' : th === 'light' && alt < 0 ? '#A3CFF6' : colorAt(t, m, p);
  const top = dark ? '#161D47' : mix(c, '#FFFFFF', 0.3), low = dark ? '#27306B' : mix(c, '#FFFFFF', 0.8);
  r.dataset.sky = dark ? 'dark' : 'light';
  r.style.setProperty('--sky-top', top); r.style.setProperty('--sky-low', low);
  const on = !!pic; if ((r.dataset.pic === '1') !== on) { if (on) r.dataset.pic = '1'; else delete r.dataset.pic; }
  r.style.setProperty('--pic', on ? `url("${pic}")` : 'none');
  r.style.setProperty('--veil', dark ? `rgba(18,24,64,${s.veil})` : `rgba(247,250,255,${s.veil})`);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', on && sc ? mix(sc[2], dark ? '#121840' : '#F7FAFF', s.veil) : top);
}

function route() {
  const h = location.hash.slice(1) || 'today', t = today(); let m;
  if ((m = h.match(/^capsule(?:-(\d{4}))?$/))) return [isHer() ? 'more' : 'together', html`<${Capsule} y=${m[1] ? +m[1] : capsuleYear()} />`, h];
  if (!isHer() && HIS[h]) return [h === 'look' ? 'options' : h === 'map' ? 'together' : h, html`<${HIS[h]} />`, h];
  if (!isHer() && !/^(week|month)/.test(h)) return ['week', html`<${Week} w=${weekStart(t)} />`];
  if ((m = h.match(/^day-(\d{4}-\d\d-\d\d)$/))) return ['today', html`<${Today} day=${m[1]} />`];
  if ((m = h.match(/^week(-ours)?(?:-(\d{4}-\d\d-\d\d))?$/))) return ['week', html`<${Week} w=${weekStart(m[2] || t)} ours=${!!m[1] && isHer()} />`];
  if ((m = h.match(/^month(?:-(\d{4})-(\d+))?$/))) return ['month', html`<${Month} y=${m[1] ? +m[1] : parts(t).y} m=${m[2] ? +m[2] - 1 : parts(t).m} />`];
  if (PAGES[h]) return [h === 'notes' ? 'notes' : 'more', html`<${PAGES[h]} />`, h];
  return ['today', html`<${Today} day=${t} />`];
}

function Setup() {
  const [her, setHer] = useState(''), [his, setHis] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async e => { e.preventDefault(); setBusy(true); setErr(''); try { await api('/setup', { her, his }); S.setup = false; changed(); } catch (x) { setErr(x.status ? x.message : 'Нет связи с сервером. Проверь интернет.'); if (x.status === 409) { S.setup = false; changed(); } } setBusy(false); };
  const F = (l, v, f, h) => html`<label>${l}<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value=${v} onInput=${e => f(e.target.value)} /><small>${h}</small></label>`;
  return html`<main class="login"><form onSubmit=${save}><h1>Небо</h1><p>Первый запуск. Придумай два кода и запиши их: одинаковые нельзя, в каждом хотя бы 8 знаков.</p>${F('Её код', her, setHer, 'Открывает планнер')}${F('Твой код', his, setHis, 'Открывает общий календарь и записки')}${err && html`<p class="err" role="alert">${err}</p>`}
    <button class="btn main" disabled=${busy || her.trim().length < 8 || his.trim().length < 8}>Сохранить коды</button></form></main>`;
}
function Login() {
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async e => { e.preventDefault(); setBusy(true); setErr(''); try { const { role } = await api('/login', { code }); wipe(); S.me = { role }; changed(); await sync(); refresh(); } catch (x) { setErr(x.status ? x.message : 'Нет связи с сервером. Проверь интернет.'); } setBusy(false); };
  return html`<main class="login"><form onSubmit=${submit}><h1>Небо</h1><p>Планнер, в котором каждый день своего цвета</p>
    <label>Секретный код<input type="password" autocomplete="current-password" value=${code} onInput=${e => setCode(e.target.value)} /></label>${err && html`<p class="err" role="alert">${err}</p>`}
    <button class="btn main" disabled=${busy || !code.trim()}>${busy ? 'Проверяю' : 'Войти'}</button></form></main>`;
}

function App() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(x => x + 1), off = subscribe(() => { paint(); f(); });
    let last = location.hash;
    const hash = () => { if (location.hash === '#mood' && isHer()) { go('today'); openSheet('mood', { day: today() }); return; } if (S.sheet) S.sheet = null; if (last !== location.hash) scrollTo(0, 0); last = location.hash; f(); };
    addEventListener('hashchange', hash); hash();
    let min = nowMin(); const i = setInterval(() => { const tm0 = get('timer'); if (min === nowMin() && !(tm0 && tm0.end <= Date.now())) return; min = nowMin(); paint(); const tm = get('timer'); if (tm && tm.end <= Date.now()) finish(tm); f(); }, 2000);
    const key = e => { if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !S.sheet && S.me && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openSheet('item', {}); } };
    addEventListener('keydown', key);
    return () => { off(); removeEventListener('hashchange', hash); clearInterval(i); removeEventListener('keydown', key); };
  }, []);
  const toast = S.toast && html`<div class="toast" role="status">${S.toast.text}${S.toast.fn && html`<button onClick=${S.toast.fn}>${S.toast.action}</button>`}</div>`;
  if (!S.me) return html`<${S.setup ? Setup : Login} />${toast}`;
  const [tab, view, page] = route(), Sh = S.sheet && SHEETS[S.sheet.type];
  return html`<div class=${cx('shell', page === 'focus' && 'on-focus')}>
    <nav class="nav" aria-label="Разделы">${(isHer() ? NAV : NAV_HIS).map(([k, i, n]) => html`<button aria-current=${tab === k ? 'page' : undefined} onClick=${() => go(k)}><${Icon} n=${i} size="24" /><span>${n}</span>${k === 'more' && newLetters().length > 0 && html`<i class="badge"></i>`}</button>`)}</nav>
    <div class="view">${(!S.online || S.error) && html`<p class="offline" role="status">${S.error || 'Нет связи. Записи сохранятся здесь и отправятся, когда появится интернет.'}</p>`}${view}</div></div>
    ${Sh && html`<${Sh} key=${S.sheet.key} ...${S.sheet.props} />`}${toast}`;
}

// В приложении на айфоне страница иногда короче экрана на высоту строки состояния: закрываем эту полосу меню
function fit() {
  const r = document.documentElement, app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const full = innerWidth > innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), gap = Math.round(full - innerHeight);
  if (app && navigator.standalone !== undefined && gap > 10 && gap < 90) { r.dataset.gap = '1'; r.style.setProperty('--gap', gap + 'px'); } else { delete r.dataset.gap; r.style.removeProperty('--gap'); }
}

async function start() {
  fit(); addEventListener('resize', fit);
  if (DEMO) seedDemo(); else load();
  paint();
  render(html`<${App} />`, document.getElementById('app'));
  if (DEMO) return;
  if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.go) location.hash = e.data.go; sync(); }); }
  try { const { role, setup } = await api('/me'); if (setup) { S.setup = true; S.me = null; changed(); } if ((S.me?.role || null) !== role) { if (S.me && !role) S.me = null; else { if (S.me) wipe(); S.me = role ? { role } : null; } changed(); } } catch {}
  startSync(); refresh();
}
start();

// Капсула года: истории на весь экран, от рассвета до ночи
import { html, useState, useEffect, useRef, Icon, MoodArt, MOODS, Grow, cx } from './ui.js';
import { S, all, get, put, del, go, isHer, isDone } from './store.js';
import { today, parts, nice, count, plural, MONTHS, DAY_FORMS, monthLen, ymd, diff } from './dates.js';
import { skyColor, lum } from './sky.js';
import { photo } from './photos.js';
import { play } from './sound.js';

export const capsuleYear = (t = today()) => { const p = parts(t); return p.m === 11 ? p.y : p.y - 1; };
export const capsuleSeason = (t = today()) => { const p = parts(t); return (p.m === 11 && p.d >= 20) || (p.m === 0 && p.d <= 10); };
const top = m => Object.entries(m).sort((a, b) => b[1] - a[1]);

export function stats(y) {
  const pre = String(y) + '-', r = {};
  const moods = all('mood').map(m => ({ ...m, date: m.id.slice(2) })).filter(m => m.date.startsWith(pre)).sort((a, b) => a.date < b.date ? -1 : 1);
  r.moods = moods; r.byMood = {}; moods.forEach(m => { r.byMood[m.mood] = (r.byMood[m.mood] || 0) + 1; }); r.topMood = top(r.byMood)[0];
  const score = m => ({ rainbow: 2, clear: 1 }[m.mood] ?? -5) + (m.text ? 2 : 0) + (m.photos?.length ? 1.5 : 0);
  r.best = moods.filter(m => score(m) >= 2.5).sort((a, b) => score(b) - score(a)).slice(0, 5).sort((a, b) => a.date < b.date ? -1 : 1);
  const inY = x => (x.seenAt || today(new Date(x.at || 0))).startsWith(pre);
  r.films = all('film').filter(x => x.seen && inY(x)); r.places = all('place').filter(x => x.seen && inY(x));
  const rate = x => (x.rate?.her || 0) + (x.rate?.his || 0); r.topFilm = [...r.films].sort((a, b) => rate(b) - rate(a)).find(rate);
  r.letters = S.letters.filter(l => !l.locked && l.readAt && l.openAt.startsWith(pre));
  r.photos = [...new Set([...moods.flatMap(m => m.photos || []), ...r.places.flatMap(p => p.photos || []), ...r.letters.flatMap(l => l.photos || [])])];
  const done = all('done').map(d => { const m = d.id.match(/^d:(.+):(\d{4}-\d\d-\d\d|none)$/); return m && { item: m[1], date: m[2] === 'none' ? today(new Date(d.at || 0)) : m[2], shared: d.shared }; }).filter(d => d?.date.startsWith(pre));
  r.done = done.length; const mon = {}, it = {}; done.forEach(d => { const k = +d.date.slice(5, 7) - 1; mon[k] = (mon[k] || 0) + 1; const t = get(d.item)?.title; if (t) it[t] = (it[t] || 0) + 1; });
  r.month = top(mon)[0]; r.item = top(it).find(x => x[1] > 1); r.shared = done.filter(d => d.shared && get(d.item)).length;
  r.habits = all('habit').map(h => { const ds = all('hlog').filter(l => l.id.startsWith(`h:${h.id}:${pre}`)).map(l => l.id.slice(-10)).sort(); let run = 0, best = 0; ds.forEach((d, i) => { run = i && diff(ds[i - 1], d) === 1 ? run + 1 : 1; best = Math.max(best, run); }); return { ...h, n: ds.length, best }; }).filter(h => h.n).sort((a, b) => b.n - a.n);
  r.focus = all('focus').filter(f => f.date.startsWith(pre)).reduce((a, f) => a + f.min, 0);
  return r;
}

const Big = ({ n, w }) => html`<p class="cap-big">${n}<small>${w}</small></p>`;
export function Capsule({ y }) {
  const s = stats(y), couple = get('couple'), her = isHer(), end = y < parts(today()).y ? `${y}-12-31` : today(), days = couple?.since && couple.since <= end ? diff(couple.since, end) : 0, old = her && get(`seal:${y - 1}`);
  const box = useRef(), [at, setAt] = useState(0), [open, setOpen] = useState(false), [txt, setTxt] = useState('');
  const out = () => go(her ? 'today' : 'together'), mine = get(`seal:${y}`);
  const slides = [
    html`<h1 class="cap-t">${her ? 'Твой' : 'Ваш'}<br />${y}</h1><p>${her ? 'Планнер собрал всё, что ты отмечала в этом году. Листай.' : 'Всё, что вы сделали вместе в этом году. Листай.'}</p>${s.moods.length > 20 && html`<div class="cap-strip" aria-hidden="true">${s.moods.filter((_, i) => i % Math.ceil(s.moods.length / 60) === 0).map(m => html`<i class=${'m-' + m.mood}></i>`)}</div>`}`,
    old && html`<h2>Письмо из ${y - 1}</h2>${open ? html`<p class="cap-letter">${old.text}</p>` : html`<p>Год назад ты написала себе письмо. Оно дождалось.</p><button class="btn light" onClick=${() => { play('letter'); setOpen(true); }}>Открыть</button>`}`,
    s.topMood && html`<h2>Чаще всего было ${{ clear: 'ясно', rainbow: 'радужно', clouds: 'облачно', fog: 'туманно', rain: 'дождливо', storm: 'грозово' }[s.topMood[0]]}</h2><${MoodArt} m=${s.topMood[0]} size="130" /><ul class="cap-moods">${top(s.byMood).map(([k, n]) => html`<li><span class=${'m-' + k} style=${`width:${Math.max(12, n / s.topMood[1] * 100)}%`}></span><b>${MOODS[k]}</b>${count(n, DAY_FORMS)}</li>`)}</ul>`,
    s.best.length > 0 && html`<h2>Лучшие дни</h2><ul class="cap-days">${s.best.map(m => html`<li>${m.photos?.[0] && photo(m.photos[0]) ? html`<img src=${photo(m.photos[0])} alt="" />` : html`<span class=${'m-' + m.mood}><${MoodArt} m=${m.mood} size="42" /></span>`}<div><b>${nice(m.date)}</b>${m.text || MOODS[m.mood]}</div></li>`)}</ul>`,
    s.photos.length > 0 && html`<h2>Год в фото</h2><div class=${cx('cap-ph', 'n' + Math.min(s.photos.length, 6))}>${s.photos.slice(0, 9).map(p => html`<img class="cap-i" src=${photo(p) || ''} alt="Фото этого года" />`)}</div>`,
    her && s.done > 0 && html`<${Big} n=${s.done} w=${`${plural(s.done, ['дело сделано', 'дела сделано', 'дел сделано'])}`} />${s.month && html`<p>Самый деятельный месяц: ${MONTHS[s.month[0]].toLowerCase()}.</p>`}${s.item && html`<p>Чаще всего: «${s.item[0]}», ${count(s.item[1], ['раз', 'раза', 'раз'])}.</p>`}${s.focus > 0 && html`<p>В фокусе: ${count(Math.max(1, Math.round(s.focus / 60)), ['час', 'часа', 'часов'])}.</p>`}`,
    s.habits.length > 0 && html`<h2>Привычки</h2><ul class="cap-hb">${s.habits.slice(0, 4).map(h => html`<li class=${'c-' + h.color}><span><${Icon} n=${h.icon} size="26" /></span><div><b>${h.name}</b>${count(h.n, DAY_FORMS)}${h.best > 2 ? `, подряд ${h.best}` : ''}</div></li>`)}</ul>`,
    (days > 0 || s.films.length > 0 || s.places.length > 0 || s.shared > 0) && html`${days > 0 ? html`<${Big} n=${days} w=${`${plural(days, DAY_FORMS)} вместе`} />` : html`<h2>Вместе</h2>`}<ul class="cap-two">${[[s.films.length, ['фильм', 'фильма', 'фильмов']], [s.places.length, ['место', 'места', 'мест']], [s.shared, ['общий план', 'общих плана', 'общих планов']], [s.letters.length, ['записка', 'записки', 'записок']]].filter(x => x[0]).map(([n, f]) => html`<li><b>${n}</b>${plural(n, f)}</li>`)}</ul>${s.topFilm && html`<p>Лучший фильм: «${s.topFilm.title}».</p>`}`,
    her ? html`<h2>Письмо в ${y + 1}</h2>${mine ? html`<p>Письмо запечатано. Откроется здесь в декабре ${y + 1}.</p><button class="btn light" onClick=${() => { setTxt(mine.text); del(`seal:${y}`); }}>Распечатать и дописать</button>` : html`<p>Напиши себе пару слов. Капсула вернёт их через год.</p><${Grow} class="cap-in" value=${txt} maxlength="5000" aria-label="Письмо себе" placeholder="Привет, это я" onInput=${e => setTxt(e.target.value)} /><button class="btn light" disabled=${!txt.trim()} onClick=${() => { play('finish'); put('seal', `seal:${y}`, { text: txt.trim(), at: Date.now() }); }}>Запечатать</button>`}` : html`<h2>До встречи в ${y + 1}</h2><p>Дальше будет ещё лучше.</p>`,
  ].filter(Boolean);
  const N = slides.length, to = i => { const e = box.current; e.scrollTo({ left: e.clientWidth * Math.max(0, Math.min(N - 1, i)), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  useEffect(() => { document.documentElement.classList.add('locked'); play('letter'); const k = e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const i = Math.round(box.current.scrollLeft / box.current.clientWidth); if (e.key === 'ArrowRight') to(i + 1); if (e.key === 'ArrowLeft') to(i - 1); if (e.key === 'Escape') out(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); document.documentElement.classList.remove('locked'); }; }, []);
  const alts = i => { const k = i / Math.max(1, N - 1); return k < 0.4 ? [-3 + k / 0.4 * 26, true] : [23 - (k - 0.4) / 0.6 * 40, false]; };
  return html`<main class="capsule"><div class="cap-bars" aria-hidden="true">${slides.map((_, i) => html`<i class=${cx(i <= at && 'on')}></i>`)}</div><button class="round cap-x" aria-label="Закрыть капсулу" onClick=${out}><${Icon} n="x" /></button>
    <div class="cap-box" ref=${box} onScroll=${e => { const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (i !== at) setAt(i); }}>${slides.map((c, i) => { const [a, up] = alts(i), m = skyColor(a, up); return html`<section class=${cx('cap', lum(m) > 0.52 ? 'day-s' : 'night-s')} aria-label=${`${i + 1} из ${N}`} style=${`background:linear-gradient(${skyColor(a + 5, up)}, ${m} 60%, ${skyColor(a - 1.5, up)})`}><div>${c}</div></section>`; })}</div>
    <div class="cap-nav"><button class="round" aria-label="Назад" disabled=${at === 0} onClick=${() => to(at - 1)}><${Icon} n="chevron-left" /></button><button class="round" aria-label="Дальше" disabled=${at === N - 1} onClick=${() => to(at + 1)}><${Icon} n="chevron-right" /></button></div></main>`;
}

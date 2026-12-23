import { html, useState, holdable, Icon, Check, MoodArt, MOODS, cx } from './ui.js';
import { S, all, get, itemsOn, overdue, someday, isDone, toggleDone, put, del, uid, openSheet, go, newLetters, settings, patch, toast, isHer } from './store.js';
import { today, add, dow, weekStart, DAYS, DAYS_SHORT, parts, nice, niceRel, niceDur, hm, diff, count, DAY_FORMS, nowMin, plural } from './dates.js';
import { nextYearly } from './recur.js';
import { parseQuick } from './parse.js';
import { TimeGrid } from './grid.js';
import { DaysPill } from './together.js';
import { photo } from './photos.js';
import { capsuleSeason, capsuleYear } from './capsule.js';
import { blank, remindOptions, finishItem } from './editor.js';
import { play, burst } from './sound.js';
import { sunTimes } from './sky.js';
import { place } from './store.js';

export function Quick({ day }) {
  const [t, setT] = useState(''), [ours, setOurs] = useState(false);
  const r = t.trim() ? parseQuick(t, day) : null;
  const remind = r && (r.start == null ? null : r.remind ?? settings().remind);
  const make = () => blank({ title: r.title, date: r.date, start: r.start, dur: r.dur, repeat: r.repeat, days: r.days, remind, color: guess(r.title), shared: ours });
  const submit = e => {
    e.preventDefault(); if (!r?.title) return;
    const id = uid(); put('item', id, make()); setT(''); setOurs(false); play('add');
    toast(`Добавлено: ${r.date ? niceRel(r.date) : 'когда-нибудь'}${r.start != null ? ', ' + hm(r.start) : ''}`, 'Отменить', () => del(id));
  };
  const rep = r && { day: 'каждый день', week: 'каждую неделю: ' + r.days.map(d => DAYS_SHORT[d].toLowerCase()).join(', '), week2: 'раз в две недели', month: 'каждый месяц', year: 'каждый год' }[r.repeat];
  return html`<form class="quick" onSubmit=${submit}>
    <div class="quick-in"><input id="quick" value=${t} onInput=${e => setT(e.target.value)} placeholder="Завтра в 15 маникюр на час" aria-label="Добавить дело словами" autocomplete="off" enterkeyhint="done" />
      <button class="round main" aria-label=${t.trim() ? 'Добавить' : 'Новое дело'} type=${t.trim() ? 'submit' : 'button'} onClick=${() => !t.trim() && openSheet('item', { init: { date: day } })}><${Icon} n="plus" /></button></div>
    ${r && html`<p class="parsed" aria-live="polite">${[r.title || 'Как назвать дело?', r.date ? niceRel(r.date) : 'когда-нибудь', r.start != null && `${hm(r.start)}–${hm(r.start + r.dur)}`, rep, remind != null && 'напомню ' + (remind ? remindOptions(remind).find(x => x[0] === remind)[1].toLowerCase() : 'в начале')].filter(Boolean).map((x, i) => html`<span class=${i ? '' : 'strong'}>${x}</span>`)}<button type="button" aria-pressed=${ours} onClick=${() => setOurs(!ours)}><${Icon} n="heart" size="15" />Общее</button></p>`}
  </form>`;
}
const guess = t => { const k = ['noon', 'dawn', 'dusk', 'sunset', 'meadow', 'sun']; const l = t.toLowerCase(), same = all('item').find(i => i.title.toLowerCase() === l); return same?.color || k[[...l].reduce((a, c) => a + c.charCodeAt(0), 0) % 6]; };

export const Task = ({ it, date, late }) => {
  const done = isDone(it.id, date), left = it.steps?.length;
  return html`<li class=${cx('task', 'c-' + it.color, done && 'done')}><${Check} on=${done} label=${it.title} onClick=${() => finishItem(it.id, date)} />
    <button class="task-t" ...${holdable(() => openSheet('menu', { id: it.id, occ: date }))} onClick=${() => openSheet('peek', { id: it.id, occ: date })}>${it.title}${(late || left > 0) && html`<small>${late ? niceRel(date) : `${it.steps.filter(s => s.done).length} из ${left}`}</small>`}${it.shared ? html`<${Icon} n="heart" size="15" />` : ''}</button>
    ${late && html`<button class="link" onClick=${() => patch(it.id, { date: today() })}>На сегодня</button>`}</li>`;
};

export const habitsFor = d => all('habit').filter(h => !h.days?.length || h.days.includes(dow(d))).sort((a, b) => (a.at || 0) - (b.at || 0));
export const hid = (h, d) => `h:${h}:${d}`;
export const toggleHabit = (h, d) => get(hid(h, d)) ? del(hid(h, d)) : put('hlog', hid(h, d), { at: Date.now() });

function Habits({ day }) {
  const hs = habitsFor(day);
  if (!hs.length) return html`<section class="block"><h2>Привычки</h2><button class="link pad" onClick=${() => openSheet('habit')}>Добавить первую привычку</button></section>`;
  return html`<section class="block"><h2><button class="h-link" onClick=${() => go('habits')}>Привычки<${Icon} n="chevron-right" size="18" /></button></h2>
    <div class="habits">${hs.map(h => { const on = !!get(hid(h.id, day)); return html`<button class=${cx('habit', 'c-' + h.color, on && 'on')} aria-pressed=${on} disabled=${day > today()} onClick=${e => { play(on ? 'habitOff' : 'habit'); if (!on) burst(e.currentTarget.firstElementChild); toggleHabit(h.id, day); }}><span><${Icon} n=${h.icon} size="24" /></span>${h.name}</button>`; })}</div></section>`;
}

export const mid = d => 'm:' + d;
function MoodBlock({ day }) {
  if (day > today()) return null;
  const m = get(mid(day));
  return html`<section class="block mood-block"><h2>${day === today() ? 'Какое сегодня небо?' : 'Каким было небо?'}</h2>
    ${m ? html`<button class=${cx('mood-now', 'm-' + m.mood)} onClick=${() => openSheet('mood', { day })}>${m.photos?.[0] && photo(m.photos[0]) ? html`<img src=${photo(m.photos[0])} alt="Фото дня" />` : html`<${MoodArt} m=${m.mood} size="60" />`}<span><b>${MOODS[m.mood]}</b>${m.text || 'Добавить строчку о дне'}</span></button>`
      : html`<div class="moods">${Object.entries(MOODS).map(([k, n]) => html`<button class=${'m-' + k} aria-label=${n} title=${n} onClick=${() => openSheet('mood', { day, pick: k })}><${MoodArt} m=${k} size="40" /></button>`)}</div>`}</section>`;
}

export const upcoming = (t = today()) => all('date').map(d => { const next = d.yearly ? nextYearly(d.date, t) : d.date; return { ...d, next, n: diff(t, next) }; }).sort((a, b) => (a.n < 0) - (b.n < 0) || a.n - b.n);
function Soon() {
  const d = upcoming().filter(x => x.n >= 0).slice(0, 3);
  if (!d.length) return null;
  return html`<section class="block"><h2><button class="h-link" onClick=${() => go('dates')}>Скоро<${Icon} n="chevron-right" size="18" /></button></h2>
    <ul class="soon">${d.map(x => html`<li><strong class=${x.n ? '' : 'word'}>${x.n || 'Сегодня'}</strong><span>${x.title}${x.n > 0 && html`<small>${plural(x.n, DAY_FORMS)} до ${nice(x.next)}</small>`}</span></li>`)}</ul></section>`;
}

export const WeekStrip = ({ day }) => { const w = weekStart(day), t = today(); return html`<nav class="strip" aria-label="Дни недели">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = add(w, i), m = get(mid(d)); return html`<button class=${cx(d === day && 'sel', d === t && 'is-today')} aria-current=${d === day ? 'date' : undefined} aria-label=${`${DAYS[i]}, ${nice(d)}`} onClick=${() => goDay(d)}><small>${DAYS_SHORT[i]}</small><b>${parts(d).d}</b><i class=${m ? 'm-' + m.mood : itemsOn(d).length ? 'has' : ''}></i></button>`; })}</nav>`; };
export const goDay = d => go(!isHer() ? 'week-' + d : d === today() ? 'today' : 'day-' + d);
const Clock = () => { const n = nowMin(), s = sunTimes(today(), place()), next = s.rise == null || s.set == null ? '' : n < s.rise ? `рассвет в ${hm(s.rise)}` : n < s.set ? `закат в ${hm(s.set)}` : `закат был в ${hm(s.set)}`; return html`<p class="clock">Сейчас ${hm(n)}${next && ', ' + next}</p>`; };

export function Today({ day }) {
  const t = today(), items = itemsOn(day), tasks = items.filter(i => i.start == null), late = day === t ? overdue(t) : [], some = someday().filter(i => !isDone(i.id, null));
  const [showSome, setSome] = useState(false);
  const letter = newLetters()[0], p = parts(day);
  const left = tasks.filter(i => !isDone(i.id, day)).length;
  return html`<main class="today">
    <header class="top"><div><h1>${DAYS[dow(day)]}<span>${nice(day)}${p.y !== parts(t).y ? ' ' + p.y : ''}</span></h1>${day === t && html`<${Clock} /><${DaysPill} />`}</div>
      <div class="pager">${day !== t && html`<button class="btn small" onClick=${() => go('today')}>Сегодня</button>`}<button class="round" aria-label="Предыдущий день" onClick=${() => goDay(add(day, -1))}><${Icon} n="chevron-left" /></button><button class="round" aria-label="Следующий день" onClick=${() => goDay(add(day, 1))}><${Icon} n="chevron-right" /></button></div></header>
    <${WeekStrip} day=${day} />
    <${Quick} day=${day} key=${day} />
    ${letter && html`<button class="letter-new" onClick=${() => openSheet('letter', { id: letter.id })}><${Envelope} /><span><b>Тебе записка</b>Открыть</span></button>`}
    <div class="today-side">
      ${day === t && capsuleSeason() && html`<button class="cap-card" onClick=${() => go('capsule')}><${Icon} n="sparkles" size="30" /><span><b>Капсула ${capsuleYear()}</b>Лучшие дни, фото и настроения года</span></button>`}
      <section class="block"><h2>${left || late.length || !tasks.length ? 'Без времени' : 'Без времени: всё готово'}</h2>
        <ul class="tasks">${late.map(it => html`<${Task} key=${it.id} it=${it} date=${it.date} late />`)}${tasks.map(it => html`<${Task} key=${it.id} it=${it} date=${day} />`)}</ul>
        ${!tasks.length && !late.length && html`<p class="soft">Здесь будут дела, которым не нужен точный час.</p>`}
        ${some.length > 0 && html`<button class="link pad" aria-expanded=${showSome} onClick=${() => setSome(!showSome)}>Когда-нибудь: ${some.length}<${Icon} n=${showSome ? 'chevron-down' : 'chevron-right'} size="16" /></button>
          ${showSome && html`<ul class="tasks">${some.map(it => html`<${Task} key=${it.id} it=${it} date=${null} />`)}</ul>`}`}</section>
      <${Habits} day=${day} />
    </div>
    <div class="ribbon"><${TimeGrid} days=${[day]} key=${day} /></div>
    <div class="today-end"><${MoodBlock} day=${day} /><${Soon} /></div>
  </main>`;
}

export const Envelope = ({ open }) => html`<svg class=${cx('envelope', open && 'open')} viewBox="0 0 64 48" width="64" height="48" aria-hidden="true"><rect x="2" y="8" width="60" height="38" rx="7" fill="#F9B9C8" /><path d="M4 43 26 26a10 10 0 0 1 12 0l22 17" fill="#FCD3DC" /><path class="flap" d="M4 11l22 18a9.500 9.500 0 0 0 12 0l22-18a7 7 0 0 0-5-3H9a7 7 0 0 0-5 3Z" fill="#F596AD" /><path d="M32 33.500c-4-3-6-5-6-7.500a3.300 3.300 0 0 1 6-1.900A3.300 3.300 0 0 1 38 26c0 2.500-2 4.500-6 7.500Z" fill="#fff" /></svg>`;

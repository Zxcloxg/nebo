import { html, useState, Icon, MoodArt, MOODS, Sheet, cx } from './ui.js';
import { get, put, del, itemsOn, isDone, go, all, closeSheet, isHer } from './store.js';
import { play } from './sound.js';
import { PhotoPick } from './photopick.js';
import { today, add, dow, ymd, parts, monthLen, MONTHS, MONTHS_OF, DAYS_SHORT, nice, hm, count, DAY_FORMS } from './dates.js';
import { goDay, mid, upcoming } from './today.js';
import { nextYearly } from './recur.js';

export function Month({ y, m }) {
  const t = today(), first = ymd(y, m, 1), lead = dow(first), n = monthLen(y, m);
  const [mode, setMode] = useState('month');
  const cells = Array.from({ length: Math.ceil((lead + n) / 7) * 7 }, (_, i) => add(first, i - lead));
  const to = k => { const p = parts(ymd(y, m + k, 1)); go(`month-${p.y}-${p.m + 1}`); };
  const dates = all('date').map(d => ({ ...d, on: x => d.yearly ? nextYearly(d.date, x) === x : d.date === x }));
  const year = mode === 'year';
  return html`<main class="month-page">
    <header class="top"><h1>${year ? 'Год неба' : MONTHS[m]}<span>${y}</span></h1>
      <div class="pager"><button class="round" aria-label=${year ? 'Предыдущий год' : 'Предыдущий месяц'} onClick=${() => to(year ? -12 : -1)}><${Icon} n="chevron-left" /></button><button class="round" aria-label=${year ? 'Следующий год' : 'Следующий месяц'} onClick=${() => to(year ? 12 : 1)}><${Icon} n="chevron-right" /></button></div></header>
    ${isHer() && html`<div class="seg" role="group" aria-label="Вид"><button aria-pressed=${!year} onClick=${() => setMode('month')}>Месяц</button><button aria-pressed=${year} onClick=${() => setMode('year')}>Год неба</button></div>`}
    ${year ? html`<${Year} y=${y} />` : html`<div class="cal"><div class="cal-h" aria-hidden="true">${DAYS_SHORT.map(d => html`<span>${d}</span>`)}</div>
      <div class="cal-g">${cells.map(d => {
        const mood = get(mid(d)), its = itemsOn(d), out = parts(d).m !== m, dd = dates.filter(x => x.on(d));
        return html`<button class=${cx('day', mood && 'm-' + mood.mood, out && 'out', d === t && 'is-today')} onClick=${() => goDay(d)} aria-label=${`${nice(d)}${mood ? ', ' + MOODS[mood.mood] : ''}${its.length ? `, ${count(its.length, ['дело', 'дела', 'дел'])}` : ''}${dd.length ? ', ' + dd.map(x => x.title).join(', ') : ''}`}>
          <b>${parts(d).d}</b>${mood && html`<${MoodArt} m=${mood.mood} size="30" />`}
          ${dd.length > 0 && html`<em><${Icon} n=${dd[0].icon || 'star'} size="14" /><span>${dd[0].title}</span></em>`}
          <div class="dots">${its.slice(0, 4).map(i => html`<i class=${'c-' + i.color}></i>`)}</div>
          <div class="names">${its.slice(0, dd.length ? 1 : 2).map(i => html`<span class=${cx('c-' + i.color, isDone(i.id, d) && 'done')}>${i.title}</span>`)}${its.length > 2 && html`<small>ещё ${its.length - (dd.length ? 1 : 2)}</small>`}</div></button>`;
      })}</div></div>`}
    ${isHer() && html`<${Legend} y=${y} m=${year ? null : m} />`}</main>`;
}
function Legend({ y, m }) {
  const pre = m == null ? `m:${y}-` : `m:${ymd(y, m, 1).slice(0, 7)}`;
  const c = {}; all('mood').filter(d => d.id.startsWith(pre)).forEach(d => { c[d.mood] = (c[d.mood] || 0) + 1; });
  return html`<ul class="legend">${Object.entries(MOODS).map(([k, n]) => html`<li><span class=${'m-' + k}><${MoodArt} m=${k} size="34" /></span>${n}<small>${count(c[k] || 0, DAY_FORMS)}</small></li>`)}</ul>`;
}
const Year = ({ y }) => html`<div class="year">${MONTHS.map((n, m) => html`<span class="yl" style=${`--m:${m}`}>${n.slice(0, 3)}</span>${Array.from({ length: monthLen(y, m) }, (_, i) => { const d = ymd(y, m, i + 1), x = get(mid(d)); return html`<button class=${cx('yd', x && 'm-' + x.mood, d === today() && 'is-today')} style=${`--m:${m};--d:${i}`} tabindex=${x ? 0 : -1} title=${nice(d)} aria-label=${`${nice(d)}${x ? ', ' + MOODS[x.mood] : ''}`} onClick=${() => goDay(d)}></button>`; })}`)}</div>`;

export function MoodSheet({ day, pick }) {
  const cur = get(mid(day)); const [m, setM] = useState(pick || cur?.mood || ''), [t, setT] = useState(cur?.text || ''), [ph, setPh] = useState(cur?.photos || []);
  const save = () => { if (m) put('mood', mid(day), { mood: m, text: t.trim(), photos: ph }); closeSheet(); };
  return html`<${Sheet} title=${day === today() ? 'Какое сегодня небо?' : nice(day)} onClose=${closeSheet} foot=${html`${cur && html`<button class="btn danger" onClick=${() => { closeSheet(); del(mid(day), 'Отметка удалена'); }}>Убрать</button>`}<button class="btn main" disabled=${!m} onClick=${save}>Сохранить</button>`}>
    <div class="mood-pick" role="radiogroup" aria-label="Настроение">${Object.entries(MOODS).map(([k, n]) => html`<button role="radio" aria-checked=${m === k} class=${'m-' + k} onClick=${() => { play(k); setM(k); }}><${MoodArt} m=${k} size="54" />${n}</button>`)}</div>
    <label class="form">Одна строчка о дне<input value=${t} maxlength="200" placeholder="Что запомнилось?" onInput=${e => setT(e.target.value)} onKeyDown=${e => e.key === 'Enter' && save()} /></label><${PhotoPick} ids=${ph} onChange=${setPh} max=${3} label="Фото дня" /></${Sheet}>`;
}

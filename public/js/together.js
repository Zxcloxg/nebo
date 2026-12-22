import { html, useState, useEffect, useRef, Sheet, Icon, Switch, Grow, cx } from './ui.js';
import { S, DEMO, all, get, put, del, uid, openSheet, closeSheet, itemsOn, isDone, isHer, me, go } from './store.js';
import { today, add, dow, diff, parts, hm, nice, niceRel, plural, count, DAY_FORMS, MONTHS_OF } from './dates.js';
import { play } from './sound.js';
import { safeUrl } from './more.js';
import { nextMilestone, milestone } from './recur.js';
import { PhotoPick } from './photopick.js';
import { MapPick, parseCoords, here } from './map.js';
import { capsuleYear } from './capsule.js';

const KIND = {
  film: { tab: 'Фильмы', one: 'Фильм', icon: 'clapperboard', ph: 'Какой фильм посмотреть?', where: 'Где смотреть', seen: 'Посмотрели', past: 'Уже смотрели', plan: 'Кино', dur: 150, empty: 'Складывайте сюда фильмы и сериалы, которые хочется посмотреть вдвоём.' },
  place: { tab: 'Места', one: 'Место', icon: 'map-pin', ph: 'Куда сходить?', where: 'Адрес или ссылка', seen: 'Уже сходили', past: 'Уже были', plan: 'Свидание', dur: 120, empty: 'Кафе, прогулки, выставки. Любое место, куда хочется вместе.' },
};
const partner = () => me() === 'her' ? 'his' : 'her';
const Partner = () => isHer() ? 'он' : 'она';
const votes = x => (x.want?.her ? 1 : 0) + (x.want?.his ? 1 : 0);
const wantText = x => votes(x) === 2 ? 'Хотите оба' : x.want?.[me()] ? 'Хочешь ты' : x.want?.[partner()] ? `Хочет ${Partner()}` : 'Пока никто не отметил';
const Suns = ({ n, onPick, label }) => html`<span class="suns" role=${onPick ? 'group' : 'img'} aria-label=${onPick ? label : `${label}: ${n} из 5`}>${[1, 2, 3, 4, 5].map(i => onPick ? html`<button type="button" class=${cx(i <= n && 'on')} aria-label=${`${i} из 5`} aria-pressed=${i === n} onClick=${() => { play('tick'); onPick(i === n ? 0 : i); }}></button>` : html`<i class=${cx(i <= n && 'on')}></i>`)}</span>`;

// ── сколько дней вместе ──
export function DaysPill() {
  const c = get('couple'), t = today(); if (!c?.since || c.since > t) return null;
  const n = diff(c.since, t), m = milestone(c.since, t);
  return html`<button class=${cx('pair', m && 'fest')} onClick=${() => openSheet('couple')}><${Icon} n="heart" size="17" />${m ? `Сегодня вы вместе ${m}` : n ? `Вместе ${count(n, DAY_FORMS)}` : 'Первый день вместе'}</button>`;
}
function DaysCard() {
  const c = get('couple'), t = today();
  if (!c?.since || c.since > t) return html`<button class="pair-card empty-c" onClick=${() => openSheet('couple')}><${Icon} n="heart" size="30" /><span><b>С какого дня вы вместе?</b>Укажи дату, и планнер будет считать дни</span></button>`;
  const n = diff(c.since, t), m = milestone(c.since, t), next = nextMilestone(c.since, t);
  return html`<button class="pair-card" onClick=${() => openSheet('couple')}><strong>${n}</strong><span><b>${plural(n, DAY_FORMS)} вместе</b>${m ? `Сегодня ${m}` : next && `${next.text} будет ${nice(next.date)}, через ${count(next.n, DAY_FORMS)}`}</span></button>`;
}
export function CoupleSheet() {
  const [d, setD] = useState(get('couple')?.since || ''), t = today(), ok = d && d <= t;
  return html`<${Sheet} title="Вы вместе" onClose=${closeSheet} foot=${html`${get('couple') && html`<button class="btn danger" onClick=${() => { closeSheet(); play('del'); del('couple', 'Счётчик убран'); }}>Убрать</button>`}<button class="btn main" disabled=${!ok} onClick=${() => { play('pick'); put('couple', 'couple', { since: d }); closeSheet(); }}>Сохранить</button>`}>
    <label class="form">С какого дня<input type="date" max=${t} value=${d} onChange=${e => setD(e.target.value)} /></label>${ok && html`<p class="soft">Это ${count(diff(d, t), DAY_FORMS)}. Счётчик видите оба, а в круглые даты придёт уведомление.</p>`}</${Sheet}>`;
}

export function Together() {
  const [k, setK] = useState('film'), T = KIND[k], t = today(), plans = [];
  for (let i = 0; i < 60 && plans.length < 5; i++) { const d = add(t, i); itemsOn(d).filter(x => x.shared && !isDone(x.id, d)).forEach(it => plans.length < 5 && plans.push({ it, d })); }
  const list = all(k).sort((a, b) => votes(b) - votes(a) || b.at - a.at), want = list.filter(x => !x.seen), seen = list.filter(x => x.seen);
  const vote = (e, x) => { e.stopPropagation(); play('vote'); const { id, updated, ...d } = x; put(k, id, { ...d, want: { ...x.want, [me()]: !x.want?.[me()] } }); };
  return html`<main class="page duo"><header class="top"><h1>Вместе</h1><div class="pager"><button class="btn main" onClick=${() => openSheet('item', { init: { shared: true, date: t } })}><${Icon} n="plus" size="18" />План</button></div></header>
    <${DaysCard} />
    <section class="block"><h2>Ближайшие планы</h2>
      ${plans.length ? html`<ul class="plans">${plans.map(({ it, d }) => html`<li key=${it.id + d}><button onClick=${() => openSheet('peek', { id: it.id, occ: d })}><span class=${'cal-i c-' + it.color}><small>${MONTHS_OF[parts(d).m].slice(0, 3)}</small><b>${parts(d).d}</b></span><span><b>${it.title}</b>${niceRel(d)}${it.start != null ? `, ${hm(it.start)}` : ''}</span></button></li>`)}</ul>`
        : html`<p class="soft">Общих планов пока нет. ${isHer() ? 'Добавь план здесь или включи «Общее» в любом деле, и он увидит его у себя.' : 'Добавь план, и он появится в её расписании.'}</p>`}
      <button class="link pad" onClick=${() => go(isHer() ? 'week-ours' : 'week')}>Открыть общий календарь<${Icon} n="chevron-right" size="16" /></button></section>
    <div class="seg" role="group" aria-label="Список">${Object.entries(KIND).map(([id, v]) => html`<button aria-pressed=${k === id} onClick=${() => setK(id)}>${v.tab}</button>`)}</div>
    <div class="duo-act"><button class="btn" onClick=${() => openSheet('spot', { kind: k })}><${Icon} n="plus" size="18" />Добавить</button>${want.length > 1 && html`<button class="btn" onClick=${() => openSheet('pick', { kind: k })}><${Icon} n="dices" size="20" />Выбрать за нас</button>`}${k === 'place' && html`<button class="btn" onClick=${() => go('map')}><${Icon} n="map" size="19" />Карта</button>`}</div>
    ${want.length ? html`<ul class="spots">${want.map(x => html`<li key=${x.id}><button class="spot" onClick=${() => openSheet('spot', { kind: k, id: x.id })}><b>${x.title}</b><span>${wantText(x)}${x.note ? `. ${x.note}` : ''}</span></button><button class=${cx('vote', x.want?.[me()] && 'on', votes(x) === 2 && 'both')} aria-pressed=${!!x.want?.[me()]} aria-label=${'Хочу: ' + x.title} onClick=${e => vote(e, x)}><${Icon} n="heart" size="22" /></button></li>`)}</ul>` : !seen.length && html`<p class="soft">${T.empty}</p>`}
    ${seen.length > 0 && html`<h2 class="gap">${T.past}</h2><ul class="spots seen">${seen.map(x => html`<li key=${x.id}><button class="spot" onClick=${() => openSheet('spot', { kind: k, id: x.id })}><b>${x.title}</b><span class="rates">${x.rate?.her || x.rate?.his ? html`${x.rate?.[me()] ? html`<span>ты <${Suns} n=${x.rate[me()]} label="Твоя оценка" /></span>` : ''}${x.rate?.[partner()] ? html`<span>${Partner()} <${Suns} n=${x.rate[partner()]} label="Вторая оценка" /></span>` : ''}` : 'Без оценки'}</span></button></li>`)}</ul>`}
    ${!isHer() && html`<button class="btn gap" onClick=${() => go('capsule')}><${Icon} n="sparkles" size="19" />Капсула ${capsuleYear()}</button>`}</main>`;
}
const plan = (k, x) => { const t = today(), d = add(t, (5 - dow(t) + 7) % 7); openSheet('item', { init: { title: `${KIND[k].plan}: ${x.title}`, date: d, start: 1140, dur: KIND[k].dur, color: k === 'film' ? 'dusk' : 'dawn', shared: true, remind: 60, note: [x.note, x.link].filter(Boolean).join('\n') } }); };

export function SpotSheet({ kind, id, init }) {
  const T = KIND[kind], [f, setF] = useState(() => ({ title: '', note: '', link: '', seen: false, rate: {}, want: { [me()]: true }, by: me(), at: Date.now(), photos: [], ...init, ...(init?.seen ? { seenAt: today() } : {}), ...(id && get(id)) })), set = p => setF(x => ({ ...x, ...p })), ok = f.title.trim(), [map, setMap] = useState(false), [msg, setMsg] = useState('');
  const link = e => { const v = e.target.value.trimStart(), c = kind === 'place' && parseCoords(v); set({ link: v, ...(c || {}) }); };
  const save = () => { if (!ok) return; play('save'); put(kind, id || uid(), { ...f, title: f.title.trim() }); closeSheet(); };
  return html`<${Sheet} title=${T.one} onClose=${closeSheet} foot=${html`${id && html`<button class="btn danger sq" aria-label="Удалить" onClick=${() => { closeSheet(); play('del'); del(id, 'Удалено из списка'); }}><${Icon} n="trash-2" size="20" /></button>`}${id && !f.seen && html`<button class="btn" onClick=${() => plan(kind, f)}><${Icon} n="calendar-days" size="18" />В план</button>`}<button class="btn main" disabled=${!ok} onClick=${save}>${id ? 'Сохранить' : 'Добавить'}</button>`}>
    <form class="form" onSubmit=${e => { e.preventDefault(); save(); }}><input class="title-in" value=${f.title} maxlength="120" placeholder=${T.ph} aria-label="Название" onInput=${e => set({ title: e.target.value })} />
      <label>${T.where}<input value=${f.link} onInput=${link} /></label>${safeUrl(f.link) && html`<a href=${safeUrl(f.link)} target="_blank" rel="noopener noreferrer">Открыть ссылку</a>`}
      <label>Заметка<${Grow} value=${f.note} placeholder="Почему хочется" onInput=${e => set({ note: e.target.value })} /></label>
      <${Switch} label=${T.seen} on=${f.seen} onChange=${seen => set({ seen, ...(seen && !f.seenAt ? { seenAt: today() } : {}) })} />
      ${f.seen && html`<label>Когда<input type="date" max=${today()} value=${f.seenAt || ''} onChange=${e => set({ seenAt: e.target.value })} /></label>`}
      ${kind === 'place' && html`<div class="on-map"><span>${f.lat != null ? 'Точка на карте стоит' : 'Точки на карте нет'}${msg && html`<small>${msg}</small>`}</span><button type="button" class="btn small" onClick=${() => setMap(true)}><${Icon} n="map" size="17" />${f.lat != null ? 'Подвинуть' : 'Поставить'}</button>${!DEMO && f.lat == null && html`<button type="button" class="btn small" onClick=${() => here().then(c => { set({ lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5) }); play('save'); }).catch(e => setMsg(e.message))}><${Icon} n="map-pin" size="17" />Мы здесь</button>`}</div>
        <${PhotoPick} ids=${f.photos || []} onChange=${photos => set({ photos })} max=${4} />`}
      ${f.seen && html`<div class="set-row"><span>Твоя оценка</span><${Suns} n=${f.rate?.[me()] || 0} label="Твоя оценка" onPick=${n => set({ rate: { ...f.rate, [me()]: n } })} /></div>${f.rate?.[partner()] ? html`<div class="set-row"><span>${isHer() ? 'Его оценка' : 'Её оценка'}</span><${Suns} n=${f.rate[partner()]} label="Вторая оценка" /></div>` : ''}`}<button hidden></button></form>${map && html`<${MapPick} at=${f} q=${f.title} onClose=${() => setMap(false)} onPick=${c => { play('save'); set(c); setMap(false); }} />`}</${Sheet}>`;
}

// Случайный выбор: сначала из того, что хотят оба
export function PickSheet({ kind }) {
  const pool = useRef(null); if (!pool.current) { const l = all(kind).filter(x => !x.seen), both = l.filter(x => votes(x) === 2); pool.current = both.length > 1 ? both : l; }
  const l = pool.current, [i, setI] = useState(0), [run, setRun] = useState(1), t = useRef();
  useEffect(() => {
    if (!run) return; let n = 0; const total = 13 + Math.floor(Math.random() * l.length), start = Math.floor(Math.random() * l.length);
    const step = () => { setI((start + n) % l.length); if (n++ < total) { play('tick'); t.current = setTimeout(step, 55 + n * n * 1.5); } else { play('pick'); setRun(0); } }; step();
    return () => clearTimeout(t.current);
  }, [run]);
  return html`<${Sheet} title=${kind === 'film' ? 'Что смотрим?' : 'Куда идём?'} onClose=${closeSheet} foot=${html`<button class="btn" disabled=${!!run} onClick=${() => setRun(1)}>Ещё раз</button><button class="btn main" disabled=${!!run} onClick=${() => plan(kind, l[i])}>Запланировать</button>`}>
    <p class=${cx('picked', !run && 'won')} aria-live=${run ? 'off' : 'polite'}>${l[i]?.title}</p></${Sheet}>`;
}

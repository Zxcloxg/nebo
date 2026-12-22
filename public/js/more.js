import { html, useState, useEffect, useRef, Sheet, Icon, Swatches, Switch, Grow, cx } from './ui.js';
import { S, DEMO, all, get, put, patch, del, uid, go, openSheet, closeSheet, settings, setSettings, toast, api, wipe, sync, changed, newLetters, place, cityPlace, isHer, seedDemo } from './store.js';
import { play } from './sound.js';
import { photo } from './photos.js';
import { CITIES, HOME } from './cities.js';
import { capsuleYear } from './capsule.js';
import { today, add, dow, parts, monthLen, ymd, nice, count, plural, DAY_FORMS, DAYS_SHORT, DAYS, hm, MONTHS, niceY } from './dates.js';
import { hid, toggleHabit, upcoming, Envelope } from './today.js';
import { remindOptions, linkify } from './editor.js';
import { skyColor, gradient, sunTimes } from './sky.js';
import * as push from './push.js';

const Page = ({ title, sub, act, children, cls }) => html`<main class=${cx('page', cls)}><header class="top"><h1>${title}${sub && html`<span>${sub}</span>`}</h1><div class="pager">${act}</div></header>${children}</main>`;
const Add = ({ label, on }) => html`<button class="btn main" onClick=${on}><${Icon} n="plus" size="18" />${label}</button>`;

export function More() {
  const fresh = newLetters().length, soon = upcoming().find(d => d.n >= 0), hs = all('habit').length, w = all('wish').filter(x => !x.got).length;
  const f = all('focus').filter(x => x.date === today()).reduce((a, x) => a + x.min, 0);
  const plans = all('item').filter(i => i.shared && (i.repeat || i.date >= today())).length;
  const rows = [['together', 'heart-handshake', 'Вместе', plans ? count(plans, ['общий план', 'общих плана', 'общих планов']) : 'Общие планы, фильмы и места'], ['letters', 'mail', 'Записки', fresh ? count(fresh, ['новая', 'новые', 'новых']) : 'От него тебе'], ['habits', 'leaf', 'Привычки', hs ? count(hs, ['привычка', 'привычки', 'привычек']) : 'Что хочется делать чаще'],
    ['dates', 'hourglass', 'Важные даты', soon ? (soon.n ? `${soon.title} через ${count(soon.n, DAY_FORMS)}` : `Сегодня ${soon.title}`) : 'Отсчёт до того, чего ждёшь'], ['focus', 'timer', 'Фокус', f ? `Сегодня ${f} мин` : 'Солнце садится, пока ты занята делом'],
    ['wishes', 'gift', 'Желания', w ? count(w, ['желание', 'желания', 'желаний']) : 'Список того, что хочется'], ['capsule', 'sparkles', 'Капсула года', `${capsuleYear()}: лучшие дни, фото и письмо себе`], ['map', 'map', 'Карта мест', 'Где вы уже были вместе'], ['look', 'palette', 'Оформление', 'Фон, тема и звуки'], ['options', 'settings', 'Настройки', 'Напоминания, город, выход']];
  return html`<${Page} title="Ещё"><nav class="menu">${rows.map(([k, i, n, s]) => html`<button onClick=${() => go(k)}><${Icon} n=${i} size="26" /><span><b>${n}</b>${s}</span>${k === 'letters' && fresh > 0 && html`<i class="badge"></i>`}<${Icon} n="chevron-right" size="20" /></button>`)}</nav>${DEMO && html`<button class="btn demo-sw" onClick=${() => { seedDemo('his'); go('week'); changed(); }}><${Icon} n="eye" size="19" />Посмотреть твой вход</button>`}</${Page}>`;
}

// ── привычки ──
const H_ICONS = ['droplet', 'book-open', 'footprints', 'dumbbell', 'moon', 'leaf', 'heart', 'music', 'pencil', 'pill', 'apple', 'brush', 'languages', 'smile', 'coffee', 'flower-2'];
export function Habits() {
  const t = today(), [ym, setYm] = useState(t.slice(0, 7)), y = +ym.slice(0, 4), m = +ym.slice(5) - 1, n = monthLen(y, m);
  const days = Array.from({ length: n }, (_, i) => ymd(y, m, i + 1)), hs = all('habit').sort((a, b) => (a.at || 0) - (b.at || 0));
  const move = k => setYm(ymd(y, m + k, 1).slice(0, 7));
  return html`<${Page} title="Привычки" sub=${MONTHS[m]} act=${html`<button class="round" aria-label="Предыдущий месяц" onClick=${() => move(-1)}><${Icon} n="chevron-left" /></button><button class="round" aria-label="Следующий месяц" disabled=${ym >= t.slice(0, 7)} onClick=${() => move(1)}><${Icon} n="chevron-right" /></button><${Add} label="Новая" on=${() => openSheet('habit')} />`}>
    ${hs.length ? hs.map(h => { const due = days.filter(d => d <= t && (!h.days?.length || h.days.includes(dow(d)))), got = due.filter(d => get(hid(h.id, d))).length;
      return html`<section class=${cx('hb', 'c-' + h.color)} key=${h.id}><header><span class="hb-i"><${Icon} n=${h.icon} /></span><h2>${h.name}</h2><small>${got} из ${due.length} ${due.length % 10 === 1 && due.length % 100 !== 11 ? 'дня' : 'дней'}</small><button class="ghost" aria-label=${'Изменить: ' + h.name} onClick=${() => openSheet('habit', { id: h.id })}><${Icon} n="pencil" size="18" /></button></header>
        <div class="hb-d">${days.map(d => { const on = !!get(hid(h.id, d)), off = h.days?.length && !h.days.includes(dow(d)); return html`<button aria-pressed=${on} aria-label=${nice(d)} disabled=${d > t} class=${cx(on && 'on', off && 'off', d === t && 'is-today')} onClick=${() => { play(on ? 'habitOff' : 'habit'); toggleHabit(h.id, d); }}>${parts(d).d}</button>`; })}</div></section>`; })
      : html`<div class="empty"><p>Вода, чтение, прогулка. Отмечай одним касанием, а здесь увидишь весь месяц.</p><button class="btn main" onClick=${() => openSheet('habit')}>Добавить привычку</button></div>`}</${Page}>`;
}
export function HabitSheet({ id }) {
  const [f, setF] = useState({ name: '', icon: 'leaf', color: 'meadow', days: [], at: Date.now(), ...(id && get(id)) }); const set = p => setF({ ...f, ...p });
  const tog = d => { const cur = f.days.length ? f.days : [0, 1, 2, 3, 4, 5, 6], n = cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d].sort(); if (n.length) set({ days: n.length === 7 ? [] : n }); };
  const save = () => { if (!f.name.trim()) return; put('habit', id || uid(), { ...f, name: f.name.trim() }); closeSheet(); };
  return html`<${Sheet} title=${id ? 'Привычка' : 'Новая привычка'} onClose=${closeSheet} foot=${html`${id && html`<button class="btn danger" onClick=${() => { closeSheet(); del(id, 'Привычка удалена'); }}><${Icon} n="trash-2" size="18" />Удалить</button>`}<button class="btn main" disabled=${!f.name.trim()} onClick=${save}>${id ? 'Сохранить' : 'Добавить'}</button>`}>
    <form class="form" onSubmit=${e => { e.preventDefault(); save(); }}><input class="title-in" value=${f.name} maxlength="40" placeholder="Например, вода" aria-label="Название" onInput=${e => set({ name: e.target.value })} />
      <div class="icons" role="radiogroup" aria-label="Значок">${H_ICONS.map(i => html`<button type="button" role="radio" aria-checked=${f.icon === i} aria-label=${i} onClick=${() => set({ icon: i })}><${Icon} n=${i} /></button>`)}</div>
      <${Swatches} value=${f.color} onChange=${color => set({ color })} />
      <div><span class="lab">В какие дни</span><div class="days">${DAYS_SHORT.map((n, i) => html`<button type="button" aria-label=${DAYS[i]} aria-pressed=${!f.days.length || f.days.includes(i)} onClick=${() => tog(i)}>${n}</button>`)}</div></div></form></${Sheet}>`;
}

// ── даты ──
const D_ICONS = ['heart', 'cake', 'plane', 'star', 'party-popper', 'gift', 'graduation-cap', 'briefcase'];
export function Dates() {
  const l = upcoming();
  return html`<${Page} title="Важные даты" act=${html`<${Add} label="Новая" on=${() => openSheet('date')} />`}>
    ${l.length ? html`<ul class="dates">${l.map(d => html`<li key=${d.id}><button onClick=${() => openSheet('date', { id: d.id })}><strong>${Math.abs(d.n)}</strong><span><b>${d.title}</b>${d.n === 0 ? 'сегодня' : d.n > 0 ? `${plural(d.n, DAY_FORMS)} до ${nice(d.next)}` : `${plural(d.n, DAY_FORMS)} назад, ${nice(d.next)} ${parts(d.next).y}`}</span><${Icon} n=${d.icon || 'star'} size="26" /></button></li>`)}</ul>`
      : html`<div class="empty"><p>День рождения, поездка, годовщина. Планнер посчитает дни и напомнит утром за неделю, за день и в сам день.</p><button class="btn main" onClick=${() => openSheet('date')}>Добавить дату</button></div>`}</${Page}>`;
}
export function DateSheet({ id }) {
  const [f, setF] = useState({ title: '', date: '', yearly: true, icon: 'heart', ...(id && get(id)) }); const set = p => setF({ ...f, ...p }), ok = f.title.trim() && f.date;
  const save = () => { if (!ok) return; put('date', id || uid(), { ...f, title: f.title.trim() }); closeSheet(); };
  return html`<${Sheet} title=${id ? 'Дата' : 'Новая дата'} onClose=${closeSheet} foot=${html`${id && html`<button class="btn danger" onClick=${() => { closeSheet(); del(id, 'Дата удалена'); }}><${Icon} n="trash-2" size="18" />Удалить</button>`}<button class="btn main" disabled=${!ok} onClick=${save}>${id ? 'Сохранить' : 'Добавить'}</button>`}>
    <form class="form" onSubmit=${e => { e.preventDefault(); save(); }}><input class="title-in" value=${f.title} placeholder="Чего ждём?" aria-label="Название" onInput=${e => set({ title: e.target.value })} />
      <label>Дата<input type="date" value=${f.date} onChange=${e => set({ date: e.target.value })} /></label><${Switch} label="Каждый год" on=${f.yearly} onChange=${yearly => set({ yearly })} />
      <div class="icons" role="radiogroup" aria-label="Значок">${D_ICONS.map(i => html`<button type="button" role="radio" aria-checked=${f.icon === i} aria-label=${i} onClick=${() => set({ icon: i })}><${Icon} n=${i} /></button>`)}</div></form></${Sheet}>`;
}

// ── желания ──
export const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : u && /^[\w-]+(\.[\w-]+)+/.test(u) ? 'https://' + u : '';
export function Wishes() {
  const l = all('wish').sort((a, b) => !!a.got - !!b.got || b.updated - a.updated);
  return html`<${Page} title="Желания" act=${html`<${Add} label="Новое" on=${() => openSheet('wish')} />`}>
    ${l.length ? html`<ul class="wishes">${l.map(w => html`<li key=${w.id} class=${cx(w.got && 'done')}><button onClick=${() => openSheet('wish', { id: w.id })}><b>${w.title}</b><span>${[w.got ? 'исполнилось' : w.shared ? 'он видит' : 'только для тебя', w.price].filter(Boolean).join(', ')}</span></button>${safeUrl(w.link) && html`<a class="round" href=${safeUrl(w.link)} target="_blank" rel="noopener noreferrer" aria-label=${'Открыть ссылку: ' + w.title}><${Icon} n="link" size="20" /></a>`}</li>`)}</ul>`
      : html`<div class="empty"><p>Записывай, что понравилось. Каждое желание можно оставить себе или показать ему.</p><button class="btn main" onClick=${() => openSheet('wish')}>Добавить желание</button></div>`}</${Page}>`;
}
export function WishSheet({ id }) {
  const [f, setF] = useState({ title: '', price: '', link: '', shared: false, got: false, ...(id && get(id)) }); const set = p => setF({ ...f, ...p });
  const save = () => { if (!f.title.trim()) return; put('wish', id || uid(), { ...f, title: f.title.trim() }); closeSheet(); };
  return html`<${Sheet} title=${id ? 'Желание' : 'Новое желание'} onClose=${closeSheet} foot=${html`${id && html`<button class="btn danger" onClick=${() => { closeSheet(); del(id, 'Желание удалено'); }}><${Icon} n="trash-2" size="18" />Удалить</button>`}<button class="btn main" disabled=${!f.title.trim()} onClick=${save}>${id ? 'Сохранить' : 'Добавить'}</button>`}>
    <form class="form" onSubmit=${e => { e.preventDefault(); save(); }}><input class="title-in" value=${f.title} placeholder="Чего хочется?" aria-label="Название" onInput=${e => set({ title: e.target.value })} />
      <div class="row2"><label>Цена<input value=${f.price} placeholder="Если знаешь" onInput=${e => set({ price: e.target.value })} /></label><label>Ссылка<input value=${f.link} inputmode="url" placeholder="https://" onInput=${e => set({ link: e.target.value.trim() })} /></label></div>
      <${Switch} label="Показать ему" hint="Он увидит название, цену и ссылку" on=${f.shared} onChange=${shared => set({ shared })} />${id && html`<${Switch} label="Исполнилось" on=${f.got} onChange=${got => set({ got })} />`}<button hidden></button></form></${Sheet}>`;
}

// ── записки ──
export function Letters() {
  const l = S.letters;
  return html`<${Page} title="Записки">
    ${l.length ? html`<ul class="letters">${l.map(x => html`<li key=${x.id}>${x.locked ? html`<div class="lt locked"><${Icon} n="lock" size="24" /><span><b>Ещё закрыта</b>Откроется ${niceY(x.openAt.slice(0, 10))} в ${hm(+x.openAt.slice(11, 13) * 60 + +x.openAt.slice(14))}</span></div>`
      : html`<button class="lt" onClick=${() => openSheet('letter', { id: x.id })}><${Icon} n=${x.readAt ? 'mail-open' : 'mail'} size="24" /><span><b>${x.readAt ? x.text.slice(0, 70) || 'Фото' : 'Новая записка'}</b>${nice(x.openAt.slice(0, 10))}</span>${x.heart ? html`<${Icon} n="heart" size="18" />` : ''}</button>`}</li>`)}</ul>`
      : html`<div class="empty"><p>Записок пока нет. Когда появится новая, она будет ждать на главном экране.</p></div>`}
    <p class="soft small foot-note">В планнере он видит свои записки, открыты ли они, твоё сердечко, желания, которые ты решила показать, и всё из раздела «Вместе». Личные дела, заметки, привычки и настроения ему не видны.</p></${Page}>`;
}
export function LetterSheet({ id }) {
  const l = S.letters.find(x => x.id === id), [open, setOpen] = useState(!!l?.readAt);
  if (!l || l.locked) return null;
  const upd = p => { S.letters = S.letters.map(x => x.id === id ? { ...x, ...p } : x); changed(); };
  const act = (a, b) => DEMO ? 0 : api(`/letters/${id}/${a}`, b || {}).catch(e => toast(e.message));
  const reveal = () => { play('letter'); setOpen(true); if (!l.readAt) { upd({ readAt: Date.now() }); act('read'); } };
  return html`<${Sheet} title=${open ? nice(l.openAt.slice(0, 10)) : 'Тебе записка'} onClose=${closeSheet} foot=${open && html`<button class="btn" aria-pressed=${!!l.heart} onClick=${() => { const on = !l.heart; if (on) play('vote'); upd({ heart: on ? 1 : 0 }); act('heart', { on }); }}><${Icon} n="heart" size="18" />${l.heart ? 'Сердечко отправлено' : 'Отправить сердечко'}</button>`}>
    ${open ? html`${l.text && html`<p class="letter">${linkify(l.text)}</p>`}<${Photos} ids=${l.photos} />` : html`<button class="open-letter" onClick=${reveal}><${Envelope} />Нажми, чтобы открыть</button>`}</${Sheet}>`;
}

export const Photos = ({ ids = [] }) => ids.length ? html`<div class="photos">${ids.map(id => { const u = photo(id); return u ? html`<img src=${u} alt="Фото из записки" />` : html`<div class="ph-wait">${u === null ? 'Фото не загрузилось. Проверь интернет.' : 'Загружаю фото'}</div>`; })}</div>` : null;

// ── фокус ──
export function Focus() {
  const tm = get('timer'), [, tick] = useState(0), [min, setMin] = useState(25), left = tm ? tm.end - Date.now() : 0, on = left > 0;
  useEffect(() => { if (!on) return; const i = setInterval(() => { if (tm.end <= Date.now()) finish(tm); tick(x => x + 1); }, 500); return () => clearInterval(i); }, [on, tm?.end]);
  const k = on ? 1 - left / (tm.min * 6e4) : 0, alt = on ? 24 - k * 28 : 24, sec = Math.ceil(left / 1000);
  const total = all('focus').filter(x => x.date === today()).reduce((a, x) => a + x.min, 0);
  const c = d => skyColor(alt + d, false);
  return html`<main class="focus" style=${`background:linear-gradient(${c(16)}, ${c(5)} 48%, ${c(-1)} 70%)`}>
    <div class="f-sun" style=${`top:${22 + k * 44}%`}></div>
    <svg class="hills" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 46C180 0 330 6 520 34S900 60 1200 4V300H0Z" fill="#4A5AA8" opacity=".6" /><path d="M0 74C240 34 420 62 640 72S1020 44 1200 62V300H0Z" fill="#26316F" /></svg>
    <div class="f-box"><h1>${on ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${min}:00`}</h1>
      <p>${on ? 'Когда солнце сядет, можно отдыхать' : total ? `Сегодня уже ${total} мин` : 'Выбери время и отложи телефон'}</p>
      ${on ? html`<button class="btn light" onClick=${() => del('timer')}>Остановить</button>` : html`<div class="seg light">${[15, 25, 50, 90].map(m => html`<button aria-pressed=${min === m} onClick=${() => setMin(m)}>${m} мин</button>`)}</div><button class="btn light" onClick=${() => { play('start'); put('timer', 'timer', { end: Date.now() + min * 6e4, min }); }}>Начать</button>`}</div></main>`;
}
export function finish(tm) {
  if (!tm || get('f:' + tm.end)) return;
  put('focus', 'f:' + tm.end, { date: today(new Date(tm.end)), min: tm.min }); del('timer'); play('finish');
  navigator.vibrate?.([200, 100, 200]); toast(`Фокус закончен: ${tm.min} мин`);
}

// ── настройки ──
export function Settings() {
  const s = settings(), [on, setOn] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { push.isOn().then(setOn).catch(() => {}); }, []);
  const needHome = push.isIOS && !push.standalone(), can = !DEMO && push.supported() && !needHome;
  const flip = async v => { setBusy(true); setErr(''); try { v ? await push.turnOn() : await push.turnOff(); setOn(v); if (v && isHer() && !s.morning && !s.evening && !get('settings')?.asked) setSettings({ morning: '08:30', evening: '21:30', asked: true }); } catch (e) { setErr(e.message); setOn(await push.isOn().catch(() => false)); } setBusy(false); };
  const locate = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { setSettings({ place: { lat: +p.coords.latitude.toFixed(1), lon: +p.coords.longitude.toFixed(1), city: '' } }); toast('Небо настроено по твоему месту'); }, () => toast('Не получилось узнать место. Разреши доступ к геопозиции.'), { timeout: 15000 }) : toast('Этот браузер не умеет определять место');
  const sun = sunTimes(today(), place());
  const save = () => { const b = new Blob([JSON.stringify({ app: 'nebo', saved: new Date().toISOString(), docs: [...S.docs.values()].filter(d => !d.deleted), letters: S.letters.filter(l => !l.locked) }, null, 1)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `nebo-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const [out, setOut] = useState(false);
  const logout = async () => { await sync(); if (S.out.size && !out) { setOut(true); return; } await push.turnOff().catch(() => {}); await api('/logout', {}).catch(() => {}); wipe(); go('today'); };
  const H = n => Array.from({ length: n }, (_, i) => i);
  return html`<${Page} title="Настройки" cls="set">
    <section><h2>Напоминания</h2>
      ${DEMO ? html`<p class="soft">В предпросмотре уведомления не приходят. На готовом сайте они включаются здесь.</p>` : needHome ? html`<p>На айфоне и айпаде уведомления работают, когда планнер стоит на экране «Домой». Нажми «Поделиться», выбери «На экран „Домой“», открой планнер оттуда и вернись сюда.</p>` : !push.supported() && html`<p>Этот браузер не поддерживает уведомления. Открой планнер в Chrome, Edge, Firefox или Safari.</p>`}
      ${can && html`<${Switch} label="Напоминать на этом устройстве" on=${on} disabled=${busy} onChange=${flip} />`}${err && html`<p class="err" role="alert">${err}</p>`}
      ${on && html`<button class="link pad" onClick=${() => api('/push/test', {}).catch(e => setErr(e.message))}>Прислать пробное</button>`}
      <label>Обычно напоминать<select onChange=${e => setSettings({ remind: e.target.value === '' ? null : +e.target.value })}>${remindOptions(s.remind).map(([v, n]) => html`<option value=${v ?? ''} selected=${v === s.remind}>${n}</option>`)}</select></label>
      ${isHer() ? html`<${TimeRow} label="Утренняя сводка" hint="Дела на день и близкие даты" value=${s.morning} def="08:30" on=${morning => setSettings({ morning })} />
      <${TimeRow} label="Вечером спросить про небо" hint="Если настроение ещё не отмечено" value=${s.evening} def="21:30" on=${evening => setSettings({ evening })} />` : html`<p class="soft small">Тебе придут напоминания об общих делах, новые планы от неё и весточка, когда она откроет записку.</p>`}</section>
    <section><h2>День и город</h2>
      ${isHer() && html`<label>Как тебя зовут<input value=${s.name} maxlength="40" placeholder="Для утреннего приветствия" onChange=${e => setSettings({ name: e.target.value.trim() })} /></label>`}
      <div class="row2"><label>День начинается<select onChange=${e => setSettings({ from: +e.target.value })}>${H(13).map(h => html`<option value=${h} selected=${h === s.from}>${h}:00</option>`)}</select></label><label>Заканчивается<select onChange=${e => setSettings({ to: +e.target.value })}>${H(12).map(h => h + 13).map(h => html`<option value=${h} selected=${h === s.to}>${h % 24}:00</option>`)}</select></label></div>
      <label>Город<select onChange=${e => { const p = cityPlace(e.target.value); if (p) setSettings({ place: p }); }}>${s.place && !s.place.city && html`<option value="" selected>По геопозиции</option>`}${CITIES.map(([n]) => html`<option value=${n} selected=${n === (s.place ? s.place.city : HOME)}>${n}</option>`)}</select></label>
      <div class="set-row"><span>Солнце сегодня<small>${sun.rise != null && sun.set != null ? `Рассвет в ${hm(sun.rise)}, закат в ${hm(sun.set)}` : 'Сегодня без рассвета и заката'}</small></span>${!DEMO && html`<button class="btn small" onClick=${locate}><${Icon} n="map-pin" size="17" />Определить</button>`}</div></section>
    ${!DEMO && html`<section><h2>Данные</h2><button class="btn" onClick=${save}><${Icon} n="download" size="18" />Скачать копию</button><${CodeChange} /><button class="btn" onClick=${logout}><${Icon} n="log-out" size="18" />Выйти</button>
      ${out && html`<p class="err" role="alert">${count(S.out.size, ['запись ещё не отправлена', 'записи ещё не отправлены', 'записей ещё не отправлено'])} на сервер. Подключись к интернету или нажми «Выйти» ещё раз, чтобы выйти без них.</p>`}</section>`}${DEMO && !isHer() && html`<button class="btn demo-sw" onClick=${() => { seedDemo('her'); go('today'); changed(); }}><${Icon} n="eye" size="19" />Вернуться к её планнеру</button>`}${!isHer() && html`<button class="btn demo-sw" onClick=${() => go('look')}><${Icon} n="palette" size="19" />Фон, тема и звуки</button>`}</${Page}>`;
}
function CodeChange() {
  const [on, setOn] = useState(false), [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState('');
  const save = async e => { e.preventDefault(); setErr(''); try { await api('/code', { old: a, code: b }); toast('Код изменён. На других устройствах войди заново.'); setOn(false); setA(''); setB(''); } catch (x) { setErr(x.message); } };
  return on ? html`<form class="form" onSubmit=${save}><label>Нынешний код<input type="password" autocomplete="current-password" value=${a} onInput=${e => setA(e.target.value)} /></label><label>Новый код, от 8 знаков<input type="password" autocomplete="new-password" value=${b} onInput=${e => setB(e.target.value)} /></label>${err && html`<p class="err" role="alert">${err}</p>`}<div class="acts"><button type="button" class="btn" onClick=${() => setOn(false)}>Отмена</button><button class="btn main" disabled=${!a || b.trim().length < 8}>Сменить</button></div></form>`
    : html`<button class="btn" onClick=${() => setOn(true)}><${Icon} n="lock" size="18" />Сменить код</button>`;
}
const TimeRow = ({ label, hint, value, def, on }) => html`<div><${Switch} label=${label} hint=${hint} on=${!!value} onChange=${v => on(v ? def : '')} />${value && html`<input type="time" value=${value} aria-label=${label + ', время'} onChange=${e => e.target.value && on(e.target.value)} />`}</div>`;

import { html, useState, Sheet, Ask, Icon, Swatches, Steps, Grow, Switch, cx } from './ui.js';
import { S, put, del, patch, get, uid, settings, closeSheet, openSheet, toast, doneId, isDone, toggleDone, isHer, me, itemsOn, all } from './store.js';
import { play } from './sound.js';
import { today, add, diff, dow, hhmm, fromHm, DAYS_SHORT, DAYS, niceRel, niceDur, parseDur } from './dates.js';
import { normalize, shiftSeries } from './recur.js';

export const blank = p => ({ title: '', date: today(), start: null, dur: 60, color: 'noon', repeat: '', days: [], skips: [], until: '', remind: null, note: '', steps: [], by: me(), created: Date.now(), ...(isHer() ? {} : { shared: true }), ...p });

// Отметка «готово» со звуком. Когда закрыто последнее дело дня, звучит мелодия подлиннее.
export function finishItem(id, occ) {
  const was = isDone(id, occ); toggleDone(id, occ);
  if (was) return play('undone');
  const l = occ ? itemsOn(occ) : [], clear = occ === today() && l.length > 1 && l.every(i => isDone(i.id, occ));
  play(clear ? 'all' : 'done'); if (clear) toast('На сегодня всё готово');
}
// Когда дело становится общим или личным, вместе с ним меняются и его отметки
const shareDone = (id, shared) => all('done').filter(d => d.id.startsWith(`d:${id}:`) && !!d.shared !== !!shared).forEach(({ id: k, updated, ...d }) => put('done', k, { ...d, shared: !!shared }));
export const defaultRemind = start => start == null ? null : settings().remind;
const REMIND = [[null, 'Не напоминать'], [0, 'В начале'], [5, 'За 5 минут'], [10, 'За 10 минут'], [15, 'За 15 минут'], [30, 'За 30 минут'], [60, 'За час'], [120, 'За 2 часа'], [1440, 'За день']];
export const remindOptions = v => REMIND.some(r => r[0] === v) ? REMIND : [...REMIND, [v, `За ${niceDur(v)}`]];

// Перенос или правка одного повторения: из серии убираем день и создаём отдельное дело
export function detach(id, occ, data) {
  const it = get(id); if (!it) return;
  const nid = uid(), was = isDone(id, occ);
  patch(id, { skips: [...(it.skips || []), occ] });
  put('item', nid, { ...data, repeat: '', days: [], until: '', skips: [] });
  if (was) toggleDone(nid, data.date);
}
export function moveItem(id, occ, to, start, dur) {
  const it = get(id); if (!it) return;
  const next = { ...it, start, dur: dur ?? it.dur };
  if (it.start == null && start != null && it.remind == null) next.remind = settings().remind;
  if (start == null) next.remind = null;
  if (!it.repeat) {
    const was = isDone(id, occ);
    if (was && to !== occ) { del(doneId(id, occ)); toggleDone(id, to); }
    return patch(id, { ...next, date: to });
  }
  openSheet('ask', {
    title: 'Дело повторяется', text: 'Что перенести?',
    options: [['Только этот день', () => detach(id, occ, { ...next, date: to })], ['Всю серию', () => patch(id, shiftSeries(next, diff(occ, to)))]],
  });
}

// Длительность можно вписать самой или взять готовую
const QUICK = [30, 60, 90, 120, 480];
function DurIn({ value, onChange }) {
  const [t, setT] = useState(null), bad = t != null && t.trim() && parseDur(t) == null;
  return html`<div class="dur"><label>Длительность<input value=${t ?? niceDur(value)} autocomplete="off" enterkeyhint="done" aria-invalid=${!!bad} placeholder="1 ч 20 мин" onFocus=${e => { setT(niceDur(value)); const el = e.target; setTimeout(() => el.select(), 0); }} onInput=${e => { setT(e.target.value); const v = parseDur(e.target.value); if (v) onChange(v); }} onBlur=${() => setT(null)} /></label>
    ${bad && html`<small class="err">Например: 8 ч, 1 ч 20 мин или 45 мин</small>`}
    <div class="dur-q">${QUICK.map(d => html`<button type="button" aria-pressed=${value === d} onPointerDown=${e => e.preventDefault()} onClick=${() => { setT(null); onChange(d); }}>${niceDur(d)}</button>`)}</div></div>`;
}

export function ItemEditor({ id, occ, init }) {
  const src = id ? get(id) : null;
  const [f, setF] = useState(() => src ? { ...blank(), ...src, date: occ || src.date } : blank(init));
  const [ask, setAsk] = useState(null);
  const set = p => setF(x => ({ ...x, ...p }));
  if (id && !src) return null;
  const timed = f.start != null, ok = f.title.trim();
  const setTimed = on => set(on ? { start: Math.min(1380, Math.ceil((new Date().getHours() * 60 + 60) / 60) * 60), remind: settings().remind, date: f.date || today() } : { start: null, remind: null });

  const save = () => {
    if (!ok) return;
    let d = { ...f, title: f.title.trim(), steps: f.steps.filter(s => s.t.trim()) };
    if (!d.date) d = { ...d, repeat: '', start: null, remind: null };
    if (!id) { put('item', uid(), normalize({ ...d, created: Date.now() })); play('add'); return closeSheet(); }
    play('save');
    if (!src.repeat) {
      if (occ !== d.date && isDone(id, occ)) { del(doneId(id, occ)); if (d.date) toggleDone(id, d.date); }
      put('item', id, normalize(d)); shareDone(id, d.shared); return closeSheet();
    }
    setAsk({
      title: 'Дело повторяется', text: 'Что изменить?',
      options: [
        ['Только этот день', () => { detach(id, occ, d); closeSheet(); }],
        ['Всю серию', () => {
          const delta = d.date ? diff(occ, d.date) : 0;
          const daysChanged = JSON.stringify(d.days) !== JSON.stringify(src.days) || d.repeat !== src.repeat;
          const base = shiftSeries({ ...d, date: src.date }, delta);
          put('item', id, normalize({ ...base, days: daysChanged ? d.days : base.days, until: d.until })); shareDone(id, d.shared);
          closeSheet();
        }],
      ],
    });
  };
  const remove = () => {
    play('del');
    if (!src.repeat) { closeSheet(); return del(id, 'Дело удалено'); }
    setAsk({
      title: 'Удалить повторяющееся дело?',
      options: [
        ['Только этот день', () => { patch(id, { skips: [...(src.skips || []), occ] }); closeSheet(); }],
        ['Этот и все следующие', () => { closeSheet(); if (occ <= src.date) del(id, 'Дело удалено'); else patch(id, { until: add(occ, -1) }); }],
        ['Всю серию', () => { closeSheet(); del(id, 'Серия удалена'); }, 'danger'],
      ],
    });
  };
  const toggleDay = d => { const days = f.days.includes(d) ? f.days.filter(x => x !== d) : [...f.days, d].sort(); if (days.length) set({ days }); };

  return html`<${Sheet} title=${id ? 'Дело' : 'Новое дело'} onClose=${closeSheet} foot=${html`
      ${id && html`<button class="btn danger" onClick=${remove}><${Icon} n="trash-2" size="18" />Удалить</button>`}
      <button class="btn main" disabled=${!ok} onClick=${save}>${id ? 'Сохранить' : 'Добавить'}</button>`}>
    <form class="form" onSubmit=${e => { e.preventDefault(); save(); }}>
      <input class="title-in" id="item-title" value=${f.title} placeholder="Что планируешь?" aria-label="Название" autocomplete="off" ref=${el => { if (el && !id && !el.dataset.f) { el.dataset.f = 1; el.focus(); } }} onInput=${e => set({ title: e.target.value })} />
      <${Swatches} value=${f.color} onChange=${color => set({ color })} />
      <div class="row2">
        <label class=${timed && 'whole'}>День<input type="date" value=${f.date || ''} onChange=${e => set({ date: e.target.value || null, ...(e.target.value ? (f.repeat === 'week' && f.days.length < 2 ? { days: [dow(e.target.value)] } : {}) : { start: null, remind: null, repeat: '' }) })} /></label>
        ${timed && html`<label>Начало<input type="time" value=${hhmm(f.start)} onChange=${e => e.target.value && set({ start: fromHm(e.target.value) })} /></label>
        <label>Конец<input type="time" value=${hhmm(f.start + f.dur)} onChange=${e => e.target.value && set({ dur: ((fromHm(e.target.value) - f.start + 1440) % 1440) || 1440 })} /></label>
        <${DurIn} value=${f.dur} onChange=${dur => set({ dur })} />`}
      </div>
      ${!f.date && html`<p class="soft small">Без даты дело лежит в списке «Когда-нибудь».</p>`}
      <${Switch} label="Поставить на время" on=${timed} onChange=${setTimed} />
      ${timed && html`<label>Напоминание<select onChange=${e => set({ remind: e.target.value === '' ? null : +e.target.value })}>${remindOptions(f.remind).map(([v, n]) => html`<option value=${v ?? ''} selected=${v === f.remind}>${n}</option>`)}</select></label>`}
      ${f.date && html`<label>Повтор<select onChange=${e => set({ repeat: e.target.value, days: e.target.value === 'week' ? [dow(f.date)] : [] })}>${[['', 'Не повторять'], ['day', 'Каждый день'], ['week', 'По дням недели'], ['week2', 'Раз в две недели'], ['month', 'Каждый месяц'], ['year', 'Каждый год']].map(([v, n]) => html`<option value=${v} selected=${v === f.repeat}>${n}</option>`)}</select></label>`}
      ${f.repeat === 'week' && html`<div class="days" role="group" aria-label="Дни недели">${DAYS_SHORT.map((n, i) => html`<button type="button" aria-pressed=${f.days.includes(i)} aria-label=${DAYS[i]} onClick=${() => toggleDay(i)}>${n}</button>`)}</div>`}
      ${f.repeat && html`<label>Повторять до<input type="date" value=${f.until || ''} min=${f.date} onChange=${e => set({ until: e.target.value })} /></label>`}
      ${isHer() && html`<${Switch} label="Общее" hint="Он увидит это дело целиком и сможет его менять" on=${!!f.shared} onChange=${shared => set({ shared })} />`}
      <label>Заметка<${Grow} value=${f.note} placeholder="Адрес, ссылка, что взять с собой" onInput=${e => set({ note: e.target.value })} /></label>
      <div><span class="lab">Шаги</span><${Steps} items=${f.steps} onChange=${steps => set({ steps })} placeholder="Добавить шаг" /></div>
      <button type="submit" hidden></button>
    </form>
    ${ask && html`<${Ask} ...${ask} onClose=${() => setAsk(null)} />`}
  </${Sheet}>`;
}

// Быстрый просмотр дела с галочкой
export function ItemPeek({ id, occ }) {
  const it = get(id); if (!it) return null;
  const done = isDone(id, occ);
  const rep = { day: 'каждый день', week: 'по дням: ' + (it.days || []).map(d => DAYS_SHORT[d].toLowerCase()).join(', '), week2: 'раз в две недели', month: 'каждый месяц', year: 'каждый год' }[it.repeat];
  return html`<${Sheet} title=${it.title} onClose=${closeSheet} foot=${html`
      <button class="btn sq" aria-label="Дублировать" title="Дублировать" onClick=${() => openSheet('copy', { id, occ })}><${Icon} n="copy" size="20" /></button>
      <button class="btn" onClick=${() => openSheet('item', { id, occ })}><${Icon} n="pencil" size="18" />Изменить</button>
      <button class="btn main" onClick=${() => { finishItem(id, occ); closeSheet(); }}><${Icon} n=${done ? 'undo-2' : 'check'} size="18" />${done ? 'Вернуть' : 'Готово'}</button>`}>
    <ul class="facts">
      <li><${Icon} n="clock" size="19" />${occ ? niceRel(occ) : 'когда-нибудь'}${it.start != null && html`, ${hhmm(it.start)}–${hhmm(it.start + it.dur)}`}</li>
      ${rep && html`<li><${Icon} n="repeat" size="19" />${rep}</li>`}
      ${it.remind != null && html`<li><${Icon} n="bell" size="19" />${remindOptions(it.remind).find(r => r[0] === it.remind)[1].toLowerCase()}</li>`}
      ${it.shared && html`<li><${Icon} n="heart-handshake" size="19" />${it.by && it.by !== me() ? (isHer() ? 'общее, добавил он' : 'общее, добавила она') : 'общее'}</li>`}
    </ul>
    ${it.note && html`<p class="pre">${linkify(it.note)}</p>`}
    ${it.steps?.length > 0 && html`<${Steps} items=${it.steps} onChange=${steps => patch(id, { steps })} placeholder="Добавить шаг" />`}
  </${Sheet}>`;
}
export const linkify = t => t.split(/(https?:\/\/[^\s<>"]+)/g).map((x, i) => i % 2 ? html`<a href=${x} target="_blank" rel="noopener noreferrer">${x.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a>` : x);

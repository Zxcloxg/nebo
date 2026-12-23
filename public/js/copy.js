// Меню по долгому нажатию и копии дела на другие дни, у каждой своё время
import { html, useState, Sheet, Icon, cx } from './ui.js';
import { get, put, del, patch, uid, me, openSheet, closeSheet, toast, isDone, itemsOn } from './store.js';
import { today, add, diff, weekStart, parts, dow, DAYS_SHORT, DAYS, nice, niceRel, niceDur, hm, hhmm, fromHm, count, DAY_FORMS, MONTHS_OF } from './dates.js';
import { finishItem, moveItem } from './editor.js';
import { play } from './sound.js';

export function removeItem(id, occ) {
  const it = get(id); if (!it) return; play('del');
  if (!it.repeat) return del(id, 'Дело удалено');
  openSheet('ask', { title: 'Удалить повторяющееся дело?', options: [
    ['Только этот день', () => patch(id, { skips: [...(it.skips || []), occ] })],
    ['Этот и все следующие', () => occ <= it.date ? del(id, 'Дело удалено') : patch(id, { until: add(occ, -1) })],
    ['Всю серию', () => del(id, 'Серия удалена'), 'danger']] });
}
const clone = (it, date, start, dur) => {
  const { id, updated, ...d } = it, n = uid();
  put('item', n, { ...d, date, start, dur, repeat: '', days: [], skips: [], until: '', steps: (d.steps || []).map(s => ({ ...s, done: false })), by: me(), created: Date.now() });
  return n;
};
const added = (ids, text) => { play('add'); toast(text, 'Отменить', () => ids.forEach(i => del(i))); };

export function MenuSheet({ id, occ }) {
  const it = get(id); if (!it) return null;
  const done = isDone(id, occ), next = add(occ || today(), 1);
  const row = (icon, label, hint, fn, cls) => html`<li><button class=${cls} onClick=${() => { closeSheet(); fn(); }}><${Icon} n=${icon} size="22" /><span>${label}${hint && html`<small>${hint}</small>`}</span></button></li>`;
  return html`<${Sheet} title=${it.title} onClose=${closeSheet}><ul class="acts-list">
    ${row('copy', 'Дублировать', 'На любые дни, у каждой копии своё время', () => openSheet('copy', { id, occ }))}
    ${occ && row('calendar-days', `Дублировать на ${niceRel(next)}`, it.start != null ? `В то же время, ${hm(it.start)}` : '', () => added([clone(it, next, it.start, it.dur)], `Дублировано: ${niceRel(next)}`))}
    ${row(done ? 'undo-2' : 'check', done ? 'Вернуть в дела' : 'Готово', '', () => finishItem(id, occ))}
    ${row('pencil', 'Изменить', '', () => openSheet('item', { id, occ }))}
    ${row('trash-2', 'Удалить', '', () => removeItem(id, occ), 'bad')}</ul></${Sheet}>`;
}

export function CopySheet({ id, occ }) {
  const it = get(id), t = today(), [w, setW] = useState(() => weekStart(occ && occ > t ? occ : t)), [sel, setSel] = useState({});
  if (!it) return null;
  const timed = it.start != null, list = Object.keys(sel).sort(), days = Array.from({ length: 14 }, (_, i) => add(w, i)), a = parts(w), b = parts(add(w, 13));
  const tog = d => { play('tick'); setSel(s => { const { [d]: had, ...rest } = s; return had ? rest : { ...s, [d]: { start: it.start, dur: it.dur } }; }); };
  const upd = (d, p) => setSel(s => ({ ...s, [d]: { ...s[d], ...p } }));
  const save = () => { const ids = list.map(d => clone(it, d, sel[d].start, sel[d].dur)); closeSheet(); added(ids, `Дублировано на ${count(ids.length, DAY_FORMS)}`); };
  return html`<${Sheet} title="Дублировать" onClose=${closeSheet} foot=${html`<button class="btn main" disabled=${!list.length} onClick=${save}>${list.length ? `Дублировать на ${count(list.length, DAY_FORMS)}` : 'Выбери дни'}</button>`}>
    <p class="copy-t"><b>${it.title}</b>${timed && html`<span>${hm(it.start)}–${hm(it.start + it.dur)}, ${niceDur(it.dur)}</span>`}</p>
    <div class="copy-nav"><button class="round" aria-label="Раньше" onClick=${() => setW(add(w, -14))}><${Icon} n="chevron-left" /></button><b>${a.d} ${MONTHS_OF[a.m].slice(0, 3)} – ${b.d} ${MONTHS_OF[b.m].slice(0, 3)}</b><button class="round" aria-label="Позже" onClick=${() => setW(add(w, 14))}><${Icon} n="chevron-right" /></button></div>
    <div class="copy-g">${DAYS_SHORT.map(n => html`<small aria-hidden="true">${n}</small>`)}${days.map(d => html`<button aria-pressed=${!!sel[d]} aria-label=${`${DAYS[dow(d)]}, ${nice(d)}`} class=${cx(d === t && 'is-today', d < t && 'past')} onClick=${() => tog(d)}>${parts(d).d}<i class=${d === occ ? 'src' : itemsOn(d).length ? 'has' : ''}></i></button>`)}</div>
    ${list.length > 0 && html`<ul class="copy-l">${list.map(d => html`<li key=${d}><span>${DAYS_SHORT[dow(d)]}, ${parts(d).d} ${MONTHS_OF[parts(d).m].slice(0, 3)}</span>${timed && html`<span class="copy-time"><input type="time" aria-label=${`Начало, ${nice(d)}`} value=${hhmm(sel[d].start)} onChange=${e => e.target.value && upd(d, { start: fromHm(e.target.value) })} />–<input type="time" aria-label=${`Конец, ${nice(d)}`} value=${hhmm(sel[d].start + sel[d].dur)} onChange=${e => e.target.value && upd(d, { dur: ((fromHm(e.target.value) - sel[d].start + 1440) % 1440) || 1440 })} /></span>`}<button class="ghost" aria-label=${`Убрать ${nice(d)}`} onClick=${() => tog(d)}><${Icon} n="x" size="18" /></button></li>`)}</ul>`}
  </${Sheet}>`;
}

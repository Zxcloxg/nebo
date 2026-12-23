import { html, useRef, useLayoutEffect, Icon, holdable, cx } from './ui.js';
import { itemsOn, isDone, openSheet, settings, go, get, isHer } from './store.js';
import { today, add, dow, weekStart, DAYS, DAYS_SHORT, parts, MONTHS_OF, nice, nowMin } from './dates.js';
import { TimeGrid } from './grid.js';
import { goDay, mid } from './today.js';

export const weekTitle = w => { const a = parts(w), b = parts(add(w, 6)); return a.m === b.m ? `${a.d}–${b.d} ${MONTHS_OF[b.m]}` : `${a.d} ${MONTHS_OF[a.m].slice(0, 3)} – ${b.d} ${MONTHS_OF[b.m].slice(0, 3)}`; };

export function Week({ w, ours }) {
  const t = today(), days = [0, 1, 2, 3, 4, 5, 6].map(i => add(w, i)), ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current, cols = el.querySelectorAll('.week-head > div'), i = Math.max(0, days.indexOf(t));
    const first = days.includes(t) ? Math.max(0, Math.min(...days.flatMap(d => itemsOn(d)).filter(x => x.start != null).map(x => x.start), nowMin()) / 60 - settings().from) : 0;
    el.scrollLeft = cols[i].offsetLeft - 50; el.scrollTop = Math.max(0, first * 52 - 20);
  }, [w]);
  const to = d => go(`week${ours ? '-ours' : ''}-${d}`), keep = i => !ours || i.shared, max = isHer() ? 2 : 4;
  return html`<main class="week-page">
    <header class="top"><h1>${isHer() ? 'Неделя' : 'Наша неделя'}<span>${weekTitle(w)}</span></h1>
      <div class="pager">${w !== weekStart(t) && html`<button class="btn small" onClick=${() => go(ours ? 'week-ours' : 'week')}>Эта неделя</button>`}<button class="round" aria-label="Предыдущая неделя" onClick=${() => to(add(w, -7))}><${Icon} n="chevron-left" /></button><button class="round" aria-label="Следующая неделя" onClick=${() => to(add(w, 7))}><${Icon} n="chevron-right" /></button><button class="round main" aria-label="Новое дело" onClick=${() => openSheet('item', { init: { date: w === weekStart(t) ? t : w, ...(ours ? { shared: true } : {}) } })}><${Icon} n="plus" /></button></div></header>
    ${isHer() && html`<div class="seg" role="group" aria-label="Чьи дела"><button aria-pressed=${!ours} onClick=${() => go('week-' + w)}>Всё</button><button aria-pressed=${!!ours} onClick=${() => go('week-ours-' + w)}><${Icon} n="heart" size="15" />Общее</button></div>`}
    <div class="week-scroll" ref=${ref} tabindex="0" aria-label="Расписание недели">
      <div class="week-head"><i class="corner"></i>${days.map((d, i) => { const l = itemsOn(d).filter(x => x.start == null && keep(x)); return html`<div class=${cx(d === t && 'is-today')}>
        <button class="wd" onClick=${() => goDay(d)} aria-label=${`${DAYS[i]}, ${nice(d)}`}><small>${DAYS_SHORT[i]}</small><b>${parts(d).d}</b></button>
        ${l.slice(0, max).map(x => html`<button class=${cx('chip', 'c-' + x.color, isDone(x.id, d) && 'done')} ...${holdable(() => openSheet('menu', { id: x.id, occ: d }))} onClick=${() => openSheet('peek', { id: x.id, occ: d })}>${x.title}</button>`)}
        ${l.length > max && html`<button class="more-n" onClick=${() => goDay(d)}>ещё ${l.length - max}</button>`}</div>`; })}</div>
      <${TimeGrid} days=${days} hour=${52} week only=${ours} key=${w + (ours ? 'o' : '')} />
    </div></main>`;
}

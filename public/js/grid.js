// Лента времени: одна колонка на «Сегодня», семь на «Неделе». Фон и есть небо этих суток.
import { html, useRef, useEffect, useState, Icon, cx } from './ui.js';
import { itemsOn, isDone, openSheet, settings, place, S, isHer } from './store.js';
import { today, nowMin, hm, DAYS_SHORT, DAYS, parts, dow, nice } from './dates.js';
import { gradient, colorAt, lum, sunTimes, moonPhase, moonPath, altAt } from './sky.js';
import { blank, moveItem, defaultRemind } from './editor.js';

const skyCache = new Map();
export const sky = (d, from, to, p, dir) => { const k = [d, from, to, p.lat, p.lon, dir].join(); if (!skyCache.has(k)) { if (skyCache.size > 60) skyCache.clear(); skyCache.set(k, gradient(d, from, to, p, dir)); } return skyCache.get(k); };

// Раскладываем пересекающиеся дела по соседним дорожкам
export function lanes(items) {
  const out = []; let group = [], end = -1;
  const flush = () => { const n = Math.max(0, ...group.map(g => g.lane + 1)); group.forEach(g => { g.of = n; out.push(g); }); group = []; };
  for (const it of [...items].sort((a, b) => a.start - b.start || b.dur - a.dur)) {
    const e = it.start + Math.max(it.dur, 25);
    if (it.start >= end) { flush(); end = -1; }
    let lane = 0; while (group.some(g => g.lane === lane && g.end > it.start)) lane++;
    group.push({ it, lane, end: e }); end = Math.max(end, e);
  }
  flush(); return out;
}

export const SunMoon = ({ size = 34, date = today(), min = nowMin() }) => {
  const p = place(), up = altAt(date, min, p) > -1;
  return html`<svg class="orb" width=${size} height=${size} viewBox="-20 -20 40 40" aria-hidden="true">
    ${up ? html`<circle r="19" fill="#FFE08A" opacity=".45" /><circle r="13" fill="#FFC53D" />`
      : html`<circle r="14" fill="#58629F" /><path d=${moonPath(moonPhase(), 14)} fill="#FFF3CF" />`}</svg>`;
};

const STARS = Array.from({ length: 70 }, (_, i) => [(i * 137.508) % 100, (i * i * 7.31 + i * 23.7) % 1440, 0.8 + (i * 13 % 10) / 8]);

export function TimeGrid({ days, hour = 56, week, only }) {
  const cfg = settings(), p = place(), t = today(), now = nowMin();
  const per = days.map(d => itemsOn(d).filter(i => i.start != null && (!only || i.shared)));
  const flat = per.flat();
  const from = Math.min(cfg.from * 60, ...flat.map(i => Math.floor(i.start / 60) * 60));
  const to = Math.min(1440, Math.max(cfg.to * 60, ...flat.map(i => Math.ceil((i.start + i.dur) / 60) * 60)));
  const px = m => (m - from) / 60 * hour, H = px(to);
  const mid = days.includes(t) ? t : days[Math.floor(days.length / 2)];
  const ref = useRef(), drag = useRef(null), [ghost, setGhost] = useState(null);
  const st = useRef(); st.current = { days, from, to, hour };

  useEffect(() => {
    const el = ref.current; let hold, block = 0;
    const snap = v => Math.round(v / 15) * 15;
    const begin = () => { const d = drag.current; d.on = true; navigator.vibrate?.(10); el.classList.add('dragging'); move(d.last); };
    const move = e => {
      const d = drag.current, s = st.current; if (!d) return;
      const cols = [...el.querySelectorAll('.col')], dm = snap((e.clientY - d.y + (scroller()?.scrollTop ?? scrollY) - d.sc) / s.hour * 60);
      if (d.resize) d.pos = { ...d.pos, dur: Math.max(15, Math.min(1440 - d.start, d.dur + dm)) };
      else {
        const c = cols.findIndex(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
        d.pos = { id: d.id, date: s.days[c < 0 ? s.days.indexOf(d.pos.date) : c], start: Math.max(0, Math.min(1440 - 15, d.start + dm)), dur: d.dur };
      }
      setGhost({ ...d.pos, occ: d.occ });
    };
    const scroller = () => el.closest('.week-scroll');
    const down = e => {
      const ev = e.target.closest('.ev'); if (!ev || e.button) return;
      const start = +ev.dataset.start, dur = +ev.dataset.dur, resize = !!e.target.closest('.grip');
      drag.current = { id: ev.dataset.id, occ: ev.dataset.occ, x: e.clientX, y: e.clientY, sc: scroller()?.scrollTop ?? scrollY, start, dur, resize, last: e, touch: e.pointerType !== 'mouse', pos: { id: ev.dataset.id, date: ev.dataset.occ, start, dur } };
      if (resize) { e.preventDefault(); begin(); }
      else if (drag.current.touch) hold = setTimeout(() => drag.current && begin(), 350);
    };
    const onMove = e => {
      const d = drag.current; if (!d) return; d.last = e;
      if (!d.on) {
        const far = Math.hypot(e.clientX - d.x, e.clientY - d.y);
        if (d.touch ? far > 9 : far > 4) { if (d.touch) { clearTimeout(hold); drag.current = null; } else begin(); }
        return;
      }
      e.preventDefault(); move(e);
    };
    const end = e => {
      clearTimeout(hold); const d = drag.current; drag.current = null; el.classList.remove('dragging'); setGhost(null);
      if (!d?.on) return;
      block = Date.now();
      if (e.type === 'pointercancel') return;
      const q = d.pos;
      if (d.touch && !d.resize && q.date === d.occ && q.start === d.start) return openSheet('menu', { id: d.id, occ: d.occ });
      if (q.date !== d.occ || q.start !== d.start || q.dur !== d.dur) moveItem(d.id, d.occ, q.date, q.start, q.dur);
    };
    const tm = e => { if (drag.current?.on) e.preventDefault(); };
    const click = e => { if (Date.now() - block < 400) { e.stopPropagation(); e.preventDefault(); } };
    const menu = e => { const ev = e.target.closest('.ev'); if (!ev) return; e.preventDefault(); if (!drag.current && Date.now() - block > 1000) openSheet('menu', { id: ev.dataset.id, occ: ev.dataset.occ }); };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', onMove, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('click', click, true); el.addEventListener('contextmenu', menu);
    return () => { clearTimeout(hold); removeEventListener('pointermove', onMove); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
  }, []);

  const create = (d, e) => {
    if (e.target.closest('.ev')) return;
    const m = Math.floor((from + (e.clientY - e.currentTarget.getBoundingClientRect().top) / hour * 60) / 30) * 30;
    openSheet('item', { init: blank({ date: d, start: Math.min(m, 1410), remind: defaultRemind(m) }) });
  };
  const hours = []; for (let m = from; m <= to; m += 60) hours.push(m);
  const ink = m => lum(colorAt(mid, Math.min(m, 1439), p)) > 0.56 ? 'var(--navy)' : '#fff';
  const sun = sunTimes(mid, p), inside = m => m != null && m > from + 10 && m < to - 10 && !(days.includes(t) && Math.abs(m - now) < 15) && !flat.some(i => i.start < m + 12 && i.start + i.dur > m - 12);
  const stars = STARS.filter(([, m]) => m > from && m < to && altAt(mid, m, p) < -9);

  return html`<div class=${cx('grid', week && 'week')} ref=${ref} style=${`height:${H}px;background-image:${sky(mid, from, to, p)};--t:${days.indexOf(t)}`}>
    <svg class="stars" aria-hidden="true">${stars.map(([x, m, r]) => html`<circle cx=${x + '%'} cy=${px(m)} r=${r} />`)}</svg>
    <div class="hours" aria-hidden="true" style=${week ? `background-image:${sky(mid, from, to, p)}` : ''}>${hours.slice(0, -1).map(m => html`<span style=${`top:${px(m)}px;color:${ink(m)}`}>${days.includes(t) && Math.abs(m - now) < 22 ? '' : hm(m)}</span>`)}</div>
    ${!week && inside(sun.rise) && html`<span class="edge" style=${`top:${px(sun.rise)}px;color:${ink(sun.rise)}`}>Рассвет ${hm(sun.rise)}</span>`}
    ${!week && inside(sun.set) && html`<span class="edge" style=${`top:${px(sun.set)}px;color:${ink(sun.set)}`}>Закат ${hm(sun.set)}</span>`}
    ${days.map((d, i) => html`<div class=${cx('col', d === t && 'now')} key=${d} style=${`--line:${hour}px;--i:${i}`} onClick=${e => create(d, e)}>
      ${d === t && now >= from && now <= to && html`<div class="nowline" style=${`top:${px(now)}px;color:${ink(now)}`} />`}
      ${lanes(per[i]).map(l => html`<${Ev} key=${l.it.id} ...${l} d=${d} px=${px} week=${week} lifted=${ghost?.id === l.it.id && ghost.occ === d} />`)}
      ${ghost?.date === d && (() => { const it = flat.find(x => x.id === ghost.id); return it && html`<${Ev} key="ghost" it=${{ ...it, start: ghost.start, dur: ghost.dur }} lane=${0} of=${1} d=${d} px=${px} week=${week} ghost />`; })()}
    </div>`)}
    ${days.includes(t) && now >= from && now <= to && html`<div class="noworb" style=${`top:${px(now)}px`}><${SunMoon} size=${week ? 30 : 38} /></div>`}
  </div>`;
}

const Ev = ({ it, lane, of, d, px, week, ghost, lifted }) => {
  const done = isDone(it.id, d), h = Math.max(px(it.start + it.dur) - px(it.start), 26);
  const time = `${hm(it.start)}–${hm(it.start + it.dur)}`;
  return html`<button class=${cx('ev', 'c-' + it.color, done && 'done', ghost && 'ghost', lifted && 'lifted', h < 44 ? 'low' : h < 62 && 'mid', of > 1 && 'slim')} data-id=${it.id} data-occ=${d} data-start=${it.start} data-dur=${it.dur}
    style=${`top:${px(it.start)}px;height:${h - 2}px;--l:${lane};--n:${of}`} aria-label=${`${it.title}, ${nice(d)}, ${time}${done ? ', готово' : ''}`} onClick=${() => openSheet('peek', { id: it.id, occ: d })}>
    <b>${it.shared && isHer() && html`<${Icon} n="heart" size="13" />`}${it.title}</b><span>${ghost || (!week && !(of > 1 && h < 44)) ? time : hm(it.start)}${!week && it.repeat && !ghost ? html` <${Icon} n="repeat" size="13" />` : ''}</span>${h >= 40 && html`<i class="grip"></i>`}</button>`;
};

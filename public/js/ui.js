import { h, html, render, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../vendor/preact.js';
import icons from './icons.js';
import { burst, play } from './sound.js';
export { h, html, render, useState, useEffect, useLayoutEffect, useRef, useMemo };

export const COLORS = { dawn: 'Рассвет', noon: 'Полдень', sun: 'Солнце', meadow: 'Луг', sunset: 'Закат', dusk: 'Сумерки' };
export const cx = (...a) => a.filter(Boolean).join(' ');
export const Icon = ({ n, size = 22 }) => html`<svg class="i" data-n=${n} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: icons[n] || '' }} />`;

// Долгое нажатие (на компьютере правая кнопка). Клик после него не срабатывает.
let press = null, held = 0, fired = false;
export const holdable = fn => ({
  onPointerDown: e => { fired = false; if (e.button || e.pointerType === 'mouse') return; clearTimeout(press?.t); press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { press = null; fired = true; held = Date.now(); navigator.vibrate?.(10); fn(); }, 450) }; },
  onPointerMove: e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) { clearTimeout(press.t); press = null; } },
  onPointerUp: () => { clearTimeout(press?.t); press = null; if (fired) { fired = false; held = Date.now(); } }, onPointerCancel: () => { clearTimeout(press?.t); press = null; },
  onClickCapture: e => { if (Date.now() - held < 500) { e.stopPropagation(); e.preventDefault(); } },
  onContextMenu: e => { e.preventDefault(); if (!press && Date.now() - held > 1500) fn(); },
});

const stack = [];
export function Sheet({ title, onClose, children, foot, wide, full }) {
  const ref = useRef(), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement, me = {}; stack.push(me);
    const key = e => {
      if (stack.at(-1) !== me) return;
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.key === 'Tab') {
        const f = [...ref.current.querySelectorAll('button,input,select,textarea,a[href]')].filter(x => !x.disabled && x.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    addEventListener('keydown', key);
    document.documentElement.classList.add('locked');
    if (!ref.current.contains(document.activeElement)) ref.current.focus({ preventScroll: true });
    return () => { removeEventListener('keydown', key); stack.splice(stack.indexOf(me), 1); if (!stack.length) document.documentElement.classList.remove('locked'); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return html`<div class="veil" onPointerDown=${e => e.target === e.currentTarget && close.current()}>
    <section class=${cx('sheet', wide && 'wide', full && 'full')} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${ref}>
      <header><h2>${title}</h2><button class="round" onClick=${onClose} aria-label="Закрыть"><${Icon} n="x" /></button></header>
      <div class="sheet-body">${children}</div>
      ${foot && html`<footer>${foot}</footer>`}
    </section></div>`;
}
export const Ask = ({ title, text, options, onClose }) => html`<${Sheet} title=${title} onClose=${onClose}>
  ${text && html`<p class="soft">${text}</p>`}
  <div class="stack">${options.map(([label, fn, kind]) => html`<button class=${cx('btn', kind)} onClick=${() => { onClose(); fn(); }}>${label}</button>`)}</div></${Sheet}>`;

export const Switch = ({ on, onChange, label, hint, disabled }) => html`<label class="switch"><span>${label}${hint && html`<small>${hint}</small>`}</span>
  <input type="checkbox" role="switch" checked=${on} disabled=${disabled} onChange=${e => { play('tick'); onChange(e.target.checked); }} /></label>`;
export const Swatches = ({ value, onChange }) => html`<div class="swatches" role="radiogroup" aria-label="Цвет">${Object.entries(COLORS).map(([k, n]) =>
  html`<button type="button" role="radio" aria-checked=${value === k} aria-label=${n} title=${n} class=${'c-' + k} onClick=${() => onChange(k)}>${value === k && html`<${Icon} n="check" size="18" />`}</button>`)}</div>`;
export const Check = ({ on, onClick, label }) => html`<button type="button" class=${cx('check', on && 'on')} role="checkbox" aria-checked=${!!on} aria-label=${label} onClick=${e => { e.stopPropagation(); if (!on) burst(e.currentTarget); onClick(); }}><${Icon} n="check" size="15" /></button>`;
export function Grow({ value, onInput, ...p }) {
  const r = useRef();
  useLayoutEffect(() => { const e = r.current; e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px'; }, [value]);
  return html`<textarea ref=${r} rows="1" value=${value} onInput=${onInput} ...${p} />`;
}
// Список с галочками: шаги дела и чек-лист заметки
export function Steps({ items, onChange, placeholder }) {
  const [t, setT] = useState('');
  const addIt = () => { if (t.trim()) { onChange([...items, { t: t.trim(), done: false }]); setT(''); } };
  const upd = (i, p) => onChange(items.map((x, j) => j === i ? { ...x, ...p } : x));
  return html`<div class="steps">${items.map((x, i) => html`<div class=${cx('step', x.done && 'done')} key=${i}>
      <${Check} on=${x.done} label=${x.t} onClick=${() => { play(x.done ? 'undone' : 'done'); upd(i, { done: !x.done }); }} />
      <input value=${x.t} aria-label="Пункт" onInput=${e => upd(i, { t: e.target.value })} />
      <button type="button" class="ghost" aria-label="Убрать пункт" onClick=${() => onChange(items.filter((_, j) => j !== i))}><${Icon} n="x" size="16" /></button></div>`)}
    <div class="step new"><${Icon} n="plus" size="18" /><input value=${t} placeholder=${placeholder} aria-label=${placeholder} onInput=${e => setT(e.target.value)} onBlur=${addIt} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); addIt(); } }} /></div></div>`;
}

// ── погода настроения ──
export const MOODS = { clear: 'Ясно', rainbow: 'Радуга', clouds: 'Облачно', fog: 'Туман', rain: 'Дождь', storm: 'Гроза' };
const cloud = (y = 0, f = '#fff') => html`<path transform=${`translate(0 ${y})`} fill=${f} d="M14 34h21a8 8 0 0 0 1.2-15.9A11 11 0 0 0 15.3 16 9 9 0 0 0 14 34Z" />`;
const ART = {
  clear: () => html`<circle cx="24" cy="24" r="17" fill="#FFE39A" opacity=".5" /><circle cx="24" cy="24" r="11" fill="#FFC53D" />`,
  rainbow: () => html`${['#F58FA8', '#FFC53D', '#7FD0A6', '#7DB8F5'].map((c, i) => html`<path d=${`M${6 + i * 3.6} 33a${18 - i * 3.6} ${18 - i * 3.6} 0 0 1 ${36 - i * 7.2} 0`} fill="none" stroke=${c} stroke-width="3.7" />`)}<g transform="translate(-4 17) scale(.55)">${cloud()}</g><g transform="translate(26 17) scale(.55)">${cloud()}</g>`,
  clouds: () => html`<circle cx="33" cy="15" r="8" fill="#FFC53D" />${cloud(3)}`,
  fog: () => html`${[14, 21, 28, 35].map((y, i) => html`<path d=${`M${[13, 7, 11, 16][i]} ${y}h${[20, 32, 27, 18][i]}`} stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=${1 - i * 0.14} />`)}`,
  rain: () => html`${cloud(-6)}${[17, 25, 33].map((x, i) => html`<path d=${`M${x} ${33 + i % 2 * 2}l-2.5 7`} stroke="#E2F0FF" stroke-width="3" stroke-linecap="round" />`)}`,
  storm: () => html`${cloud(-6, '#D9D5F2')}<path d="M26 26l-7 10h5l-2 8 9-11h-5.500l3-7Z" fill="#FFC53D" />`,
};
export const MoodArt = ({ m, size = 48 }) => html`<svg width=${size} height=${size} viewBox="0 0 48 48" aria-hidden="true">${ART[m]?.()}</svg>`;

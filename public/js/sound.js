// Звуки синтезируются на месте, без файлов.
import { settings } from './store.js';
export const SETS = { bells: 'Колокольчики', drops: 'Капли', wood: 'Деревяшки', box: 'Шкатулка' };
const SONGS = { // [полутон от до, секунда, громкость]
  done: [[7, 0], [12, 0.09]], undone: [[7, 0, 0.5], [2, 0.09, 0.5]], add: [[4, 0, 0.7], [9, 0.07, 0.7]], del: [[0, 0, 0.6], [-5, 0.09, 0.6]],
  all: [[0, 0], [4, 0.09], [7, 0.18], [12, 0.27], [16, 0.36], [19, 0.5]], habit: [[4, 0], [9, 0.07], [16, 0.14, 0.7]], habitOff: [[4, 0, 0.5]],
  vote: [[9, 0], [16, 0.1]], tick: [[12, 0, 0.35]], pick: [[0, 0], [7, 0.1], [12, 0.2], [19, 0.32]], save: [[5, 0, 0.7], [12, 0.08, 0.7]],
  letter: [[12, 0], [16, 0.16], [19, 0.32], [24, 0.48], [19, 0.7, 0.6], [28, 0.86, 0.7]], start: [[0, 0], [7, 0.16]], finish: [[12, 0], [7, 0.28], [4, 0.56], [0, 0.84], [12, 1.2]],
  clear: [[0, 0], [4, 0.05], [7, 0.1], [12, 0.2]], rainbow: [[0, 0], [2, 0.07], [4, 0.14], [7, 0.21], [9, 0.28], [12, 0.35]], clouds: [[0, 0], [5, 0.08], [9, 0.16]], fog: [[2, 0, 0.7], [9, 0.18, 0.6]], rain: [[14, 0, 0.6], [9, 0.09, 0.6], [12, 0.18, 0.6], [7, 0.27, 0.6]], storm: [[-12, 0], [-5, 0.06], [0, 0.14, 0.8]],
};
let ctx, out;
function boot() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  if (!ctx) {
    ctx = new AC(); out = ctx.createGain();
    const echo = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), soft = ctx.createBiquadFilter();
    echo.delayTime.value = 0.17; fb.gain.value = 0.28; wet.gain.value = 0.22; soft.type = 'lowpass'; soft.frequency.value = 2600;
    out.connect(ctx.destination); out.connect(echo); echo.connect(soft); soft.connect(fb); fb.connect(echo); soft.connect(wet); wet.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return true;
}
// Телефон разрешает звук только после касания
addEventListener('pointerdown', () => settings().sound && boot(), { capture: true, passive: true });

function tone(f, t, len, vol, type = 'sine', to) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.45);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
const VOICE = {
  bells: (f, t, v) => { tone(f, t, 1.1, 0.24 * v); tone(f * 2.76, t, 0.55, 0.07 * v); tone(f * 5.4, t, 0.22, 0.025 * v); },
  drops: (f, t, v) => tone(f * 0.8, t, 0.2, 0.32 * v, 'sine', f * 1.7),
  wood: (f, t, v) => { tone(f, t, 0.3, 0.32 * v); tone(f * 3.93, t, 0.07, 0.1 * v); },
  box: (f, t, v) => { tone(f * 2, t, 0.8, 0.26 * v, 'triangle'); tone(f * 6.02, t, 0.25, 0.05 * v); },
};
export function play(name, set) {
  const s = settings(); if (!s.sound && !set) return;
  try {
    if (!SONGS[name] || !boot()) return;
    out.gain.value = s.volume;
    const t0 = ctx.currentTime + 0.01;
    for (const [n, at, v = 1] of SONGS[name]) VOICE[set || s.soundSet]?.(523.25 * 2 ** (n / 12), t0 + at, v);
  } catch {}
}
// Лучики вокруг галочки
export function burst(el) {
  if (!el?.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, R = r.width / 2;
  for (let i = 0; i < 9; i++) {
    const d = document.createElement('i'), a = i / 9 * 360; d.className = 'ray'; d.style.cssText = `left:${x}px;top:${y}px`; document.body.append(d);
    d.animate([{ transform: `rotate(${a}deg) translateY(${-R}px) scaleY(.3)`, opacity: 1 }, { transform: `rotate(${a}deg) translateY(${-R - 17}px) scaleY(1)`, opacity: 1, offset: 0.6 }, { transform: `rotate(${a}deg) translateY(${-R - 23}px) scaleY(.1)`, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => d.remove();
  }
}

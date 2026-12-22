// Положение солнца, цвет неба и фаза луны.
const R = Math.PI / 180;

// Высота солнца в градусах для момента времени и места.
export function altitude(ms, lat, lon) {
  const n = ms / 864e5 - 10957.5;
  const L = (280.46 + 0.9856474 * n) * R, g = (357.528 + 0.9856003 * n) * R;
  const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = 23.439 * R;
  const dec = Math.asin(Math.sin(e) * Math.sin(lam));
  const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam));
  const H = (280.46061837 + 360.98564736629 * n + lon) * R - ra;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(H)) / R;
}

const MORNING = [[-18, '1B2452'], [-10, '3A3F84'], [-5, '8A74B8'], [-1, 'E89DB6'], [3, 'FCCDBB'], [9, 'CFE3F7'], [20, 'A3CFF6'], [50, '86BFF2']];
const EVENING = [[-18, '1B2452'], [-13, '2F3580'], [-8, '6C5CAA'], [-4, 'C686B4'], [0, 'FFA98F'], [4, 'FFD0AE'], [6.5, 'EFD3E2'], [9, 'CBE0F6'], [20, 'A3CFF6'], [50, '86BFF2']];
const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => hex(rgb(a.replace('#', '')).map((v, i) => v + (rgb(b.replace('#', ''))[i] - v) * t));
export const lum = h => { const [r, g, b] = rgb(h.replace('#', '')); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };

export function skyColor(alt, rising) {
  const s = rising ? MORNING : EVENING;
  if (alt <= s[0][0]) return '#' + s[0][1];
  for (let i = 1; i < s.length; i++) if (alt <= s[i][0])
    return mix(s[i - 1][1], s[i][1], (alt - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
  return '#' + s.at(-1)[1];
}

const at = (date, min) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 0, min).getTime(); };
export const altAt = (date, min, p) => altitude(at(date, min), p.lat, p.lon);
export const colorAt = (date, min, p) => skyColor(altAt(date, min, p), altAt(date, min + 5, p) > altAt(date, min, p));

export function gradient(date, from, to, p, dir = 'to bottom') {
  const n = Math.max(12, Math.round((to - from) / 30)), stops = [];
  for (let i = 0; i <= n; i++) stops.push(`${colorAt(date, from + (to - from) * i / n, p)} ${(i / n * 100).toFixed(1)}%`);
  return `linear-gradient(${dir}, ${stops.join(', ')})`;
}

export function sunTimes(date, p) {
  let rise = null, set = null, prev = altAt(date, 0, p) + 0.833;
  for (let m = 4; m <= 1440; m += 4) {
    const cur = altAt(date, m, p) + 0.833;
    if (prev < 0 && cur >= 0) rise = Math.round(m - 4 * cur / (cur - prev));
    if (prev >= 0 && cur < 0) set = Math.round(m - 4 * cur / (cur - prev));
    prev = cur;
  }
  return { rise, set };
}

// 0 новолуние, 0.5 полнолуние
export const moonPhase = (ms = Date.now()) => ((((ms - 947182440000) / 864e5 / 29.530588853) % 1) + 1) % 1;
export function moonPath(ph, r) {
  const k = Math.cos(ph * 2 * Math.PI) * r, right = ph < 0.5;
  return `M0 ${-r}A${r} ${r} 0 0 ${right ? 1 : 0} 0 ${r}A${Math.abs(k)} ${r} 0 0 ${(k > 0) === right ? 0 : 1} 0 ${-r}Z`;
}

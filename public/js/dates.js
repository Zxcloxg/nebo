// Даты храним строками 'YYYY-MM-DD', время в минутах от полуночи.
export const MONTHS_OF = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
export const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export const DAYS = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
export const DAYS_SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const pad = n => String(n).padStart(2, '0');
const utc = s => new Date(s + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);

export const ymd = (y, m, d) => iso(new Date(Date.UTC(y, m, d)));
export const parts = s => { const [y, m, d] = s.split('-').map(Number); return { y, m: m - 1, d }; };
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export const add = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const dow = s => (utc(s).getUTCDay() + 6) % 7; // 0 = понедельник
export const weekStart = s => add(s, -dow(s));
export const monthLen = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
export const hm = m => `${Math.floor(m / 60) % 24}:${pad(m % 60)}`;
export const hhmm = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const fromHm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const plural = (n, [one, few, many]) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};
export const count = (n, forms) => `${n} ${plural(n, forms)}`;
export const DAY_FORMS = ['день', 'дня', 'дней'];
export const nice = s => { const p = parts(s); return `${p.d} ${MONTHS_OF[p.m]}`; };
export const niceY = s => nice(s) + (s.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + s.slice(0, 4));
export const niceRel = (s, t = today()) => {
  const n = diff(t, s);
  if (n === 0) return 'сегодня';
  if (n === 1) return 'завтра';
  if (n === -1) return 'вчера';
  return `${DAYS_SHORT[dow(s)].toLowerCase()}, ${nice(s)}`;
};
// Длительность словами: «8 ч», «1 ч 20 мин», «1:20», «1,5», «90». Без единиц до 12 считаем часами.
export function parseDur(text) {
  const s = text.trim().toLowerCase().replace(',', '.'); let m, v = null;
  if (s === 'полчаса') v = 30;
  else if (/^полтора/.test(s)) v = 90;
  else if ((m = s.match(/^(\d{1,2}):(\d{2})$/))) v = +m[1] * 60 + +m[2];
  else if ((m = s.match(/^(\d+(?:\.\d+)?)\s*ч[а-я]*\.?(?:\s*(\d{1,2})\s*(?:м[а-я]*\.?)?)?$/))) v = +m[1] * 60 + +(m[2] || 0);
  else if ((m = s.match(/^(\d+)\s*м[а-я]*\.?$/))) v = +m[1];
  else if (/^\d+(\.\d+)?$/.test(s)) v = +s <= 12 ? +s * 60 : +s;
  return v != null && Math.round(v) >= 5 && v <= 1440 ? Math.round(v) : null;
}
export const niceDur = m => {
  const h = Math.floor(m / 60), r = m % 60;
  return [h && `${h} ч`, r && `${r} мин`].filter(Boolean).join(' ') || '0 мин';
};

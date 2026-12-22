// Повторы и напоминания. Файл общий для сайта и сервера.
import { add, diff, dow, parts, monthLen, plural } from './dates.js';

export function occurs(it, d) {
  if (!it.date || d < it.date) return false;
  if (it.skips?.includes(d)) return false;
  if (d === it.date) return true;
  if (!it.repeat || (it.until && d > it.until)) return false;
  switch (it.repeat) {
    case 'day': return true;
    case 'week': return (it.days?.length ? it.days : [dow(it.date)]).includes(dow(d));
    case 'week2': return diff(it.date, d) % 14 === 0;
    case 'month': {
      const a = parts(it.date), b = parts(d);
      return b.d === Math.min(a.d, monthLen(b.y, b.m));
    }
    case 'year': return it.date.slice(5) === d.slice(5);
  }
  return false;
}

// Сдвиг всей серии, когда одно из повторений перенесли на другой день.
export function shiftSeries(it, delta) {
  if (!delta) return it;
  return {
    ...it,
    date: add(it.date, delta),
    until: it.until ? add(it.until, delta) : it.until,
    skips: (it.skips || []).map(s => add(s, delta)),
    days: (it.days || []).map(x => (((x + delta) % 7) + 7) % 7).sort(),
  };
}

// Для недельного повтора первый день серии должен попадать на выбранные дни.
export function normalize(it) {
  if (it.repeat !== 'week') return it;
  const days = it.days?.length ? it.days : [dow(it.date)];
  let date = it.date;
  while (!days.includes(dow(date))) date = add(date, 1);
  return { ...it, days, date };
}

// Какие напоминания пора отправить: now = {date, min}, окно в минутах на случай задержки.
export function dueReminders(items, now, windowMin = 10) {
  const out = [];
  for (const { id, data: it } of items) {
    if (it.remind == null || it.start == null || !it.date) continue;
    for (const shift of [-1, 0, 1]) {
      const d = add(now.date, shift);
      if (!occurs(it, d)) continue;
      const at = shift * 1440 + it.start - it.remind;
      if (at <= now.min && at > now.min - windowMin) out.push({ id, date: d, it });
    }
  }
  return out;
}

export const nextYearly = (d, t) => {
  let s = t.slice(0, 4) + d.slice(4);
  const fix = x => x.endsWith('02-29') && monthLen(+x.slice(0, 4), 1) < 29 ? x.slice(0, 4) + '-02-28' : x;
  s = fix(s);
  return s >= t ? s : fix(String(+t.slice(0, 4) + 1) + d.slice(4));
};

// Круглые даты пары: каждые 100 дней до тысячи, потом каждые 500, и годовщины
export function milestone(since, d) {
  const n = diff(since, d); if (n <= 0) return null;
  const y = +d.slice(0, 4) - +since.slice(0, 4);
  if (y > 0 && nextYearly(since, d) === d) return `${y} ${plural(y, ['год', 'года', 'лет'])}`;
  return n % (n <= 1000 ? 100 : 500) === 0 ? `${n} ${plural(n, ['день', 'дня', 'дней'])}` : null;
}
export function nextMilestone(since, t) { for (let i = 1; i < 400; i++) { const m = milestone(since, add(t, i)); if (m) return { date: add(t, i), n: i, text: m }; } return null; }

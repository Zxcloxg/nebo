// Быстрый ввод: «завтра в 15 маникюр на час, напомни за 30 минут».
import { add, dow, ymd, parts, weekStart, today as todayStr, nowMin } from './dates.js';

const A = '(?<![а-яёa-z0-9])', Z = '(?![а-яёa-z0-9])';
const WD = ['понедельник(?:ам)?', 'вторник(?:ам)?', 'сред(?:а|у|ам)', 'четверг(?:ам)?', 'пятниц(?:а|у|ам)', 'суббот(?:а|у|ам)', 'воскресень(?:е|ям)'];
const WS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const WDAY = `(?:${WD.join('|')}|${WS.join('|')})`;
const MON = ['январ', 'феврал', 'март', 'апрел', 'ма[яй]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
const wdIndex = s => { const i = WD.findIndex(r => new RegExp(`^${r}$`, 'i').test(s)); return i >= 0 ? i : WS.indexOf(s.toLowerCase()); };
const NUM = { один: 1, одну: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5 };
const num = s => s == null ? 1 : NUM[s.toLowerCase()] ?? +s;
const N = '(\\d+|один|одну|два|две|три|четыре|пять)';

export function parseQuick(text, base = todayStr(), now = nowMin(), todayDate = todayStr()) {
  let s = ` ${text} `;
  const r = { title: '', date: base, start: null, dur: 60, repeat: '', days: [], remind: undefined };
  let hasDate = false;
  const take = (re, fn) => {
    const m = s.match(new RegExp(A + re + Z, 'i'));
    if (!m || fn(m) === false) return false;
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return true;
  };
  const span = (n, unit) => /^(ч|час)/i.test(unit || '') ? n * 60 : /^(д|сут)/i.test(unit || '') ? n * 1440 : n;

  // напоминание
  take('напомни(?:ть)?\\s+за\\s+(?:(полчаса|полтора часа|час|сутки|день)|' + N + '\\s*(минут[а-яё]*|мин|м|час[а-яё]*|ч|дн[а-яё]*|день))', m => {
    r.remind = m[1] ? { полчаса: 30, 'полтора часа': 90, час: 60, сутки: 1440, день: 1440 }[m[1].toLowerCase()] : Math.min(1440, span(num(m[2]), m[3]));
  }) || take('напомни(?:ть)?', () => { r.remind = 0; });

  // повтор
  take('(?:каждый день|ежедневно)', () => { r.repeat = 'day'; })
    || take('(?:по будням|каждый будний день)', () => { r.repeat = 'week'; r.days = [0, 1, 2, 3, 4]; })
    || take('по выходным', () => { r.repeat = 'week'; r.days = [5, 6]; })
    || take(`(?:по|кажд(?:ый|ую|ое))\\s+(${WDAY}(?:\\s*(?:,|и)\\s*${WDAY})*)`, m => {
      r.repeat = 'week';
      r.days = [...new Set(m[1].split(/\s*(?:,|\sи\s)\s*/i).map(x => wdIndex(x.trim())))].filter(x => x >= 0).sort();
    })
    || take('(?:раз в две недели|каждые две недели|каждые 2 недели)', () => { r.repeat = 'week2'; })
    || take('(?:каждую неделю|еженедельно)', () => { r.repeat = 'week'; })
    || take('(?:каждый месяц|ежемесячно)', () => { r.repeat = 'month'; })
    || take('(?:каждый год|ежегодно)', () => { r.repeat = 'year'; });

  // дата
  const set = d => { r.date = d; hasDate = true; };
  take('(?:когда-нибудь|когда нибудь)', () => { r.date = null; hasDate = true; })
    || take('послезавтра', () => set(add(todayDate, 2)))
    || take('завтра', () => set(add(todayDate, 1)))
    || take('сегодня', () => set(todayDate))
    || take(`через\\s+(?:${N}\\s+)?(день|дня|дней|недел[юи]|недель|месяц[а-я]*)`, m => {
      const n = num(m[1]);
      if (/^мес/i.test(m[2])) { const p = parts(todayDate); set(ymd(p.y, p.m + n, p.d)); }
      else set(add(todayDate, n * (/^нед/i.test(m[2]) ? 7 : 1)));
    })
    || take(`(?:во?\\s+)?(\\d{1,2})\\s+(${MON.join('|')})[а-яё]*(?:\\s+(\\d{4}))?`, m => {
      const mi = MON.findIndex(x => new RegExp('^' + x, 'i').test(m[2]));
      return setMD(+m[1], mi, m[3]);
    })
    || take('(?<!в )(\\d{1,2})\\.(\\d{2})(?:\\.(\\d{2,4}))?', m => setMD(+m[1], +m[2] - 1, m[3]))
    || take(`(?:во?\\s+)?(эт(?:от|у|о)\\s+|следующ(?:ий|ую|ее)\\s+)?(${WDAY})`, m => {
      const w = wdIndex(m[2]), next = /^след/i.test(m[1] || '');
      if (next) return set(add(weekStart(todayDate), 7 + w));
      const n = (w - dow(todayDate) + 7) % 7;
      set(add(todayDate, n || (m[1] ? 0 : 7)));
    });
  function setMD(d, m, y) {
    if (m < 0 || m > 11 || d < 1 || d > 31) return false;
    const yr = y ? (y.length === 2 ? 2000 + +y : +y) : parts(todayDate).y;
    let v = ymd(yr, m, d);
    if (!y && v < todayDate) v = ymd(yr + 1, m, d);
    set(v);
  }

  // длительность
  let hasDur = false;
  const dur = v => { r.dur = Math.max(5, Math.min(1440, v)); hasDur = true; };
  take('на\\s+(\\d+)\\s*(?:час[а-яё]*|ч)\\s+(\\d{1,2})\\s*(?:минут[а-яё]*|мин)', m => dur(+m[1] * 60 + +m[2])) || take('на\\s+полчаса', () => dur(30)) || take('на\\s+полтора\\s+часа', () => dur(90))
    || take('на\\s+(?:(\\d+)\\s*)?(час[а-яё]*|ч|минут[а-яё]*|мин)', m => dur(span(m[1] ? +m[1] : 1, m[2])));

  // время
  const clock = (h, m, part) => {
    h = +h; m = +(m || 0);
    if (h > 24 || m > 59) return null;
    const p = (part || '').toLowerCase();
    if (/^(дня|веч)/.test(p) && h < 12) h += 12;
    else if (/^ноч/.test(p) && h === 12) h = 0;
    else if (!p && h >= 1 && h <= (m ? 5 : 6)) h += 12; // «в 3» почти всегда значит 15:00
    return (h % 24) * 60 + m;
  };
  let explicit = false;
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?', P = '(?:\\s+(утра|дня|вечера|ночи))?';
  const range = (a, b) => {
    if (a == null || b == null) return false;
    if (b <= a && b + 720 > a && b + 720 < 1440) b += 720;
    r.start = a; dur(b > a ? b - a : b + 1440 - a); explicit = true;
  };
  const at = (m, need) => {
    if (need && !m[2] && !m[3] && !m[4]) return false;
    const v = clock(m[1], m[2], m[4] || (m[2] && m[1].length === 2 ? 'утра' : ''));
    if (v == null) return false;
    r.start = v; explicit = true;
  };
  const H = `\\s+${T}(?:\\s*(час[а-яё]*|ч))?${P}`;
  take(`с\\s+${T}${P}\\s+до\\s+${T}${P}`, m => range(clock(m[1], m[2], m[3]), clock(m[4], m[5], m[6])))
    || take('(?:в\\s+)?(\\d{1,2}):(\\d{2})\\s*[-–]\\s*(\\d{1,2}):(\\d{2})', m => range(clock(m[1], m[2], 'утра'), clock(m[3], m[4], 'утра')))
    || take('в' + H, m => at(m)) || take('(?:к|на)' + H, m => at(m, true))
    || take('(\\d{1,2}):(\\d{2})', m => { const v = clock(m[1], m[2], 'утра'); if (v == null) return false; r.start = v; explicit = true; })
    || take('в\\s+полдень', () => { r.start = 720; }) || take('в\\s+полночь', () => { r.start = 0; })
    || take('утром', () => { r.start = 540; }) || take('вечером', () => { r.start = 1140; });

  if (r.start == null && hasDur) hasDur = false;
  if (explicit && !hasDate && !r.repeat && base === todayDate && r.start <= now) r.date = add(todayDate, 1);
  if (r.repeat === 'week' && r.date) {
    if (!r.days.length) r.days = [dow(r.date)];
    while (!r.days.includes(dow(r.date))) r.date = add(r.date, 1);
  }
  if (!r.date) { r.start = null; r.repeat = ''; r.days = []; }

  const t = s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '').replace(/,\s*,/g, ',');
  r.title = t.charAt(0).toUpperCase() + t.slice(1);
  return r;
}

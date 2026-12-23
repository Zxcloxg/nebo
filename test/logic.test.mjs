import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick } from '../public/js/parse.js';
import { occurs, dueReminders, shiftSeries, normalize, nextYearly, milestone, nextMilestone } from '../public/js/recur.js';
import { parseDur } from '../public/js/dates.js';
import { sunTimes, moonPhase, altitude } from '../public/js/sky.js';

const T = '2026-12-22'; // вторник
const p = (s, now = 600, base = T) => parseQuick(s, base, now, T);
const eq = (s, want, now) => { const r = p(s, now); for (const k in want) assert.deepEqual(r[k], want[k], `${s}: ${k} = ${JSON.stringify(r[k])}`); };

test('быстрый ввод', () => {
  eq('завтра в 15 маникюр на час, напомни за 30 минут', { title: 'Маникюр', date: '2026-12-23', start: 900, dur: 60, remind: 30 });
  eq('купить молоко', { title: 'Купить молоко', date: T, start: null, remind: undefined });
  eq('йога по вторникам и четвергам в 7 вечера', { title: 'Йога', repeat: 'week', days: [1, 3], start: 1140, date: T });
  eq('в пятницу кино с 19 до 21:30', { title: 'Кино', date: '2026-12-25', start: 1140, dur: 150 });
  eq('обед с 1 до 2', { title: 'Обед', start: 780, dur: 60 });
  eq('31 декабря в 23:00 шампанское', { title: 'Шампанское', date: '2026-12-31', start: 1380 });
  eq('5 января врач в 9:30', { title: 'Врач', date: '2027-01-05', start: 570 });
  eq('14.02 ужин', { title: 'Ужин', date: '2027-02-14', start: null });
  eq('через 3 дня сдать отчёт', { title: 'Сдать отчёт', date: '2026-12-25', start: null });
  eq('встреча в 3 дня', { title: 'Встреча', start: 900 });
  eq('позвонить маме каждый день в 20:15', { title: 'Позвонить маме', repeat: 'day', start: 1215 });
  eq('каждую среду английский в 18 на полтора часа', { title: 'Английский', repeat: 'week', days: [2], date: '2026-12-23', start: 1080, dur: 90 });
  eq('пробежка в 8', { title: 'Пробежка', date: '2026-12-23', start: 480 }, 900);
  eq('пробежка в 8', { date: T, start: 480 }, 300);
  eq('10:00-12:00 лекция', { title: 'Лекция', start: 600, dur: 120 }, 300);
  eq('когда-нибудь съездить на море', { title: 'Съездить на море', date: null, start: null });
  eq('в следующую пятницу концерт', { title: 'Концерт', date: '2027-01-01' });
  eq('подготовиться к 3 экзаменам', { title: 'Подготовиться к 3 экзаменам', start: null });
  eq('приехать к 18:30', { title: 'Приехать', start: 1110 });
  eq('сделать среднюю стрижку', { title: 'Сделать среднюю стрижку', date: T });
  eq('в 6:30 подъём', { start: 390 }, 100);
  eq('в 02:30 поезд', { start: 150 }, 100);
});

test('повторы', () => {
  const w = { date: T, repeat: 'week', days: [1, 3], skips: ['2026-12-24'], until: '2027-01-05' };
  assert.equal(occurs(w, '2026-12-24'), false);
  assert.equal(occurs(w, '2026-12-29'), true);
  assert.equal(occurs(w, '2027-01-07'), false);
  assert.equal(occurs(w, '2026-12-15'), false);
  assert.equal(occurs({ date: '2026-01-31', repeat: 'month' }, '2026-02-28'), true);
  assert.equal(occurs({ date: '2026-01-31', repeat: 'month' }, '2026-03-30'), false);
  assert.equal(occurs({ date: T, repeat: 'week2' }, '2027-01-05'), true);
  assert.equal(occurs({ date: T, repeat: 'week2' }, '2026-12-29'), false);
  assert.deepEqual(shiftSeries({ date: T, days: [1, 6] }, 1).days, [0, 2]);
  assert.equal(normalize({ date: T, repeat: 'week', days: [4] }).date, '2026-12-25');
  assert.equal(nextYearly('2020-02-29', '2027-01-01'), '2027-02-28');
  assert.equal(nextYearly('1999-12-01', T), '2027-12-01');
});

test('напоминания', () => {
  const it = (o) => [{ id: 'a', data: { date: T, start: 600, remind: 15, ...o } }];
  assert.equal(dueReminders(it(), { date: T, min: 585 }).length, 1);
  assert.equal(dueReminders(it(), { date: T, min: 584 }).length, 0);
  assert.equal(dueReminders(it(), { date: T, min: 594 }).length, 1);
  assert.equal(dueReminders(it(), { date: T, min: 595 }).length, 0);
  assert.equal(dueReminders(it({ remind: 1440 }), { date: '2026-12-21', min: 600 }).length, 1);
  assert.equal(dueReminders(it({ start: 5, remind: 10 }), { date: '2026-12-21', min: 1436 }).length, 1);
  assert.equal(dueReminders(it({ start: 1439, remind: 0 }), { date: '2026-12-23', min: 2 }).length, 1);
  assert.equal(dueReminders(it({ remind: null }), { date: T, min: 600 }).length, 0);
});

test('солнце и луна', () => {
  // Экватор, равноденствие: солнце в зените около полудня
  assert.ok(altitude(Date.UTC(2026, 2, 20, 12, 7), 0, 0) > 88);
  assert.ok(Math.abs(altitude(Date.UTC(2026, 5, 21, 12, 2), 51.5, 0) - 61.9) < 0.5);
  assert.ok(Math.abs(moonPhase(Date.UTC(2026, 7, 28, 4, 18)) - 0.5) < 0.03); // полнолуние 28.08.2026
  const s = sunTimes('2026-06-21', { lat: 51.5, lon: -new Date(2026, 5, 21).getTimezoneOffset() / 4 });
  assert.ok(s.rise > 200 && s.rise < 250 && s.set > 1200 && s.set < 1250);
});

test('дни вместе', () => {
  assert.equal(milestone('2025-12-22', T), '1 год');
  assert.equal(milestone('2026-09-13', T), '100 дней');
  assert.equal(milestone('2026-09-14', T), null);
  assert.equal(milestone('2024-02-29', '2026-02-28'), '2 года');
  assert.equal(nextMilestone('2026-09-14', T).text, '100 дней');
});

test('длительность словами', () => {
  for (const [s, v] of [['8 ч', 480], ['8', 480], ['90', 90], ['1 ч 20 мин', 80], ['1:20', 80], ['1,5', 90], ['1.5 часа', 90], ['45 мин', 45], ['2ч30', 150], ['полчаса', 30], ['полтора часа', 90], ['7 часов 15 минут', 435], ['', null], ['0', null], ['30 ч', null], ['abc', null]]) assert.equal(parseDur(s), v, s);
  eq('завтра в 9 смена на 8 часов 30 минут', { title: 'Смена', start: 540, dur: 510 });
});

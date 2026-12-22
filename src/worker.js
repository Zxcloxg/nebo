import { occurs, dueReminders, nextYearly, milestone } from '../public/js/recur.js';
import { add, diff, hm, count, fromHm, niceRel } from '../public/js/dates.js';
import { send, vapidPublic, b64u, unb64u } from './push.js';
import { ensure } from './schema.js';

const KINDS = new Set(['item', 'done', 'habit', 'hlog', 'mood', 'note', 'date', 'wish', 'settings', 'timer', 'focus', 'film', 'place', 'couple', 'seal']);
const HIS_KINDS = new Set(['item', 'done', 'film', 'place', 'couple', 'settings']);
const HIS_SET = 'settings:his';
const YEAR = 400 * 24 * 3600;
const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const fail = (status, error) => json({ error }, status);

// ── вход ──
const hmacKey = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hash = async (conf, code) => b64u(await crypto.subtle.sign('HMAC', await hmacKey(conf.secret), enc.encode('code:' + code)));
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };

// Ключи создаются сами и лежат в базе. Коды хранятся только в виде отпечатков.
// Если планнер запускали раньше через секреты Cloudflare, продолжают работать они.
async function config(env) {
  await ensure(env.DB);
  const read = async () => Object.fromEntries((await env.DB.prepare("SELECT k, v FROM meta WHERE k IN ('secret', 'vapid', 'code:her', 'code:his')").all()).results.map(r => [r.k, r.v]));
  let m = await read();
  if ((!m.secret && !env.SESSION_SECRET) || (!m.vapid && !env.VAPID_JWK)) {
    const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const { x, y, d } = await crypto.subtle.exportKey('jwk', privateKey);
    await env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('secret', ?), ('vapid', ?)").bind(b64u(crypto.getRandomValues(new Uint8Array(32))), JSON.stringify({ x, y, d })).run();
    m = await read();
  }
  const conf = { secret: env.SESSION_SECRET || m.secret, vapid: JSON.parse(env.VAPID_JWK || m.vapid), fixed: !!(env.HER_CODE && env.HIS_CODE) };
  conf.her = conf.fixed ? await hash(conf, env.HER_CODE) : m['code:her']; conf.his = conf.fixed ? await hash(conf, env.HIS_CODE) : m['code:his'];
  return conf;
}
const goodCode = c => typeof c === 'string' && c.trim().length >= 8 && c.length <= 200;

// Первый запуск: пока кодов нет, сайт предлагает их придумать. Дальше это окно закрыто.
async function setup(req, env, conf) {
  if (conf.her || conf.his) return fail(409, 'Коды уже заданы. Войди со своим кодом.');
  const b = await body(req);
  if (!goodCode(b.her) || !goodCode(b.his)) return fail(400, 'В каждом коде нужно хотя бы 8 знаков.');
  if (b.her.trim() === b.his.trim()) return fail(400, 'Коды должны отличаться.');
  const r = await env.DB.prepare("INSERT INTO meta (k, v) SELECT * FROM (SELECT 'code:her', ?1 UNION ALL SELECT 'code:his', ?2) WHERE NOT EXISTS (SELECT 1 FROM meta WHERE k LIKE 'code:%')").bind(await hash(conf, b.her.trim()), await hash(conf, b.his.trim())).run();
  return r.meta.changes ? json({ ok: true }) : fail(409, 'Коды уже заданы. Войди со своим кодом.');
}

// Код входит в подпись: после смены кода все старые входы перестают работать.
const signed = (conf, role, exp) => enc.encode(`${role}.${exp}.${conf[role]}`);
async function makeCookie(conf, role, secure) {
  const exp = Math.floor(Date.now() / 1000) + YEAR;
  const sig = b64u(await crypto.subtle.sign('HMAC', await hmacKey(conf.secret), signed(conf, role, exp)));
  return `nebo=${role}.${exp}.${sig}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
async function whoIs(req, conf) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)nebo=(her|his)\.(\d+)\.([\w-]+)/);
  if (!m || +m[2] < Date.now() / 1000 || !conf[m[1]]) return null;
  try {
    return await crypto.subtle.verify('HMAC', await hmacKey(conf.secret), unb64u(m[3]), signed(conf, m[1], m[2])) ? m[1] : null;
  } catch { return null; }
}

// Не больше 8 ошибок за 15 минут с одного адреса
const ipOf = req => req.headers.get('cf-connecting-ip') || 'local';
async function blocked(req, env) {
  const n = await env.DB.prepare('SELECT COUNT(*) all_, SUM(ip = ?1) mine FROM attempts WHERE at > ?2').bind(ipOf(req), Date.now() - 15 * 6e4).first();
  return n.mine >= 8 || n.all_ >= 60;
}
const missed = (req, env) => env.DB.batch([
  env.DB.prepare('DELETE FROM attempts WHERE at < ?').bind(Date.now() - 864e5),
  env.DB.prepare('INSERT INTO attempts (ip, at) VALUES (?, ?)').bind(ipOf(req), Date.now()),
]);
const TOO_MANY = 'Слишком много попыток. Попробуй через 15 минут.';
async function login(req, env, conf, url) {
  if (await blocked(req, env)) return fail(429, TOO_MANY);
  const h = await hash(conf, String((await body(req)).code || '').trim());
  const role = same(h, conf.her) ? 'her' : same(h, conf.his) ? 'his' : null;
  if (!role) { await missed(req, env); return fail(401, 'Код не подошёл. Проверь раскладку и регистр.'); }
  return json({ role }, 200, { 'set-cookie': await makeCookie(conf, role, url.protocol === 'https:') });
}
async function changeCode(req, env, conf, url, role) {
  if (conf.fixed) return fail(409, 'Коды заданы в секретах Cloudflare, менять их нужно там.');
  if (await blocked(req, env)) return fail(429, TOO_MANY);
  const b = await body(req);
  if (!same(await hash(conf, String(b.old || '').trim()), conf[role])) { await missed(req, env); return fail(403, 'Нынешний код не подошёл.'); }
  if (!goodCode(b.code)) return fail(400, 'Нужно хотя бы 8 знаков.');
  const h = await hash(conf, b.code.trim());
  if (h === conf.her || h === conf.his) return fail(400, 'Этот код уже занят, придумай другой.');
  await env.DB.prepare('UPDATE meta SET v = ? WHERE k = ?').bind(h, 'code:' + role).run();
  return json({ ok: true }, 200, { 'set-cookie': await makeCookie({ ...conf, [role]: h }, role, url.protocol === 'https:') });
}

async function body(req) {
  const t = await req.text();
  if (t.length > 3e6) throw new HttpError(413, 'Слишком большой запрос');
  try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch {}
  throw new HttpError(400, 'Непонятный запрос');
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ── время хозяйки ──
const validTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string' && tz.length < 64; } catch { return false; } };
export function localNow(tz, ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(ms).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, stamp: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` };
}
const getTz = async env => (await env.DB.prepare("SELECT v FROM meta WHERE k = 'tz'").first())?.v || '';
// Телефон с устаревшей базой поясов может ошибаться на час (в Казахстане время менялось в 2024 году).
// Верим часам на экране: если смещение не совпало с названием пояса, запоминаем само смещение.
export function pickTz(tz, offset, ms = Date.now()) {
  if (!validTz(tz)) tz = '';
  if (!Number.isInteger(offset) || Math.abs(offset) > 840) return tz;
  const real = t => { const l = localNow(t, ms); return Math.round((Date.parse(l.stamp + ':00Z') - ms) / 6e4 / 5) * 5; };
  if (tz && Math.abs(real(tz) - offset) < 5) return tz;
  const a = Math.abs(offset), fixed = `${offset < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
  return validTz(fixed) ? fixed : tz;
}

// ── синхронизация ──
async function sync(req, env, role) {
  const his = role === 'his';
  const b = await body(req), now = Date.now();
  const list = Array.isArray(b.changes) ? b.changes : [];
  if (list.length > 200) return fail(413, 'Слишком много изменений за раз');
  const rows = [];
  for (const c of list) {
    if (typeof c?.id !== 'string' || !c.id || c.id.length > 120 || !KINDS.has(c.kind)) return fail(400, 'Неизвестная запись');
    if (his ? !HIS_KINDS.has(c.kind) || (c.kind === 'settings') !== (c.id === HIS_SET) || (['item', 'done'].includes(c.kind) && !c.deleted && c.data?.shared !== true) : c.id === HIS_SET) return fail(403, 'Сюда можно добавлять только общее');
    const data = JSON.stringify(c.deleted ? {} : c.data ?? {});
    if (data.length > 200000) return fail(413, 'Заметка слишком большая');
    rows.push({ id: c.id, kind: c.kind, data, updated: Math.min(+c.updated || 0, now + 6e4), deleted: c.deleted ? 1 : 0, pub: !c.deleted && (['film', 'place', 'couple'].includes(c.kind) || (['item', 'done', 'wish'].includes(c.kind) && c.data?.shared === true)) ? 1 : 0, remind: !c.deleted && c.kind === 'item' && c.data?.remind != null && c.data?.start != null ? 1 : 0 });
  }
  const tzNew = pickTz(b.tz, b.offset);
  if (tzNew) await env.DB.prepare('UPDATE meta SET v = ?1 WHERE k = ?2 AND v <> ?1').bind(tzNew, his ? 'tz:his' : 'tz').run();
  if (rows.length) {
    await env.DB.batch([
      env.DB.prepare("UPDATE meta SET v = CAST(v AS INTEGER) + 1 WHERE k = 'rev'"),
      env.DB.prepare(`INSERT INTO docs (id, kind, data, updated, deleted, remind, pub, rev)
        SELECT j.value->>'id', j.value->>'kind', j.value->>'data', j.value->>'updated', j.value->>'deleted', j.value->>'remind', j.value->>'pub',
          (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'rev')
        FROM json_each(?1) j WHERE true
        ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = excluded.deleted, remind = excluded.remind, rev = excluded.rev,
          pub = CASE WHEN excluded.pub = 1 THEN 1 WHEN docs.pub > 0 THEN 2 ELSE 0 END
        WHERE excluded.updated >= docs.updated AND excluded.kind = docs.kind${his ? ` AND (docs.pub = 1 OR (docs.pub = 2 AND docs.deleted = 1) OR docs.id = '${HIS_SET}')` : ''}`).bind(JSON.stringify(rows)),
    ]);
  }
  const since = Number.isInteger(b.since) ? b.since : 0;
  const [rev, docs, tz, letters] = await env.DB.batch([
    env.DB.prepare("SELECT CAST(v AS INTEGER) v FROM meta WHERE k = 'rev'"),
    env.DB.prepare(his
      ? `SELECT id, kind, CASE WHEN pub = 2 THEN '{}' ELSE data END data, updated, CASE WHEN pub = 2 THEN 1 ELSE deleted END deleted FROM docs WHERE rev > ? AND (pub > 0 OR id = '${HIS_SET}')`
      : `SELECT id, kind, data, updated, deleted FROM docs WHERE rev > ? AND id <> '${HIS_SET}'`).bind(since),
    env.DB.prepare("SELECT v FROM meta WHERE k = 'tz'"),
    env.DB.prepare(`SELECT * FROM letters ${his ? 'WHERE 0' : ''} ORDER BY open_at DESC`),
  ]);
  const { stamp } = localNow(tz.results[0]?.v);
  const seen = letters.results.filter(l => l.open_at <= stamp || l.hint).map(l =>
    l.open_at <= stamp ? { id: l.id, text: l.text, photos: JSON.parse(l.photos), openAt: l.open_at, readAt: l.read_at, heart: l.heart } : { id: l.id, openAt: l.open_at, locked: true });
  // Данные уже лежат в JSON, склеиваем без повторного разбора
  const body_ = docs.results.map(d => `{"id":${JSON.stringify(d.id)},"kind":"${d.kind}","updated":${d.updated},"deleted":${d.deleted},"data":${d.data}}`).join(',');
  return json(`{"rev":${rev.results[0].v},"letters":${JSON.stringify(seen)},"docs":[${body_}]}`);
}

// ── записки: сторона автора ──
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
function letterInput(b) {
  const text = String(b.text || '').trim();
  const photos = (Array.isArray(b.photos) ? b.photos : []).filter(p => typeof p === 'string' && /^[\w-]{1,64}$/.test(p)).slice(0, 6);
  if ((!text && !photos.length) || text.length > 10000) throw new HttpError(400, 'Напиши текст (до 10 000 знаков) или добавь фото');
  if (!STAMP.test(b.openAt || '')) throw new HttpError(400, 'Выбери, когда открыть записку');
  return { text, photos: JSON.stringify(photos), openAt: b.openAt, hint: b.hint ? 1 : 0 };
}
async function hisView(env) {
  const [letters, tz] = await env.DB.batch([
    env.DB.prepare('SELECT id, text, photos, open_at openAt, hint, read_at readAt, heart FROM letters ORDER BY open_at DESC'),
    env.DB.prepare("SELECT v FROM meta WHERE k = 'tz'"),
  ]);
  return json({ letters: letters.results.map(l => ({ ...l, photos: JSON.parse(l.photos) })), now: localNow(tz.results[0]?.v).stamp, tzKnown: !!tz.results[0]?.v });
}

// ── фото: сжатый JPEG в base64, браузер готовит его сам ──
async function addPhoto(req, env, role) {
  const { data } = await body(req);
  if (typeof data !== 'string' || !data.startsWith('/9j/') || data.length > 1200000 || !/^[A-Za-z0-9+/=]+$/.test(data)) return fail(400, 'Фото не подошло. Попробуй другое.');
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO photos (id, owner, data, created) VALUES (?, ?, ?, ?)').bind(id, role, data, Date.now()).run();
  return json({ id });
}
async function getPhoto(env, role, id) {
  // Каждый видит свои фото и фото общих мест, она ещё и фото из уже открывшихся записок
  const stamp = role === 'her' ? localNow(await getTz(env)).stamp : '';
  const p = await env.DB.prepare(`SELECT data FROM photos WHERE id = ?1 AND (owner = ?2 OR EXISTS (SELECT 1 FROM docs d, json_each(d.data, '$.photos') j WHERE d.kind = 'place' AND d.pub = 1 AND j.value = ?1)${role === 'her' ? ' OR EXISTS (SELECT 1 FROM letters l, json_each(l.photos) j WHERE j.value = ?1 AND l.open_at <= ?3)' : ''})`)
    .bind(...(role === 'her' ? [id, role, stamp] : [id, role])).first();
  return p ? new Response(p.data, { headers: { 'content-type': 'text/plain', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : fail(404, 'Фото не найдено');
}

async function api(req, env, url) {
  if (!env.DB) return fail(503, 'К сайту не подключена база данных DB.');
  const conf = await config(env);
  const path = url.pathname.slice(4), post = req.method === 'POST';
  if (req.method !== 'GET') {
    const o = req.headers.get('origin');
    if (o && o !== url.origin) return fail(403, 'Чужой сайт');
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return fail(415, 'Нужен JSON');
  }
  if (path === '/setup' && post) return setup(req, env, conf);
  if (path === '/login' && post) return login(req, env, conf, url);
  if (path === '/logout' && post) return json({ ok: true }, 200, { 'set-cookie': 'nebo=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' });

  const role = await whoIs(req, conf);
  if (path === '/me') return json({ role, setup: !conf.her && !conf.his ? true : undefined, fixed: role ? conf.fixed : undefined, vapid: role ? vapidPublic(conf.vapid) : undefined });
  if (!role) return fail(401, 'Нужно войти');

  const lid = path.match(/^\/letters\/([\w-]{1,64})(?:\/(read|heart))?$/);
  if (role === 'her') {
    if (lid?.[2] && post) {
      const { stamp } = localNow(await getTz(env));
      const b = await body(req);
      const q = lid[2] === 'read'
        ? env.DB.prepare('UPDATE letters SET read_at = COALESCE(read_at, ?1) WHERE id = ?2 AND open_at <= ?3').bind(Date.now(), lid[1], stamp)
        : env.DB.prepare('UPDATE letters SET heart = ?1 WHERE id = ?2 AND open_at <= ?3').bind(b.on ? 1 : 0, lid[1], stamp);
      await q.run();
      return json({ ok: true });
    }
  }
  if (path === '/code' && post) return changeCode(req, env, conf, url, role);
  if (path === '/sync' && post) return sync(req, env, role);
  if (path === '/photos' && post) return addPhoto(req, env, role);
  const pid = path.match(/^\/photos\/([\w-]{1,64})$/);
  if (pid && req.method === 'GET') return getPhoto(env, role, pid[1]);
  if (pid && req.method === 'DELETE') { await env.DB.prepare('DELETE FROM photos WHERE id = ? AND owner = ?').bind(pid[1], role).run(); return json({ ok: true }); }
  if (path === '/push' && post) {
    const b = await body(req);
    let ok = false; try { ok = new URL(b.endpoint).protocol === 'https:' && unb64u(b.p256dh).length === 65 && unb64u(b.auth).length === 16; } catch {}
    if (!ok) return fail(400, 'Браузер прислал неверную подписку');
    await env.DB.prepare('INSERT OR REPLACE INTO subs (endpoint, p256dh, auth, origin, created, role) VALUES (?, ?, ?, ?, ?, ?)').bind(b.endpoint, b.p256dh, b.auth, url.origin, Date.now(), role).run();
    return json({ ok: true });
  }
  if (path === '/push/off' && post) {
    await env.DB.prepare('DELETE FROM subs WHERE endpoint = ? AND role = ?').bind(String((await body(req)).endpoint), role).run();
    return json({ ok: true });
  }
  if (path === '/push/test' && post) {
    const mine = (await env.DB.prepare('SELECT * FROM subs WHERE role = ?').bind(role).all()).results;
    const n = await pushAll(env, { title: 'Напоминания работают', body: 'Так они и будут приходить.', tag: 'test', url: '/' }, mine, conf.vapid);
    return n.ok ? json({ ok: true }) : fail(502, 'Уведомление не ушло. Выключи и включи напоминания ещё раз.');
  }
  if (role === 'his') {
    if (path === '/letters' && req.method === 'GET') return hisView(env);
    if (path === '/letters' && post) {
      const b = await body(req), l = letterInput(b);
      const tz = pickTz(b.tz, b.offset);
      if (tz) await env.DB.prepare("UPDATE meta SET v = ? WHERE k = 'tz' AND v = ''").bind(tz).run();
      await env.DB.prepare('INSERT INTO letters (id, text, photos, open_at, hint, created) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), l.text, l.photos, l.openAt, l.hint, Date.now()).run();
      return json({ ok: true });
    }
    if (lid && !lid[2] && req.method === 'PUT') {
      const l = letterInput(await body(req));
      const r = await env.DB.prepare('UPDATE letters SET text = ?, photos = ?, open_at = ?, hint = ?, notified = 0 WHERE id = ? AND read_at IS NULL').bind(l.text, l.photos, l.openAt, l.hint, lid[1]).run();
      return r.meta.changes ? json({ ok: true }) : fail(409, 'Записку уже прочитали, изменить её нельзя');
    }
    if (lid && !lid[2] && req.method === 'DELETE') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM photos WHERE id IN (SELECT j.value FROM letters l, json_each(l.photos) j WHERE l.id = ?)').bind(lid[1]),
        env.DB.prepare('DELETE FROM letters WHERE id = ?').bind(lid[1]),
      ]);
      return json({ ok: true });
    }
  }
  return fail(404, 'Нет такого адреса');
}

// ── уведомления ──
async function pushAll(env, payload, subs, jwk) {
  const res = await Promise.all(subs.map(async s => {
    const r = await send(s, payload, jwk);
    if (r === 'gone') await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(s.endpoint).run();
    return r;
  }));
  return { ok: res.includes('ok'), retry: res.includes('retry') };
}

export async function tick(env, ms = Date.now()) {
  if (!env.DB) return;
  await ensure(env.DB);
  if (Math.floor(ms / 6e4) % 1440 === 1200) await env.DB.batch([ // раз в сутки убираем лишнее
    env.DB.prepare('DELETE FROM sent WHERE at < ?').bind(ms - 3 * 864e5),
    env.DB.prepare(`DELETE FROM photos WHERE created < ? AND id NOT IN (SELECT j.value FROM letters l, json_each(l.photos) j)
      AND id NOT IN (SELECT j.value FROM docs d, json_each(d.data, '$.photos') j) AND id NOT IN (SELECT json_extract(data, '$.bgPhoto') FROM docs WHERE kind = 'settings' AND json_extract(data, '$.bgPhoto') IS NOT NULL)`).bind(ms - 2 * 864e5),
  ]);
  const [subs, metaRows, setRow] = (await env.DB.batch([
    env.DB.prepare('SELECT * FROM subs LIMIT 20'),
    env.DB.prepare("SELECT k, v FROM meta WHERE k LIKE 'tz%'"),
    env.DB.prepare("SELECT data FROM docs WHERE id = 'settings' AND deleted = 0"),
  ])).map(r => r.results);
  const meta = Object.fromEntries(metaRows.map(r => [r.k, r.v]));
  const cfg = setRow[0] ? JSON.parse(setRow[0].data) : {};
  let jwk;
  for (const role of ['her', 'his']) {
    const mine = subs.filter(s => s.role === role);
    if (mine.length) await tickRole(env, ms, role, mine, (jwk ||= (await config(env)).vapid), localNow(role === 'his' ? meta['tz:his'] || meta.tz : meta.tz, ms), cfg);
  }
}

async function tickRole(env, ms, role, subs, jwk, now, cfg) {
  const her = role === 'her', other = her ? 'his' : 'her', queue = [];
  const [items, fresh, letters, timer, couple] = (await env.DB.batch([
    env.DB.prepare(`SELECT id, data FROM docs WHERE kind = 'item' AND remind = 1 AND deleted = 0 ${her ? '' : 'AND pub = 1'} AND (json_extract(data, '$.repeat') <> '' OR json_extract(data, '$.date') >= ?)`).bind(add(now.date, -1)),
    env.DB.prepare("SELECT id, data FROM docs WHERE kind = 'item' AND pub = 1 AND deleted = 0 AND json_extract(data, '$.by') = ? AND json_extract(data, '$.created') > ?").bind(other, ms - 36e5),
    her ? env.DB.prepare('SELECT id FROM letters WHERE notified = 0 AND read_at IS NULL AND open_at <= ?').bind(now.stamp) : env.DB.prepare('SELECT id FROM letters WHERE read_at > ?').bind(ms - 6e5),
    env.DB.prepare(`SELECT data FROM docs WHERE id = 'timer' AND deleted = 0 ${her ? '' : 'AND 0'}`),
    env.DB.prepare("SELECT data FROM docs WHERE id = 'couple' AND deleted = 0"),
  ])).map(r => r.results);

  for (const { id, date, it } of dueReminders(items.map(r => ({ id: r.id, data: JSON.parse(r.data) })), now)) {
    const when = date === now.date ? '' : date === add(now.date, 1) ? 'завтра ' : '';
    queue.push({ key: `r:${role}:${id}:${date}:${it.start}:${it.remind}`, done: `d:${id}:${date}`,
      payload: { title: it.title, body: it.remind ? `Начало ${when}в ${hm(it.start)}` : `Сейчас, в ${hm(it.start)}`, tag: `r:${id}`, url: her ? `/#day-${date}` : `/#week-${date}` } });
  }
  for (const r of fresh) {
    const it = JSON.parse(r.data);
    queue.push({ key: `n:${role}:${r.id}`, payload: { title: `Общий план: ${it.title}`, body: `${her ? 'Он добавил' : 'Она добавила'}${it.date ? `: ${niceRel(it.date, now.date)}${it.start != null ? ` в ${hm(it.start)}` : ''}` : ' в общий список'}`, tag: `n:${r.id}`, url: it.date ? `/#week-${it.date}` : '/#together' } });
  }
  for (const l of letters) queue.push(her
    ? { key: `l:${l.id}`, letter: l.id, payload: { title: 'Тебе записка', body: 'Открой, она уже ждёт.', tag: `l:${l.id}`, url: '/#letters' } }
    : { key: `o:${l.id}`, payload: { title: 'Она открыла твою записку', body: '', tag: `o:${l.id}`, url: '/#letters' } });

  const since = couple[0] && JSON.parse(couple[0].data).since, big = since && now.min >= 540 && now.min < 550 && milestone(since, now.date);
  if (big) queue.push({ key: `c:${role}:${now.date}`, payload: { title: `Вы вместе ${big}`, body: 'Сегодня ваш день.', tag: 'couple', url: '/#together' } });
  if (now.date.endsWith('-12-25') && now.min >= 720 && now.min < 730) queue.push({ key: `y:${role}:${now.date}`, payload: { title: `Капсула ${now.date.slice(0, 4)} собрана`, body: 'Лучшие дни, фото и планы года.', tag: 'capsule', url: '/#capsule' } });

  if (her) {
    const t = timer[0] && JSON.parse(timer[0].data);
    if (t?.end && t.end <= ms && t.end > ms - 6e5) queue.push({ key: `t:${t.end}`, payload: { title: 'Фокус закончен', body: `${t.min} мин. Самое время отдохнуть.`, tag: 'timer', url: '/#focus' } });
    const inWindow = at => at && fromHm(at) <= now.min && fromHm(at) > now.min - 10;
    if (inWindow(cfg.morning)) {
      const rows = (await env.DB.prepare("SELECT kind, data FROM docs WHERE kind IN ('item', 'date') AND deleted = 0 AND (kind = 'date' OR json_extract(data, '$.repeat') <> '' OR json_extract(data, '$.date') = ?)").bind(now.date).all()).results.map(r => ({ kind: r.kind, ...JSON.parse(r.data) }));
      const its = rows.filter(r => r.kind === 'item' && occurs(r, now.date)), first = its.filter(i => i.start != null).sort((a, b) => a.start - b.start)[0];
      const dates = rows.filter(r => r.kind === 'date').map(d => ({ t: d.title, n: diff(now.date, d.yearly ? nextYearly(d.date, now.date) : d.date) }))
        .filter(d => [0, 1, 7].includes(d.n)).map(d => `${['Сегодня', 'Завтра'][d.n] || 'Через неделю'}: ${d.t}.`);
      const text = its.length ? `${count(its.length, ['дело', 'дела', 'дел'])} на сегодня${first ? `, первое в ${hm(first.start)}: ${first.title}` : ''}.` : 'На сегодня дел нет, день свободен.';
      queue.push({ key: `m:${now.date}`, payload: { title: cfg.name ? `Доброе утро, ${cfg.name}` : 'Доброе утро', body: [text, ...dates].join(' '), tag: 'morning', url: '/' } });
    }
    if (inWindow(cfg.evening)) queue.push({ key: `e:${now.date}`, done: `m:${now.date}`, payload: { title: 'Какое сегодня было небо?', body: 'Отметь настроение дня.', tag: 'evening', url: '/#mood' } });
  }

  for (const q of queue.slice(0, 8)) {
    if (q.done && await env.DB.prepare('SELECT 1 FROM docs WHERE id = ? AND deleted = 0').bind(q.done).first()) continue;
    // Сначала бронируем ключ, чтобы два запуска не отправили одно и то же
    if (!(await env.DB.prepare('INSERT OR IGNORE INTO sent (key, at) VALUES (?, ?)').bind(q.key, ms).run()).meta.changes) continue;
    const r = await pushAll(env, q.payload, subs, jwk);
    if (!r.ok && r.retry) await env.DB.prepare('DELETE FROM sent WHERE key = ?').bind(q.key).run();
    else if (q.letter) await env.DB.prepare('UPDATE letters SET notified = 1 WHERE id = ?').bind(q.letter).run();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, url); }
    catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      console.error(e);
      return fail(500, 'Что-то сломалось на сервере. Попробуй ещё раз.');
    }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(tick(env, event.scheduledTime)); },
};

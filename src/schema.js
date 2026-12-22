// Таблицы создаются и обновляются сами при первом обращении к сайту.
const STEPS = [
  [
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
    "INSERT INTO meta (k, v) VALUES ('rev', '0'), ('tz', '')",
    "CREATE TABLE docs ( id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL, remind INTEGER NOT NULL DEFAULT 0 )",
    "CREATE INDEX docs_rev ON docs (rev)",
    "CREATE INDEX docs_kind ON docs (kind, remind)",
    "CREATE TABLE letters ( id TEXT PRIMARY KEY, text TEXT NOT NULL, open_at TEXT NOT NULL, hint INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, read_at INTEGER, heart INTEGER NOT NULL DEFAULT 0, notified INTEGER NOT NULL DEFAULT 0 )",
    "CREATE TABLE subs ( endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, origin TEXT NOT NULL, created INTEGER NOT NULL )",
    "CREATE TABLE sent (key TEXT PRIMARY KEY, at INTEGER NOT NULL)",
    "CREATE TABLE attempts (ip TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE INDEX attempts_at ON attempts (at)"
  ],
  [
    "ALTER TABLE docs ADD COLUMN pub INTEGER NOT NULL DEFAULT 0",
    "UPDATE docs SET pub = 1 WHERE kind = 'wish' AND deleted = 0 AND json_extract(data, '$.shared') = 1",
    "CREATE INDEX docs_pub ON docs (pub, rev)",
    "ALTER TABLE subs ADD COLUMN role TEXT NOT NULL DEFAULT 'her'",
    "ALTER TABLE letters ADD COLUMN photos TEXT NOT NULL DEFAULT '[]'",
    "INSERT INTO meta (k, v) VALUES ('tz:his', '')",
    "CREATE TABLE photos (id TEXT PRIMARY KEY, owner TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL)"
  ]
];

let ready = false;
export async function ensure(DB) {
  if (ready) return;
  const tables = (await DB.prepare("SELECT name FROM sqlite_master WHERE name = 'meta'").all()).results;
  let v = 0;
  if (tables.length) {
    const row = await DB.prepare("SELECT v FROM meta WHERE k = 'schema'").first();
    // До этой версии таблицы создавал wrangler, номер не хранился: определяем по колонке
    v = row ? +row.v : (await DB.prepare("SELECT 1 FROM pragma_table_info('docs') WHERE name = 'pub'").first()) ? 2 : 1;
    if (row && v >= STEPS.length) { ready = true; return; }
  }
  for (; v < STEPS.length; v++) {
    try { await DB.batch([...STEPS[v], `INSERT OR REPLACE INTO meta (k, v) VALUES ('schema', '${v + 1}')`].map(q => DB.prepare(q))); }
    catch (e) { // другой запрос успел раньше
      const now = await DB.prepare("SELECT v FROM meta WHERE k = 'schema'").first().catch(() => null);
      if (!now || +now.v < v + 1) throw e;
    }
  }
  await DB.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('schema', '${STEPS.length}')`).run();
  ready = true;
}

// Настройка одной командой: npm run setup
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const bin = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const run = (args, quiet) => spawnSync(process.execPath, [bin, ...args], { stdio: quiet ? ['inherit', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8' });
const must = (args, what) => { if (run(args).status !== 0) { console.error(`\nНе получилось: ${what}. Текст ошибки выше. Исправь и запусти npm run setup ещё раз, готовые шаги не потеряются.`); process.exit(1); } };
const readJson = args => { const r = run(args, true); try { return JSON.parse(r.stdout.slice(r.stdout.indexOf('['))); } catch { return null; } };
const step = s => console.log(`\n── ${s}`);

step('Вход в Cloudflare');
if (/not authenticated/i.test((r => r.stdout + r.stderr)(run(['whoami'], true)))) must(['login'], 'войти в Cloudflare');
else console.log('Уже вошли.');

step('База данных');
const cfgFile = join(root, 'wrangler.jsonc');
let cfg = readFileSync(cfgFile, 'utf8');
const find = () => readJson(['d1', 'list', '--json'])?.find(d => d.name === 'nebo-db')?.uuid;
let id = find();
if (!id) { run(['d1', 'create', 'nebo-db'], true); id = find(); }
if (!id) { must(['d1', 'list'], 'создать базу nebo-db'); console.error('База nebo-db не появилась в списке. Создай её командой: npx wrangler d1 create nebo-db'); process.exit(1); }
cfg = cfg.replace(/("database_id":\s*")[^"]*/, `$1${id}`);
writeFileSync(cfgFile, cfg);

step('Публикация сайта');
must(['deploy'], 'опубликовать сайт');

console.log('\nГотово. Адрес сайта написан выше, он заканчивается на workers.dev.\nОткрой его сразу и придумай два кода: ей и себе.');

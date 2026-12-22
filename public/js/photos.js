// Фото: сжимаем в браузере, чтобы быстро грузились и не занимали место. Геометка при этом стирается.
import { api, changed, DEMO, uid } from './store.js';
const got = new Map();
export const photo = id => { if (!got.has(id)) { got.set(id, ''); if (!DEMO) fetch('/api/photos/' + id).then(r => r.ok ? r.text() : Promise.reject()).then(t => { got.set(id, 'data:image/jpeg;base64,' + t); changed(); }).catch(() => { got.set(id, null); setTimeout(() => got.get(id) === null && got.delete(id), 15000); changed(); }); } return got.get(id); };
export const setDemoPhoto = (id, url) => got.set(id, url);

async function decode(file) {
  const url = URL.createObjectURL(file);
  try { const i = new Image(); i.src = url; await i.decode(); return i; }
  catch { throw new Error('Не получилось открыть это фото. Попробуй JPEG или PNG.'); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
}
export async function upload(file, side = 1600) {
  const img = await decode(file); let k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), q = 0.84, url;
  for (let i = 0; i < 7; i++) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    url = c.toDataURL('image/jpeg', q); if (url.length < 720000) break;
    if (q > 0.7) q -= 0.08; else k *= 0.8;
  }
  const id = DEMO ? uid() : (await api('/photos', { data: url.slice(url.indexOf(',') + 1) })).id;
  got.set(id, url); return id;
}
export const forget = id => { if (!DEMO && id) api('/photos/' + id, {}, 'DELETE').catch(() => {}); };

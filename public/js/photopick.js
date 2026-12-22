import { html, useState, Icon } from './ui.js';
import { upload, photo } from './photos.js';
let n = 0;
// Выбор фото с миниатюрами: записки, дни, места
export function PhotoPick({ ids = [], onChange, max = 6, id, label = 'Добавить фото' }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [fid] = useState(() => id || 'ph' + ++n);
  const pick = async e => {
    const fs = [...e.target.files].slice(0, max - ids.length); e.target.value = ''; if (!fs.length) return; setBusy(true); setErr(''); const add = [];
    try { for (const f of fs) add.push(await upload(f)); } catch (x) { setErr(x.status || /фото/.test(x.message) ? x.message : 'Нет связи. Фото добавится, когда появится интернет.'); }
    if (add.length) onChange([...ids, ...add]); setBusy(false);
  };
  return html`<div class="pp">${ids.length > 0 && html`<div class="thumbs">${ids.map(p => html`<span key=${p}><img src=${photo(p) || ''} alt="Фото" /><button type="button" aria-label="Убрать фото" onClick=${() => onChange(ids.filter(x => x !== p))}><${Icon} n="x" size="16" /></button></span>`)}</div>`}
    ${ids.length < max && html`<label class="btn add-ph" for=${fid}><${Icon} n="image-plus" size="19" />${busy ? 'Готовлю' : label}</label><input id=${fid} class="vh" type="file" accept="image/*" multiple=${max > 1} disabled=${busy} onChange=${pick} />`}${err && html`<p class="err" role="alert">${err}</p>`}</div>`;
}

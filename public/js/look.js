import { html, useState, useRef, Icon, Switch, cx } from './ui.js';
import { S, settings, setSettings, toast } from './store.js';
import { SCENES, scene } from './scenes.js';
import { SETS, play } from './sound.js';
import { upload, photo, forget } from './photos.js';
import { sky } from './grid.js';
import { place } from './store.js';
import { today } from './dates.js';

export function Look() {
  const s = settings(), bg = s.bg, [busy, setBusy] = useState(false), [err, setErr] = useState(''), file = useRef();
  const pick = v => { play('tick'); setSettings({ bg: v }); };
  const own = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); setErr('');
    try { const id = await upload(f, 1920); if (s.bgPhoto) forget(s.bgPhoto); setSettings({ bg: { type: 'photo', id }, bgPhoto: id, veil: 0.35 }); play('save'); } catch (x) { setErr(x.message); } setBusy(false);
  };
  const mine = s.bgPhoto && photo(s.bgPhoto);
  return html`<main class="page set look"><header class="top"><h1>Оформление</h1></header>
    <section><h2>Фон</h2><div class="bgs" role="radiogroup" aria-label="Фон">
      <button role="radio" aria-checked=${!bg} onClick=${() => pick(null)}><i style=${`background:${sky(today(), 360, 1200, place())}`}></i>Живое небо</button>
      ${s.bgPhoto && html`<button role="radio" aria-checked=${bg?.type === 'photo'} onClick=${() => pick({ type: 'photo', id: s.bgPhoto })}><i style=${mine ? `background-image:url("${mine}")` : ''}></i>Твоё фото</button>`}
      ${Object.entries(SCENES).map(([k, [n]]) => html`<button role="radio" aria-checked=${bg?.id === k} onClick=${() => pick({ type: 'scene', id: k })}><i style=${`background-image:url("${scene(k)}")`}></i>${n}</button>`)}</div>
      <input type="file" accept="image/*" hidden ref=${file} onChange=${own} /><button class="btn" disabled=${busy} onClick=${() => file.current.click()}><${Icon} n="image-plus" size="19" />${busy ? 'Готовлю фото' : s.bgPhoto ? 'Поставить другое фото' : 'Поставить своё фото'}</button>${err && html`<p class="err" role="alert">${err}</p>`}
      ${bg && html`<label>Приглушить фон<input type="range" min="0" max="0.85" step="0.05" value=${s.veil} onInput=${e => setSettings({ veil: +e.target.value })} /></label>`}</section>
    <section><h2>Тема</h2><label>Цвет меню и текста<select onChange=${e => setSettings({ theme: e.target.value })}>${[['auto', 'Подбирать самой'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([v, n]) => html`<option value=${v} selected=${v === s.theme}>${n}</option>`)}</select></label><p class="soft small">«Подбирать самой» значит, что днём планнер светлый, после заката тёмный, а с ночными фонами тёмный всегда.</p></section>
    <section><h2>Звуки</h2><${Switch} label="Звуки действий" hint="Готово, привычки, записки, конец фокуса" on=${s.sound} onChange=${sound => { setSettings({ sound }); if (sound) play('done'); }} />
      ${s.sound && html`<div class="seg wrap" role="group" aria-label="Набор звуков">${Object.entries(SETS).map(([k, n]) => html`<button aria-pressed=${s.soundSet === k} onClick=${() => { setSettings({ soundSet: k }); play('all', k); }}>${n}</button>`)}</div>
      <label>Громкость<input type="range" min="0.1" max="1" step="0.1" value=${s.volume} onChange=${e => { setSettings({ volume: +e.target.value }); play('done'); }} /></label>`}</section></main>`;
}

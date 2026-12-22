// Карта ваших мест на OpenStreetMap
import { html, useState, useEffect, useRef, Sheet, Icon, cx } from './ui.js';
import { S, DEMO, all, place, openSheet, go, toast } from './store.js';
import { photo } from './photos.js';
import { nice, parts } from './dates.js';
import icons from './icons.js';

let L;
async function lib() {
  if (!L) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../vendor/leaflet.css', import.meta.url).href; document.head.append(l);
    [L] = await Promise.all([import('../vendor/leaflet.js'), new Promise(r => { l.onload = l.onerror = r; })]);
  }
  return L;
}
// Координаты из ссылок Google, 2ГИС и Яндекса
export function parseCoords(s) {
  let t = s || ''; try { t = decodeURIComponent(t); } catch {}
  const N = '(-?\\d{1,3}\\.\\d{3,})', hit = (re, flip) => { const m = t.match(re); if (!m) return null; const [a, b] = flip ? [+m[2], +m[1]] : [+m[1], +m[2]]; return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lon: b } : null; };
  return hit(new RegExp(`!3d${N}!4d${N}`)) || (/2gis|yandex/i.test(t) ? hit(new RegExp(`(?:[?&](?:m|ll|pt)=|/)${N},\\s*${N}`), true) : null) || hit(new RegExp(`[@=/ ]${N},\\s*${N}`)) || hit(new RegExp(`^${N},\\s*${N}`));
}
function base(map) {
  if (!DEMO) return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
  // В предпросмотре настоящая карта не грузится, рисуем упрощённый Алматы
  const o = { interactive: false }, line = (w, p) => L.polyline(p, { ...o, className: 'sk-road', weight: w }).addTo(map), area = (c, p) => L.polygon(p, { ...o, stroke: false, fillOpacity: 1, className: c }).addTo(map);
  area('sk-hill', [[43.19, 76.6], [43.205, 76.75], [43.198, 76.86], [43.206, 76.95], [43.222, 76.985], [43.25, 77.03], [43.3, 77.3], [42.9, 77.3], [42.9, 76.6]]);
  area('sk-peak', [[43.13, 76.6], [43.16, 76.8], [43.14, 76.93], [43.17, 77.0], [43.16, 77.08], [43.2, 77.3], [42.9, 77.3], [42.9, 76.6]]);
  area('sk-park', [[43.2235, 76.905], [43.2235, 76.92], [43.2165, 76.921], [43.2165, 76.906]]); area('sk-park', [[43.2615, 76.95], [43.2615, 76.957], [43.2565, 76.9575], [43.2565, 76.9505]]);
  line(7, [[43.205, 76.78], [43.2185, 76.86], [43.2195, 76.92], [43.229, 76.955]]); line(6, [[43.236, 76.8], [43.24, 76.88], [43.2405, 76.96]]); line(5, [[43.246, 76.8], [43.253, 76.88], [43.2575, 76.963]]); line(6, [[43.247, 76.77], [43.265, 76.88], [43.27, 77.0]]);
  line(5, [[43.22, 76.934], [43.32, 76.936]]); line(5, [[43.222, 76.956], [43.28, 76.945]]); line(6, [[43.162, 77.055], [43.2, 76.99], [43.23, 76.958], [43.262, 76.956]]); line(5, [[43.205, 76.842], [43.29, 76.85]]); line(4, [[43.215, 76.89], [43.285, 76.893]]); line(4, [[43.216, 76.912], [43.27, 76.912]]);
}
const make = (el, c, z) => { const m = L.map(el, { zoomControl: false }).setView(c, z); L.control.zoom({ position: 'topright', zoomInTitle: 'Ближе', zoomOutTitle: 'Дальше' }).addTo(m); m.attributionControl.setPrefix(false); base(m); return m; };
const svg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">${icons.heart}</svg>`;
const pin = (x, on) => { const u = x.photos?.[0] && photo(x.photos[0]); return L.divIcon({ className: '', iconSize: [46, 54], iconAnchor: [23, 52], html: `<span class="pin${x.seen ? '' : ' want'}${on ? ' on' : ''}">${u?.startsWith('data:image/') ? `<img alt="" src="${u.replace(/"/g, '%22')}">` : svg}</span>` }); };

export function Places() {
  const ref = useRef(), map = useRef(), marks = useRef([]), [ok, setOk] = useState(false), [err, setErr] = useState(false), [want, setWant] = useState(false), [sel, setSel] = useState(null);
  const list = all('place').filter(x => x.seen || want), on = list.filter(x => x.lat != null), off = all('place').filter(x => x.seen && x.lat == null), been = all('place').filter(x => x.seen).length, p = place();
  useEffect(() => { let dead; lib().then(() => { if (dead) return; map.current = make(ref.current, [p.lat, p.lon], 12); map.current.on('click', () => setSel(null)); setOk(true); }).catch(() => setErr(true)); return () => { dead = true; map.current?.remove(); }; }, []);
  const sig = on.map(x => [x.id, x.lat, x.lon, x.seen, x.title, !!(x.photos?.[0] && photo(x.photos[0]))].join()).join('|');
  useEffect(() => { if (!ok) return; marks.current.forEach(m => m.remove()); marks.current = on.map(x => L.marker([x.lat, x.lon], { icon: pin(x, sel === x.id), title: x.title, alt: x.title, zIndexOffset: sel === x.id ? 1000 : 0 }).addTo(map.current).on('click', () => pickIt(x))); }, [ok, sig, sel]);
  useEffect(() => { if (ok && on.length) map.current.fitBounds(L.latLngBounds(on.map(x => [x.lat, x.lon])), { padding: [70, 70], maxZoom: 14 }); }, [ok, want]);
  const pickIt = x => { setSel(x.id); map.current.panTo([x.lat, x.lon]); };
  const cur = list.find(x => x.id === sel);
  return html`<main class="map-page"><div class="map" ref=${ref} role="application" aria-label="Карта мест"></div>
    <header class="map-top"><button class="round" aria-label="Назад" onClick=${() => go('together')}><${Icon} n="chevron-left" /></button><h1>${been ? `Были в ${been} ${been % 10 === 1 && been % 100 !== 11 ? 'месте' : 'местах'}` : 'Ваши места'}</h1></header>
    <div class="map-low">${err && html`<p class="map-note">Карта не загрузилась. Проверь интернет.</p>`}${DEMO && html`<p class="map-note">В предпросмотре карта упрощена, на сайте будет настоящая</p>`}
      ${cur ? html`<article class="map-card">${cur.photos?.[0] && photo(cur.photos[0]) && html`<img src=${photo(cur.photos[0])} alt="" />`}<div><b>${cur.title}</b><span>${cur.seen ? (cur.seenAt ? `${nice(cur.seenAt)} ${parts(cur.seenAt).y}` : 'Уже были') : 'Хотите сходить'}</span></div><button class="btn small" onClick=${() => openSheet('spot', { kind: 'place', id: cur.id })}>Открыть</button></article>`
        : !on.length && html`<p class="map-note big">${off.length ? 'Открой место и поставь точку на карте' : 'Отметь место как «Уже сходили» и поставь точку, оно появится здесь'}</p>`}
      <div class="map-act"><div class="seg" role="group" aria-label="Какие места"><button aria-pressed=${!want} onClick=${() => { setWant(false); setSel(null); }}>Были</button><button aria-pressed=${want} onClick=${() => setWant(true)}>И куда хотим</button></div>
        <button class="round main" aria-label="Добавить место" onClick=${() => openSheet('spot', { kind: 'place', init: { seen: true } })}><${Icon} n="plus" /></button></div>
      ${off.length > 0 && html`<div class="map-off">Без точки: ${off.slice(0, 4).map(x => html`<button onClick=${() => openSheet('spot', { kind: 'place', id: x.id })}>${x.title}</button>`)}</div>`}</div></main>`;
}

export const here = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => no(new Error('Не получилось узнать место. Разреши доступ к геопозиции.')), { timeout: 15000, enableHighAccuracy: true }) : no(new Error('Этот браузер не умеет определять место')));
export function MapPick({ at, q, onPick, onClose }) {
  const ref = useRef(), map = useRef(), [s, setS] = useState(q || ''), [res, setRes] = useState(null), [msg, setMsg] = useState(''), p = at?.lat != null ? at : place();
  useEffect(() => { let dead; lib().then(() => { if (dead) return; map.current = make(ref.current, [p.lat, p.lon], at?.lat != null ? 16 : 12); setTimeout(() => map.current?.invalidateSize(), 320); }).catch(() => setMsg('Карта не загрузилась. Проверь интернет.')); return () => { dead = true; map.current?.remove(); map.current = null; }; }, []);
  const find = async e => { e.preventDefault(); if (!s.trim()) return; setMsg(''); setRes(null); const c = map.current?.getCenter() || { lat: p.lat, lng: p.lon };
    try { const r = await (await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q: s.trim(), format: 'jsonv2', limit: 5, 'accept-language': 'ru', viewbox: [c.lng - 0.6, c.lat + 0.5, c.lng + 0.6, c.lat - 0.5].join() }))).json(); if (r.length) setRes(r); else setMsg('Ничего не нашлось. Подвинь карту вручную.'); } catch { setMsg('Поиск не ответил. Подвинь карту вручную.'); } };
  return html`<${Sheet} title="Точка на карте" wide onClose=${onClose} foot=${html`<button class="btn main" onClick=${() => { const c = map.current?.getCenter(); if (c) onPick({ lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5) }); }}>Поставить здесь</button>`}>
    ${!DEMO && html`<form class="map-find" onSubmit=${find}><input value=${s} placeholder="Название или адрес" aria-label="Найти место" onInput=${e => setS(e.target.value)} /><button class="round" aria-label="Найти"><${Icon} n="search" /></button><button type="button" class="round" aria-label="Где я сейчас" onClick=${() => here().then(c => map.current?.setView([c.lat, c.lon], 17)).catch(e => setMsg(e.message))}><${Icon} n="map-pin" /></button></form>`}
    ${res && html`<ul class="map-res">${res.map(r => html`<li><button onClick=${() => { map.current?.setView([+r.lat, +r.lon], 17); setRes(null); }}>${r.display_name}</button></li>`)}</ul>`}${msg && html`<p class="soft small">${msg}</p>`}
    <div class="map-pick"><div class="map" ref=${ref}></div><span class="pin on" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: svg }}></span></div><p class="soft small">Подвинь карту так, чтобы сердечко стояло на нужном месте.</p></${Sheet}>`;
}

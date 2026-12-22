import { html, useState, useRef, useEffect, Sheet, Icon, Swatches, Steps, Grow, Check, cx } from './ui.js';
import { all, get, put, del, uid, openSheet, closeSheet, patch } from './store.js';
import { count } from './dates.js';
import { play } from './sound.js';

export function Notes() {
  const [q, setQ] = useState('');
  const l = q.trim().toLowerCase();
  const list = all('note').filter(n => !l || [n.title, n.body, ...(n.items || []).map(i => i.t)].join(' ').toLowerCase().includes(l)).sort((a, b) => (b.pinned || 0) - (a.pinned || 0) || b.updated - a.updated);
  return html`<main class="notes-page"><header class="top"><h1>Заметки</h1><div class="pager"><button class="btn main" onClick=${() => openSheet('note', { id: uid() })}><${Icon} n="plus" size="18" />Новая</button></div></header>
    ${all('note').length > 0 && html`<label class="search"><${Icon} n="search" size="20" /><input type="search" value=${q} onInput=${e => setQ(e.target.value)} placeholder="Найти в заметках" aria-label="Найти в заметках" /></label>`}
    ${list.length ? html`<div class="notes">${list.map(n => html`<article key=${n.id} class=${cx('note', 'c-' + (n.color || 'noon'))} onClick=${() => openSheet('note', { id: n.id })}>
        <h2><button onClick=${e => { e.stopPropagation(); openSheet('note', { id: n.id }); }}>${n.title || n.body.split('\n')[0].slice(0, 60) || 'Список'}</button>${n.pinned && html`<${Icon} n="pin" size="16" />`}</h2>
        ${(n.title ? n.body : n.body.split('\n').slice(1).join('\n') || (n.body.length > 60 ? n.body : '')) && html`<p>${(n.title ? n.body : n.body).slice(0, 320)}</p>`}
        ${n.items?.length > 0 && html`<ul>${n.items.slice(0, 7).map((i, j) => html`<li class=${cx(i.done && 'done')}><${Check} on=${i.done} label=${i.t} onClick=${() => { play(i.done ? 'undone' : 'done'); patch(n.id, { items: n.items.map((x, k) => k === j ? { ...x, done: !x.done } : x) }); }} />${i.t}</li>`)}</ul>${n.items.length > 7 && html`<small>ещё ${n.items.length - 7}</small>`}`}</article>`)}</div>`
      : l ? html`<p class="empty">По запросу «${q}» ничего нет.</p>` : html`<div class="empty"><p>Сюда можно складывать мысли, списки покупок, рецепты и всё, что не хочется забыть.</p><button class="btn main" onClick=${() => openSheet('note', { id: uid() })}>Написать первую заметку</button></div>`}</main>`;
}

export function NoteSheet({ id }) {
  const [n, setN] = useState(() => ({ title: '', body: '', items: [], color: 'noon', pinned: false, ...get(id) }));
  const cur = useRef(n), t = useRef(), dirty = useRef(false);
  const full = x => x.title.trim() || x.body.trim() || x.items.length;
  const flush = () => { clearTimeout(t.current); if (!dirty.current) return; dirty.current = false; if (full(cur.current)) put('note', id, cur.current); else if (get(id)) del(id); };
  const set = p => { cur.current = { ...cur.current, ...p }; setN(cur.current); dirty.current = true; clearTimeout(t.current); t.current = setTimeout(flush, 600); };
  useEffect(() => { const f = () => document.visibilityState === 'hidden' && flush(); document.addEventListener('visibilitychange', f); addEventListener('pagehide', flush); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('pagehide', flush); flush(); }; }, []);
  const remove = () => { play('del'); flush(); closeSheet(); del(id, 'Заметка удалена'); };
  return html`<${Sheet} title="Заметка" wide onClose=${closeSheet} foot=${html`<button class="btn danger sq" aria-label="Удалить заметку" onClick=${remove}><${Icon} n="trash-2" size="20" /></button><button class="btn" aria-pressed=${n.pinned} onClick=${() => set({ pinned: !n.pinned })}><${Icon} n=${n.pinned ? 'pin-off' : 'pin'} size="18" />${n.pinned ? 'Открепить' : 'Закрепить'}</button><button class="btn main" onClick=${closeSheet}>Готово</button>`}>
    <div class="form note-form"><input class="title-in" value=${n.title} placeholder="Заголовок" aria-label="Заголовок" onInput=${e => set({ title: e.target.value })} />
      <${Grow} class="body-in" value=${n.body} placeholder="Пиши, сохранится само" aria-label="Текст" onInput=${e => set({ body: e.target.value })} />
      <${Steps} items=${n.items} onChange=${items => set({ items })} placeholder="Добавить пункт списка" />
      <${Swatches} value=${n.color} onChange=${color => set({ color })} /></div></${Sheet}>`;
}

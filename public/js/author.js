import { html, useState, useEffect, Icon, Switch, Grow, Ask, cx } from './ui.js';
import { api, toast, DEMO, S, all } from './store.js';
import { play } from './sound.js';
import { PhotoPick } from './photopick.js';
import { today, niceY, hm, fromHm } from './dates.js';
import { safeUrl } from './more.js';

const demo = () => ({ now: today() + 'T23:59', tzKnown: true, letters: S.letters.map(l => ({ ...l, text: l.text || 'Приходи в субботу к семи, остальное сюрприз', photos: l.photos || [], hint: 1 })).sort((a, b) => a.openAt < b.openAt ? 1 : -1) });

const fresh = () => ({ id: null, text: '', photos: [], date: today(), time: '09:00', now: true, hint: false });
export function Author() {
  const [d, setD] = useState(null), [f, setF] = useState(fresh), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState(null);
  const set = p => setF(x => ({ ...x, ...p }));
  const load = () => DEMO ? setD(demo()) : api('/letters').then(setD).catch(e => setErr(e.status ? e.message : 'Нет связи. Записки загрузятся, когда появится интернет.'));
  useEffect(() => { load(); }, []);
  const save = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const now = d?.tzKnown ? d.now : `${today()}T${new Date().toTimeString().slice(0, 5)}`;
    if (DEMO) { setErr('В предпросмотре записки не отправляются. На готовом сайте она получит её сразу.'); setBusy(false); return; }
    try {
      await api('/letters' + (f.id ? '/' + f.id : ''), { text: f.text, photos: f.photos, openAt: f.now ? now : `${f.date}T${f.time}`, hint: f.hint && !f.now, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: -new Date().getTimezoneOffset() }, f.id ? 'PUT' : 'POST');
      play('letter'); toast(f.id ? 'Записка изменена' : f.now ? 'Записка отправлена' : `Записка откроется ${niceY(f.date)} в ${hm(fromHm(f.time))}`); setF(fresh()); await load();
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const wishes = all('wish').filter(w => !w.got);
  const state = l => l.readAt ? `Прочитала ${new Date(l.readAt).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : l.openAt <= d.now ? 'Ждёт, пока откроет' : `Откроется ${niceY(l.openAt.slice(0, 10))} в ${hm(fromHm(l.openAt.slice(11)))}`;
  return html`<main class="author page"><header class="top"><h1>Записки для неё</h1></header>
    <form class="form compose" onSubmit=${save}>
      <${Grow} class="body-in" value=${f.text} placeholder="Удачи на экзамене. Вечером жду тебя у кинотеатра" aria-label="Текст записки" onInput=${e => set({ text: e.target.value })} />
      <${PhotoPick} id="ph" ids=${f.photos} onChange=${photos => set({ photos })} />
      <${Switch} label="Отправить сразу" on=${f.now} onChange=${now => set({ now })} />
      ${!f.now && html`<div class="row2"><label>День<input type="date" required value=${f.date} min=${today()} onChange=${e => set({ date: e.target.value })} /></label><label>Время у неё<input type="time" required value=${f.time} onChange=${e => set({ time: e.target.value })} /></label></div>
        <${Switch} label="Показать, что записка ждёт" hint="Она увидит дату, но не текст" on=${f.hint} onChange=${hint => set({ hint })} />`}
      ${err && html`<p class="err" role="alert">${err}</p>`}
      <div class="acts">${f.id && html`<button type="button" class="btn" onClick=${() => setF(fresh())}>Отменить</button>`}<button class="btn main" disabled=${busy || (!f.text.trim() && !f.photos.length)}>${f.id ? 'Сохранить' : f.now ? 'Отправить' : 'Запланировать'}</button></div></form>
    ${d?.letters.length > 0 && html`<h2>Написанные</h2><ul class="letters">${d.letters.map(l => html`<li class="lt" key=${l.id}><${Icon} n=${l.readAt ? 'mail-open' : l.openAt <= d.now ? 'mail' : 'clock'} size="24" /><span><b>${l.text || 'Фото'}</b>${state(l)}${l.photos.length ? `. Фото: ${l.photos.length}` : ''}${l.heart ? '. Прислала сердечко' : ''}</span>
      ${!l.readAt && html`<button class="ghost" aria-label="Изменить" onClick=${() => { setF({ id: l.id, text: l.text, photos: l.photos, date: l.openAt.slice(0, 10), time: l.openAt.slice(11), now: l.openAt <= d.now, hint: !!l.hint }); scrollTo({ top: 0, behavior: 'smooth' }); }}><${Icon} n="pencil" size="18" /></button>`}
      <button class="ghost" aria-label="Удалить" onClick=${() => setAsk(l)}><${Icon} n="trash-2" size="18" /></button></li>`)}</ul>`}
    ${html`<h2>Её желания</h2>${wishes.length ? html`<ul class="wishes">${wishes.map(w => html`<li><div><b>${w.title}</b>${w.price && html`<span>${w.price}</span>`}</div>${safeUrl(w.link) && html`<a class="round" href=${safeUrl(w.link)} target="_blank" rel="noopener noreferrer" aria-label=${'Открыть ссылку: ' + w.title}><${Icon} n="link" size="20" /></a>`}</li>`)}</ul>` : html`<p class="soft">Здесь появятся желания, которые она решит показать.</p>`}`}
    ${ask && html`<${Ask} title="Удалить записку?" text=${ask.readAt ? 'У неё записка тоже исчезнет.' : 'Она её не увидит.'} options=${[['Удалить', async () => { try { await api('/letters/' + ask.id, {}, 'DELETE'); await load(); } catch (e) { setErr(e.message); } }, 'danger']]} onClose=${() => setAsk(null)} />`}</main>`;
}

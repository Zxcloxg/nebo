import { api, DEMO, S } from './store.js';
const key = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const reg = () => navigator.serviceWorker.ready;
const send = s => api('/push', { endpoint: s.endpoint, p256dh: b64(s.getKey('p256dh')), auth: b64(s.getKey('auth')) });
export async function isOn() { if (DEMO || !supported() || Notification.permission !== 'granted') return false; return !!(await (await reg()).pushManager.getSubscription()); }
export async function turnOn() {
  // Разрешение просим сразу по нажатию, иначе iPhone его не покажет
  if (await Notification.requestPermission() !== 'granted') throw new Error('Уведомления запрещены. Разреши их для этого сайта в настройках телефона или браузера.');
  const r = await reg(), { vapid } = await api('/me'), k = key(vapid);
  let s = await r.pushManager.getSubscription();
  if (s && b64(s.options.applicationServerKey || new ArrayBuffer(0)) !== vapid) { await s.unsubscribe(); s = null; }
  s ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  await send(s);
}
export async function turnOff() {
  if (!supported()) return;
  const s = await (await reg()).pushManager.getSubscription();
  if (s) { await api('/push/off', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
}
// Браузер иногда меняет подписку сам, поэтому при запуске подтверждаем её на сервере
export async function refresh() { try { if (await isOn()) await send(await (await reg()).pushManager.getSubscription()); } catch {} }

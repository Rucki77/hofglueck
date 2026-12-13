// Cloud-Speicher, Besuche und Geschenke (über /api/farm auf Vercel)
import * as G from './game';
import { ITEMS } from './data';

const API = '/api/farm';
export const cloudAvailable = () => location.protocol === 'https:' || location.hostname === 'localhost';

async function call(a: string, method: 'GET' | 'POST', payload?: any, query: Record<string, string> = {}) {
  const q = new URLSearchParams({ a, ...query }).toString();
  const r = await fetch(`${API}?${q}`, method === 'POST' ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload || {}) } : undefined);
  let data: any = null;
  try { data = await r.json(); } catch { /* leer */ }
  return { ok: r.ok, status: r.status, data };
}

export const cloud = { status: 'aus' as 'aus' | 'ok' | 'fehler' | 'sync', lastPlay: -1, conflict: null as null | { play: number } };

export async function ensureCloud() {
  if (G.S.cloud || !cloudAvailable() || G.visiting) return !!G.S.cloud;
  try {
    const r = await call('register', 'POST');
    if (r.ok && r.data?.id) { G.S.cloud = { id: r.data.id, key: r.data.key, last: 0 }; G.save(); G.changed(); return true; }
  } catch { /* offline */ }
  cloud.status = 'fehler';
  return false;
}
function snapshot() {
  const s = JSON.parse(JSON.stringify(G.S));
  delete s.cloud;
  return s;
}
export async function cloudSave(force = false) {
  const c = G.S.cloud;
  if (!c || G.visiting || !cloudAvailable()) return false;
  if (!force && cloud.lastPlay === G.S.play) return true;
  cloud.status = 'sync';
  try {
    const r = await call('save', 'POST', { id: c.id, key: c.key, state: snapshot(), force });
    if (r.ok) { c.last = Date.now(); cloud.lastPlay = G.S.play; cloud.status = 'ok'; cloud.conflict = null; G.save(); return true; }
    if (r.status === 409) { cloud.conflict = { play: r.data?.play || 0 }; cloud.status = 'ok'; return false; }
  } catch { /* offline */ }
  cloud.status = 'fehler';
  return false;
}
export async function cloudFetch() {
  const c = G.S.cloud;
  if (!c) return null;
  const r = await call('load', 'GET', undefined, { id: c.id, key: c.key });
  return r.ok ? r.data : null;
}
export async function loadFromCloud() {
  const c = G.S.cloud; if (!c) return false;
  const f = await cloudFetch();
  if (!f?.state) return false;
  const ok = G.loadState(f.state, c);
  if (ok) { cloud.lastPlay = G.S.play; cloud.conflict = null; }
  return ok;
}
export const deviceCode = () => (G.S.cloud ? `${G.S.cloud.id}-${G.S.cloud.key}` : '');
export async function loadByCode(code: string) {
  const m = code.trim().match(/^([A-Za-z0-9]{6})-([a-f0-9]{40})$/);
  if (!m) return 'Ungültiger Code';
  const creds = { id: m[1].toUpperCase(), key: m[2], last: 0 };
  const r = await call('load', 'GET', undefined, { id: creds.id, key: creds.key });
  if (!r.ok) return r.status === 403 ? 'Code passt nicht' : 'Keine Verbindung';
  if (!r.data?.state) return 'Zu diesem Code gibt es noch keinen gespeicherten Hof';
  return G.loadState(r.data.state, creds) ? '' : 'Spielstand defekt';
}
export async function fetchVisit(id: string) {
  const r = await call('visit', 'GET', undefined, { id: id.toUpperCase() });
  if (!r.ok) return { error: r.status === 404 ? 'Diesen Hof gibt es nicht (oder er wurde noch nie gesichert)' : 'Keine Verbindung' };
  return r.data as { id: string; name: string; level: number; state: any };
}
export async function sendGift(to: string, items: [string, number][], msg: string) {
  const c = G.S.cloud; if (!c) return 'Cloud ist nicht aktiv';
  for (const [id, n] of items) if (!G.has(id, n)) return `Du hast nicht genug ${ITEMS.get(id)?.name}`;
  for (const [id, n] of items) G.addItem(id, -n);
  G.changed();
  try {
    const r = await call('gift', 'POST', { id: c.id, key: c.key, to: to.toUpperCase(), items, msg, fromName: G.S.farmName });
    if (r.ok) { G.save(); return ''; }
    for (const [id, n] of items) G.addItem(id, n);
    G.changed();
    return r.status === 404 ? 'Diesen Hof gibt es nicht' : r.status === 429 ? 'Der Briefkasten dort ist voll' : 'Senden fehlgeschlagen';
  } catch {
    for (const [id, n] of items) G.addItem(id, n);
    G.changed();
    return 'Keine Verbindung';
  }
}
export async function checkInbox() {
  const c = G.S.cloud; if (!c || G.visiting) return [];
  try {
    const r = await call('inbox', 'GET', undefined, { id: c.id, key: c.key });
    if (!r.ok) return [];
    const gifts = (r.data?.gifts || []) as { from: string; fromName: string; items: [string, number][]; msg: string }[];
    for (const g of gifts) {
      for (const [id, n] of g.items) if (ITEMS.has(id)) G.addItem(id, n);
      if (g.from && g.fromName) G.addFriend(g.from, g.fromName);
    }
    if (gifts.length) { G.save(); G.changed(); }
    return gifts;
  } catch { return []; }
}

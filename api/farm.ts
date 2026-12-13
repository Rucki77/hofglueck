// Hofglück Cloud-API: Spielstand speichern/laden, Höfe besuchen, Geschenke
// Speicher: privater Vercel-Blob-Store (BLOB_READ_WRITE_TOKEN)
import { put, get, list, del } from '@vercel/blob';

const ID_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const KEY_RE = /^[a-f0-9]{40}$/;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_BODY = 3_000_000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function sha(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function rand(n: number, alphabet = ALPHA) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map(x => alphabet[x % alphabet.length]).join('');
}
const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

async function readJson<T>(path: string): Promise<T | null> {
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text()) as T;
}
async function writeJson(path: string, data: unknown) {
  await put(path, JSON.stringify(data), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
}
async function auth(id: unknown, key: unknown) {
  if (typeof id !== 'string' || typeof key !== 'string' || !ID_RE.test(id) || !KEY_RE.test(key)) return false;
  const meta = await readJson<{ h: string }>(`meta/${id}.json`);
  return !!meta && meta.h === (await sha(key));
}
async function body(req: Request): Promise<any> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) throw new Error('too_large');
  const t = await req.text();
  if (t.length > MAX_BODY) throw new Error('too_large');
  return JSON.parse(t || '{}');
}

export async function GET(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const a = u.searchParams.get('a');
  const id = (u.searchParams.get('id') || '').toUpperCase();
  try {
    if (a === 'health') {
      const p = `health/${hex(4)}.json`;
      await writeJson(p, { ok: true, t: Date.now() });
      const back = await readJson<{ ok: boolean }>(p);
      await del(p);
      return json({ ok: !!back?.ok, blob: !!process.env.BLOB_READ_WRITE_TOKEN });
    }
    if (a === 'selftest') {
      const base = 'https://x.local/api/farm';
      const post = async (act: string, data: any) => { const r = await POST(new Request(`${base}?a=${act}`, { method: 'POST', body: JSON.stringify(data) })); return { s: r.status, d: await r.json() }; };
      const getr = async (q: string): Promise<{ s: number; d: any }> => { const r: Response = await GET(new Request(`${base}?${q}`)); return { s: r.status, d: await r.json() }; };
      const A = (await post('register', {})).d, B = (await post('register', {})).d;
      const st = { ents: [{ id: 1, kind: 'house' }], ground: [], land: 0, level: 3, farmName: 'Testhof', play: 5000, cloud: { secret: 1 } };
      const sv = await post('save', { id: A.id, key: A.key, state: st });
      const bad = await post('save', { id: A.id, key: B.key, state: st });
      const old = await post('save', { id: A.id, key: A.key, state: { ...st, play: 0 } });
      st.play = 999999; await post('save', { id: A.id, key: A.key, state: st });
      const old2 = await post('save', { id: A.id, key: A.key, state: { ...st, play: 1000 } });
      const ld = await getr(`a=load&id=${A.id}&key=${A.key}`);
      const vs = await getr(`a=visit&id=${A.id}`);
      const gf = await post('gift', { id: B.id, key: B.key, to: A.id, items: [['wheat', 5]], fromName: 'B' });
      const ib = await getr(`a=inbox&id=${A.id}&key=${A.key}`);
      const ib2 = await getr(`a=inbox&id=${A.id}&key=${A.key}`);
      await del([`meta/${A.id}.json`, `meta/${B.id}.json`, `farms/${A.id}.json`]);
      return json({ reg: !!A.id && !!B.id, save: sv.s, badKey: bad.s, olderSmallDiff: old.s, olderBig: old2.s, load: ld.d?.state?.farmName, loadHasCloud: !!ld.d?.state?.cloud, visit: vs.d?.name, visitHasInv: 'inv' in (vs.d?.state || {}), gift: gf.s, inbox: ib.d?.gifts?.length, inboxAfter: ib2.d?.gifts?.length });
    }
    if (a === 'visit') {
      if (!ID_RE.test(id)) return json({ error: 'bad_id' }, 400);
      const f = await readJson<{ name: string; level: number; state: any; updated: number }>(`farms/${id}.json`);
      if (!f) return json({ error: 'not_found' }, 404);
      const s = f.state || {};
      const view = { ents: s.ents, ground: s.ground, land: s.land, level: s.level, farmName: s.farmName, pets: s.pets, created: s.created };
      return json({ id, name: f.name, level: f.level, updated: f.updated, state: view });
    }
    if (a === 'load') {
      if (!(await auth(id, u.searchParams.get('key')))) return json({ error: 'auth' }, 403);
      const f = await readJson<any>(`farms/${id}.json`);
      return json(f || { state: null });
    }
    if (a === 'inbox') {
      if (!(await auth(id, u.searchParams.get('key')))) return json({ error: 'auth' }, 403);
      const { blobs } = await list({ prefix: `inbox/${id}/`, limit: 50 });
      const gifts = [];
      for (const b of blobs) { const g = await readJson<any>(b.pathname); if (g) gifts.push(g); }
      if (blobs.length) await del(blobs.map(b => b.pathname));
      return json({ gifts });
    }
    return json({ error: 'unknown' }, 400);
  } catch (e: any) {
    return json({ error: 'server', detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}

export async function POST(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const a = u.searchParams.get('a');
  try {
    const b = await body(req);
    if (a === 'register') {
      let id = '';
      for (let i = 0; i < 6; i++) { id = rand(6); if (!(await readJson(`meta/${id}.json`))) break; }
      const key = hex(20);
      await writeJson(`meta/${id}.json`, { h: await sha(key), created: Date.now() });
      return json({ id, key });
    }
    if (a === 'save') {
      const id = String(b.id || '').toUpperCase();
      if (!(await auth(id, b.key))) return json({ error: 'auth' }, 403);
      const st = b.state;
      if (!st || typeof st !== 'object' || !Array.isArray(st.ents)) return json({ error: 'bad_state' }, 400);
      delete st.cloud;
      const old = await readJson<{ play: number }>(`farms/${id}.json`);
      const play = Number(st.play) || 0;
      if (old && !b.force && old.play > play + 120000) return json({ error: 'newer', play: old.play }, 409);
      await writeJson(`farms/${id}.json`, { name: String(st.farmName || 'Hof').slice(0, 30), level: Number(st.level) || 1, play, updated: Date.now(), state: st });
      return json({ ok: true, updated: Date.now() });
    }
    if (a === 'gift') {
      const id = String(b.id || '').toUpperCase(), to = String(b.to || '').toUpperCase();
      if (!(await auth(id, b.key))) return json({ error: 'auth' }, 403);
      if (!ID_RE.test(to) || to === id) return json({ error: 'bad_to' }, 400);
      if (!(await readJson(`meta/${to}.json`))) return json({ error: 'not_found' }, 404);
      const items = Array.isArray(b.items) ? b.items.slice(0, 5).filter((x: any) => Array.isArray(x) && typeof x[0] === 'string' && x[0].length < 40 && Number.isInteger(x[1]) && x[1] > 0 && x[1] <= 999) : [];
      if (!items.length) return json({ error: 'no_items' }, 400);
      const { blobs } = await list({ prefix: `inbox/${to}/`, limit: 30 });
      if (blobs.length >= 30) return json({ error: 'inbox_full' }, 429);
      await writeJson(`inbox/${to}/${Date.now()}-${hex(3)}.json`, { from: id, fromName: String(b.fromName || '').slice(0, 30), items, msg: String(b.msg || '').slice(0, 120), ts: Date.now() });
      return json({ ok: true });
    }
    return json({ error: 'unknown' }, 400);
  } catch (e: any) {
    const m = String(e?.message || e);
    return json({ error: m === 'too_large' ? 'too_large' : 'server', detail: m.slice(0, 200) }, m === 'too_large' ? 413 : 500);
  }
}

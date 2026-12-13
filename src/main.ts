import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './style.css';
import * as G from './game';
import { initRender, frame, addFloat, addBurst, addFlyer, addHearts, farmerGoTo } from './render';
import { ITEMS } from './data';
import { buildUI, refreshHUD, toast, showLevelUp, showWelcome, showDaily, showGifts, showConflict, visitById } from './ui';
import * as C from './cloud';
import { initInput, inertia } from './input';
import { shopTick, shopFrame, shopOpen } from './shop';
import { bizOpen, bizFrame, bizTick } from './biz';
import { yardOpen, yardFrame, yardTick } from './yard';
import { audio } from './audio';
import { setSeason } from './sprites';

const fresh = !G.load();
if (fresh) { G.newGame(); G.save(); }

setSeason(G.season());
buildUI();
const canvas = document.getElementById('world') as HTMLCanvasElement;
initRender(canvas);
initInput(canvas);

G.on(e => {
  if (e.t === 'float') addFloat(e.x, e.y, e.text, e.color);
  else if (e.t === 'burst') addBurst(e.x, e.y, e.color, e.n);
  else if (e.t === 'levelup') showLevelUp(e.level);
  else if (e.t === 'toast') toast(e.text, e.kind);
  else if (e.t === 'sound') (audio as any)[e.s]?.();
  else if (e.t === 'collect') { addFlyer(e.x, e.y, ITEMS.get(e.id)?.icon || '📦', e.n); farmerGoTo(e.x, e.y); }
  else if (e.t === 'hearts') addHearts(e.x, e.y);
  else if (e.t === 'animal') audio.animal(e.id);
});
G.onChange(() => refreshHUD(true));
refreshHUD();

let last = performance.now();
function loop() {
  const t = performance.now();
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  G.tick();
  G.flushChange();
  inertia(dt);
  shopTick(dt);
  bizTick(dt); yardTick(dt); if (yardOpen()) yardFrame(); else if (bizOpen()) bizFrame(); else if (shopOpen()) shopFrame(); else frame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

setInterval(() => G.save(), 4000);
// HUD regelmäßig aktualisieren (Fortschritt, Quests)
setInterval(() => refreshHUD(false), 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
window.addEventListener('pagehide', () => G.save());

if (fresh) showWelcome(() => {});
else {
  const away = Date.now() - (G.S.created || 0);
  void away;
  toast('Willkommen zurück auf deinem Hof! 🌻', 'good');
  setTimeout(showDaily, 600);
}
// Tageswechsel bei offenem Spiel
setInterval(() => { if (G.dailyPending() && document.getElementById('modal')!.classList.contains('hidden')) showDaily(); }, 60000);

// Debug-Zugriff für Tests (nur mit #debug in der URL)
if (location.hash.includes('debug')) {
  Promise.all([import('./render'), import('./data'), import('./shop'), import('./biz'), import('./bizdata'), import('./ui'), import('./yard')]).then(([R, D, SH, BZ, BD, UI, YD]) => { (window as any).HG = { G, R, D, SH, BZ, BD, UI, YD }; });
}

// Offline-Unterstützung (nicht in der Einzeldatei-Version)
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'single' && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Cloud: automatisch verbinden, regelmäßig sichern, Post abholen
async function cloudCycle(first = false) {
  if (!C.cloudAvailable() || G.visiting) return;
  if (!(await C.ensureCloud())) return;
  if (first) {
    const f = await C.cloudFetch().catch(() => null);
    if (f?.state && (f.play || 0) > G.S.play + 60000) { showConflict(f.play); return; }
  }
  await C.cloudSave();
  if (C.cloud.conflict) { showConflict(C.cloud.conflict.play); C.cloud.conflict = null; return; }
  const gifts = await C.checkInbox();
  if (gifts.length) showGifts(gifts);
}
setTimeout(() => cloudCycle(true), 2500);
setInterval(() => cloudCycle(), 90000);
document.addEventListener('visibilitychange', () => { if (document.hidden) C.cloudSave(); else cloudCycle(true); });
const visitParam = new URLSearchParams(location.search).get('visit');
if (visitParam) setTimeout(() => visitById(visitParam), 1800);

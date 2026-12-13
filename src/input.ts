import { cam, screenToTile, clampCam, ghost, hover, previewSprite, hitActor } from './render';
import * as G from './game';
import { S, Entity, entAt, fmtTime } from './game';
import { ui, setMode, updateModeChip, openBuilding, openPen, openObstacle, openLand, openInfo, toast, confirmPlace, confirmMove, sheetOpen, openFishing } from './ui';
import { cropById, treeById, decoById, animalById, buildingById } from './data';
import { audio } from './audio';
import { openShopScreen } from './shop';

type Gest = 'none' | 'pending' | 'pan' | 'swipe' | 'pinch' | 'ghost';
const ptrs = new Map<number, { x: number; y: number }>();
let gest: Gest = 'none';
let sx = 0, sy = 0, lx = 0, ly = 0, moved = 0;
let swipeKind: 'harvest' | 'seed' | 'path' = 'harvest';
let lastTile = { x: -99, y: -99 };
let pinch = { d: 0, z: 1, mx: 0, my: 0 };
let ghostOff = { x: 0, y: 0 };
let velocity = { x: 0, y: 0 }, lastMoveT = 0;

export function initInput(canvas: HTMLCanvasElement) {
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * 0.0015);
    zoomAt(e.clientX, e.clientY, cam.z * f);
  }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => { if (e.key === 'Escape') setMode('hand'); });
}
function zoomAt(px: number, py: number, nz: number) {
  const before = screenToTile(px, py);
  cam.z = Math.max(0.25, Math.min(1.7, nz));
  const after = screenToTile(px, py);
  const dfx = after.fx - before.fx, dfy = after.fy - before.fy;
  cam.x -= (dfx - dfy) * 64; cam.y -= (dfx + dfy) * 32;
  clampCam();
}
export function inertia(dt: number) {
  if (gest !== 'none' || (Math.abs(velocity.x) < 2 && Math.abs(velocity.y) < 2)) return;
  cam.x -= velocity.x * dt / cam.z; cam.y -= velocity.y * dt / cam.z;
  velocity.x *= Math.pow(0.02, dt); velocity.y *= Math.pow(0.02, dt);
  clampCam();
}

function down(e: PointerEvent) {
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
  audio.unlock();
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  velocity = { x: 0, y: 0 };
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    gest = 'pinch'; return;
  }
  if (ptrs.size > 2) return;
  sx = lx = e.clientX; sy = ly = e.clientY; moved = 0;
  const t = screenToTile(e.clientX, e.clientY);
  lastTile = { x: t.x, y: t.y };
  gest = 'pending';
  const ent = entAt(t.x, t.y);
  if (G.visiting) return;
  if (ui.mode === 'hand') {
    if (ent && ((ent.kind === 'plot' && G.isRipe(ent)) || (ent.kind === 'tree' && ent.ready && G.now() >= ent.ready))) { gest = 'swipe'; swipeKind = 'harvest'; apply(t.x, t.y); }
  } else if (ui.mode === 'seed') {
    if ((ent && ent.kind === 'plot' && (G.isRipe(ent) || !ent.crop)) || (!ent && G.canPlant(t.x, t.y) && G.inMap(t.x, t.y))) { gest = 'swipe'; swipeKind = 'seed'; apply(t.x, t.y); }
  } else if (ui.mode === 'place' && ui.place?.kind === 'deco' && decoById.get(ui.place.def)!.path) {
    if (G.isOwned(t.x, t.y)) { gest = 'swipe'; swipeKind = 'path'; apply(t.x, t.y); }
  } else if ((ui.mode === 'place' || (ui.mode === 'move' && ui.moving)) && ghost.on) {
    if (t.x >= ghost.x && t.y >= ghost.y && t.x < ghost.x + ghost.w && t.y < ghost.y + ghost.h) { gest = 'ghost'; ghostOff = { x: t.x - ghost.x, y: t.y - ghost.y }; }
  }
}
function move(e: PointerEvent) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gest === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    zoomAt(mx, my, pinch.z * d / pinch.d);
    cam.x -= (mx - pinch.mx) / cam.z; cam.y -= (my - pinch.my) / cam.z;
    pinch.mx = mx; pinch.my = my; clampCam();
    return;
  }
  const dx = e.clientX - lx, dy = e.clientY - ly;
  moved += Math.abs(dx) + Math.abs(dy);
  const tnow = performance.now();
  if (gest === 'pending' && Math.hypot(e.clientX - sx, e.clientY - sy) > 9) gest = 'pan';
  if (gest === 'pan') {
    cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam();
    const dt = Math.max(1, tnow - lastMoveT) / 1000;
    velocity = { x: dx / dt * 0.8, y: dy / dt * 0.8 };
  }
  if (gest === 'swipe') {
    // alle Kacheln auf der Strecke abarbeiten
    const steps = Math.ceil(Math.hypot(dx, dy) / 6) + 1;
    for (let i = 1; i <= steps; i++) {
      const t = screenToTile(lx + dx * i / steps, ly + dy * i / steps);
      if (t.x !== lastTile.x || t.y !== lastTile.y) { lastTile = { x: t.x, y: t.y }; apply(t.x, t.y); }
    }
  }
  if (gest === 'ghost') {
    const t = screenToTile(e.clientX, e.clientY);
    const nx = t.x - ghostOff.x, ny = t.y - ghostOff.y;
    if (nx !== ghost.x || ny !== ghost.y) { ghost.x = nx; ghost.y = ny; ghost.ok = G.canPlace(nx, ny, ghost.w, ghost.h, ui.moving?.id); }
  }
  lx = e.clientX; ly = e.clientY; lastMoveT = tnow;
}
function up(e: PointerEvent) {
  ptrs.delete(e.pointerId);
  if (gest === 'pinch') { if (ptrs.size === 0) gest = 'none'; else { const p = [...ptrs.values()][0]; lx = p.x; ly = p.y; gest = 'pan'; } return; }
  if (gest === 'pending' && moved < 12) tap(e.clientX, e.clientY);
  if (gest !== 'pan') velocity = { x: 0, y: 0 };
  if (performance.now() - lastMoveT > 80) velocity = { x: 0, y: 0 };
  if (gest === 'ghost') updateModeChip();
  gest = 'none';
}

// Wisch-Aktion auf einer Kachel
function apply(x: number, y: number) {
  const e = entAt(x, y);
  if (swipeKind === 'harvest') {
    if (!e) return;
    if (e.kind === 'plot') G.harvest(e);
    else if (e.kind === 'tree') G.harvestTree(e);
  } else if (swipeKind === 'seed') {
    if (e && e.kind === 'plot' && G.isRipe(e)) G.harvest(e);
    const e2 = entAt(x, y);
    if (!e2 || (e2.kind === 'plot' && !e2.crop)) {
      if (!G.canPlant(x, y)) return;
      const c = cropById.get(S.seed)!;
      if (S.coins < c.cost) { if (!noMoneyWarned) { toast('Nicht genug Münzen für Saatgut 🪙', 'bad'); audio.error(); noMoneyWarned = true; setTimeout(() => noMoneyWarned = false, 1500); } return; }
      G.plant(x, y, S.seed, true);
    }
  } else if (swipeKind === 'path' && ui.place) {
    G.buyPlace(ui.place, x, y);
  }
}
let noMoneyWarned = false;

function tap(px: number, py: number) {
  if (G.visiting) { const a = hitActor(px, py); if (a) G.emit({ t: 'hearts', x: a.fx, y: a.fy }); return; }
  const t = screenToTile(px, py);
  hover.x = t.x; hover.y = t.y; hover.t = performance.now();
  const e = entAt(t.x, t.y);
  const b = G.landBounds();
  // „Zu verkaufen“-Schild
  if (G.nextExpansion() && Math.abs(t.x - (b.x1 + 1)) <= 1 && Math.abs(t.y - (b.y1 + 1)) <= 1 && !G.isOwned(t.x, t.y)) { audio.click(); openLand(); return; }

  if (ui.mode === 'hand') {
    const a = hitActor(px, py);
    if (a) {
      if (a.kind === 'pet') { G.petPet(a.id, { x: a.fx, y: a.fy }); return; }
      const tips = ['Tipp: Wische über reife Felder, um viele auf einmal zu ernten! 🌾', 'Tipp: Aufträge bringen die meisten Münzen. 📋', 'Tipp: Deko macht den Hof schöner – und bringt mehr Münzen! 🌸', 'Tipp: Bei Regen wachsen Pflanzen schneller. 🌧️', 'Tipp: Im Werkzeugkasten kannst du alles auf einmal ernten. 🧰', 'Tipp: Hast du heute schon am Glücksrad gedreht? 🎡', 'Hallo! Schön, dass du da bist! 👋'];
      audio.click(); toast(`👩‍🌾 ${tips[Math.floor(Math.random() * tips.length)]}`, 'info'); G.emit({ t: 'hearts', x: a.fx, y: a.fy }); return;
    }
  }
  if (ui.mode === 'place' && ui.place) {
    const info = G.placeInfo(ui.place);
    const gx = t.x - Math.floor((info.w - 1) / 2), gy = t.y - Math.floor((info.h - 1) / 2);
    if (ghost.on && gx === ghost.x && gy === ghost.y) { confirmPlace(); return; }
    ghost.on = true; ghost.x = gx; ghost.y = gy; ghost.ok = G.canPlace(gx, gy, info.w, info.h);
    audio.click(); updateModeChip(); return;
  }
  if (ui.mode === 'move') {
    if (!ui.moving) {
      if (!e || e.kind === 'obstacle' || e.kind === 'plot') { if (e?.kind === 'plot') toast('Felder kannst du entfernen und neu anlegen', 'info'); return; }
      ui.moving = e;
      ghost.w = e.w; ghost.h = e.h; ghost.x = e.x; ghost.y = e.y; ghost.ok = true; ghost.on = true;
      ghost.sprite = previewSprite(e.kind, e.def);
      audio.click(); updateModeChip(); return;
    }
    const gx = t.x - Math.floor((ghost.w - 1) / 2), gy = t.y - Math.floor((ghost.h - 1) / 2);
    if (gx === ghost.x && gy === ghost.y) { confirmMove(); return; }
    ghost.x = gx; ghost.y = gy; ghost.ok = G.canPlace(gx, gy, ghost.w, ghost.h, ui.moving.id);
    audio.click(); updateModeChip(); return;
  }
  if (ui.mode === 'remove') {
    if (!e) { G.removeAt(t.x, t.y); return; }
    if (e.kind === 'house' || e.kind === 'obstacle' || e.kind === 'shop') { toast(e.kind === 'house' ? 'Dein Bauernhaus bleibt stehen 🏡' : e.kind === 'shop' ? 'Der Hofladen bleibt – du kannst ihn aber verschieben ✋' : 'Hindernisse räumst du mit 👆 weg', 'info'); return; }
    if (e.kind === 'building' || e.kind === 'pen') { removeConfirm(e); return; }
    G.removeAt(t.x, t.y); return;
  }
  if (ui.mode === 'seed') {
    if (e && (e.kind === 'building' || e.kind === 'pen' || e.kind === 'tree' || e.kind === 'obstacle' || e.kind === 'house' || e.kind === 'shop')) { handTap(e); return; }
    return; // Wischen hat's schon erledigt
  }
  if (e) handTap(e);
  else if (G.isWater(t.x, t.y)) { audio.click(); openFishing(); }
  else if (G.isOwned(t.x, t.y)) {
    const c = cropById.get(S.seed)!;
    toast(`Tipp: Wähle 🌱 Säen, um hier ${c.icon} zu pflanzen`, 'info');
  } else if (!G.isOwned(t.x, t.y)) toast('Dieses Land gehört dir noch nicht – siehe 🛒 Land', 'info');
}

function handTap(e: Entity) {
  switch (e.kind) {
    case 'plot': {
      if (!e.crop) { if (G.plant(e.x, e.y, S.seed)) return; return; }
      if (G.isRipe(e)) { G.harvest(e); return; }
      const c = cropById.get(e.crop.id)!;
      toast(`${c.icon} ${c.name}: noch ${fmtTime((e.crop.t1 - G.now()) / 1000)}`, 'info');
      return;
    }
    case 'tree': {
      if (G.harvestTree(e)) return;
      const tr = treeById.get(e.def)!;
      toast(`${tr.icon} ${tr.name}: reif in ${fmtTime(((e.ready || 0) - G.now()) / 1000)}`, 'info');
      return;
    }
    case 'building': {
      if (G.collectBuilding(e)) return;
      audio.click(); openBuilding(e); return;
    }
    case 'pen': {
      const a = animalById.get(e.def)!;
      if (G.penReady(e)) { G.collectPen(e); if (G.has(a.feed)) G.feedPen(e); return; }
      if (!e.fed && G.has(a.feed)) { G.feedPen(e); return; }
      audio.animal(e.def); openPen(e); return;
    }
    case 'obstacle': audio.click(); openObstacle(e); return;
    case 'shop': openShopScreen(); return;
    case 'house': {
      audio.click();
      const hrs = S.play / 3600000;
      openInfo(`🏡 ${S.farmName}`, `Willkommen daheim! Du spielst seit ${hrs < 1 ? Math.round(hrs * 60) + ' Minuten' : hrs.toFixed(1).replace('.', ',') + ' Stunden'}.<br><br>Hofschönheit: <b>${G.beauty()}</b> 🌸 → +${Math.round(G.beautyBonus() * 100)}% Münzen.<br>Felder: <b>${S.ents.filter(x => x.kind === 'plot').length}</b> · Gebäude: <b>${S.ents.filter(x => x.kind === 'building').length}</b> · Tiere: <b>${S.ents.filter(x => x.kind === 'pen').reduce((s, x) => s + (x.animals || 0), 0)}</b>`);
      return;
    }
    case 'deco': { const d = decoById.get(e.def)!; toast(`${d.name} · 🌸 +${d.beauty} Schönheit`, 'info'); return; }
  }
}
function removeConfirm(e: Entity) {
  const name = e.kind === 'building' ? buildingById.get(e.def)!.name : animalById.get(e.def)!.name;
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><p>${name} wirklich abreißen? Du bekommst ${G.fmt(G.refundValue(e))} 🪙 zurück. Waren in Arbeit gehen verloren.</p><div class="rowbtns"><button class="btn" id="mNo">Behalten</button><button class="btn warn" id="mYes">Abreißen</button></div></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mNo') as HTMLElement).onclick = () => m.classList.add('hidden');
  (m.querySelector('#mYes') as HTMLElement).onclick = () => { m.classList.add('hidden'); G.removeAt(e.x, e.y); };
}
export const _unused = sheetOpen;

// ============================================================================
//  VIEW — scenes, cameras, zoom levels, focus chain and smooth transitions
//  Scenes: iso (levels 1-3), planet (4-5), orbit (6), star (7-8)
// ============================================================================
const V = {
  scene: 'planet', level: 5, sys: 'tessaro', planetId: 'tessaro', theater: 'khar', battleId: null, coId: null, grpId: null,
  cam: { iso: { x: 0, y: 700, s: 0.45, ts: 0.45 }, planet: { x: 500, y: 250, s: 1, ts: 1 }, orbit: { s: 1, ts: 1 }, star: { x: 500, y: 500, s: 1, ts: 1 } },
  trans: null, sel: null, multi: [], hover: null, mode: null, cw: 800, ch: 600, dpr: 1, over: 0, overT: 0,
  mouse: { x: 0, y: 0, mx: 0, my: 0, inside: false }, banner: null, followed: false,
};

function viewSide() { if (PL.observer) return PL.omni ? null : PL.persp || REP; return PL.side; }
function omniscient() { return (PL.observer && PL.omni) || (typeof REPLAY !== 'undefined' && REPLAY.on) || (typeof PHOTO !== 'undefined' && PHOTO.on && PHOTO.omni); }

// ---- scale fits ----
function planetFit() { return Math.min((V.cw - 120) / 1000, (V.ch - 60 - (V.bh || 170) - 70) / 500); }
function mapCenterOffset() { return ((V.bh || 170) - 100) / 2; } // px: shift the map up so panels don't cover it
function galaxyFit() { return Math.min(V.cw, V.ch) / 1050; }
const ISO_LIMITS = [0.3, 4.4];
const L0_SCALE = 2.75; // iso zoom at which the view becomes a single soldier's
function levelFromCam() {
  const c = V.cam;
  if (V.scene === 'iso') {
    if (V.clean) return 1;
    if (PLC.mortar) return 0;   // (on a mortar the soldier sees further out)
    const s = c.iso.s;
    // once in a soldier's own view it reaches out as far as he can see; zooming in from above, it starts at the usual close-up
    if (V.level === 0 && s >= l0Threshold()) return 0;
    return s < 0.72 ? 3 : s < 1.45 ? 2 : s < L0_SCALE ? 1 : 0;
  }
  if (V.scene === 'planet') return c.planet.s < planetFit() * 2.1 ? 5 : 4;
  if (V.scene === 'orbit') return 6;
  return c.star.s < galaxyFit() * 8 ? 8 : 7;
}

// ---- a soldier's own view (level 0) ----
// It starts out taking in what he can hit, and zooms out as far as he can see before it becomes the squad's view: a
// sniper's scope and a Jedi's sense of the Force reach well out; a flametrooper's visor doesn't.
function soldierReach(u) {
  const T = u.T, Wp = WPN[T.w] || WPN.rifle, see = T.sight * (Wp.snipe ? SCOPE : 1);
  const hit = Wp.melee ? see * 0.55 : Wp.rng;
  const base = clamp(Math.max(hit, see * 0.6), 12, 36);
  return { base, max: clamp(Math.max(base * 1.15, see * 1.05), 15, 48) };
}
// the iso zoom at which a circle of R tiles around the soldier fits on screen (above the bottom bar)
function isoFitR(R) {
  const h = Math.max(260, V.ch - (V.bh || 150) * 0.6);
  return Math.min(V.cw / (32 * Math.SQRT2 * R), h / (16 * Math.SQRT2 * R)) * 0.94;
}
function l0Floor() { return (typeof GFX !== 'undefined' && GFX.on ? 0.62 : 0.9) + 0.03; }   // (below it the field is drawn as the overview map)
function l0BaseZoom(u) { return u ? clamp(isoFitR(soldierReach(u).base), l0Floor(), 3.3) : 3.3; }
function l0MinZoom(u) { return u ? clamp(isoFitR(soldierReach(u).max), l0Floor(), L0_SCALE) : L0_SCALE; }
function mySoldier() {   // the soldier the player is playing (alive, or just fallen)
  if (PL.observer || PL.lvl !== 0) return null;
  const hb = hotBattle(); if (!hb) return null;
  return pcUnit(hb.tac) || (PLC.kia && PLC.ref && hb.tac.units.includes(PLC.ref) ? PLC.ref : null);
}
// zoomed out past this, the view is no longer the soldier's own
function l0Threshold() { if (PL.observer || PL.lvl !== 0) return L0_SCALE; const u = mySoldier(); return u ? l0MinZoom(u) : l0Floor(); }   // (between two soldiers the view waits for the next)

// ---- star map coordinates: sector systems placed inside the galaxy ----
function sysGal(id) {
  const S = W.systems[id], g = sectorPos(activeSec());
  return { x: g.x * 1000 + (S.x - 500) * 0.05, y: g.y * 1000 + (S.y - 300) * 0.05 };
}
function entryGal(side) { const E = W.sector.entry[side], g = sectorPos(activeSec()); return { x: g.x * 1000 + (E.x - 500) * 0.05, y: g.y * 1000 + (E.y - 300) * 0.05 }; }

// ---- battle chosen for levels 1-3 ----
function pickBattleForView() {
  const pb = playerBattleId();
  if (V.battleId && W.battles[V.battleId] && W.battles[V.battleId].status === 'active') return V.battleId;
  if (pb && !PL.observer && PL.lvl <= 3) return pb;
  if (!PL.observer && PL.lvl <= 3) { const own = Object.values(W.battles).find(b => b.status === 'active' && b.planetId === (PL.planetId || V.planetId) && battleBns(b, PL.side).length); if (own) return own.id; }
  const act = Object.values(W.battles).filter(b => b.status === 'active' && !b.abstractOnly && b.planetId === V.planetId);
  const inTh = act.find(b => W.nodes[b.nodeId].theaterId === V.theater);
  return (inTh || act[0] || {}).id || null;
}

// ---- entering / leaving the detailed battle ----
function enterBattle(bid) {
  const b = W.battles[bid];
  if (!b || b.status !== 'active' || b.abstractOnly) return false;
  const prev = hotBattle();
  if (prev && prev.id !== bid) coolBattle(prev);
  heatBattle(b);
  if (typeof UI !== 'undefined' && UI.speed > 4) { UI.speed = 4; UI.prevSpeed = 4; toast('Strategic skip off inside a battle: 4×'); }
  V.battleId = bid; V.theater = W.nodes[b.nodeId].theaterId; V.planetId = b.planetId; V.sys = W.planets[b.planetId].systemId;
  isoInvalidate();
  return true;
}
function leaveBattle() { const hb = hotBattle(); if (hb) coolBattle(hb); }

// ---- focus helpers ----
function focusCompany() {
  const hb = hotBattle(); if (!hb) return null;
  const side = viewSide() || REP;
  let co = V.coId && hb.tac.cos.get(V.coId);
  if (!co && PL.coId && !PL.observer) co = hb.tac.cos.get(PL.coId);
  if (!co && PL.grpId && !PL.observer) { const g = hb.tac.groups.get(PL.grpId); if (g) co = g.co; }
  if (!co) co = [...hb.tac.cos.values()].find(c => c.side === side && !c.ac.armor && c.groups.some(g => g.members.some(u => u.st === ST_ALIVE)));
  if (co) V.coId = co.id;
  return co || null;
}
function focusSoldier() {
  const hb = hotBattle(); if (!hb) return null;
  const tac = hb.tac;
  if (!PL.observer && PL.lvl === 0) { const u = pcUnit(tac); if (u) return u; if (PLC.kia && PLC.ref && tac.units.includes(PLC.ref)) return PLC.ref; }
  let u = V.rideId && tac.units.find(x => x.id === V.rideId && x.st === ST_ALIVE);
  if (!u) { const g = focusGroup(); if (g) u = g.members.find(m => m.st === ST_ALIVE && m.T.inf && !m.T.leader) || g.members.find(m => m.st === ST_ALIVE); }
  V.rideId = u ? u.id : null;
  return u || null;
}
function focusGroup() {
  const hb = hotBattle(); if (!hb) return null;
  let g = V.grpId && hb.tac.groups.get(V.grpId);
  if (!g && PL.grpId && !PL.observer) g = hb.tac.groups.get(PL.grpId);
  if (!g) { const co = focusCompany(); if (co) g = co.groups.find(x => !GK[x.kind].veh && x.members.some(u => u.st === ST_ALIVE)); }
  if (g) V.grpId = g.id;
  return g || null;
}

// ---- jumping straight to a level (ladder, breadcrumb, number keys) ----
function gotoLevel(L, opt) {
  // the views below the sector level show the sector fought in detail: make sure they point at one of its worlds
  if (W && W.planets && !W.planets[V.planetId]) { V.planetId = (opt && opt.planet && W.planets[opt.planet]) ? opt.planet : Object.keys(W.planets)[0]; V.sys = W.planets[V.planetId].systemId; V.theater = W.planets[V.planetId].theaters[0]; V.battleId = null; }
  if (W && W.systems && !W.systems[V.sys]) V.sys = W.planets[V.planetId].systemId;
  opt = opt || {};
  const from = V.level;
  if (L !== 0 && PLC.mortar) pcLeaveMortar();
  if (typeof HOLO !== 'undefined' && HOLO.on && L !== HOLO.lvl) closeHolotable();
  const tip = document.getElementById('tip'); if (tip) tip.className = '';
  snapshotForTransition(L < from ? 'in' : 'out');
  if (L <= 3) {
    const bid = opt.battleId || pickBattleForView();
    if (!bid) { toast('No battle in progress here. Zoom out to find one on the theater map.'); V.trans = null; return; }
    enterBattle(bid);
    V.scene = 'iso';
    const tac = W.battles[bid].tac;
    let cx = MW / 2, cy = MH * 0.62;
    if (L === 0) {
      const u = focusSoldier();
      if (u) { cx = u.x; cy = u.y; }
      else { const g = focusGroup(), c = g && groupCentroid(g); if (c) { cx = c.x; cy = c.y; } }
    } else if (L <= 2) {
      const g = L === 1 ? focusGroup() : null, co = focusCompany();
      const c = g ? groupCentroid(g) : co ? companyCentroid(co) : null;
      if (c) { cx = c.x; cy = c.y; }
    } else {
      const side = viewSide() || REP;
      const us = tac.units.filter(u => u.side === side && u.st === ST_ALIVE && u.T.inf);
      if (us.length) { cx = sumOf(us, u => u.x) / us.length; cy = sumOf(us, u => u.y) / us.length - 10; cx = MW / 2 * 0.5 + cx * 0.5; }
    }
    const me = L === 0 ? mySoldier() : null;
    const s = L === 3 ? clamp(Math.min(V.cw / 3300, V.ch / 1700) * 1.15, 0.3, 0.7) : L === 2 ? 1.0 : L === 1 ? 2.0 : me ? l0BaseZoom(me) : 3.3;
    if (me) V.l0k = me.k;
    centerIsoOn(cx, cy, s);
  } else if (L <= 5) {
    leaveBattle();
    V.scene = 'planet';
    if (opt.planet) V.planetId = opt.planet;
    V.sys = W.planets[V.planetId].systemId;
    const f = planetFit();
    if (L === 5) { V.cam.planet.s = V.cam.planet.ts = f; V.cam.planet.x = 500 + 30 / f; V.cam.planet.y = 250 + mapCenterOffset() / f; }
    else {
      let th = W.theaters[opt.theater || V.theater];
      if (!th || th.planetId !== V.planetId) th = W.theaters[W.planets[V.planetId].theaters.find(id => W.theaters[id].main) || W.planets[V.planetId].theaters[0]];
      V.theater = th.id;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const id of th.nodes) { const n = W.nodes[id]; x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      const s = Math.max(f * 2.2, Math.min((V.cw - 700) / (x1 - x0 + 120), (V.ch - (V.bh || 170) - 160) / (y1 - y0 + 90)));
      V.cam.planet.s = V.cam.planet.ts = Math.min(s, f * 6);
      V.cam.planet.x = (x0 + x1) / 2 + 40 / s; V.cam.planet.y = (y0 + y1) / 2 + mapCenterOffset() / s;
    }
  } else if (L === 6) {
    leaveBattle(); V.scene = 'orbit'; V.cam.orbit.s = V.cam.orbit.ts = 1;
    if (opt.sys) V.sys = opt.sys; else if (from <= 5) V.sys = W.planets[V.planetId].systemId;
  } else {
    leaveBattle(); V.scene = 'star';
    const gf = galaxyFit();
    if (L === 7) {
      const sid = opt.sector || (from >= 7 && V.scene === 'star' && SECVIEW.id) || (PL.lvl === 7 && !PL.observer && PL.sector) || activeSec(), g = sectorPos(sid);
      V.cam.star.x = g.x * 1000; V.cam.star.y = g.y * 1000; V.cam.star.s = V.cam.star.ts = gf * 26; SECVIEW.id = sid;
    }
    else { V.cam.star.x = 500; V.cam.star.y = 500; V.cam.star.s = V.cam.star.ts = gf; }
  }
  if (L <= 3) V.level = L;   // (the level asked for: a soldier's wide view must not swallow the squad's)
  V.level = levelFromCam();
  V.sel = null; V.multi = []; V.mode = null;
  uiDirty();
}
function companyCentroid(co) { let x = 0, y = 0, n = 0; for (const g of co.groups) for (const u of g.members) if (u.st === ST_ALIVE) { x += u.x; y += u.y; n++; } return n ? { x: x / n, y: y / n } : null; }

// ---- iso camera helpers ----
function centerIsoOn(x, y, s) {
  const z = hotBattle() ? groundH(hotBattle().tac.map, x, y) : 0;
  V.cam.iso.x = (x - y) * 16; V.cam.iso.y = (x + y) * 8 - z * ISO_E;
  if (s) V.cam.iso.s = V.cam.iso.ts = s;
}

// ---- smooth zoom + transitions across scenes ----
function zoomAt(factor, mx, my) {
  const sc = V.scene;
  if (sc === 'iso') {
    const c = V.cam.iso;
    const before = c.ts;
    c.ts = clamp(c.ts * factor, ISO_LIMITS[0], ISO_LIMITS[1]);
    V.zoomAnchor = { mx, my };
    if (c.ts === before) overscroll(factor, mx, my);
  } else if (sc === 'planet') {
    const c = V.cam.planet, f = planetFit();
    const before = c.ts;
    c.ts = clamp(c.ts * factor, f * 0.9, f * 7);
    V.zoomAnchor = { mx, my };
    if (c.ts === before) overscroll(factor, mx, my);
  } else if (sc === 'orbit') {
    const c = V.cam.orbit, before = c.ts;
    c.ts = clamp(c.ts * factor, 0.75, 1.35);
    if (c.ts === before) overscroll(factor, mx, my);
  } else {
    const c = V.cam.star, gf = galaxyFit(), before = c.ts;
    c.ts = clamp(c.ts * factor, gf * 0.9, gf * 42);
    V.zoomAnchor = { mx, my };
    if (c.ts === before) overscroll(factor, mx, my);
  }
}
function overscroll(factor, mx, my) {
  const now = performance.now();
  if (now - V.overT > 600) V.over = 0;
  V.overT = now;
  V.over += factor > 1 ? 1 : -1;
  if (Math.abs(V.over) < 3) return;
  const zin = V.over > 0; V.over = 0;
  sceneTransition(zin, mx, my);
}
function sceneTransition(zin, mx, my) {
  const sc = V.scene;
  if (sc === 'iso' && !zin) { const b = hotBattle(); const nodeId = b && b.nodeId; gotoLevel(4, { theater: nodeId ? W.nodes[nodeId].theaterId : V.theater }); if (nodeId) { V.cam.planet.x = W.nodes[nodeId].x; V.cam.planet.y = W.nodes[nodeId].y; } return; }
  if (sc === 'planet' && !zin) { gotoLevel(6); return; }
  if (sc === 'planet' && zin) {
    const P = W.planets[V.planetId]; if (!P.playable) return;
    // zoom into the battle under the cursor (or nearest to screen centre)
    let best = null, bd = 1e9;
    for (const k in W.battles) { const b = W.battles[k]; if (b.status !== 'active' || b.abstractOnly || b.planetId !== V.planetId) continue; const n = W.nodes[b.nodeId]; const [sx, sy] = planetToScreen(n.x, n.y); const d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = b; } }
    if (best && bd < 160) { V.battleId = best.id; gotoLevel(3, { battleId: best.id }); }
    else toast('Zoom in over a battle (crossed-swords marker) to drop to battalion level.');
    return;
  }
  if (sc === 'orbit' && !zin) { gotoLevel(7); const g = sysGal(V.sys); V.cam.star.x = g.x; V.cam.star.y = g.y; return; }
  if (sc === 'orbit' && zin) { V.planetId = W.systems[V.sys].planetId; gotoLevel(5); return; }
  if (sc === 'star' && zin) {
    // zooming into another sector's worlds loads that sector (if you may look there)
    if (V.level === 7 && SECVIEW.id && SECVIEW.id !== activeSec() && !enterSectorView(SECVIEW.id)) return;
    let best = null, bd = 1e9;
    for (const id in W.systems) { const g = sysGal(id); const [sx, sy] = starToScreen(g.x, g.y); const d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = id; } }
    if (best && (bd < 140 || V.level === 7)) { V.sys = best; V.planetId = W.systems[best].planetId; gotoLevel(6); }
    return;
  }
}

function snapshotForTransition(dir) {
  const cv = document.getElementById('cv');
  if (!cv) return;
  if (!V.snapCv) V.snapCv = document.createElement('canvas');
  V.snapCv.width = cv.width; V.snapCv.height = cv.height;
  V.snapCv.getContext('2d').drawImage(cv, 0, 0);
  V.trans = { t0: performance.now(), dur: 520, dir, ax: V.mouse.inside ? V.mouse.x : V.cw / 2, ay: V.mouse.inside ? V.mouse.y : V.ch / 2 };
}

function updateCameras(dtReal) {
  const k = 1 - Math.pow(0.0008, dtReal); // ease
  if (V.scene === 'iso') {
    const c = V.cam.iso;
    // a new soldier of another kind (or a vehicle taken): his own view, from what he can hit
    const me = V.level === 0 && !PLC.mortar ? mySoldier() : null;
    if (me && me.k !== V.l0k) { V.l0k = me.k; c.ts = l0BaseZoom(me); }
    const fu = V.level === 0 ? (PLC.mortar && PLC.mview && !PL.observer ? PLC.mview : focusSoldier()) : null;
    if (fu) {
      // zoom around the soldier and keep him in frame
      if (Math.abs(c.ts - c.s) > 1e-4) c.s += (c.ts - c.s) * k;
      const hb = hotBattle(), al = hb ? clamp(SIM.acc / TAC_DT, 0, 1) : 1;
      const x = fu.px + (fu.x - fu.px) * al, y = fu.py + (fu.y - fu.py) * al, z = hb ? groundH(hb.tac.map, x, y) : 0;
      const tx = (x - y) * 16, ty = (x + y) * 8 - z * ISO_E + 18;
      const f = 1 - Math.pow(0.0005, dtReal);
      c.x += (tx - c.x) * f; c.y += (ty - c.y) * f;
    } else if (Math.abs(c.ts - c.s) > 1e-4) {
      const a = V.zoomAnchor;
      const before = a ? screenToIso(a.mx, a.my) : null;
      c.s += (c.ts - c.s) * k;
      if (a) { const after = screenToIso(a.mx, a.my); c.x += before[0] - after[0]; c.y += before[1] - after[1]; }
    }
  } else if (V.scene === 'planet') {
    const c = V.cam.planet;
    if (Math.abs(c.ts - c.s) > 1e-5) {
      const a = V.zoomAnchor;
      const before = a ? screenToPlanet(a.mx, a.my) : null;
      c.s += (c.ts - c.s) * k;
      if (a) { const after = screenToPlanet(a.mx, a.my); c.x += before[0] - after[0]; c.y += before[1] - after[1]; }
    }
    c.x = clamp(c.x, 0, 1000); c.y = clamp(c.y, 0, 500);
  } else if (V.scene === 'orbit') { const c = V.cam.orbit; c.s += (c.ts - c.s) * k; }
  else {
    const c = V.cam.star;
    if (Math.abs(c.ts - c.s) > 1e-5) {
      const a = V.zoomAnchor;
      const before = a ? screenToStar(a.mx, a.my) : null;
      c.s += (c.ts - c.s) * k;
      if (a) { const after = screenToStar(a.mx, a.my); c.x += before[0] - after[0]; c.y += before[1] - after[1]; }
    }
    c.x = clamp(c.x, 0, 1000); c.y = clamp(c.y, 0, 1000);
  }
  const L = levelFromCam();
  if (L !== V.level) {
    // zoomed in to your own soldier: the view eases out to what he can hit
    if (L === 0 && V.scene === 'iso' && !PLC.mortar) { const me = mySoldier(); if (me) { V.l0k = me.k; V.cam.iso.ts = l0BaseZoom(me); } }
    V.level = L; uiDirty();
  }
}

// ---- coordinate transforms ----
const ISO_E = 6;
function isoToScreen(x, y, z) { const c = V.cam.iso; return [((x - y) * 16 - c.x) * c.s + V.cw / 2, ((x + y) * 8 - z * ISO_E - c.y) * c.s + V.ch / 2]; }
function screenToIso(sx, sy) { const c = V.cam.iso; return [(sx - V.cw / 2) / c.s + c.x, (sy - V.ch / 2) / c.s + c.y]; }
function screenToMap(sx, sy) {
  const [ix, iy] = screenToIso(sx, sy);
  let x = (ix / 16 + iy / 8) / 2, y = (iy / 8 - ix / 16) / 2;
  const hb = hotBattle();
  if (hb) for (let k = 0; k < 3; k++) { const h = groundH(hb.tac.map, clamp(x, 0, MW - 1), clamp(y, 0, MH - 1)); const iy2 = iy + h * ISO_E; x = (ix / 16 + iy2 / 8) / 2; y = (iy2 / 8 - ix / 16) / 2; }
  return [x, y];
}
function planetToScreen(x, y) { const c = V.cam.planet; return [(x - c.x) * c.s + V.cw / 2, (y - c.y) * c.s + V.ch / 2]; }
function screenToPlanet(sx, sy) { const c = V.cam.planet; return [(sx - V.cw / 2) / c.s + c.x, (sy - V.ch / 2) / c.s + c.y]; }
function starToScreen(x, y) { const c = V.cam.star; return [(x - c.x) * c.s + V.cw / 2, (y - c.y) * c.s + V.ch / 2]; }
function screenToStar(sx, sy) { const c = V.cam.star; return [(sx - V.cw / 2) / c.s + c.x, (sy - V.ch / 2) / c.s + c.y]; }

function pan(dx, dy) {
  if (V.scene === 'iso') { V.cam.iso.x -= dx / V.cam.iso.s; V.cam.iso.y -= dy / V.cam.iso.s; }
  else if (V.scene === 'planet') { V.cam.planet.x -= dx / V.cam.planet.s; V.cam.planet.y -= dy / V.cam.planet.s; }
  else if (V.scene === 'star') { V.cam.star.x -= dx / V.cam.star.s; V.cam.star.y -= dy / V.cam.star.s; }
  V.followed = false;
}

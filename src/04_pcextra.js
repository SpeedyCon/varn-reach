// ============================================================================
//  04_pcextra.js — more for the soldier at level 0, all on R ("use"):
//   · ride a speeder bike (a BARC for the clones, a STAP for the droids) or an AT-RT, parked behind the line;
//   · man an anti-air gun and shoot down the enemy's aircraft yourself;
//   · drag a downed mate to a medic (or a shut-down droid to a repair droid) — he lives while you do;
//   · slap a charge on an enemy walker or tank (two a battle) and get clear before it blows.
//   (Manning a mortar is in 04_mortar.js.)
// ============================================================================
const PCX = { charges: 2, dragSpeed: 0.55 };
// vehicles waiting for a rider, behind each side's line
function tacSpawnParked(tac) {
  tac.parked = []; tac.charges = [];
  const b = tac.b;
  for (const side of SIDES) {
    if (!battleBns(b, side).length) continue;
    const kinds = side === REP ? ['barc', 'atrt'] : ['stap', 'stap'];
    const lane = 1, p = b.lanes[lane].p, u = side === REP ? clamp(p - 0.16, 0.04, 0.7) : clamp(p + 0.16, 0.3, 0.96);
    kinds.forEach((k, i) => {
      const pt = findOpenTile(tac.map, laneCX(lane) + (i ? 5 : -5) + rrange(-2, 2), uToY(u));
      tac.parked.push({ id: -1000 - tac.parked.length, k, T: UT[k], side, x: pt[0], y: pt[1], px: pt[0], py: pt[1], vh: side === REP ? -Math.PI * 0.75 : Math.PI * 0.25, hp: UT[k].hp, maxHp: UT[k].hp, st: ST_ALIVE, parked: true, mv: 0, sh: 0, g: null });
    });
  }
}
// everything the soldier could use with R, nearest-first by kind
function pcUseTarget(tac, u) {
  if (u.T.hero) return null;
  if (PLC.ride) return { kind: 'dismount', label: `Get off the ${UT[u.k].name}` };
  if (PLC.drag) return { kind: 'drop', label: 'Put him down' };
  if (PLC.aa) return { kind: 'leaveaa', label: 'Leave the gun' };
  // the closest of what's in reach
  const C = [];
  const m = mortarNear(tac, u, 2.4); if (m) C.push({ d: Math.hypot(m.x - u.x, m.y - u.y), kind: 'mortar', obj: m, label: 'Man the mortar' });
  for (const g of tac.aaGuns || []) if (g.st === ST_ALIVE && g.side === u.side) { const d = Math.hypot(g.x - u.x, g.y - u.y); if (d < 2.6) C.push({ d, kind: 'aa', obj: g, label: 'Man the anti-air gun' }); }
  for (const v of tac.parked || []) if (v.side === u.side) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < 2.2) C.push({ d, kind: 'ride', obj: v, label: `Ride the ${v.T.name}` }); }
  for (const e of tac.units) if (e.side === u.side && e.st === ST_OFF && e.downT > 0 && e.T.inf && e !== u) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < 1.9) C.push({ d: d - 0.5, kind: 'drag', obj: e, label: `Drag ${e.nm || (u.side === REP ? 'him' : 'the droid')} to a ${u.side === REP ? 'medic' : 'repair droid'}` }); }
  if (PLC.charges > 0) for (const e of unitsNear(tac, enemyOf(u.side), u.x, u.y, 2.6, [])) if (e.st === ST_ALIVE && e.T.veh && !e.T.struct) C.push({ d: Math.hypot(e.x - u.x, e.y - u.y) - 1, kind: 'charge', obj: e, label: `Plant a charge on the ${e.T.name} (${PLC.charges} left)` });
  if (C.length) { C.sort((a, b) => a.d - b.d); return C[0]; }
  return null;
}
function pcUse(tac, u) {
  if (PLC.mortar) { pcLeaveMortar('Off the tube'); return null; }
  const t = pcUseTarget(tac, u);
  if (!t) return 'Nothing to use here';
  if (t.kind === 'mortar') return pcManMortar(tac, u, t.obj);
  if (t.kind === 'dismount') return pcDismount(tac, u);
  if (t.kind === 'ride') return pcMount(tac, u, t.obj);
  if (t.kind === 'drop') { PLC.drag = null; return 'You put him down'; }
  if (t.kind === 'drag') { PLC.drag = t.obj; PLC.goto = null; return `Got him. Get him to a ${u.side === REP ? 'medic' : 'repair droid'} — you're slow while you drag him. R to put him down.`; }
  if (t.kind === 'aa') { PLC.aa = t.obj; t.obj.manned = true; PLC.goto = null; u.x = u.px = t.obj.x + 0.7; u.y = u.py = t.obj.y + 0.4; return 'On the anti-air gun: click near an enemy aircraft to fire at it. R to leave.'; }
  if (t.kind === 'leaveaa') { pcLeaveAA(); return 'Off the gun'; }
  if (t.kind === 'charge') { PLC.charges--; tac.charges.push({ on: t.obj, x: t.obj.x, y: t.obj.y, at: tac.t + 5, by: u, side: u.side }); return 'Charge set — five seconds. Get clear!'; }
  return null;
}
function pcLeaveAA() { if (PLC.aa) PLC.aa.manned = false; PLC.aa = null; PLC.firing = false; }
// ---- riding ----
function pcMount(tac, u, v) {
  PLC.foot = { k: u.k, T: u.T, hp: u.hp, maxHp: u.maxHp, cd2: u.cd2 };
  u.k = v.k; u.T = v.T; u.maxHp = v.maxHp; u.hp = v.hp; u.x = u.px = v.x; u.y = u.py = v.y; u.vh = v.vh; u.cd = 0; u.cd2 = 0; u.cov = 0;
  tac.parked.splice(tac.parked.indexOf(v), 1);
  PLC.ride = true; PLC.goto = null;
  return `Riding the ${v.T.name}. WASD to drive, click to fire${v.k === 'atrt' ? ', G for its mortar' : ''}. R to get off.`;
}
function pcDismount(tac, u, quiet) {
  if (!PLC.ride || !PLC.foot) return null;
  const F = PLC.foot;
  if (u.hp > 0) tac.parked.push({ id: -1000 - tac.t * 10 | 0, k: u.k, T: u.T, side: u.side, x: u.x, y: u.y, px: u.x, py: u.y, vh: u.vh, hp: u.hp, maxHp: u.maxHp, st: ST_ALIVE, parked: true, mv: 0, sh: 0, g: null });
  u.k = F.k; u.T = F.T; u.maxHp = F.maxHp; u.hp = F.hp; u.cd2 = F.cd2 || 0;
  const p = findOpenTile(tac.map, u.x + 0.9, u.y + 0.6); u.x = u.px = p[0]; u.y = u.py = p[1];
  PLC.ride = false; PLC.foot = null;
  return quiet ? null : 'Back on your feet';
}
// the vehicle is wrecked under you: you're thrown clear, hurt
function pcVehicleWrecked(tac, u) {
  addBoom(tac, u.x, u.y, 2.2, 'big');
  const F = PLC.foot; PLC.ride = false; PLC.foot = null;
  u.k = F.k; u.T = F.T; u.maxHp = F.maxHp; u.hp = Math.max(1, F.hp * 0.5); u.sup = 1;
  const p = findOpenTile(tac.map, u.x + gauss(), u.y + gauss()); u.x = u.px = p[0]; u.y = u.py = p[1];
  if (typeof toast === 'function') toast('Your vehicle is wrecked — you were thrown clear');
}
// ---- every frame, for the soldier under the player's hand ----
function pcExtraTick(tac, u, dt) {
  if (u.cd2 > 0) u.cd2 -= dt;
  // dragging: the wounded man comes along behind (and doesn't bleed out while you have him)
  const D = PLC.drag;
  if (D) {
    if (D.st !== ST_OFF || !D.downT) PLC.drag = null;
    else {
      const a = Math.atan2(u.y - D.y, u.x - D.x), d = Math.hypot(u.x - D.x, u.y - D.y);
      if (d > 0.8) { D.x = u.x - Math.cos(a) * 0.8; D.y = u.y - Math.sin(a) * 0.8; D.px = D.x; D.py = D.y; }
      D.downT = Math.max(D.downT, tac.t - 18);
      const fixer = unitsNear(tac, u.side, u.x, u.y, 2.4, []).find(m => m.st === ST_ALIVE && (u.side === REP ? m.T.medic : m.T.repair) && m !== u);
      if (fixer && reviveUnit(tac, D, fixer)) { PLC.drag = null; PLC.saves = (PLC.saves || 0) + 1; u.revK++; if (typeof toast === 'function') toast(`${D.nm || 'He'}'s back on his feet`); }
    }
  }
  // on the anti-air gun: fire at the aircraft nearest the cursor
  const G = PLC.aa;
  if (G) {
    if (G.st !== ST_ALIVE || Math.hypot(G.x - u.x, G.y - u.y) > 3) { pcLeaveAA(); return; }
    u.mv = 0;
    G.cd -= dt;
    if (PLC.firing && G.cd <= 0) {
      let tgt = null, bd = 7;
      for (const a of tac.air) { if (a.side === u.side || a.down || a.state === 'land') continue; const d = Math.hypot(a.x - PLC.aimX, a.y - PLC.aimY); if (d < bd && Math.hypot(a.x - G.x, a.y - G.y) < 36) { bd = d; tgt = a; } }
      G.cd = 0.32;
      const ax = tgt ? tgt.x : PLC.aimX, ay = tgt ? tgt.y : PLC.aimY;
      tac.fx.bolts.push({ x0: G.x, y0: G.y, z0: groundH(tac.map, G.x, G.y) + 1, x1: ax + gauss() * 0.5, y1: ay + gauss() * 0.5, z1: groundH(tac.map, clamp(ax, 0, MW - 1), clamp(ay, 0, MH - 1)) + ((tgt && tgt.z) || 6) * 2.2, t0: tac.t, dur: 0.25, side: u.side, heavy: true, hit: false, aa: true });
      PLC.shots++;
      if (tgt && rand() < 0.42) { PLC.hits++; tgt.hp = (tgt.hp || 1) - 1; if (tgt.hp <= 0) { shootDown(tac, tgt, G); if (typeof toast === 'function') toast('Splash one — you shot it down!'); } }
    }
  }
}
// charges stuck to vehicles: five seconds, then the blast (on the vehicle wherever it has got to)
function chargeTick(tac) {
  if (!tac.charges || !tac.charges.length) return;
  for (let i = 0; i < tac.charges.length; i++) {
    const C = tac.charges[i];
    if (C.on && C.on.st === ST_ALIVE) { C.x = C.on.x; C.y = C.on.y; }
    if (tac.t < C.at) continue;
    tac.charges.splice(i, 1); i--;
    const by = C.by && (C.by.st === ST_ALIVE || C.by.pc) ? C.by : null;
    if (C.on && C.on.st === ST_ALIVE) damageUnit(tac, C.on, 1700, true, by || creditSrc(C.side, 'charge'));
    explode(tac, C.x, C.y, 2.4, 160, 0.9, by, null, null, { side: C.side, atDmg: 400 });
  }
}

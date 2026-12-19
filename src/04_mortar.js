// ============================================================================
//  04_mortar.js — mortar pits. A dug-in tube and its crew of three behind each side's line. Shells take a few
//  seconds to come down, and the crew can only aim at what their side can see (blind fire scatters badly).
//  Rounds: high explosive, smoke, and at night a flare that lights up the ground under it (night costs sight;
//  inside a flare's light the dark hides nobody). The AI crews prepare assaults, pin down troops who have dug in,
//  lay smoke for an attack and hunt the enemy's mortars. Officers can call a fire mission on any spot, and a
//  soldier can climb into a pit and work the tube himself.
// ============================================================================
const MORTAR = { rng: 78, min: 12, rof: 5.2, he: { r: 2.5, dmg: 92, sup: 0.75, at: 240 }, smoke: { r: 3.6, dur: 30 }, flare: { r: 15, dur: 24 } };
const MORTAR_ROUNDS = { he: 'High explosive', smoke: 'Smoke', flare: 'Flare' };
function isMortar(u) { return u.k === 'mortarR' || u.k === 'mortarC'; }
function mortarCrew(m) { return m.st === ST_ALIVE ? Math.max(1, Math.ceil(3 * m.hp / m.maxHp - 0.01)) : 0; }
// at the start of a watched battle: one pit per battalion on each side (up to three), well behind the line
function tacSpawnMortars(tac) {
  const b = tac.b;
  tac.mortars = []; tac.flares = []; tac.flareT = { REP: -99, CIS: -99 };
  const lost = b.mortarsLost || (b.mortarsLost = { REP: 0, CIS: 0 });
  for (const side of SIDES) {
    const n = Math.max(0, Math.min(3, battleBns(b, side).length) - lost[side]);
    [1, 0, 2].slice(0, n).forEach((lane, i) => {
      const p = b.lanes[lane].p, u = side === REP ? clamp(p - 0.2, 0.05, 0.6) : clamp(p + 0.2, 0.4, 0.95);
      const pt = findOpenTile(tac.map, laneCX(lane) + rrange(-8, 8), uToY(u));
      const m = spawnUnit(tac, side === REP ? 'mortarR' : 'mortarC', side, null, pt[0], pt[1]);
      m.nm = `${side === REP ? 'Mortar' : 'Droid mortar'} pit ${i + 1}`; m.cd = 4 + rand() * 4;
      m.mort = { mq: [], adj: null, manned: false, aim: 0 };
      tac.mortars.push(m);
    });
  }
}
function mortarsOf(tac, side) { return (tac.mortars || []).filter(m => m.side === side && m.st === ST_ALIVE); }
function inMortarRange(m, x, y) { const d = Math.hypot(x - m.x, y - m.y); return d >= MORTAR.min && d <= MORTAR.rng; }
// a fire mission: the pit in range with the least to do takes it. Returns the pit, or null.
function requestMortar(tac, side, x, y, n, kind, opt) {
  opt = opt || {}; kind = kind || 'he';
  const pits = mortarsOf(tac, side).filter(m => inMortarRange(m, x, y) && !m.mort.manned);
  if (!pits.length) return null;
  // (the same target asked for again: not twice)
  for (const m of pits) for (const q of m.mort.mq) if (q.kind === kind && Math.hypot(q.x - x, q.y - y) < 6) { q.n = Math.max(q.n, n); if (opt.player) q.player = true; return m; }
  pits.sort((a, c) => a.mort.mq.length - c.mort.mq.length || Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y));
  const m = pits[0], Q = m.mort.mq;
  if (Q.length >= 4) Q.splice(Q.findIndex(q => !q.player) >= 0 ? Q.findIndex(q => !q.player) : 0, 1);
  const q = { x, y, n, kind, player: !!opt.player };
  if (opt.player) Q.unshift(q); else Q.push(q);
  if (opt.player) m.cd = Math.min(m.cd, 1.5);
  return m;
}
function mortarTick(tac, dt) {
  if (!tac.mortars || !tac.mortars.length) return;
  const night = nightAmt(W.t) > 0.45;
  for (let i = 0; i < tac.flares.length; i++) if (tac.t - tac.flares[i].t0 > tac.flares[i].dur) { tac.flares.splice(i, 1); i--; }
  for (const m of tac.mortars) {
    if (m.st !== ST_ALIVE) continue;
    // (a player who walked off, went on autopilot or fell: the crew takes the tube back)
    if (m.mort.manned && (PLC.mortar !== m || !pcUnit(tac) || !pcControlled())) { if (PLC.mortar === m) pcLeaveMortar(); m.mort.manned = false; }
    m.cd -= dt;
    if (m.cd > 0 || m.mort.manned) continue;
    const side = m.side, Q = m.mort.mq;
    let tx = null, ty = null, kind = 'he';
    // 1) a fire mission
    while (Q.length && (Q[0].n <= 0 || !inMortarRange(m, Q[0].x, Q[0].y))) Q.shift();
    if (Q.length) { const q = Q[0]; tx = q.x; ty = q.y; kind = q.kind; q.n--; }
    else {
      // 2) the enemy's mortars, when we can see them
      let best = null, bd = 1e9;
      for (const e of tac.mortars) if (e.side !== side && e.st === ST_ALIVE && spottedBy(tac, side, e) && inMortarRange(m, e.x, e.y)) { const d = Math.hypot(e.x - m.x, e.y - m.y); if (d < bd) { bd = d; best = e; } }
      if (best) { tx = best.x; ty = best.y; }
      // 3) at night, a flare over the fighting now and then
      else if (night && tac.t - tac.flareT[side] > 45) {
        const ct = mortarTarget(tac, m, 1, true);
        if (ct) { tx = ct.x; ty = ct.y - (side === REP ? 4 : -4); kind = 'flare'; tac.flareT[side] = tac.t; }
      }
      // 4) troops dug in or bunched up where we can see them
      if (tx === null) { const t = mortarTarget(tac, m, 3, false); if (t) { tx = t.x; ty = t.y; } }
    }
    if (tx === null) { m.cd = 2; continue; }
    mortarFire(tac, m, tx, ty, kind);
    m.cd = mortarReload(m, kind);
  }
}
function mortarReload(m, kind) { return MORTAR.rof * [0, 2.2, 1.4, 1][mortarCrew(m)] * rrange(0.9, 1.15) * (kind === 'flare' ? 1.5 : 1) * (m.side === CIS ? 1.1 : 1); }
// the best spot to drop a round on: spotted enemy troops in range; dug in and bunched up count most
function mortarTarget(tac, m, minScore, anyContact) {
  const side = m.side, grid = new Map();
  let best = null, bs = minScore - 0.01;
  for (const e of tac.spotted[side]) {
    if (e.st !== ST_ALIVE || (e.T.struct && !isMortar(e)) || !inMortarRange(m, e.x, e.y)) continue;
    const k = ((e.x / 5) | 0) + ((e.y / 5) | 0) * 64, r = grid.get(k) || { s: 0, x: 0, y: 0, n: 0 };
    r.s += e.T.veh ? 0.5 : (e.dug ? 2 : 1) * (e.mv ? 0.6 : 1); r.x += e.x; r.y += e.y; r.n++; grid.set(k, r);
  }
  for (const r of grid.values()) {
    if (r.s <= bs) continue;
    const x = r.x / r.n, y = r.y / r.n;
    if (!anyContact && unitsNear(tac, side, x, y, 3.5, []).some(u => u.st === ST_ALIVE && !u.T.struct)) continue;   // (not on top of our own)
    bs = r.s; best = { x, y };
  }
  return best;
}
// how far from the aim point a round lands, typically (a crew walks its rounds onto a target it keeps firing at)
function mortarSpread(tac, m, x, y, kind) {
  const d = Math.hypot(x - m.x, y - m.y), A = m.mort.adj, walked = A && Math.hypot(A.x - x, A.y - y) < 4 ? A.n : 0;
  const seen = tac.vis[m.side][tIdx(clamp(x | 0, 0, MW - 1), clamp(y | 0, 0, MH - 1))] === 2;
  return (1.1 + d * 0.035) / (1 + 0.35 * walked) * (seen || kind === 'flare' ? 1 : 2.2) * (kind === 'flare' ? 1.6 : 1) * (m.side === CIS ? 1.15 : 1);
}
// one round: up into the sky, and down where it was aimed, give or take
function mortarFire(tac, m, x, y, kind) {
  const sc = mortarSpread(tac, m, x, y, kind), A = m.mort.adj;
  if (A && Math.hypot(A.x - x, A.y - y) < 4) A.n = Math.min(3, A.n + 1); else m.mort.adj = { x, y, n: 0 };
  const a = rand() * TAU, r = Math.abs(gauss()) * sc;
  const ix = clamp(x + Math.cos(a) * r, 0.5, MW - 0.5), iy = clamp(y + Math.sin(a) * r, 0.5, MH - 0.5);
  const d = Math.hypot(ix - m.x, iy - m.y), fl = 3 + d / 30;
  tac.pending.push({ at: tac.t + fl, kind: kind === 'smoke' ? 'msmoke' : kind === 'flare' ? 'mflare' : 'mshell', side: m.side, x: ix, y: iy, src: m, by: PLC.mortar === m && PLC.ref ? PLC.ref : null });
  if (tac.fx.bolts.length < 900) tac.fx.bolts.push({ x0: m.x, y0: m.y, z0: groundH(tac.map, m.x, m.y) + 0.6, x1: ix, y1: iy, z1: groundH(tac.map, ix, iy) + 0.3, t0: tac.t, dur: fl, side: m.side, heavy: false, arc: 10 + d * 0.3, lob: true, mortar: kind, w: null });
  m.mort.aim = Math.atan2(iy - m.y, ix - m.x); m.firedT = tac.t; tac.stats.shots++;
  addBoom(tac, m.x, m.y, 0.6, 'muzzle');
}
// where a round comes down
function mortarLand(tac, p) {
  if (p.kind === 'mshell') {
    explode(tac, p.x, p.y, MORTAR.he.r, MORTAR.he.dmg, MORTAR.he.sup, p.by || (p.src && p.src.st === ST_ALIVE ? p.src : null), null, null, { side: p.side, atDmg: MORTAR.he.at, lob: true, credit: 'mortar' });   // (the player's own rounds count as his kills)
  } else if (p.kind === 'msmoke') addSmoke(tac, p.x, p.y, MORTAR.smoke.r, MORTAR.smoke.dur, p.side);
  else if (p.kind === 'mflare') tac.flares.push({ x: p.x, y: p.y, t0: tac.t, dur: MORTAR.flare.dur, side: p.side });
}
// a pit knocked out: gone for the rest of this battle
function mortarLost(tac, m, src) {
  const b = tac.b; (b.mortarsLost || (b.mortarsLost = { REP: 0, CIS: 0 }))[m.side]++;
  logEvent(m.side, 2, `${b.name}: ${m.nm.toLowerCase()} knocked out.`, { ceil: 3, kind: 'bad' });
  logEvent(enemyOf(m.side), 2, `${b.name}: enemy mortar pit destroyed.`, { ceil: 3, kind: 'good' });
  if (typeof PLC !== 'undefined' && PLC.mortar === m) pcLeaveMortar('The pit is gone!');
}
// a flare's light: under it the dark hides nobody, for anyone with a line of sight into the lit ground
function flareVis(tac, side) {
  if (nightAmt(W.t) < 0.15) return;
  const vis = tac.vis[side], map = tac.map, R = MORTAR.flare.r;
  for (const f of tac.flares) {
    // the friendly troops close enough to see the lit ground: the three nearest who can see the flare's spot
    const obs = [];
    for (const u of tac.units) {
      if (u.side !== side || u.st !== ST_ALIVE || u.T.struct) continue;
      const d = Math.hypot(u.x - f.x, u.y - f.y);
      if (d > u.T.sight + R) continue;
      obs.push({ u, d });
    }
    obs.sort((a, c) => a.d - c.d);
    const eyes = [];
    for (const o of obs) { if (eyes.length >= 3) break; if (los(map, o.u.x, o.u.y, eyeZ(o.u, map), f.x, f.y, groundH(map, f.x, f.y) + 1, droidEyes(o.u))) eyes.push(o.u); }
    if (!eyes.length) continue;
    const fade = clamp((f.dur - (tac.t - f.t0)) / 5, 0, 1), r = R * (0.55 + 0.45 * fade);
    for (let y = Math.max(0, (f.y - r) | 0); y <= Math.min(MH - 1, (f.y + r) | 0); y++)
      for (let x = Math.max(0, (f.x - r) | 0); x <= Math.min(MW - 1, (f.x + r) | 0); x++) {
        const i = tIdx(x, y);
        if (vis[i] === 2 || (x + 0.5 - f.x) ** 2 + (y + 0.5 - f.y) ** 2 > r * r) continue;
        for (const e of eyes) if (los(map, e.x, e.y, eyeZ(e, map), x + 0.5, y + 0.5, groundH(map, x + 0.5, y + 0.5) + 0.8, droidEyes(e))) { vis[i] = 2; break; }
      }
  }
}

// ---- a soldier on the tube (level 0) -------------------------------------------------
// the pit next to the soldier (his own side's)
function mortarNear(tac, u, r) {
  let best = null, bd = r || 2.2;
  for (const m of tac.mortars || []) if (m.st === ST_ALIVE && m.side === u.side) { const d = Math.hypot(m.x - u.x, m.y - u.y); if (d < bd) { bd = d; best = m; } }
  return best;
}
function pcManMortar(tac, u, m) {
  PLC.mortar = m; m.mort.manned = true; PLC.mRound = PLC.mRound || 'he'; PLC.goto = null;
  u.x = u.px = m.x + 0.6; u.y = u.py = m.y + 0.3;
  // the view moves out to where the shells will land: toward the enemy, and further out
  const fy = m.y + (u.side === REP ? -32 : 32);
  PLC.mview = { x: m.x, y: clamp(fy, 4, MH - 4), px: m.x, py: clamp(fy, 4, MH - 4) };
  const c = V.cam.iso; PLC.mZoom = c.ts; c.ts = Math.min(c.ts, 0.85);
  return `On the tube. Click to fire where the mouse is · G changes the round · WASD moves the view · R to leave.`;
}
function pcLeaveMortar(msg) {
  const m = PLC.mortar; if (!m) return;
  m.mort.manned = false; PLC.mortar = null; PLC.mview = null; PLC.firing = false;
  if (PLC.mZoom && typeof V !== 'undefined') V.cam.iso.ts = PLC.mZoom;
  PLC.mZoom = null;
  if (msg && typeof toast === 'function') toast(msg);
}
function pcMortarTick(tac, u, dt) {
  const m = PLC.mortar;
  if (!m || m.st !== ST_ALIVE || Math.hypot(m.x - u.x, m.y - u.y) > 3) { pcLeaveMortar(m && m.st !== ST_ALIVE ? 'The pit is gone!' : null); return; }
  u.mv = 0; u.cov = Math.max(u.cov, 0.55);
  // keys pan the view over the target area (screen directions on the isometric map)
  const K = PLC.keys, V2 = PLC.mview;
  let dx = 0, dy = 0;
  if (K.has('w')) { dx -= 1; dy -= 1; } if (K.has('s')) { dx += 1; dy += 1; }
  if (K.has('d')) { dx += 1; dy -= 1; } if (K.has('a')) { dx -= 1; dy += 1; }
  V2.px = V2.x; V2.py = V2.y;
  if (dx || dy) { const l = Math.hypot(dx, dy), sp = 34 * dt; V2.x = clamp(V2.x + dx / l * sp, 2, MW - 2); V2.y = clamp(V2.y + dy / l * sp, 2, MH - 2); }
  if (PLC.firing && m.cd <= 0) {
    const x = PLC.aimX, y = PLC.aimY, d = Math.hypot(x - m.x, y - m.y);
    if (d < MORTAR.min || d > MORTAR.rng) { if (tac.t - (PLC.mWarnT || -9) > 2) { PLC.mWarnT = tac.t; toast(d < MORTAR.min ? 'Too close for the tube' : 'Out of range'); } }
    else { mortarFire(tac, m, x, y, PLC.mRound); m.cd = mortarReload(m, PLC.mRound) * 0.9; PLC.shots++; }
  }
}
function pcCycleRound() {
  const order = ['he', 'smoke', 'flare'], i = order.indexOf(PLC.mRound || 'he');
  PLC.mRound = order[(i + 1) % order.length];
  return `${MORTAR_ROUNDS[PLC.mRound]} rounds${PLC.mRound === 'flare' && nightAmt(W.t) < 0.15 ? ' (a flare only helps in the dark)' : ''}`;
}

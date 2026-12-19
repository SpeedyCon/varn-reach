// ============================================================================
//  SPACE COMBAT — the fight for orbit.
//  An engagement runs through range phases (long range → closing → broadsides).
//  Every ship has subsystems that take damage, fires and hull breaches that
//  damage-control teams fight, and power split between shields, weapons and
//  engines. Fighter and bomber squadrons fight their own battle between the
//  lines. Ground objectives (ion cannons, shield generators, defense platforms)
//  and space terrain change the fight. The player can command a single ship.
// ============================================================================

const SHIPX = {
  //           weapon mult at long range / broadsides, speed, point defense, bomber sqns, damage-control teams, crew
  venator:    { lr: 0.5,  br: 1.0,  spd: 0.9, pd: 1, bmb: 2, dc: 3, crew: 7000 },
  acclamator: { lr: 0.45, br: 0.9,  spd: 1.0, pd: 1, bmb: 0, dc: 2, crew: 700 },
  arquitens:  { lr: 0.85, br: 0.65, spd: 1.3, pd: 2, bmb: 0, dc: 2, crew: 450 },
  lucrehulk:  { lr: 0.3,  br: 1.2,  spd: 0.6, pd: 1, bmb: 3, dc: 3, crew: 150 },
  munificent: { lr: 0.9,  br: 0.7,  spd: 1.0, pd: 2, bmb: 0, dc: 2, crew: 200 },
  recusant:   { lr: 0.45, br: 1.3,  spd: 1.2, pd: 1, bmb: 0, dc: 2, crew: 300 },
};
const SPC = { K: 0.42, close: 0.0028, regen: 0.0018, absorb: 0.8 };
const SUBSYS = ['shields', 'weapons', 'engines', 'hangar', 'bridge'];
const SUB_NAME = { shields: 'Shield generators', weapons: 'Turbolaser batteries', engines: 'Sublight engines', hangar: 'Hangar bay', bridge: 'Bridge', hull: 'Hull breach' };
const SUB_SHORT = { shields: 'Shields', weapons: 'Weapons', engines: 'Engines', hangar: 'Hangar', bridge: 'Bridge', hull: 'Breach' };
const PHASE_NAME = { long: 'Long range', closing: 'Closing', brawl: 'Broadsides' };
const PHASE_TEXT = { long: 'the fleets trade fire at long range.', closing: 'the battle lines are closing.', brawl: 'the lines are broadside to broadside!' };
function rangePhase(r) { return r > 0.66 ? 'long' : r > 0.33 ? 'closing' : 'brawl'; }
const SPACE_TERRAIN = {
  tessaro: { kind: 'asteroids', name: 'the Tessaro asteroid belt', tip: 'Asteroid belt: incoming fire −15%, the lines close 30% slower, and squadrons lose a few craft to the rocks.' },
  mirrin: { kind: 'moon', name: "Mirrin's moon", tip: "Moon shadow: a fleet that has held orbit for 2+ minutes ambushes new arrivals (+60% damage for 30 s, the fight starts at medium range)." },
  kelvarek: { kind: 'debris', name: 'the Kelvarek debris field', tip: 'Debris field and sensor clutter: engagements start at medium range; squadrons are 20% less effective.' },
};
// ground objectives that fight in orbit
const ORBITAL_DEF = { khar: 'ion', foundry: 'shield', mi_ellis: 'ion', ke_elev: 'platform', ke_citadel: 'shield', ke_foundry: 'ion' };
const DEF_NAME = { ion: 'Ion cannon', shield: 'Planetary shield', platform: 'Defense platforms' };
const DEF_TIP = {
  ion: 'Fires every ~45 s at the biggest enemy ship in reach (during a fleet battle, only once the lines have closed): shields down, weapons and engines off for 10 s.',
  shield: 'Dome over this node and its neighbours: the enemy cannot bombard anything under it.',
  platform: 'Orbital batteries that fire on enemy ships at medium and close range, and count toward holding orbit.',
};
const SHIP_NAMES = {
  REP: ['Steadfast', 'Valiant Dawn', 'Iron Vigil', 'Bright Lance', 'Ardent', 'Covenant', 'Lodestar', 'Harrow', 'Kestrel', 'Unwavering', 'Morning Star', 'Paladin', 'Sentinel', 'Tenacity', 'Concord', 'Bastion', 'Aegis', 'Fortitude', 'Clarion', 'Gallant', 'Lantern', 'Oathkeeper', 'Vigilant', 'Highguard'],
  CIS: ['Profit Motive', 'Silent Ledger', 'Hollow Tally', 'Grim Dividend', 'Iron Audit', 'Cold Margin', 'Last Invoice', 'Pale Auditor', 'Final Account', 'Dread Collector', 'Quiet Foreclosure', 'Tithe of Ash', 'Sovereign Debt', 'Bitter Yield', 'Black Interest', 'Unpaid Toll', 'Hard Bargain', 'Zero Sum', 'Grey Mandate', 'Dire Return'],
};
function nextShipName(side) {
  W.shipNameIx = W.shipNameIx || { REP: 0, CIS: 0 };
  const L = SHIP_NAMES[side], i = W.shipNameIx[side]++;
  return L[i % L.length] + (i >= L.length ? ' ' + ['II', 'III', 'IV', 'V'][Math.min(3, Math.floor(i / L.length) - 1)] : '');
}
function shipInit(s, side) {
  const X = SHIPX[s.cls] || SHIPX.munificent;
  s.sub = { shields: 1, weapons: 1, engines: 1, hangar: 1, bridge: 1 };
  s.fire = {}; s.breach = 0; s.crew = 1; s.subAcc = 0;
  s.pow = { sh: 2, wp: 2, en: 2 };
  s.dc = ['shields', 'weapons', 'engines'].slice(0, X.dc);
  s.man = 'line'; s.tgt = null; s.ionT = 0; s.hitT = -99; s.kills = 0; s.dockF = 0; s.dockB = 0;
  if (!s.name) s.name = nextShipName(side);
}
function hasHangar(s) { return SHIP[s.cls].fighters + SHIPX[s.cls].bmb > 0; }
function shipLabel(s) { return `${SHIP[s.cls].short} ${s.name || ''}`.trim(); }
function powW(s) { return 0.7 + 0.15 * s.pow.wp; }
function powS(s) { return 0.5 + 0.25 * s.pow.sh; }
function powE(s) { return 0.5 + 0.25 * s.pow.en; }
function ionized(s) { return s.ionT > W.t; }
function shieldCap(s) { return s.maxShield * (0.3 + 0.7 * s.sub.shields); }
function shipSpeed(s) { return SHIPX[s.cls].spd * (0.35 + 0.65 * s.sub.engines) * powE(s) * (ionized(s) ? 0.1 : 1); }
function fleetSpeed(f) { return f.ships.length ? sumOf(f.ships, shipSpeed) / f.ships.length : 1; }
function isCaptainShip(s) { return PL.started && PL.captain && !PL.observer && !PL.delegate && PL.shipId === s.id; }
function controlShipAt(sysId) { return fleetsAt(sysId, CIS).some(f => f.ships.some(s => SHIP[s.cls].control)); }
function findShip(id) { if (!id) return null; for (const k in W.fleets) { const f = W.fleets[k]; if (f.destroyed) continue; const s = f.ships.find(x => x.id === id); if (s) return { f, s }; } return null; }
function shipSys(id) { const r = findShip(id); return r && r.f.loc.sys ? r.f.loc.sys : null; }
function sideHasDefense(sysId, side, kind) {
  const P = W.planets[W.systems[sysId].planetId];
  return !!(P && P.nodes && P.nodes.some(id => ORBITAL_DEF[id] && (!kind || ORBITAL_DEF[id] === kind) && W.nodes[id].owner === side));
}
function shieldCovers(nodeId, side) {
  // a planetary shield held by the enemy of `side` covers its own node and its neighbours
  for (const id of [nodeId].concat(neighbors(nodeId))) if (ORBITAL_DEF[id] === 'shield' && W.nodes[id].owner === enemyOf(side) && !W.nodes[id].battleId) return W.nodes[id];
  return null;
}

// ---------------------------------------------------------------------------
// Orbit tick: one system, once a second
// ---------------------------------------------------------------------------
function orbitTick(sys, dt) {
  const R = fleetsAt(sys.id, REP), C = fleetsAt(sys.id, CIS);
  const o = sys.orbit;
  o.shots = o.shots || []; o.fx = o.fx || [];
  for (const f of R.concat(C)) for (const s of f.ships) if (!s.sub) shipInit(s, f.side);
  const engaged = R.length > 0 && C.length > 0;
  if (engaged && !o.eng) startEngagement(sys, R, C);
  if (!engaged && o.eng) endEngagement(sys, R, C);
  o.engaged = engaged;
  if (engaged) engagementTick(sys, R, C, dt);
  else for (const f of R.concat(C)) { fleetRefit(f, sys, dt); cullShips(f, sys); }
  for (const f of R.concat(C)) for (const s of f.ships) if (!isCaptainShip(s) || PL.xoDC) aiShipCrew(s, f, engaged);
  defensesTick(sys, R, C, dt);
  jumpTick(sys, dt);
  // orbital control: who holds the high orbit
  let PR = 0, PC = 0;
  for (const f of fleetsAt(sys.id)) { const p = fleetPower(f) * (f.mode === 'guns' ? 0.5 : 1) * (f.jump ? 0.3 : 1); if (f.side === REP) PR += p; else PC += p; }
  const P = W.planets[sys.planetId];
  if (P && P.nodes) for (const id of P.nodes) {
    const k = ORBITAL_DEF[id], own = W.nodes[id].owner; if (!k || !own || W.nodes[id].battleId) continue;
    const add = k === 'platform' ? 9 * (o.plat && o.plat[id] !== undefined ? o.plat[id] : 1) : k === 'ion' ? 3 : 0;
    if (own === REP) PR += add; else PC += add;
  }
  const hasShips = fleetsAt(sys.id).length > 0;
  const target = hasShips && PR + PC > 0 ? (PR - PC) / (PR + PC) : o.control * 0.98;
  const before = o.control;
  o.control = clamp(o.control + (target - o.control) * (o.eng ? 0.025 : 0.05) * dt, -1, 1);
  for (const s of SIDES) o.cd[s] = Math.max(0, o.cd[s] - dt);
  const sup = c => c >= 0.6 ? REP : (c <= -0.6 ? CIS : null);
  if (sup(before) !== sup(o.control)) {
    const w = sup(o.control);
    if (w) { meritOrbit(sys.id, w); logEvent(w, 6, `${sys.name}: orbital superiority achieved.`, { ceil: 8, kind: 'major' }); logEvent(enemyOf(w), 6, `${sys.name}: we have lost orbit. Enemy blockade in effect.`, { ceil: 8, kind: 'major' }); }
    else logEvent(null, 6, `${sys.name}: orbit is contested.`, { ceil: 7 });
  }
  if (o.shots.length) o.shots = o.shots.filter(s => W.t - s.t < 1.2);
  if (o.fx.length) o.fx = o.fx.filter(x => W.t - x.t < 6);
}

function startEngagement(sys, R, C) {
  const o = sys.orbit, T = SPACE_TERRAIN[sys.id];
  const E = o.eng = { t0: W.t, range: T && T.kind === 'debris' ? 0.62 : 1, phase: null, ambush: null, ambushT: 0,
    lost: { REP: [], CIS: [] }, ftrLost: { REP: 0, CIS: 0 }, ion: { REP: 0, CIS: 0 }, strikes: { REP: 0, CIS: 0 },
    start: { REP: sumOf(R, f => f.ships.length), CIS: sumOf(C, f => f.ships.length) }, notes: [] };
  if (T && T.kind === 'moon') {
    for (const [mine, theirs, side] of [[R, C, REP], [C, R, CIS]]) {
      const settled = mine.every(f => (f.arrivedT || -1e9) < W.t - 120 && f.stance !== 'withdraw');
      const fresh = theirs.some(f => (f.arrivedT || -1e9) > W.t - 6);
      if (settled && fresh) { E.ambush = side; E.ambushT = W.t + 30; E.range = 0.45; E.notes.push({ side, good: true, text: `Ambush from the shadow of ${T.name}` }); break; }
    }
  }
  E.phase = rangePhase(E.range);
  const where = T ? ` near ${T.name}` : '';
  logEvent(null, 6, `${sys.name}: fleet engagement begins${where} — ${PHASE_NAME[E.phase].toLowerCase()}.`, { ceil: 8, kind: 'major' });
  if (E.ambush) { logEvent(E.ambush, 6, `${sys.name}: our fleet springs an ambush from the moon's shadow!`, { ceil: 8, kind: 'good' }); logEvent(enemyOf(E.ambush), 6, `${sys.name}: ambush! Enemy ships were waiting in the moon's shadow.`, { ceil: 8, kind: 'bad' }); }
}
function endEngagement(sys, R, C) {
  const o = sys.orbit, E = o.eng; o.eng = null;
  const winner = R.length && !C.length ? REP : C.length && !R.length ? CIS : null;
  const rep = { sys: sys.id, name: sys.name, t0: E.t0, t1: W.t, winner, lost: E.lost, ftrLost: E.ftrLost, start: E.start, ion: E.ion, strikes: E.strikes, notes: E.notes };
  W.spaceLog = W.spaceLog || []; W.spaceLog.push(rep);
  if (W.spaceLog.length > 40) W.spaceLog.shift();
  const mins = Math.round((W.t - E.t0) / 60);
  if (winner) { logEvent(winner, 6, `${sys.name}: the enemy fleet is gone. Engagement over after ${mins} min.`, { ceil: 8, kind: 'good' }); logEvent(enemyOf(winner), 6, `${sys.name}: our fleet has left orbit after a ${mins}-minute engagement.`, { ceil: 8, kind: 'bad' }); }
  if (typeof onSpaceDebrief === 'function') onSpaceDebrief(rep);
}

function fleetRangeWish(f) {
  if (f.jump) return 0.8;
  if (f.stance === 'withdraw') return 1;
  if (f.mode === 'guns') return 0.6;
  if (f.stance === 'hold') return 0.3;
  return -1;
}
function engagementTick(sys, R, C, dt) {
  const o = sys.orbit, E = o.eng, T = SPACE_TERRAIN[sys.id];
  // ---- range: each side pulls toward the range it wants, weighted by power and speed ----
  const pull = fl => { let d = 0, w = 0; for (const f of fl) { const p = Math.max(1, fleetPower(f)); d += fleetRangeWish(f) * p * fleetSpeed(f); w += p; } return w ? d / w : 0; };
  E.range = clamp(E.range + (pull(R) + pull(C)) * SPC.close * (T && T.kind === 'asteroids' ? 0.7 : 1) * dt, 0, 1);
  const ph = rangePhase(E.range);
  if (ph !== E.phase) { E.phase = ph; logEvent(null, 6, `${sys.name}: ${PHASE_TEXT[ph]}`, { ceil: 7 }); }
  // ---- capital-ship fire ----
  for (const [mine, theirs] of [[R, C], [C, R]]) for (const f of mine) fleetFire(sys, E, f, theirs, dt);
  // ---- squadrons ----
  squadronTick(sys, E, R, C, dt);
  // ---- fires, breaches, damage control, shields ----
  for (const f of R.concat(C)) for (const s of f.ships) shipSystemsTick(s, f, dt, true);
  for (const f of R.concat(C)) cullShips(f, sys);
}

function incomingMul(s, f, E) {
  let m = 1;
  const eng = (0.35 + 0.65 * s.sub.engines) * powE(s);
  if (s.man === 'evasive') m *= 1 - clamp(0.3 * eng, 0, 0.42);
  else if (s.man === 'advance') m *= 1.15;
  else if (s.man === 'fallback') m *= 0.8;
  if (f.mode === 'screen') m *= screened(s, f) ? 0.5 : SHIP[s.cls].cls === 'escort' ? 1.15 : 1;
  if (f.mode === 'guns' && sideHasDefense(f.loc.sys, f.side)) m *= 0.8;
  if (f.jump) m *= 1.35;
  else if (f.stance === 'withdraw') m *= E.range > 0.66 ? 0.8 : 1.1;
  else if (f.stance === 'hold') m *= 0.9;
  const T = SPACE_TERRAIN[f.loc.sys]; if (T && T.kind === 'asteroids') m *= 0.85;
  if (ionized(s)) m *= 1.25;
  m *= 1.1 - 0.1 * s.sub.engines;
  return m;
}
// escorts screen the transports and the droid control ship
function screened(s, f) { const S = SHIP[s.cls]; return S.cls === 'transport' || !!S.control || (S.cargo && f.troops.length && S.cls !== 'capital'); }
function manOut(s) { return s.man === 'advance' ? 1.15 : s.man === 'fallback' ? 0.8 : s.man === 'evasive' ? 0.6 : 1; }

function shipTarget(s, f, foes) {
  const alive = id => { if (!id) return null; for (const e of foes) { const x = e.ships.find(y => y.id === id); if (x) return { f: e, s: x }; } return null; };
  if (s.tgt) { const t = alive(s.tgt); if (t) return t; s.tgt = null; }
  if (isCaptainShip(s) && PL.fireAtWill === false) return null;
  if (f.focus && s.sub.bridge >= 0.3 && rand() < 0.8) { const t = alive(f.focus); if (t) return t; }
  return pickShipTarget(f, foes);
}
function pickShipTarget(f, enemies) {
  let best = null, bs = -Infinity;
  const E = f.loc && f.loc.sys && W.systems[f.loc.sys].orbit.eng;
  const long = E && E.range > 0.66;
  for (const e of enemies) for (const s of e.ships) {
    const S = SHIP[s.cls];
    let sc = rand() * 7;
    if (f.priority === 'capital' && S.cls === 'capital') sc += 6;
    if (f.priority === 'escorts' && S.cls === 'escort') sc += 6;
    if (f.priority === 'transports' && (S.cls === 'transport' || S.control || S.cargo)) sc += 6;
    if (long && S.cls === 'capital') sc += 3;        // at long range, the big targets are the ones you can hit
    if (e.mode === 'screen' && screened(s, e)) sc -= 4;
    sc += 2 * (1 - s.hull / s.maxHull);               // finish off damaged ships
    if (sc > bs) { bs = sc; best = { f: e, s }; }
  }
  return best;
}
function fleetFire(sys, E, f, foes, dt) {
  const o = sys.orbit;
  const ambush = E.ambush === f.side && W.t < E.ambushT ? 1.6 : 1;
  const formUp = (f.arrivedT || -1e9) > E.t0 + 2 && W.t - f.arrivedT < 30 ? 0.6 : 1;   // reinforcements forming up
  const st = f.jump ? 0.3 : f.stance === 'withdraw' ? 0.55 : f.stance === 'hold' ? 0.9 : 1;
  for (const s of f.ships) {
    const S = SHIP[s.cls], X = SHIPX[s.cls];
    if (!S.fp) continue;
    let out = S.fp * SPC.K * lerp(X.br, X.lr, E.range) * (0.25 + 0.75 * s.sub.weapons) * powW(s) * (0.6 + 0.4 * s.crew) * (s.sub.bridge < 0.3 ? 0.8 : 1) * (ionized(s) ? 0.15 : 1) * ambush * formUp * st * manOut(s);
    if (f.mode === 'screen' && S.cls === 'escort') out *= 0.75;
    const tgt = shipTarget(s, f, foes);
    if (!tgt) continue;
    const d = out * dt * rrange(0.7, 1.3) * incomingMul(tgt.s, tgt.f, E);
    hitShip(sys, tgt.s, tgt.f, d, { side: f.side, src: s, kind: 'turbo' });
    if (o.shots.length < 90 && rand() < 0.75) o.shots.push({ from: s.id, to: tgt.s.id, t: W.t + rand() * 0.6, side: f.side });
  }
}
function pickSubsystem(s, how) {
  const w = { shields: 1.1, weapons: 1.2, engines: 1, hangar: hasHangar(s) ? 0.7 : 0, bridge: 0.45 };
  if (how && how.kind === 'torp') { w.hangar *= 1.6; w.engines *= 1.4; }
  let tot = 0; for (const k in w) tot += w[k];
  let r = rand() * tot;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return 'weapons';
}
function hitShip(sys, s, f, d, how) {
  if (d <= 0) return;
  s.hitT = W.t;
  const cap = shieldCap(s);
  if (s.shield > cap) s.shield = cap;
  if (s.shield > 0 && !ionized(s)) {
    const a = Math.min(s.shield, d * (how.kind === 'torp' ? 0.45 : SPC.absorb));
    s.shield -= a; d -= a;
  }
  if (d <= 0) return;
  s.hull -= d;
  s.lastBy = how.side; s.lastSrc = how.src ? how.src.id : null;
  // subsystem hits, fires and breaches accumulate with damage that gets through
  s.subAcc += d / s.maxHull * 3 * (how.kind === 'torp' ? 2 : 1);
  while (s.subAcc > 0.12) {
    s.subAcc -= 0.12;
    const k = how.sub && rand() < 0.6 ? how.sub : pickSubsystem(s, how);
    s.sub[k] = Math.max(0, s.sub[k] - rrange(0.08, 0.2));
    if (rand() < 0.4) s.fire[k] = Math.min(1, (s.fire[k] || 0) + 0.3);
    if (rand() < 0.12) s.breach = Math.min(1, s.breach + 0.25);
    if (isCaptainShip(s)) captainLog(`${SUB_NAME[k]} hit${s.fire[k] ? ' — fire!' : ''}`, 'bad');
    if (rand() < 0.035) {
      // critical hit: a magazine or reactor conduit goes up
      s.hull -= s.maxHull * rrange(0.06, 0.14); s.fire[k] = Math.min(1, (s.fire[k] || 0) + 0.5); s.critT = W.t;
      if (isCaptainShip(s)) captainLog('CRITICAL HIT! Secondary explosions below decks.', 'bad');
      const sys = W.systems[f.loc.sys]; if (sys && sys.orbit.fx) sys.orbit.fx.push({ kind: 'crit', ship: s.id, t: W.t, side: f.side });
    }
  }
}
function shipSystemsTick(s, f, dt, combat) {
  // fires grow, burn the subsystem and the hull, and can spread
  for (const k in s.fire) {
    let v = s.fire[k];
    const teams = s.dc.filter(x => x === k).length;
    v += (teams ? -0.03 * teams * (0.5 + 0.5 * s.crew) : 0.012 * (1 + v)) * dt;
    if (!combat) v -= 0.08 * dt;
    s.sub[k] = Math.max(0, s.sub[k] - 0.004 * v * dt);
    s.hull -= s.maxHull * 0.0007 * v * dt;
    if (v > 0.85 && rand() < 0.01 * dt) { const k2 = pick(SUBSYS.filter(x => !s.fire[x])); if (k2) { s.fire[k2] = 0.2; if (isCaptainShip(s)) captainLog(`Fire spreads to the ${SUB_NAME[k2].toLowerCase()}!`, 'bad'); } }
    if (v <= 0) { delete s.fire[k]; if (isCaptainShip(s) && combat) captainLog(`Fire in the ${SUB_NAME[k].toLowerCase()} is out.`, 'good'); }
    else s.fire[k] = Math.min(1, v);
  }
  // hull breach: hull and crew loss until sealed
  if (s.breach > 0) {
    const teams = s.dc.filter(x => x === 'hull').length;
    s.hull -= s.maxHull * 0.0005 * s.breach * dt;
    if (f.side === REP) s.crew = Math.max(0.2, s.crew - 0.0008 * s.breach * dt);
    s.breach = Math.max(0, s.breach - (teams ? 0.03 * teams : combat ? 0 : 0.05) * dt);
  }
  // damage control repairs subsystems that are not burning
  for (const k of s.dc) if (k !== 'hull' && !s.fire[k]) s.sub[k] = Math.min(1, s.sub[k] + (combat ? 0.0012 : 0.012) * (0.5 + 0.5 * s.crew) * dt);
  if (!combat) for (const k of SUBSYS) if (!s.fire[k]) s.sub[k] = Math.min(1, s.sub[k] + 0.006 * dt);
  // shields recharge, even under fire, if the generators are up
  if (!ionized(s)) s.shield = Math.min(shieldCap(s), s.shield + s.maxShield * (combat ? SPC.regen : 0.02) * s.sub.shields * powS(s) * dt);
  // docked squadrons rearm and repair
  if (s.dockF || s.dockB) { const capF = SHIP[s.cls].fighters, capB = SHIPX[s.cls].bmb; if (s.dockF < capF) s.dockF = Math.min(capF, s.dockF + 0.02 * s.sub.hangar * dt); if (s.dockB < capB) s.dockB = Math.min(capB, s.dockB + 0.015 * s.sub.hangar * dt); }
}

// ---- starfighters and bombers ----
// Fighters dogfight, escort and strafe. Bombers only make torpedo runs when they
// have fighter cover, or when a strike is ordered (then they go in regardless).
// share of a fleet's bombers making runs: all of them on a strike, otherwise as much as the fighter cover allows
function bombersAttacking(f, me, foe) { return (f.strike && W.t - f.strike.t < 20) ? 1 : clamp((me.F + 0.5) / (foe.F + 0.5) - 0.2, 0, 1); }
function squadronTick(sys, E, R, C, dt) {
  const T = SPACE_TERRAIN[sys.id];
  const ctl = controlShipAt(sys.id) ? 1 : fleetsAt(sys.id, CIS).some(f => f.ships.some(s => SHIP[s.cls].relay && s.sub.bridge > 0.3)) ? 0.7 : 0.4;
  const q = side => (T && T.kind === 'debris' ? 0.8 : 1) * (side === REP ? 1.25 : ctl);
  const pd = fl => sumOf(fl, f => sumOf(f.ships, s => SHIPX[s.cls].pd * (0.3 + 0.7 * s.sub.weapons) * (ionized(s) ? 0 : 1)));
  const pools = { REP: { F: sumOf(R, f => f.fighters), pd: pd(R) }, CIS: { F: sumOf(C, f => f.fighters), pd: pd(C) } };
  for (const side of SIDES) { const fl = side === REP ? R : C, foe = pools[enemyOf(side)]; pools[side].B = sumOf(fl, f => bombersAttacking(f, pools[side], foe) * (f.bombers || 0)); }
  const loss = { REP: { F: 0, B: 0 }, CIS: { F: 0, B: 0 } };
  for (const side of SIDES) {
    const me = pools[side], foe = pools[enemyOf(side)], fs = enemyOf(side);
    loss[fs].F += (Math.min(me.F, foe.F) * 0.007 + Math.max(0, me.F - foe.F) * 0.003) * q(side) * dt;   // dogfight
    const free = Math.max(0, me.F - foe.F * 0.6);                                     // fighters free to hunt bombers
    const strikeOn = (side === REP ? C : R).some(f => f.strike && W.t - f.strike.t < 20);
    if (foe.B > 0) loss[fs].B += Math.min(foe.B, (free * 0.008 * q(side) + me.pd * 0.004) * dt * (strikeOn ? 1.6 : 1));
    if (T && T.kind === 'asteroids') { loss[side].F += me.F * 0.0015 * dt; loss[side].B += me.B * 0.0015 * dt; }
    const intercept = 1 / (1 + 0.8 * foe.F / (me.F + 1));
    const foes = side === REP ? C : R;
    for (const f of side === REP ? R : C) {
      const strike = f.strike && W.t - f.strike.t < 20 ? f.strike : null;
      if (f.strike && !strike) f.strike = null;
      const share = bombersAttacking(f, me, foe);
      if ((f.bombers || 0) * share > 0.05) {
        const d = f.bombers * share * 1.9 * q(side) * intercept * (strike ? 2.5 : 1) * (E.range < 0.33 ? 0.8 : 1) * dt * rrange(0.7, 1.3);
        let tgt = null;
        if (strike && strike.tgt) for (const e of foes) { const s = e.ships.find(x => x.id === strike.tgt); if (s) tgt = { f: e, s }; }
        if (!tgt && f.focus) for (const e of foes) { const s = e.ships.find(x => x.id === f.focus); if (s) tgt = { f: e, s }; }
        if (!tgt) tgt = pickShipTarget({ priority: 'capital', loc: f.loc }, foes);
        if (tgt) hitShip(sys, tgt.s, tgt.f, d, { side, kind: 'torp', sub: strike ? strike.sub : null });
      }
      const fFree = Math.max(0, f.fighters - foe.F * 0.8 * f.fighters / Math.max(1, me.F));
      if (fFree > 0.1) { const tgt = pickShipTarget({ priority: 'escorts', loc: f.loc }, foes); if (tgt) hitShip(sys, tgt.s, tgt.f, fFree * 0.12 * q(side) * dt, { side, kind: 'turbo' }); }
    }
  }
  for (const side of SIDES) for (const f of side === REP ? R : C) {
    const me = pools[side], att = bombersAttacking(f, pools[side], pools[enemyOf(side)]) * (f.bombers || 0);
    const lf = me.F > 0 ? Math.min(f.fighters, loss[side].F * f.fighters / me.F) : 0;
    const lb = me.B > 0 && att > 0 ? Math.min(f.bombers || 0, loss[side].B * att / me.B) : 0;
    f.fighters = Math.max(0, f.fighters - lf); f.bombers = Math.max(0, (f.bombers || 0) - lb);
    E.ftrLost[side] += lf + lb;
  }
}

// ---- ground objectives that fight in orbit ----
function defensesTick(sys, R, C, dt) {
  const P = W.planets[sys.planetId]; if (!P || !P.nodes) return;
  const o = sys.orbit; o.defcd = o.defcd || {}; o.plat = o.plat || {};
  for (const id of P.nodes) {
    const kind = ORBITAL_DEF[id]; if (!kind || kind === 'shield') continue;
    const node = W.nodes[id], owner = node.owner; if (!owner) continue;
    const foes = owner === REP ? C : R, friends = owner === REP ? R : C;
    const rate = node.battleId ? 0.5 : 1;
    if (kind === 'ion') {
      // the cannon reaches ships that come down to fight; a fleet holding high orbit at long range is out of its reach
      const reach = !o.eng || o.eng.range < 0.5;
      if (!foes.length || !reach) { o.defcd[id] = Math.max(Math.min(o.defcd[id] || 0, 8), o.defcd[id] || 0); continue; }
      o.defcd[id] = (o.defcd[id] === undefined ? 8 : o.defcd[id]) - dt * rate;
      if (o.defcd[id] > 0) continue;
      o.defcd[id] = 45;
      let best = null, bs = -1;
      for (const f of foes) for (const s of f.ships) { const sc = SHIP[s.cls].fp * (ionized(s) ? 0.1 : 1) * (SHIP[s.cls].cls === 'transport' ? 0.5 : 1) + rand(); if (sc > bs) { bs = sc; best = { f, s }; } }
      if (!best) continue;
      best.s.shield = 0; best.s.ionT = W.t + 10;
      o.fx.push({ kind: 'ion', node: id, ship: best.s.id, t: W.t, side: owner });
      if (o.eng) o.eng.ion[owner]++;
      logEvent(owner, 6, `${node.name} ion cannon hits the enemy ${SHIP[best.s.cls].name} — shields down, systems offline.`, { ceil: 7, kind: 'good' });
      logEvent(enemyOf(owner), 6, `Ion cannon fire from ${node.name}! ${shipLabel(best.s)} is disabled for 10 s.`, { ceil: 7, kind: 'bad' });
      if (isCaptainShip(best.s)) captainLog(`ION CANNON HIT from ${node.name}! Shields down, all systems offline.`, 'bad');
    } else if (kind === 'platform') {
      let hp = o.plat[id] === undefined ? 1 : o.plat[id];
      if (!foes.length) { o.plat[id] = Math.min(1, hp + 0.002 * dt); continue; }
      const near = !o.eng || o.eng.range < 0.75 || friends.some(f => f.mode === 'guns');
      if (hp > 0.05 && near) {
        const guns = friends.some(f => f.mode === 'guns') ? 1.5 : 1;
        const tgt = pickShipTarget({ priority: 'capital', loc: { sys: sys.id } }, foes);
        if (tgt) { hitShip(sys, tgt.s, tgt.f, 14 * SPC.K * hp * guns * rate * dt * rrange(0.7, 1.3), { side: owner, kind: 'turbo' }); if (rand() < 0.4) o.fx.push({ kind: 'plat', node: id, ship: tgt.s.id, t: W.t, side: owner }); }
        // the enemy fleet shoots back at the platforms when it is close
        const foeFp = sumOf(foes, f => sumOf(f.ships, s => SHIP[s.cls].fp * (0.25 + 0.75 * s.sub.weapons)));
        hp -= foeFp * 0.00006 * (o.eng && o.eng.range < 0.4 ? 1.5 : 1) * dt;
        if (hp <= 0.05 && (o.plat[id] || 1) > 0.05) { logEvent(enemyOf(owner), 6, `${node.name}: the orbital defense platforms are silenced.`, { ceil: 7, kind: 'good' }); logEvent(owner, 6, `${node.name}: our defense platforms are knocked out.`, { ceil: 7, kind: 'bad' }); }
      } else if (hp <= 0.05) hp += 0.0004 * dt;
      o.plat[id] = clamp(hp, 0, 1);
    }
  }
}

// ---- jumps: withdrawal and emergency jumps, pursuit, stragglers ----
function jumpTick(sys, dt) {
  for (const f of fleetsAt(sys.id)) {
    if (f.jump) { if (W.t - f.jump.t >= 8) doJump(f, sys, true); }
    else if (f.stance === 'withdraw') { f.retreatTimer = (f.retreatTimer || 0) + dt; if (f.retreatTimer > 15) { f.retreatTimer = 0; doJump(f, sys, false); } }
    else f.retreatTimer = 0;
  }
}
function doJump(f, sys, emergency) {
  const chosen = (f.jump && f.jump.dest) || f.retreatTo;
  const dest = chosen || nearestFriendlySystem(f.side, sys.id, f);
  // nowhere in the sector is safe (or the only way out is back where we just fled): leave the sector to refit
  const refit = !chosen && (!dest || sideOrbitPower(dest, enemyOf(f.side)) > fleetPower(f) * 0.7 || (f.fled && f.fled.sys === dest && W.t - f.fled.t < 900));
  f.jump = null;
  if (!dest) { f.stance = 'hold'; return; }
  const stuck = f.ships.filter(s => s.sub && (s.sub.engines < 0.25 || ionized(s)));
  if (stuck.length === f.ships.length) {
    logEvent(f.side, 6, `${f.name}: the jump fails — engines are down.`, { ceil: 7, kind: 'bad' });
    if (f.ships.some(isCaptainShip)) captainLog('Jump failed: sublight engines or hyperdrive offline.', 'bad');
    f.stance = 'hold'; return;
  }
  if (stuck.length) {
    const g = mkFleet(f.side, f.name.replace(/ \(stragglers\)$/, '') + ' (stragglers)', { sys: sys.id }, []);
    g.ships = stuck; f.ships = f.ships.filter(s => !stuck.includes(s));
    g.stance = 'withdraw'; g.retreatTo = dest; g.priority = f.priority;
    while (f.troops.length > fleetCargo(f)) g.troops.push(f.troops.pop());
    for (const id of g.troops) { const bn = W.battalions[id]; if (bn) bn.fleetId = g.id; }
    logEvent(f.side, 6, `${sys.name}: ${stuck.length} ship${stuck.length > 1 ? 's' : ''} could not jump and ${stuck.length > 1 ? 'were' : 'was'} left behind.`, { ceil: 8, kind: 'bad' });
  }
  const foes = fleetsAt(sys.id, enemyOf(f.side));
  if (foes.length && sys.orbit.eng) {
    // pursuit: the enemy fires on the ships as they line up for the jump
    const ratio = clamp(sumOf(foes, fleetPower) / Math.max(1, fleetPower(f)), 0.3, 2.5);
    for (const s of f.ships) s.hull -= s.maxHull * 0.05 * ratio * (1.2 - s.sub.engines) * (emergency ? 1.4 : 0.8);
    const lf = f.fighters * (emergency ? 0.4 : 0.15), lb = (f.bombers || 0) * (emergency ? 0.4 : 0.15);
    f.fighters -= lf; f.bombers = (f.bombers || 0) - lb;
    if (sys.orbit.eng) { sys.orbit.eng.ftrLost[f.side] += lf + lb; sys.orbit.eng.notes.push({ side: f.side, good: false, text: `${f.name} ${emergency ? 'made an emergency jump' : 'withdrew'} under fire` }); }
    cullShips(f, sys);
    if (f.destroyed) return;
  }
  f.stance = 'hold'; f.mode = 'line'; f.strike = null; f.focus = null;
  if (foes.length) { const n = f.fled && f.fled.sys === sys.id && W.t - f.fled.t < DAY_LEN * 2 ? (f.fled.n || 1) + 1 : 1; f.fled = { sys: sys.id, t: W.t, foe: sumOf(foes, fleetPower), n }; }
  if (refit && W.sector.entry[f.side]) {
    const E = W.sector.entry[f.side], back = E.dur + DAY_LEN * 0.6;
    f.loc = { from: 'entry', to: E.sys, t0: W.t, t1: W.t + back, refit: true };
    logEvent(f.side, 7, `${f.name} has nowhere safe to go in Varn Reach and withdraws down the ${E.name} to refit. Back in about ${Math.round(back / DAY_LEN * 24)} hours.`, { ceil: 8, kind: 'bad' });
    return;
  }
  sendFleet(f, dest);
}

// ---- losses ----
function cullShips(f, sys) {
  const dead = f.ships.filter(s => s.hull <= 0);
  if (!dead.length) return;
  for (const s of dead) {
    const S = SHIP[s.cls];
    W.stats[f.side].shipsLost++;
    const by = s.lastSrc ? findShip(s.lastSrc) : null;
    if (by) by.s.kills = (by.s.kills || 0) + 1;
    if (sys.orbit.eng) sys.orbit.eng.lost[f.side].push(shipLabel(s));
    sys.orbit.fx.push({ kind: 'boom', ship: s.id, cls: s.cls, side: f.side, t: W.t });
    logEvent(f.side, 6, `${sys.name}: ${S.name} ${s.name} lost.`, { ceil: 8, kind: 'bad' });
    meritShip(s, f, sys.id);
    logEvent(enemyOf(f.side), 6, `${sys.name}: enemy ${S.name} destroyed${by && isCaptainShip(by.s) ? ' by your ship' : ''}.`, { ceil: 8, kind: 'good' });
    W.sides[f.side].approval = clamp(W.sides[f.side].approval - (S.cls === 'capital' ? 2 : S.cls === 'transport' ? 0.4 : 0.7), 0, 100);
    f.fighters = Math.max(0, f.fighters - S.fighters * 0.5);
    f.bombers = Math.max(0, (f.bombers || 0) - SHIPX[s.cls].bmb * 0.5);
    if (S.control) {
      // vulture droids and hyena bombers go dark with their control ship
      for (const g of fleetsAt(sys.id, CIS)) { g.fighters *= 0.5; g.bombers = (g.bombers || 0) * 0.5; }
      logEvent(REP, 6, `${sys.name}: the droid control ship is down — vulture droids are going dark!`, { ceil: 8, kind: 'major' });
      logEvent(CIS, 6, `${sys.name}: control ship lost. Droid starfighters losing signal.`, { ceil: 8, kind: 'major' });
      if (sys.orbit.eng) sys.orbit.eng.notes.push({ side: REP, good: true, text: 'Destroyed the droid control ship: half the droid starfighters shut down' });
    }
    if (by && isCaptainShip(by.s)) captainLog(`Target destroyed: ${S.name} ${s.name}!`, 'good');
    if (isCaptainShip(s) && typeof onCaptainShipLost === 'function') onCaptainShipLost(s, f, sys);
  }
  f.ships = f.ships.filter(s => s.hull > 0);
  while (f.troops.length > fleetCargo(f)) { const bn = W.battalions[f.troops.pop()]; if (bn) destroyBattalion(bn, 'lost with its transport'); }
  if (!f.ships.length) { f.destroyed = true; logEvent(f.side, 6, `${f.name} has been destroyed.`, { ceil: 8, kind: 'major' }); }
}

// ---- out of combat: repairs, shields, squadrons ----
function fleetRefit(f, sys, dt) {
  const P = W.planets[sys.planetId];
  const friendly = P && P.nodes && P.nodes.some(id => W.nodes[id].owner === f.side && (SPACEPORTS.includes(W.nodes[id].type) || W.nodes[id].type === 'elevator'));
  for (const s of f.ships) {
    shipSystemsTick(s, f, dt, false);
    const cap = friendly ? 1 : 0.6;
    if (s.hull < s.maxHull * cap) s.hull = Math.min(s.maxHull * cap, s.hull + s.maxHull * (friendly ? 0.001 : 0.0003) * budgetMul(f.side, 'fleet') * dt);
    if (f.side === REP && friendly) s.crew = Math.min(1, s.crew + 0.0005 * dt);
  }
  let capF = 0, capB = 0;
  for (const s of f.ships) { capF += SHIP[s.cls].fighters * (0.4 + 0.6 * s.sub.hangar) - (s.dockF || 0); capB += SHIPX[s.cls].bmb * (0.4 + 0.6 * s.sub.hangar) - (s.dockB || 0); }
  if (f.fighters < capF) f.fighters = Math.min(capF, f.fighters + 0.02 * dt);
  if ((f.bombers || 0) < capB) f.bombers = Math.min(capB, (f.bombers || 0) + 0.012 * dt);
  if (f.mode === 'guns' || f.mode === 'screen') f.mode = 'line';
  f.strike = null;
}

// ---- the crew of every ship the player does not command ----
function aiShipCrew(s, f, combat) {
  if ((s.crewT || 0) > W.t) return;
  s.crewT = W.t + (f.side === CIS ? 5 : 3.5);
  // damage control: fires first, then breaches, then the worst subsystem
  const jobs = [];
  for (const k in s.fire) jobs.push({ k, sc: 3 + s.fire[k] * 2 });
  if (s.breach > 0.05) jobs.push({ k: 'hull', sc: 2 + s.breach });
  const imp = { shields: 1.2, weapons: 1.1, engines: 1, hangar: hasHangar(s) ? 0.6 : 0, bridge: 0.9 };
  for (const k of SUBSYS) if (!s.fire[k] && imp[k] && s.sub[k] < 0.98) jobs.push({ k, sc: (1 - s.sub[k]) * imp[k] });
  jobs.sort((a, b) => b.sc - a.sc);
  const n = SHIPX[s.cls].dc, dc = [];
  for (let i = 0; i < n; i++) { const j = jobs[i] || jobs[0]; dc.push(j ? j.k : 'shields'); if (j && j.sc > 3.8 && dc.length < n) dc.push(j.k); }
  s.dc = dc.slice(0, n);
  if (isCaptainShip(s)) return; // the XO only runs damage control
  // power and maneuver
  if (!combat) { s.pow = { sh: 2, wp: 2, en: 2 }; s.man = 'line'; return; }
  const shF = s.shield / Math.max(1, s.maxShield);
  if (f.jump || f.stance === 'withdraw') s.pow = { sh: 2, wp: 0, en: 4 };
  else if (shF < 0.25 && s.hull < s.maxHull * 0.7) s.pow = { sh: 4, wp: 1, en: 1 };
  else if (shF > 0.7) s.pow = { sh: 1, wp: 4, en: 1 };
  else s.pow = { sh: 2, wp: 2, en: 2 };
  s.man = s.hull < s.maxHull * 0.3 && SHIP[s.cls].cls !== 'transport' ? 'fallback' : 'line';
}

// ---- fleet orders (admiral) ----
function fleetOrder(f, kind, arg, ai) {
  if (!f || f.destroyed) return false;
  if (!ai) f.order = { player: true, t: W.t };
  if (kind === 'focus') { f.focus = arg || null; return true; }
  if (kind === 'mode') { f.mode = f.mode === arg ? 'line' : arg; return true; }
  if (kind === 'strike') {
    if ((f.bombers || 0) < 0.5 || (f.cdStrike || 0) > W.t) return false;
    const tgt = arg || f.focus || null;
    f.strike = { tgt, t: W.t, sub: rand() < 0.5 ? 'shields' : (SHIP[(findShip(tgt) || { s: { cls: 'venator' } }).s.cls].fighters ? 'hangar' : 'engines') };
    f.cdStrike = W.t + 150;
    const E = f.loc.sys && W.systems[f.loc.sys].orbit.eng; if (E) E.strikes[f.side]++;
    logEvent(f.side, 6, `${f.name}: bomber strike launched${tgt && findShip(tgt) ? ' on ' + shipLabel(findShip(tgt).s) : ''}.`, { ceil: 7, kind: 'good' });
    return true;
  }
  if (kind === 'jump') {
    if (!f.loc.sys) return false;
    f.jump = { t: W.t, dest: arg || null };
    logEvent(f.side, 6, `${f.name}: emergency jump — spooling hyperdrives (8 s).`, { ceil: 7, kind: 'bad' });
    return true;
  }
  return false;
}
function canGuns(f) { return f && f.loc.sys && sideHasDefense(f.loc.sys, f.side); }

// ---------------------------------------------------------------------------
// The ship captain: the player commands one ship
// ---------------------------------------------------------------------------
function captainShip() { return PL.captain ? findShip(PL.shipId) : null; }
function captainLog(text, kind) {
  W.capLog = W.capLog || [];
  W.capLog.push({ t: W.t, text, kind: kind || 'info' });
  if (W.capLog.length > 60) W.capLog.splice(0, W.capLog.length - 50);
}
function captainSet(kind, a, b) {
  const r = captainShip(); if (!r) return false;
  const s = r.s, f = r.f;
  if (kind === 'pow') {
    // move one pip into `a` from the largest other system (a total of 6 pips, 0–4 each)
    const P = s.pow; if (P[a] >= 4) return false;
    const from = ['sh', 'wp', 'en'].filter(k => k !== a && P[k] > 0).sort((x, y) => P[y] - P[x])[0];
    if (!from) return false;
    P[from]--; P[a]++; return true;
  }
  if (kind === 'powset') { s.pow = { sh: a[0], wp: a[1], en: a[2] }; return true; }
  if (kind === 'dc') { if (a >= 0 && a < s.dc.length) s.dc[a] = b; return true; }
  if (kind === 'man') { s.man = a; captainLog({ line: 'Hold the line.', advance: 'All ahead — close with the enemy!', fallback: 'Falling back behind the line.', evasive: 'Evasive maneuvers!' }[a]); return true; }
  if (kind === 'tgt') { s.tgt = a || null; PL.fireAtWill = true; if (a) { const t = findShip(a); if (t) captainLog(`Target: ${shipLabel(t.s)}`); } return true; }
  if (kind === 'hold-fire') { PL.fireAtWill = !PL.fireAtWill; s.tgt = null; return true; }
  if (kind === 'recall') {
    // pull our squadrons back aboard to rearm (they stop fighting)
    const shF = Math.min(f.fighters, SHIP[s.cls].fighters), shB = Math.min(f.bombers || 0, SHIPX[s.cls].bmb);
    f.fighters -= shF; f.bombers = (f.bombers || 0) - shB; s.dockF += shF; s.dockB += shB;
    captainLog('Squadrons recalled to rearm.'); return true;
  }
  if (kind === 'launch') { f.fighters += s.dockF; f.bombers = (f.bombers || 0) + s.dockB; s.dockF = 0; s.dockB = 0; captainLog('Squadrons launched.'); return true; }
  if (kind === 'strike') {
    if ((s.cdStrike || 0) > W.t || s.sub.hangar < 0.3) return false;
    const own = Math.min(f.bombers || 0, SHIPX[s.cls].bmb);
    if (own < 0.3) return false;
    const tgt = s.tgt || f.focus; if (!tgt) return false;
    // our own bombers make a concentrated run on our target
    const sysId = f.loc.sys, sys = sysId && W.systems[sysId]; if (!sys || !sys.orbit.eng) return false;
    const t = findShip(tgt); if (!t) return false;
    const foeF = sumOf(fleetsAt(sysId, enemyOf(f.side)), g => g.fighters);
    const d = own * 26 * (1 / (1 + 0.5 * foeF / Math.max(1, f.fighters)));
    hitShip(sys, t.s, t.f, d, { side: f.side, src: s, kind: 'torp', sub: rand() < 0.5 ? 'shields' : 'engines' });
    const lost = own * clamp(0.15 + 0.05 * foeF, 0.15, 0.6);
    f.bombers -= lost; sys.orbit.eng.ftrLost[f.side] += lost;
    s.cdStrike = W.t + 90;
    captainLog(`Bomber run on ${shipLabel(t.s)}: ${Math.round(d)} damage, ${lost >= 1 ? Math.round(lost) + ' squadron' + (Math.round(lost) > 1 ? 's' : '') : 'a few craft'} lost.`, 'good');
    return true;
  }
  if (kind === 'jump') {
    if (s.sub.engines < 0.25 || ionized(s)) { captainLog('Cannot jump: engines are down.', 'bad'); return false; }
    if (!f.loc.sys) return false;
    // our ship alone breaks formation and jumps
    const g = mkFleet(f.side, `${s.name} (detached)`, { sys: f.loc.sys }, []);
    g.ships = [s]; f.ships = f.ships.filter(x => x !== s);
    while (f.troops.length > fleetCargo(f)) g.troops.push(f.troops.pop());
    if (!f.ships.length) f.destroyed = true;
    g.fighters = 0; g.bombers = 0;
    fleetOrder(g, 'jump', a || null, true);
    s.detached = true;
    captainLog('Emergency jump! Spooling the hyperdrive — 8 s.', 'bad');
    return true;
  }
  if (kind === 'rejoin') {
    // a detached ship rejoins the main fleet at its system
    if (!f.loc.sys) return false;
    const main = fleetsAt(f.loc.sys, f.side).filter(g => g !== f).sort((x, y) => fleetPower(y) - fleetPower(x))[0];
    if (!main) return false;
    main.ships.push(s); f.ships = f.ships.filter(x => x !== s); main.troops.push(...f.troops); f.troops = []; f.destroyed = true; s.detached = false;
    captainLog(`Rejoined ${main.name}.`, 'good'); return true;
  }
  return false;
}
// the admiral's orders, as seen from the captain's bridge
function admiralOrderFor(f) {
  if (!f) return null;
  const parts = [];
  parts.push(f.stance === 'engage' ? 'Engage — close with the enemy' : f.stance === 'hold' ? 'Hold high orbit' : 'Withdraw');
  if (f.focus) { const t = findShip(f.focus); if (t) parts.push(`focus fire on ${shipLabel(t.s)}`); }
  if (f.mode === 'screen') parts.push('escorts screen the transports');
  if (f.mode === 'guns') parts.push('pull back under the planetary guns');
  if (f.jump) parts.push('EMERGENCY JUMP');
  return parts.join(' · ');
}

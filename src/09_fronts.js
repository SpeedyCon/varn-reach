// ============================================================================
//  THE WIDER WAR — four more sectors, fought at the same time as Varn Reach,
//  and different every campaign (genFrontDefs: names, worlds, lanes, positions,
//  which front is the hard one). Each is a real campaign: worlds with armies,
//  orbits fought over by fleets that jump along hyperlanes, landings, sieges,
//  bombardment, worlds that fall, and reinforcements paid for out of the share
//  of the war budget that does not go to Varn Reach. All are fought in full
//  detail (09_sectors); the cheap sector model below is what their records
//  summarise, and what a sector not built yet runs on. Fleets can be
//  redeployed between sectors, into and out of Varn Reach too.
// ============================================================================
const SECVIEW = { id: 'varn' };                 // which sector the sector-level view is looking at (the UI keeps this up to date)
const FRONT_TROOPS = { REP: 480, CIS: 600 };    // troops in one battalion
const FRONT_K = { ground: 0.00035, ctl: 0.0012, secure: 0.003, orbit: 0.0016, bombard: 0.00025, budget: 1.6, aiEvery: 12, qREP: 1.35, lexp: 0.6, regen: 0.03, regenCIS: 0.03, homeFort: 0.6 };
const CLASSIC_FRONTS = [   // (the hand-made galaxy: tests can ask for it with W.flags.classicGalaxy)
  { id: 'f1', name: 'Coreward Front', x: 0.42, y: 0.36, entry: { REP: 'orsa', CIS: 'hadrell' },
    desc: 'Mid Rim worlds astride the Coreward hyperlane. The Republic holds Orsa Prime; Hadrell is a Separatist shipyard; Veyl is fought over.',
    planets: [['orsa', 'Orsa Prime', 'jungle', 220, 430, 2, 0.88], ['veyl', 'Veyl', 'desert', 510, 250, 3, 0.6], ['hadrell', 'Hadrell', 'industrial', 800, 170, 2, 0.15]],
    lanes: [['orsa', 'veyl', 85], ['veyl', 'hadrell', 90], ['orsa', 'hadrell', 150]],
    fleets: { REP: [['Fourth Sector Fleet', ['venator', 'arquitens'], 'orsa', 0], ['Orsa Lift Group', ['acclamator', 'arquitens'], 'orsa', 1]], CIS: [['Hadrell Guard', ['munificent', 'munificent', 'recusant'], 'hadrell', 0], ['Hadrell Convoy', ['recusant'], 'hadrell', 1]] } },
  { id: 'f2', name: 'Spinward Front', x: 0.25, y: 0.58, entry: { REP: 'kossin', CIS: 'iridane' },
    desc: 'Agricultural worlds the Republic needs fed. Tarrow is split down the middle; Iridane builds droids.',
    planets: [['kossin', 'Kossin', 'desert', 200, 300, 2, 0.85], ['tarrow', 'Tarrow', 'jungle', 520, 420, 3, 0.5], ['iridane', 'Iridane', 'industrial', 820, 230, 2, 0.15]],
    lanes: [['kossin', 'tarrow', 80], ['tarrow', 'iridane', 95], ['kossin', 'iridane', 160]],
    fleets: { REP: [['Spinward Patrol', ['venator', 'arquitens'], 'kossin', 0], ['Kossin Lift Group', ['acclamator', 'arquitens'], 'kossin', 1]], CIS: [['Iridane Home Fleet', ['munificent', 'munificent', 'recusant'], 'iridane', 0], ['Iridane Convoy', ['recusant'], 'iridane', 1]] } },
  { id: 'f3', name: 'Trailing Front', x: 0.62, y: 0.28, entry: { REP: 'mareth', CIS: 'durn' },
    desc: 'A Republic salient into the Trailing worlds. Selk is the prize; Durn is a fortress the Confederacy will not give up.',
    planets: [['mareth', 'Mareth', 'jungle', 250, 420, 2, 0.85], ['selk', 'Selk', 'desert', 540, 250, 3, 0.5], ['durn', 'Durn', 'industrial', 810, 380, 2, 0.15]],
    lanes: [['mareth', 'selk', 90], ['selk', 'durn', 85], ['mareth', 'durn', 140]],
    fleets: { REP: [['Trailing Task Group', ['venator', 'arquitens'], 'mareth', 0], ['Mareth Lift Group', ['acclamator', 'arquitens'], 'mareth', 1]], CIS: [['Durn Defense Force', ['munificent', 'munificent', 'recusant'], 'durn', 0], ['Durn Convoy', ['recusant'], 'durn', 1]] } },
  { id: 'f4', name: 'Deep Rim Front', x: 0.2, y: 0.28, entry: { REP: 'lethe', CIS: 'kaldra' },
    desc: 'Far from the Core. The Republic clings to Lethe; Kaldra is a Separatist bastion; the jungles of Ebbon, in between, suit clone infantry better than droids.',
    planets: [['lethe', 'Lethe', 'industrial', 230, 260, 2, 0.85], ['ebbon', 'Ebbon', 'jungle', 520, 420, 3, 0.42], ['kaldra', 'Kaldra', 'desert', 800, 230, 2, 0.12]],
    lanes: [['lethe', 'ebbon', 85], ['ebbon', 'kaldra', 90], ['lethe', 'kaldra', 155]],
    fleets: { REP: [['Rim Security Force', ['venator', 'arquitens'], 'lethe', 0], ['Lethe Lift Group', ['acclamator', 'arquitens'], 'lethe', 1]], CIS: [['Kaldra Armada', ['lucrehulk', 'munificent'], 'kaldra', 0], ['Kaldra Convoy', ['recusant'], 'kaldra', 1]] } },
];
const FRONT_PKG = {
  REP: { troops: { ships: ['acclamator', 'arquitens'], troops: 480, cost: 650, name: 'Kamino troop convoy' }, fleet: { ships: ['venator', 'arquitens'], troops: 0, cost: 660, name: 'Republic battle group' } },
  CIS: { troops: { ships: ['recusant', 'recusant'], troops: 650, cost: 600, name: 'Droid army convoy' }, fleet: { ships: ['munificent', 'munificent', 'recusant'], troops: 0, cost: 590, name: 'Separatist strike group' } },
};

// ---- a new galaxy for every campaign ------------------------------------------------------------------------
// four fronts of three worlds: the Republic's foothold, a world fought over, and a Separatist stronghold. One front
// is the hard one (a droid battleship guards it, its middle world starts further gone); the rest are even-ish.
const GX_A = ['Ar', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Hal', 'Ith', 'Jas', 'Kor', 'Lor', 'Mar', 'Nar', 'Or', 'Pel', 'Quel', 'Ras', 'Sel', 'Tor', 'Ul', 'Vor', 'Wyr', 'Xan', 'Yel', 'Zor',
  'Thal', 'Brin', 'Cald', 'Dun', 'Esk', 'Fal', 'Grav', 'Hest', 'Ivo', 'Jor', 'Kav', 'Lun', 'Mor', 'Ner', 'Ost', 'Prae', 'Riv', 'Sav', 'Tav', 'Ush', 'Ver', 'Ae', 'Bry', 'Cyr'];
const GX_B = ['', '', 'a', 'e', 'i', 'o', 'an', 'ar', 'el', 'en', 'or', 'ir', 'al', 'is'];
const GX_C = ['dra', 'lis', 'mor', 'nus', 'ra', 'ris', 'th', 'vek', 'dor', 'gar', 'lon', 'mar', 'nia', 'phos', 'rin', 'sar', 'tis', 'ton', 'vas', 'zen', 'ka', 'do', 'ne', 'lia', 'rus', 'thos', 'mere', 'ven', 'sk'];
const GX_CANON = new Set(['coruscant', 'kamino', 'geonosis', 'naboo', 'ryloth', 'christophsis', 'felucia', 'utapau', 'kashyyyk', 'mustafar', 'mygeeto', 'saleucami', 'umbara', 'onderon', 'dathomir',
  'mandalore', 'lothal', 'jakku', 'hoth', 'endor', 'bespin', 'dagobah', 'tatooine', 'alderaan', 'corellia', 'kessel', 'rodia', 'malastare', 'taris', 'dantooine', 'yavin', 'scarif', 'jedha', 'ilum',
  'teth', 'anaxes', 'abregado', 'boz pity', 'cato neimoidia', 'muunilinst', 'serenno', 'raxus', 'kalee', 'florrum', 'zygerria', 'iego', 'orto', 'devaron', 'bothawui', 'ord mantell', 'mon cala', 'dac',
  'tessaro', 'mirrin', 'kelvarek', 'thule', 'korriban', 'moraband', 'exegol', 'sullust', 'eriadu', 'carida', 'agamar', 'mimban', 'vandor', 'savareen', 'crait', 'ahch-to', 'batuu', 'nevarro']);
const GX_REGION = ['Coreward', 'Spinward', 'Trailing', 'Rimward', 'Farshore', 'High Marches', 'Ember Reach', 'Sable Drift', 'Lantern Reach', 'Ashen Belt', 'Thornway', 'Silent Run'];
const GX_HARD = ['Deep Rim', 'Outer Dark', 'Black Reach', 'Cinder Marches', 'Far Rim'];
const GX_FLAVOR = ['Mid Rim worlds astride an old hyperlane.', 'Agricultural worlds the Republic needs fed.', 'A Republic salient deep into Separatist space.', 'Mining worlds along an old trade run.',
  'Shipyard worlds the Confederacy guards jealously.', 'A crossroads of hyperlanes both sides want.', 'Colony worlds that declared for neither side, until the war came to them.'];
const GX_HARD_FLAVOR = ['Far from the Core, and far from help.', 'Worlds the Separatists took early and fortified.', 'The edge of the Confederacy\'s heartland.'];
function genFrontDefs(seed) {
  const R = mulberry32((seed | 0) * 7919 + 1013), pick = a => a[Math.floor(R() * a.length)], rr = (a, b) => a + R() * (b - a);
  const used = new Set();
  const world = () => {
    for (let k = 0; k < 60; k++) {
      let n = pick(GX_A) + pick(GX_B) + pick(GX_C); n = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
      if (n.length < 4 || n.length > 10 || used.has(n.toLowerCase()) || GX_CANON.has(n.toLowerCase()) || /(..).*\1/.test(n.toLowerCase())) continue;   // (no 'Rivisris')
      used.add(n.toLowerCase()); return n;
    }
    return 'World ' + (used.size + 1);
  };
  const regions = GX_REGION.slice().sort(() => R() - 0.5), hard = Math.floor(R() * 4), flav = GX_FLAVOR.slice().sort(() => R() - 0.5);
  // where the four sit in the galaxy: spread around the core, away from Varn Reach and from each other
  const V = { x: 0.71, y: 0.64 }, pos = [];
  for (let k = 0; k < 400 && pos.length < 4; k++) {
    const a = R() * TAU, r = rr(0.2, 0.33), p = { x: clamp(0.5 + Math.cos(a) * r, 0.14, 0.86), y: clamp(0.5 + Math.sin(a) * r * 0.85, 0.16, 0.84) };
    if (Math.hypot(p.x - V.x, p.y - V.y) < 0.24 || pos.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 0.2)) continue;
    pos.push(p);
  }
  while (pos.length < 4) pos.push(CLASSIC_FRONTS[pos.length]);   // (never, in practice)
  const biomes = ['desert', 'jungle', 'industrial'];
  return [0, 1, 2, 3].map(i => {
    const isHard = i === hard, region = isHard ? pick(GX_HARD) : regions[i];
    const names = [world(), world(), world()], ids = names.map(n => n.toLowerCase().replace(/[^a-z]/g, ''));
    if (R() < 0.25) names[0] += pick([' Prime', ' Major', ' Station']);
    const bR = pick(biomes), bM = pick(biomes), bC = R() < 0.55 ? 'industrial' : pick(biomes);
    const mid = isHard ? rr(0.38, 0.45) : rr(0.47, 0.63);
    const yR = rr(250, 440), yM = rr(220, 430), yC = rr(160, 390);
    const what = bC === 'industrial' ? pick(['a droid foundry', 'a Separatist shipyard', 'the Confederacy\'s arsenal']) : bC === 'desert' ? 'a Separatist fortress' : 'a Separatist bastion';
    const midLine = bM === 'jungle' ? `the jungles of ${names[1]}, in between, suit clone infantry better than droids` : bM === 'industrial' ? `the factory districts of ${names[1]} are fought over street by street` : `${names[1]} is split down the middle`;
    const R0 = pick(['Patrol', 'Task Group', 'Security Force', 'Sector Fleet']);
    return {
      id: 'f' + (i + 1), name: region + ' Front', x: pos[i].x, y: pos[i].y, entry: { REP: ids[0], CIS: ids[2] },
      desc: `${isHard ? pick(GX_HARD_FLAVOR) : flav[i]} The Republic ${isHard ? 'clings to' : 'holds'} ${names[0]}; ${names[2]} is ${what}; ${midLine}.`,
      planets: [[ids[0], names[0], bR, Math.round(rr(200, 250)), Math.round(yR), 2, +rr(0.82, 0.9).toFixed(2)], [ids[1], names[1], bM, Math.round(rr(500, 540)), Math.round(yM), 3, +mid.toFixed(2)],
        [ids[2], names[2], bC, Math.round(rr(790, 830)), Math.round(yC), 2, +rr(isHard ? 0.1 : 0.13, isHard ? 0.13 : 0.18).toFixed(2)]],
      lanes: [[ids[0], ids[1], Math.round(rr(80, 92))], [ids[1], ids[2], Math.round(rr(85, 96))], [ids[0], ids[2], Math.round(rr(140, 162))]],
      fleets: { REP: [[`${region} ${R0}`, ['venator', 'arquitens'], ids[0], 0], [`${names[0].split(' ')[0]} Lift Group`, ['acclamator', 'arquitens'], ids[0], 1]],
        CIS: [[`${names[2]} ${isHard ? 'Armada' : pick(['Guard', 'Home Fleet', 'Defense Force'])}`, isHard ? ['lucrehulk', 'munificent'] : ['munificent', 'munificent', 'recusant'], ids[2], 0], [`${names[2]} Convoy`, ['recusant'], ids[2], 1]] },
    };
  });
}
function initFronts() {
  const DEFS = W.flags && W.flags.classicGalaxy ? CLASSIC_FRONTS : genFrontDefs(W.seed || 1977);
  W.galaxy.fronts = DEFS.map(D => {
    const F = { id: D.id, name: D.name, desc: D.desc, x: D.x, y: D.y, b: 0, entry: { ...D.entry }, planets: [], lanes: D.lanes.map(([a, b, dur]) => ({ a, b, dur })), adj: {}, fleets: [],
      rp: { REP: 0, CIS: 0 }, pk: { REP: 0, CIS: 0 }, ai: { REP: { tgt: null, t: -1e9 }, CIS: { tgt: null, t: -1e9 } }, acc: 0, aiT: 0,
      lost: { REP: { troops: 0, ships: 0 }, CIS: { troops: 0, ships: 0 } }, start: {}, worlds: { REP: 0, CIS: 0 } };
    for (const [id, name, biome, x, y, value, ctl] of D.planets) {
      const p = { id, name, biome, x, y, value, ctl, g: { REP: ctl >= 0.2 ? Math.round(ctl * 1800) : 0, CIS: ctl <= 0.8 ? Math.round((1 - ctl) * 2200) : 0 },
        fort: 0.25, orbit: ctl >= 0.5 ? 0.25 : -0.25, owner: ctl >= 0.5 ? REP : CIS, fight: false };
      F.planets.push(p); F.adj[id] = []; F.start[id] = ctl;
    }
    for (const l of F.lanes) { F.adj[l.a].push({ to: l.b, dur: l.dur }); F.adj[l.b].push({ to: l.a, dur: l.dur }); }
    for (const side of SIDES) for (const [name, ships, at, loaded] of D.fleets[side]) {
      const f = mkFrontFleet(F, side, name, ships, at);
      if (loaded) f.troops = Math.min(frontCargo(f), FRONT_TROOPS[side]);
    }
    F.b0 = frontBalance(F);
    return F;
  });
  W.galaxy.transit = [];
  for (const s of SIDES) { W.sides[s].frontW = {}; for (const F of W.galaxy.fronts) W.sides[s].frontW[F.id] = 1; }
}
function mkFrontFleet(F, side, name, ships, at) {
  const f = { id: nid(), side, name, ships: ships.map(cls => ({ cls, hp: 1 })), troops: 0, at, move: null, sec: F ? F.id : null, land: false };
  if (F) F.fleets.push(f);
  return f;
}
const SHIP_WORD = { venator: 'Venator', acclamator: 'Acclamator', arquitens: 'Arquitens cruiser', lucrehulk: 'Lucrehulk', munificent: 'Munificent frigate', recusant: 'Recusant destroyer' };
// who holds the sky over a world: 'quiet' when no warships of either side are there
function frontOrbitLabel(F, p) { const r = orbitPow(F, p.id, REP), c = orbitPow(F, p.id, CIS); if (r < 0.5 && c < 0.5) return 'quiet'; if (c < 0.5) return 'Republic'; if (r < 0.5) return 'Separatist'; return p.orbit >= 0.6 ? 'Republic' : p.orbit <= -0.6 ? 'Separatist' : 'contested'; }
function frontById(id) { if (id === 'varn') return W.galaxy.varn && W.activeSec && W.activeSec !== 'varn' ? W.galaxy.varn : null; return (W.galaxy.fronts || []).find(F => F.id === id) || null; }
// every sector currently on the sector model (all but the active one)
function coarseRecs() { const a = W.activeSec || 'varn', out = (W.galaxy.fronts || []).filter(F => F.id !== a); if (a !== 'varn' && W.galaxy.varn) out.push(W.galaxy.varn); return out; }
function fPlanet(F, pid) { return F.planets.find(p => p.id === pid); }
function shipTough(cls) { return (SHIP[cls].hull + SHIP[cls].shield) / 400; }
function fFleetPow(f) { let p = 0; for (const s of f.ships) p += SHIP[s.cls].fp * (0.35 + 0.65 * s.hp) + SHIP[s.cls].fighters * 0.6; return p; }
function frontCargo(f) { let c = 0; for (const s of f.ships) c += SHIP[s.cls].cargo; return c * FRONT_TROOPS[f.side]; }
function orbitPow(F, pid, side) { let p = 0; for (const f of F.fleets) if (f.at === pid && f.side === side) p += fFleetPow(f); return p; }
function frontPow(F, side) { let p = 0; for (const f of F.fleets) if (f.side === side) p += fFleetPow(f); return p; }
function frontTroops(F, side) { let t = 0; for (const p of F.planets) t += p.g[side]; for (const f of F.fleets) if (f.side === side) t += f.troops; return t; }
function ownShare(p, side) { return side === REP ? p.ctl : 1 - p.ctl; }
function frontBalance(F) { let s = 0, v = 0; for (const p of F.planets) { s += p.value * (2 * p.ctl - 1); v += p.value; } F.b = v ? s / v : 0; return F.b; }
function frontWatched(F) { return SECVIEW.id === F.id; }
function fLog(F, side, lvl, text, kind) { logEvent(side, lvl, `${F.name}: ${text}`, { ceil: 8, kind: kind || 'info', sec: F.id }); }
// shortest route along the hyperlanes; returns the next hop toward `to`
function frontNextHop(F, from, to) {
  if (from === to) return null;
  const prev = { [from]: null }, q = [from];
  while (q.length) { const c = q.shift(); if (c === to) break; for (const e of F.adj[c]) if (!(e.to in prev)) { prev[e.to] = c; q.push(e.to); } }
  if (!(to in prev)) return null;
  let c = to; while (prev[c] !== from) c = prev[c];
  return c;
}
function laneDur(F, a, b) { const e = F.adj[a].find(x => x.to === b); return e ? e.dur : 120; }
function frontMove(F, f, to) {
  if (!f.at || f.at === to) return false;
  const hop = frontNextHop(F, f.at, to); if (!hop) return false;
  f.move = { from: f.at, to: hop, final: to, t0: W.t, t1: W.t + laneDur(F, f.at, hop) };
  f.at = null;
  return true;
}

// ---- the clock --------------------------------------------------------------------------
function frontsTick(dt) {
  const fronts = W.galaxy.fronts; if (!fronts || !fronts.length || !fronts[0].planets) return;
  // (a sector followed in detail runs in its own step; only one not built yet is left to the sector model)
  for (const F of coarseRecs()) {
    if (typeof secLive === 'function' && secLive(F.id)) continue;
    F.acc += dt;
    if (F.acc >= (frontWatched(F) ? 2 : 6)) { const d = F.acc; F.acc = 0; frontStep(F, d); }
  }
  // fleets between sectors
  const T = W.galaxy.transit;
  for (let i = T.length - 1; i >= 0; i--) if (W.t >= T[i].t1) { const x = T.splice(i, 1)[0]; transferArrive(x); }
  if (every('frontsGal', 60, dt)) for (const side of SIDES) frontsGalacticAI(side);
}
function frontStep(F, dt) {
  // reinforcements, bought with the part of the war budget that isn't spent on Varn Reach
  for (const side of SIDES) {
    F.rp[side] += (F.id === 'varn' ? varnBudgetRate(side) : frontBudgetRate(side) * frontShare(side, F.id)) * dt;
    const pkg = frontNextPkg(F, side);
    if (F.rp[side] >= pkg.cost) { F.rp[side] -= pkg.cost; frontDeliver(F, side, pkg); }
  }
  // movement along the hyperlanes
  for (const f of F.fleets) {
    if (!f.move || W.t < f.move.t1) continue;
    const m = f.move; f.at = m.to; f.move = null;
    const p = fPlanet(F, f.at);
    if (m.final && m.final !== f.at) frontMove(F, f, m.final);
    else if (orbitPow(F, p.id, enemyOf(f.side)) > 1) fLog(F, f.side, 7, `${f.name} arrives over ${p.name} — enemy ships in orbit.`, 'battle');
  }
  // orbits
  for (const p of F.planets) {
    const pR = orbitPow(F, p.id, REP), pC = orbitPow(F, p.id, CIS);
    const tgtO = pR + pC > 0.5 ? (pR - pC) / (pR + pC) : (p.owner === REP ? 0.25 : -0.25);
    p.orbit += clamp(tgtO - p.orbit, -0.03 * dt, 0.03 * dt);
    if (pR > 0.5 && pC > 0.5) {
      if (!p.space) { p.space = W.t; fLog(F, null, 7, `Fleet battle over ${p.name}.`, 'battle'); }
      orbitDamage(F, p.id, REP, FRONT_K.orbit * pC * dt);
      orbitDamage(F, p.id, CIS, FRONT_K.orbit * pR * dt);
    } else if (p.space) {
      const w = pR > pC ? REP : CIS; p.space = 0;
      fLog(F, w, 7, `Our fleet holds the orbit of ${p.name}.`, 'good'); fLog(F, enemyOf(w), 7, `We have lost the orbit of ${p.name}.`, 'bad');
    }
  }
  // repairs at quiet friendly worlds
  for (const f of F.fleets) if (f.at) { const p = fPlanet(F, f.at); if (p.owner === f.side && orbitPow(F, p.id, enemyOf(f.side)) < 0.5) for (const s of f.ships) s.hp = Math.min(1, s.hp + 0.0009 * dt); }
  // landings
  for (const f of F.fleets) {
    if (!f.at || f.troops < 1) continue;
    const p = fPlanet(F, f.at), sg = f.side === REP ? 1 : -1, foe = enemyOf(f.side);
    const safe = p.orbit * sg >= 0.3 || orbitPow(F, p.id, foe) < 0.5;
    const wants = f.land || (!playerHolds(f.side, 7, F.id) && (F.ai[f.side].tgt === p.id || (p.g[f.side] > 0 && p.g[foe] > p.g[f.side] * 0.8)));
    if (!safe || !wants) continue;
    const hostile = p.owner !== f.side && p.g[f.side] < 1;
    p.g[f.side] += f.troops; f.landed = (f.landed || 0) + f.troops; f.landedAt = p.id; f.troops = 0; f.land = false;
    if (hostile) { fLog(F, f.side, 7, `${f.name} puts troops down on ${p.name}.`, 'good'); fLog(F, foe, 7, `Enemy landings on ${p.name}!`, 'bad'); }
  }
  // the ground war
  for (const p of F.planets) frontGround(F, p, dt);
  // the AI commanders (one per side, unless the player commands this sector)
  F.aiT += dt;
  if (F.aiT >= FRONT_K.aiEvery) { F.aiT = 0; for (const side of SIDES) if (!playerHolds(side, 7, F.id)) frontAI(F, side); }
  frontBalance(F);
}
function orbitDamage(F, pid, side, dmg) {
  const ships = [];
  for (const f of F.fleets) if (f.at === pid && f.side === side) for (const s of f.ships) ships.push([f, s]);
  if (!ships.length) return;
  const n = Math.min(3, ships.length);
  for (let i = 0; i < n; i++) { const [, s] = ships[(rand() * ships.length) | 0]; s.hp -= dmg / n / shipTough(s.cls); }
  for (const f of F.fleets.filter(x => x.at === pid && x.side === side)) {
    const dead = f.ships.filter(s => s.hp <= 0);
    if (!dead.length) continue;
    f.ships = f.ships.filter(s => s.hp > 0);
    F.lost[side].ships += dead.length;
    if (f.troops > 0) { const cap = frontCargo(f); if (f.troops > cap) { F.lost[side].troops += f.troops - cap; f.troops = cap; } }
    const nm = SHIP_WORD[dead[0].cls];
    if (!f.ships.length) {
      F.fleets.splice(F.fleets.indexOf(f), 1);
      fLog(F, side, 7, `${f.name} has been destroyed over ${fPlanet(F, pid).name}.`, 'major');
      fLog(F, enemyOf(side), 7, `Enemy fleet ${f.name} destroyed over ${fPlanet(F, pid).name}.`, 'good');
    } else fLog(F, side, 7, `${f.name} loses ${dead.length > 1 ? dead.length + ' ships' : (/^[AEIOU]/.test(nm) ? 'an ' : 'a ') + nm} over ${fPlanet(F, pid).name}.`, 'bad');
  }
}
function frontGround(F, p, dt) {
  // (Varn Reach is a bigger, slower war than the other fronts: on this model it moves at a fraction of the pace)
  dt *= F.pace || 1;
  const R = p.g.REP, C = p.g.CIS, oR = Math.max(0, p.orbit), oC = Math.max(0, -p.orbit);
  const was = p.fight;
  if (R >= 1 && C >= 1) {
    const PR = R * ((W.flags && W.flags.qREP) || FRONT_K.qREP) * (p.owner === REP ? 1 + p.fort : 1) * (1 + 0.3 * oR);
    const PC = C * (p.owner === CIS ? 1 + p.fort : 1) * (1 + 0.3 * oC);
    // losses grow with the enemy's strength but less than linearly with it: a bigger army wins, but pays
    const e = FRONT_K.lexp, lR = Math.min(R, FRONT_K.ground * Math.pow(PC, e) * Math.pow(R, 1 - e) * dt), lC = Math.min(C, FRONT_K.ground * Math.pow(PR, e) * Math.pow(C, 1 - e) * dt);
    p.g.REP -= lR; p.g.CIS -= lC; F.lost.REP.troops += lR; F.lost.CIS.troops += lC;
    p.ctl = clamp(p.ctl + FRONT_K.ctl * (PR - PC) / (PR + PC) * dt, 0, 1);
    p.fight = true;
    if (!was) fLog(F, null, 7, `Ground battle on ${p.name}.`, 'battle');
  } else {
    p.fight = false;
    if (R >= 1) p.ctl = Math.min(1, p.ctl + FRONT_K.secure * dt); else if (C >= 1) p.ctl = Math.max(0, p.ctl - FRONT_K.secure * dt);
  }
  // orbital bombardment of the enemy army
  if (p.orbit >= 0.7 && p.g.CIS > 0) p.g.CIS = Math.max(0, p.g.CIS - FRONT_K.bombard * orbitPow(F, p.id, REP) * dt);
  if (p.orbit <= -0.7 && p.g.REP > 0) p.g.REP = Math.max(0, p.g.REP - FRONT_K.bombard * orbitPow(F, p.id, CIS) * dt);
  for (const s of SIDES) if (p.g[s] < 8 && p.g[s] > 0) { F.lost[s].troops += p.g[s]; p.g[s] = 0; }
  // a world changes hands
  const own = p.ctl >= 0.5 ? REP : CIS;
  if (own !== p.owner) {
    p.owner = own; p.fort = 0.05; p.fallT = W.t;
    fLog(F, own, 7, `${p.name} is ours!`, 'major'); fLog(F, enemyOf(own), 7, `${p.name} has fallen to the enemy.`, 'major');
    logEvent(own, 8, `${F.name}: ${p.name} taken.`, { ceil: 8, kind: 'good', sec: F.id });
    logEvent(enemyOf(own), 8, `${F.name}: we have lost ${p.name}.`, { ceil: 8, kind: 'bad', sec: F.id });
    W.sides[own].approval = clamp(W.sides[own].approval + p.value * 0.3, 0, 100);
    W.sides[enemyOf(own)].approval = clamp(W.sides[enemyOf(own)].approval - p.value * 0.3, 0, 100);
  }
  // quiet worlds dig in and raise troops: foundry worlds build droids, Republic worlds raise militia
  // a side's home world (where its reinforcements arrive) is a bastion: deeper defences, faster recruiting
  const home = F.entry[p.owner] === p.id;
  if (!p.fight) {
    p.fort = Math.min(home ? FRONT_K.homeFort : 0.35, p.fort + 0.00012 * dt * (home ? 2 : 1));
    const cap = 600 + 300 * p.value, rate = (p.owner === CIS && p.biome === 'industrial' ? FRONT_K.regenCIS : FRONT_K.regen) * (home ? 1.5 : 1);
    if (p.g[p.owner] >= 1 && p.g[p.owner] < cap) p.g[p.owner] = Math.min(cap, p.g[p.owner] + rate * p.value * dt);
  }
}
// ---- money for the other fronts -------------------------------------------------------------
function frontBudgetRate(side) {
  const S = W.sides[side], base = side === REP ? 88 : 80, pol = 0.5 + 0.9 * S.approval / 100;
  return base * pol * (1 - S.focus) * 1.7 * FRONT_K.budget / 60;
}
function frontShare(side, fid) { const w = W.sides[side].frontW || {}; let t = 0; for (const F of W.galaxy.fronts) t += w[F.id] === undefined ? 1 : w[F.id]; return (w[fid] === undefined ? 1 : w[fid]) / Math.max(0.01, t); }
function frontNextPkg(F, side) {
  const P = FRONT_PKG[side];
  if (frontPow(F, side) < frontPow(F, enemyOf(side)) * 0.9) return P.fleet;
  // troops already waiting aboard for the fleet to win the orbit: buy ships, not more troops
  let aboard = 0; for (const f of F.fleets) if (f.side === side) aboard += f.troops || 0;
  return aboard > FRONT_TROOPS[side] * 4 && !(W.flags && W.flags.oldPkg) ? P.fleet : P.troops;
}
function frontDeliver(F, side, pkg) {
  F.pk[side]++;
  let at = F.entry[side];
  const p = fPlanet(F, at);
  if (p.owner !== side && orbitPow(F, at, enemyOf(side)) > 10) { const alt = F.planets.find(q => q.owner === side && orbitPow(F, q.id, enemyOf(side)) < 1); if (alt) at = alt.id; }
  const f = mkFrontFleet(F, side, `${pkg.name} ${F.pk[side]}`, pkg.ships, at);
  f.troops = pkg.troops;
  fLog(F, side, 7, `${f.name} arrives at ${fPlanet(F, at).name}${pkg.troops ? ` with ${pkg.troops} troops` : ''}.`, 'good');
}
// income from the wider war: worlds won or lost since the war began
function frontsIncome(side) {
  if (!W.galaxy || !W.galaxy.fronts || !W.galaxy.fronts[0] || !W.galaxy.fronts[0].planets) return 0;
  let inc = 0;
  for (const F of W.galaxy.fronts) for (const p of F.planets) inc += 2 * p.value * (ownShare(p, side) - (side === REP ? F.start[p.id] : 1 - F.start[p.id]));
  return inc;
}

// ---- the AI sector commander ----------------------------------------------------------------
function frontAI(F, side) {
  const foe = enemyOf(side), sg = side === REP ? 1 : -1, A = F.ai[side];
  const mine = F.fleets.filter(f => f.side === side);
  // hopeless orbits: get out and repair
  for (const f of mine) {
    if (!f.at) continue;
    const m = orbitPow(F, f.at, side), e = orbitPow(F, f.at, foe), hp = f.ships.reduce((a, s) => a + s.hp, 0) / f.ships.length;
    if ((e > 6 && m < e * 0.55) || (hp < 0.35 && e > 1)) { const back = frontRetreat(F, side, f.at); if (back) { frontMove(F, f, back); f.restT = W.t + 120; } }
  }
  if (!mine.length) return;
  if (!A.tgt || W.t - A.t > 120 || frontObjectiveDone(F, side, A.tgt)) { const t = frontObjective(F, side); if (t !== A.tgt) A.stageT = W.t; A.tgt = t; A.t = W.t; }
  const tgt = A.tgt; if (!tgt) return;
  const stage = frontStage(F, side, tgt);
  // gather one jump short of the objective and go in together once strong enough (never piecemeal)
  const need = orbitPow(F, tgt, foe) * 1.15 + 3;
  let atStage = 0; for (const f of mine) if (f.at === stage) atStage += fFleetPow(f);
  const go = stage === tgt || atStage >= need;
  for (const f of mine) {
    if (f.move || (f.restT || 0) > W.t) continue;
    frontLoad(F, f);
    const dest = go || f.at === tgt ? tgt : stage;
    if (f.at !== dest) frontMove(F, f, dest);
  }
}
function frontObjective(F, side) {
  const foe = enemyOf(side), mine = frontPow(F, side);
  let best = null, bs = 0;
  for (const p of F.planets) {
    const ownT = p.g[side], foeT = p.g[foe], e = orbitPow(F, p.id, foe);
    let sc;
    // enemy ships with troops aboard heading for one of our worlds
    const inbound = F.fleets.some(f => f.side === foe && f.troops > 0 && (f.at === p.id || (f.move && (f.move.to === p.id || f.move.final === p.id))));
    if (ownT > 0 && foeT > 0) sc = p.value * (1.2 + Math.min(3, foeT / Math.max(50, ownT)));
    else if (ownShare(p, side) >= 0.5 && inbound) sc = p.value * (F.entry[side] === p.id ? 3 : 2);
    else if (ownShare(p, side) < 0.5) sc = p.value / (1 + foeT / 1500);
    else if (e > 0.5) sc = p.value * 1.3;
    else continue;
    if (mine < e * 0.9) sc *= 0.2;
    if (ownShare(p, side) < 0.5 && ownT < 1 && frontTroopsAvailable(F, side) < foeT * 0.6 + 200) sc *= 0.3;
    if (sc > bs) { bs = sc; best = p.id; }
  }
  return best;
}
function frontObjectiveDone(F, side, pid) { const p = fPlanet(F, pid); return ownShare(p, side) >= 0.98 && p.g[enemyOf(side)] < 1 && orbitPow(F, pid, enemyOf(side)) < 0.5; }
function frontStage(F, side, tgt) {
  const p = fPlanet(F, tgt); if (p.owner === side && orbitPow(F, tgt, enemyOf(side)) < 0.5) return tgt;
  const nb = F.adj[tgt].map(e => fPlanet(F, e.to)).filter(q => q.owner === side && orbitPow(F, q.id, enemyOf(side)) < 0.5);
  return nb.length ? nb.sort((a, b) => b.g[side] - a.g[side])[0].id : tgt;
}
function frontRetreat(F, side, from) {
  const foe = enemyOf(side);
  const ok = F.adj[from].map(e => fPlanet(F, e.to)).filter(q => orbitPow(F, q.id, foe) < orbitPow(F, q.id, side) + 1);
  ok.sort((a, b) => (b.owner === side) - (a.owner === side) || orbitPow(F, a.id, foe) - orbitPow(F, b.id, foe));
  return ok.length ? ok[0].id : null;
}
function frontReserve(p, F) { return F && F.entry[p.owner] === p.id ? 500 + 200 * p.value : 200 + 120 * p.value; }
function frontTroopsAvailable(F, side) { let t = 0; for (const f of F.fleets) if (f.side === side) t += f.troops; for (const p of F.planets) if (p.owner === side && p.g[enemyOf(side)] < 1) t += Math.max(0, p.g[side] - frontReserve(p, F)); return t; }
// troopships fill up at quiet friendly worlds on their way
function frontLoad(F, f, amount) {
  if (!f.at) return 0;
  const p = fPlanet(F, f.at), foe = enemyOf(f.side);
  if (p.g[foe] >= 1 || orbitPow(F, p.id, foe) > 0.5) return 0;
  const room = frontCargo(f) - f.troops, spare = p.g[f.side] - (amount === undefined ? frontReserve(p, F) : 0);
  const take = Math.min(room, spare, amount === undefined ? Infinity : amount);
  if (take < (amount === undefined ? 100 : 1)) return 0;
  p.g[f.side] -= take; f.troops += take;
  return take;
}

// ---- the war cabinet: which front gets what, and moving fleets between sectors ------------------
function frontsGalacticAI(side) {
  const S = W.sides[side], sg = side === REP ? 1 : -1, foe = enemyOf(side);
  if (playerHolds(side, 8)) return;
  S.frontW = S.frontW || {};
  for (const F of W.galaxy.fronts) {
    const attacked = F.planets.some(p => p.owner === side && p.g[foe] >= 1);
    S.frontW[F.id] = clamp(1 + 2.5 * Math.max(0, -F.b * sg) + (attacked ? 0.6 : 0) + (S.frontBoost && S.frontBoost[F.id] > W.t ? 1.5 : 0), 0.4, 5);
  }
  if (W.t - (S.xferT || -1e9) < 420 || rand() < 0.5) return;
  const rate = F => frontPow(F, side) / Math.max(4, frontPow(F, foe));
  // (a front the player commands is never raided for ships)
  // every sector fought in detail: the four other fronts are weighed by their records, and Varn Reach — the main
  // campaign — keeps its own rule below; else (an old save, for a moment) the sectors on the sector model
  const uniform = typeof secLive === 'function' && W.galaxy.fronts.every(F => secLive(F.id));
  const AS = uniform ? 'varn' : (W.activeSec || 'varn');
  const fronts = (uniform ? W.galaxy.fronts.slice() : coarseRecs()).filter(F => F.planets && F.planets.length && !playerHolds(side, 7, F.id)).sort((a, b) => rate(a) - rate(b));
  const weak = fronts[0], strong = fronts[fronts.length - 1];
  // a front that is losing its orbits gets ships from one that is winning them
  if (weak && strong !== weak && rate(weak) < 0.8 && weak.b * sg < 0.2 && rate(strong) > 1.5) {
    const spare = strong.fleets.filter(f => f.side === side && f.at && !f.troops && frontPow(strong, side) - fFleetPow(f) > frontPow(strong, foe) * 1.2).sort((a, b) => fFleetPow(a) - fFleetPow(b))[0];
    if (spare) { transferFleet(side, spare, strong.id, weak.id); S.xferT = W.t; return; }
  }
  // the main campaign: lend ships when it is overwhelmingly ours, borrow them when it is being lost
  if (playerHolds(side, 7, AS)) return;
  if (uniform && (W.activeSec || 'varn') !== 'varn') { withSector('varn', () => varnLendBorrow(side, fronts, rate, AS)); return; }
  varnLendBorrow(side, fronts, rate, AS);
}
function varnLendBorrow(side, fronts, rate, AS) {
  const S = W.sides[side], foe = enemyOf(side), weak = fronts[0];
  const mineV = varnFleets(side), foeV = varnFleets(foe), pm = sumOf(mineV, fleetPower), pf = sumOf(foeV, fleetPower);
  if (weak && rate(weak) < 0.7 && mineV.length >= 2 && pm > pf * 2 && rand() < 0.5) {
    const f = mineV.filter(x => varnCanLeave(x) === null).sort((a, b) => fleetPower(a) - fleetPower(b))[0];
    if (f && pm - fleetPower(f) > pf * 1.6) { transferFleet(side, f, AS, weak.id); S.xferT = W.t; return; }
  }
  if (pf > 20 && pm < pf * 0.75) {
    const src = fronts.slice().reverse().find(F => rate(F) > 1.6);
    const f = src && src.fleets.filter(x => x.side === side && x.at && !x.troops).sort((a, b) => fFleetPow(b) - fFleetPow(a))[0];
    if (f && frontPow(src, side) - fFleetPow(f) > frontPow(src, foe) * 1.3) { transferFleet(side, f, src.id, AS); S.xferT = W.t; }
  }
}
function varnFleets(side) { return liveFleets(side).filter(f => f.loc.sys || (f.loc.from && f.loc.from !== 'entry')); }
// why a Varn Reach fleet can't leave for another sector (null if it can)
function varnCanLeave(f) {
  if (!f || f.destroyed) return 'gone';
  if (!f.loc.sys) return 'it is in hyperspace';
  if (f.troops.length) return 'it is carrying troops — land them first';
  if (sideOrbitPower(f.loc.sys, enemyOf(f.side)) > 1) return 'it is in battle';
  if (PL.captain && PL.shipId && f.ships.some(s => s.id === PL.shipId)) return 'your own ship is in it';
  return null;
}
function sectorPos(id) { if (id === 'varn') return W.galaxy.sectorPos; const F = frontById(id); return F ? { x: F.x, y: F.y } : W.galaxy.sectorPos; }
function sectorName(id) { return id === 'varn' ? 'Varn Reach' : (frontById(id) || {}).name || id; }
function sectorTravel(a, b) { const A = sectorPos(a), B = sectorPos(b); return Math.round(90 + Math.hypot(A.x - B.x, A.y - B.y) * 700); }
// send a fleet to another sector: it leaves now and arrives at the other end after the jump
function transferFleet(side, f, from, to) {
  if (from === to) return 'it is already there';
  // leaving a sector fought in detail: the real fleet leaves, from inside that sector
  if (from !== (W.activeSec || 'varn') && typeof secLive === 'function' && secLive(from)) return withSector(from, () => { const real = W.fleets[f.id]; return real ? transferFleet(side, real, from, to) : 'gone'; });
  let cf;
  if (from === (W.activeSec || 'varn')) {
    if (!f.loc) { f = W.fleets[f.id]; if (!f) return 'gone'; }   // (the sector record's summary of a fleet: the fleet itself)
    const why = varnCanLeave(f); if (why) return why;
    cf = { id: nid(), side, name: f.name, ships: f.ships.map(s => ({ cls: s.cls, hp: clamp(s.hull / s.maxHull, 0.05, 1) })), troops: 0, at: null, move: null, land: false };
    f.destroyed = true; f.gone = 'transfer';
    logEvent(side, 7, `${f.name} leaves the ${sectorName(from)} for the ${sectorName(to)}.`, { ceil: 8, kind: 'info' });
  } else {
    const F = frontById(from); if (!F) return 'no such front';
    if (!f.at) return 'it is in hyperspace';
    F.fleets.splice(F.fleets.indexOf(f), 1);
    cf = f; cf.at = null; cf.move = null;
    if (f.troops) { const p = fPlanet(F, F.entry[side]); if (p && p.owner === side) { p.g[side] += f.troops; cf.troops = 0; } }
    fLog(F, side, 7, `${f.name} leaves for ${to === 'varn' ? 'Varn Reach' : 'the ' + sectorName(to)}.`, 'info');
  }
  const dur = sectorTravel(from, to);
  W.galaxy.transit.push({ fleet: cf, side, from, to, t0: W.t, t1: W.t + dur });
  logEvent(side, 8, `${cf.name} redeployed from ${sectorName(from)} to ${sectorName(to)} — ${fmtDur(dur)} in hyperspace.`, { ceil: 8, kind: 'info' });
  return null;
}
function transferArrive(x) {
  const cf = x.fleet, side = x.side;
  if (x.to !== (W.activeSec || 'varn') && typeof secLive === 'function' && secLive(x.to)) { withSector(x.to, () => transferArrive(x)); return; }
  if (x.to === (W.activeSec || 'varn')) {
    const E = W.sector.entry[side];
    const f = mkFleet(side, cf.name, { from: 'entry', to: E.sys, t0: W.t, t1: W.t + E.dur }, cf.ships.map(s => s.cls));
    f.ships.forEach((s, i) => { s.hull = s.maxHull * clamp(cf.ships[i].hp, 0.1, 1); });
    const n = Math.round((cf.troops || 0) / FRONT_TROOPS[side]);
    for (let i = 0; i < n; i++) embark(f, mkBattalion(side, null, null, null, 0.9));
    if (n) { const need = reinfNeed(side); f.landAt = need.pid; f.landAtT = W.t; }
    logEvent(side, 7, `${cf.name} arrives from the ${sectorName(x.from)} via the ${E.name}.`, { ceil: 8, kind: 'good' });
    return;
  }
  const F = frontById(x.to) || (x.to === 'varn' ? W.galaxy.varn : null); if (!F) return;
  cf.at = F.entry[side]; cf.sec = F.id;
  F.fleets.push(cf);
  fLog(F, side, 7, `${cf.name} arrives from ${x.from === 'varn' ? 'Varn Reach' : 'the ' + sectorName(x.from)}.`, 'good');
}
function setFrontWeight(side, fid, w) { const S = W.sides[side]; S.frontW = S.frontW || {}; S.frontW[fid] = clamp(w, 0, 4); }
function frontDesc(F, side) {
  const foe = enemyOf(side);
  const mine = F.planets.filter(p => p.owner === side).length, fights = F.planets.filter(p => p.fight).length;
  return `${mine}/${F.planets.length} worlds held${fights ? ` · ${fights} ground battle${fights > 1 ? 's' : ''}` : ''} · ships ${Math.round(frontPow(F, side))} vs ~${Math.round(frontPow(F, foe))}`;
}

// the sector fought in detail still gets its share of the budget for the other fronts — as real convoys
function activeFrontBudget(F, dt) {
  for (const side of SIDES) {
    F.rp[side] += frontBudgetRate(side) * frontShare(side, F.id) * dt;
    const pkg = frontNextPkg(F, side);
    if (F.rp[side] < pkg.cost || !W.sector || !W.sector.entry[side]) continue;
    F.rp[side] -= pkg.cost; F.pk[side]++;
    const E = W.sector.entry[side];
    const f = mkFleet(side, `${pkg.name} ${F.pk[side]}`, { from: 'entry', to: E.sys, t0: W.t, t1: W.t + E.dur }, pkg.ships);
    if (pkg.troops) { f.role = 'battle'; for (const bn of newBnsFromTroops(side, pkg.troops * (side === REP ? FRONT_K.qREP : 1), null, null)) embark(f, bn); const need = reinfNeed(side); f.landAt = need.pid; f.landAtT = W.t; }
    logEvent(side, 7, `${f.name} inbound via the ${E.name}${pkg.troops ? ' with troops' : ''}.`, { ceil: 8, kind: 'good' });
  }
}

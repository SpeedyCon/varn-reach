// ============================================================================
//  SECTORS — all five sectors are fought in full detail, all the time: worlds,
//  battle sites, battalions, fleets and battles, down to the single soldier.
//  Each sector's detailed state lives in its own container; the world model W
//  holds the one being looked at. Every step of the simulation runs each sector
//  in turn — its container is swapped into W for the moment it is simulated —
//  then puts back the one being looked at. Looking at another sector is just a
//  swap. (The cheap sector model in 09_fronts.js is left for a sector that has
//  not been built yet: a save from before this, for the moment it loads.)
// ============================================================================
let SECCTX = null;   // the sector being simulated right now (null outside the per-sector step)
function activeSec() { return W.activeSec || 'varn'; }
function inVarn() { return activeSec() === 'varn'; }
// the sector-model record of a sector (Varn Reach has one only while another sector is active)
function secRec(id) { return id === 'varn' ? W.galaxy.varn || null : frontById(id); }
// the detailed state of Varn Reach, live or frozen
function varnW() { return inVarn() ? W : (W.galaxy.varn && W.galaxy.varn.detail) || W; }
function varnCtl(pid, side) {
  let c;
  if (inVarn()) c = W.planets[pid] ? W.planets[pid].control : 0.5;
  else { const p = W.galaxy.varn && W.galaxy.varn.planets.find(x => x.id === pid); c = p ? p.ctl : 0.5; }
  return side === CIS ? 1 - c : c;
}
function varnNode(id) { const V_ = varnW(); return (V_.nodes && V_.nodes[id]) || { owner: null, value: 0 }; }
function varnOrbit(sys, side) {
  let c = 0;
  if (inVarn()) c = W.systems[sys] ? W.systems[sys].orbit.control : 0;
  else { const p = W.galaxy.varn && W.galaxy.varn.planets.find(x => x.id === sys); c = p ? p.orbit : 0; }
  return side === REP ? c : -c;
}
// which sector a world belongs to
function sectorOfPlanet(pid) {
  if (W.planets[pid]) return activeSec();
  if (['tessaro', 'mirrin', 'kelvarek'].includes(pid)) return 'varn';
  for (const F of W.galaxy.fronts || []) if (F.planets.some(p => p.id === pid)) return F.id;
  return null;
}
const DETAIL_KEYS = ['sector', 'systems', 'planets', 'theaters', 'nodes', 'edges', 'adj', 'edgeMap', 'battalions', 'fleets', 'battles',
  'supplied', 'jediTransit', 'jediWounded', 'jediDue', 'pendingWound', 'recon', 'gens', 'forecast', 'fcWindow', 'weather', 'intel'];

// ---- folding the detailed sector into its sector-model record ---------------------------------------
function ensureVarnRec() {
  if (W.galaxy.varn) return W.galaxy.varn;
  const R = { id: 'varn', name: 'Varn Reach', desc: 'The Varn Reach campaign: Tessaro, Mirrin and Kelvarek.', x: W.galaxy.sectorPos.x, y: W.galaxy.sectorPos.y, b: 0, b0: null,
    entry: {}, planets: [], lanes: [], adj: {}, fleets: [], rp: { REP: 0, CIS: 0 }, pk: { REP: 0, CIS: 0 }, ai: { REP: { tgt: null, t: -1e9 }, CIS: { tgt: null, t: -1e9 } },
    acc: 0, aiT: 0, lost: { REP: { troops: 0, ships: 0 }, CIS: { troops: 0, ships: 0 } }, start: {}, worlds: { REP: 0, CIS: 0 }, pace: 0.4 };
  return (W.galaxy.varn = R);
}
function coarsenInto(rec) {
  const byId = {}; for (const p of rec.planets) byId[p.id] = p;
  for (const pid in W.planets) {
    const P = W.planets[pid], S = W.systems[P.systemId];
    let p = byId[pid];
    if (!p) { p = { id: pid, name: P.name, biome: P.biome, x: S.x, y: S.y, value: S.value || 2, ctl: P.control, g: { REP: 0, CIS: 0 }, fort: 0.25, orbit: 0, owner: REP, fight: false, income: S.income }; rec.planets.push(p); byId[pid] = p; if (rec.start[pid] === undefined) rec.start[pid] = P.control; }
    p.ctl = P.control; p.orbit = S.orbit.control;
    const holder = p.ctl >= 0.5 ? REP : CIS;
    // a world of another front changes hands: news at home, and a nudge to opinion
    if (holder !== p.owner && rec.id !== 'varn' && p.owner && rec.b0 !== null && rec.b0 !== undefined) {
      logEvent(holder, 8, `${rec.name}: ${p.name} taken.`, { ceil: 8, kind: 'good', sec: rec.id });
      logEvent(enemyOf(holder), 8, `${rec.name}: we have lost ${p.name}.`, { ceil: 8, kind: 'bad', sec: rec.id });
      // (applied after the sector's step, so the damping of that front's day-to-day news doesn't swallow it)
      (W.apQ || (W.apQ = [])).push({ side: holder, d: p.value * 0.3 }, { side: enemyOf(holder), d: -p.value * 0.3 });
    }
    p.owner = holder;
    for (const side of SIDES) {
      let g = 0;
      for (const bn of bnsOnPlanet(pid, side)) if (bn.status !== 'embarked') g += bnInf(bn) + bnVeh(bn) * 8;
      for (const id of P.nodes) { const n = W.nodes[id]; if (n.owner === side) g += (n.gar || 0) * 0.5; }
      p.g[side] = Math.round(g);
    }
    const own = P.nodes.map(id => W.nodes[id]).filter(n => n.owner === p.owner);
    p.fort = own.length ? sumOf(own, n => nodeFort(n)) / own.length : 0.2;
    p.fight = P.nodes.some(id => W.nodes[id].battleId);
  }
  // fleets keep their ids, so they can be matched up again when the sector comes back
  rec.fleets = [];
  for (const f of liveFleets()) {
    const at = f.loc.sys || f.loc.to || (W.sector.entry[f.side] && W.sector.entry[f.side].sys);
    if (!W.systems[at]) continue;
    rec.fleets.push({ id: f.id, side: f.side, name: f.name, ships: f.ships.map(s => ({ cls: s.cls, hp: clamp(s.hull / s.maxHull, 0.05, 1) })),
      troops: Math.round(sumOf(f.troops.map(id => W.battalions[id]).filter(b => b && !b.destroyed), bn => bnInf(bn) + bnVeh(bn) * 8)), at, move: null, sec: rec.id, land: false, landed: 0, landedAt: null });
  }
  rec.lanes = W.sector.lanes.map(l => ({ a: l.a, b: l.b, dur: l.dur }));
  rec.adj = {}; for (const p of rec.planets) rec.adj[p.id] = [];
  for (const l of rec.lanes) { if (rec.adj[l.a] && rec.adj[l.b]) { rec.adj[l.a].push({ to: l.b, dur: l.dur }); rec.adj[l.b].push({ to: l.a, dur: l.dur }); } }
  rec.entry = { REP: W.sector.entry.REP.sys, CIS: W.sector.entry.CIS.sys };
  frontBalance(rec);
  if (rec.b0 === null || rec.b0 === undefined) rec.b0 = rec.b;
}
function snapRec(rec) {
  return { planets: Object.fromEntries(rec.planets.map(p => [p.id, { ctl: p.ctl, g: { REP: p.g.REP, CIS: p.g.CIS } }])),
    fleets: Object.fromEntries(rec.fleets.map(f => [f.id, { troops: f.troops, n: f.ships.length }])) };
}
function freezeActive() {
  const hb = W.hotBattleId && W.battles[W.hotBattleId];
  if (hb && hb.tac) coolBattle(hb, false);
  W.hotBattleId = null;
  for (const k in W.battles) { const b = W.battles[k]; b.hot = false; b.tac = null; }
  const id = activeSec(), rec = id === 'varn' ? ensureVarnRec() : frontById(id);
  coarsenInto(rec);
  const D = {};
  for (const k of DETAIL_KEYS) D[k] = W[k];
  rec.detail = D;
  rec.snap = snapRec(rec);
  for (const f of rec.fleets) { f.landed = 0; f.landedAt = null; }
  rec.acc = 0; rec.aiT = 0;
  W.msgQ = [];      // orders on their way to that sector's units are lost
  return rec;
}

// ---- bringing a frozen sector back, reconciled with the sector model ------------------------------------
function restoreDetail(rec) {
  const D = rec.detail;
  for (const k of DETAIL_KEYS) W[k] = D[k];
  rec.detail = null;
  W.intel = { REP: {}, CIS: {} };
  reconcileSector(rec);
  rec.snap = null;
}
function scaleBattalion(bn, k) {
  for (const g of allGroups(bn)) if (!GK[g.kind].hero) { const lost = g.strength * (1 - k); g.strength -= lost; if (GK[g.kind].veh) W.stats[bn.side].vehLost += lost; else W.stats[bn.side].infLost += lost; }
  if (bnFrac(bn) < 0.12) destroyBattalion(bn, 'worn away while the sector was out of sight');
}
function newBnsFromTroops(side, troops, pid, nodeId) {
  const size = FRONT_TROOPS[side], n = Math.max(1, Math.round(troops / size)), frac = clamp(troops / (n * size), 0.35, 1), out = [];
  for (let i = 0; i < Math.min(n, 8); i++) { const bn = mkBattalion(side, null, pid, null, frac); bn.status = 'idle'; out.push(bn); if (nodeId) { bn.nodeId = nodeId; } }
  return out;
}
function reconcileSector(rec) {
  const S = rec.snap; if (!S) return;
  const landed = { REP: {}, CIS: {} };
  const now = {}; for (const c of rec.fleets) now[c.id] = c;
  // fleets: lost ships, damage, where they are, troops landed or lost on the way
  for (const f of liveFleets()) {
    const c = now[f.id];
    if (!c) {   // destroyed on the sector model, or redeployed to another sector
      for (const id of f.troops) { const bn = W.battalions[id]; if (bn && !bn.destroyed) destroyBattalion(bn, 'lost with ' + f.name); }
      f.ships = []; f.troops = []; f.destroyed = true; continue;
    }
    delete now[f.id];
    const pool = c.ships.slice(), keep = [];
    for (const s of f.ships) { const i = pool.findIndex(x => x.cls === s.cls); if (i < 0) continue; s.hull = s.maxHull * clamp(pool[i].hp, 0.05, 1); pool.splice(i, 1); keep.push(s); }
    f.ships = keep;
    if (!f.ships.length) { for (const id of f.troops) { const bn = W.battalions[id]; if (bn && !bn.destroyed) destroyBattalion(bn, 'lost with ' + f.name); } f.troops = []; f.destroyed = true; continue; }
    const at = c.at || (c.move && c.move.to);
    if (at && W.systems[at] && f.loc.sys !== at) f.loc = { sys: at };
    // troops that went down on the sector model go down for real
    if (c.landed > 1 && f.troops.length && c.landedAt && W.planets[c.landedAt]) {
      const P = W.planets[c.landedAt], side = f.side;
      const lz = P.lz[side] && W.nodes[P.lz[side]].owner === side ? P.lz[side] : (P.nodes.find(id => W.nodes[id].owner === side) || P.lz[side] || P.nodes[0]);
      let left = c.landed;
      for (const id of f.troops.slice()) {
        if (left <= 1) break;
        const bn = W.battalions[id]; if (!bn) continue;
        left -= bnInf(bn) + bnVeh(bn) * 8;
        f.troops.splice(f.troops.indexOf(id), 1); bn.fleetId = null; bn.status = 'idle'; bn.planetId = P.id; bn.nodeId = null;
        arriveNode(bn, lz);
        landed[side][P.id] = (landed[side][P.id] || 0) + bnInf(bn) + bnVeh(bn) * 8;
      }
    }
    // troops lost aboard (ships blown apart under them)
    const t0 = S.fleets[f.id] ? S.fleets[f.id].troops : 0, aboard = sumOf(f.troops.map(id => W.battalions[id]).filter(Boolean), bn => bnInf(bn) + bnVeh(bn) * 8);
    if (aboard > 0 && c.troops < aboard - 20 && !(c.landed > 1)) { const k = clamp(c.troops / aboard, 0, 1); for (const id of f.troops) { const bn = W.battalions[id]; if (bn) scaleBattalion(bn, k); } }
    void t0;
  }
  // fleets that came into the sector while it was out of sight: reinforcement convoys, battle groups, redeployments
  for (const id in now) {
    const c = now[id], at = c.at || (c.move && c.move.to);
    if (!W.systems[at]) continue;
    const f = mkFleet(c.side, c.name, { sys: at }, c.ships.map(s => s.cls));
    delete W.fleets[f.id]; f.id = c.id; W.fleets[f.id] = f;
    f.ships.forEach((s, i) => { s.hull = s.maxHull * clamp(c.ships[i].hp, 0.05, 1); });
    if (c.troops >= 100) for (const bn of newBnsFromTroops(c.side, c.troops, null, null)) embark(f, bn);
  }
  // the ground war: losses and new troops, and the front line moved
  for (const p of rec.planets) {
    const P = W.planets[p.id], sp = S.planets[p.id]; if (!P || !sp) continue;
    for (const side of SIDES) {
      const before = sp.g[side] + (landed[side][p.id] || 0), after = p.g[side];
      const bns = bnsOnPlanet(p.id, side).filter(b => b.status !== 'embarked' && !b.destroyed);
      if (after < before - 10 && bns.length) {
        const ground = sumOf(bns, bn => bnInf(bn) + bnVeh(bn) * 8) || 1, gone = Math.min(ground, before - after);
        if (after < 40) { for (const bn of bns) destroyBattalion(bn, 'overrun while the sector was out of sight'); }
        else { const k = clamp(1 - gone / ground, 0, 1); for (const bn of bns) scaleBattalion(bn, k); }
      } else if (after > before + 150) {
        const nodes = P.nodes.filter(id => W.nodes[id].owner === side && !W.nodes[id].battleId);
        const at = nodes.length ? nodes : (P.lz[side] ? [P.lz[side]] : []);
        if (at.length) for (const bn of newBnsFromTroops(side, after - before, p.id, null)) { bn.nodeId = null; arriveNode(bn, pick(at)); }
      }
    }
    reconcileControl(P, p.ctl);
    W.systems[P.systemId].orbit.control = p.orbit;
  }
  updateControl();
}
// flip frontier nodes until the planet's control matches what the sector model says
function reconcileControl(P, target) {
  for (let guard = 0; guard < 30; guard++) {
    updateControl();
    const c = W.planets[P.id].control;
    if (Math.abs(c - target) < 0.08) return;
    const gainer = target > c ? REP : CIS, loser = enemyOf(gainer);
    const cand = P.nodes.map(id => W.nodes[id]).filter(n => n.owner === loser && !n.battleId && !bnsAt(n.id, loser).length);
    const nb = cand.filter(n => neighbors(n.id).some(m => W.nodes[m].owner === gainer));
    const pickN = (nb.length ? nb : cand).sort((a, b) => a.value - b.value)[0];
    if (!pickN) return;
    pickN.owner = gainer; pickN.gar = garrisonMax(pickN) * 0.3; pickN.securing = null; pickN.lastCapture = W.t;
  }
}

// ---- building a sector for the first time ----------------------------------------------------------------
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function seededRand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const GEN_TYPES = {
  desert: ['city', 'ridge', 'oasis', 'outpost', 'canyon', 'depot', 'fort', 'ridge', 'oasis'],
  jungle: ['city', 'temple', 'river', 'swamp', 'hydro', 'fort', 'river', 'swamp', 'temple'],
  industrial: ['elevator', 'slag', 'rail', 'refinery', 'fort', 'foundry', 'array', 'rail', 'slag'],
};
const SITE_NAMES = {
  lz: ['LZ Talon', 'LZ Ember', 'LZ Halberd', 'LZ Comet', 'LZ Spindle', 'LZ Arrow', 'LZ Pike', 'LZ Anchor', 'LZ Lantern', 'LZ Flint'],
  city: ['Port Sarr', 'Velmoor City', 'Hesk Spaceport', 'Old Cardo', 'Tamber Port', 'Ilvane'], elevator: ['Sky Anchor', 'Orbital Spire', 'Tether Station', 'The Elevator Yards'],
  ridge: ['Sandscar Ridge', 'Hollow Ridge', 'Spine Ridge', 'Dust Crown', 'Kestrel Heights'], oasis: ['Oasis Tavi', 'Glass Springs', 'Oasis Dorran', 'Wellhead Pool'],
  outpost: ['Outpost Rhee', 'Watchpost Ten', 'Outpost Kaldi', 'Signal Post'], canyon: ['Redcut Pass', 'Vulture Gap', 'Narrow Canyon', 'Saltwind Gorge'],
  depot: ['Fuel Depot Ash', 'Supply Dump Six', 'Cargo Field'], fort: ['Fort Dask', 'Fort Iridis', 'Stonewall Keep', 'The Bastion', 'Fort Morrow'],
  temple: ['Moonvine Temple', 'Old Shrine', 'Veiled Ruins', 'Sunken Temple'], river: ['Silt Ford', 'Broadwater Crossing', 'Twin Falls', 'Mudfork Bridge'],
  swamp: ['Fen Outpost', 'Blackwater Mire', 'Reedbank', 'Mangrove Station'], hydro: ['Hydro Dam', 'Pumping Station', 'Spillway Works'],
  slag: ['Slag Heaps', 'Cinder Flats', 'Clinker Field', 'Waste Terraces'], rail: ['Freight Junction', 'Rail Yards', 'Ore Line Switch', 'Mag-rail Cut'],
  refinery: ['Refinery Nine', 'Cracker Towers', 'Coolant Works'], foundry: ['Foundry Primus', 'Droid Works', 'Assembly Halls'], array: ['Signal Mast', 'Relay Array', 'Comm Spire'],
};
const GEN_THEATERS = { desert: ['Dust Flats', 'Sun Basin', 'Red Wastes', 'Glass Plains'], jungle: ['Green Coast', 'Mire Delta', 'Canopy Hills', 'River Reach'], industrial: ['Smelter Belt', 'Ash Plains', 'Forge Row', 'Cinder Fields'] };
const GEN_VALUE = { lz: 1, city: 3, elevator: 3, foundry: 3, fort: 2, array: 2, hydro: 2, oasis: 2 };
const GEN_FORT = { lz: 0.1, city: 0.45, elevator: 0.45, foundry: 0.5, fort: 0.55, array: 0.4 };
// more names for battle sites, so the generated sectors don't all have a "Hydro Dam" and an "LZ Talon"
const SITE_WORDS = ['Amber', 'Ashen', 'Brass', 'Cinder', 'Copper', 'Dusk', 'Ember', 'Gale', 'Greystone', 'Hollow', 'Iron', 'Jade', 'Kestrel', 'Marrow', 'Nettle', 'Ochre', 'Raven',
  'Saltmere', 'Thorn', 'Umber', 'Vane', 'Wren', 'Yarrow', 'Cobalt', 'Sable', 'Russet', 'Tallow', 'Brine', 'Moss', 'Rook', 'Harrow', 'Tamsin', 'Corvid', 'Larkspur', 'Vesper', 'Dorrin'];
const SITE_PATTERNS = {
  lz: ['LZ {W}'], city: ['{W} City', 'Port {W}', '{W} Spaceport'], elevator: ['{W} Sky Anchor', '{W} Tether Station'], ridge: ['{W} Ridge', '{W} Heights'], oasis: ['Oasis {W}', '{W} Springs'],
  outpost: ['Outpost {W}', '{W} Watchpost'], canyon: ['{W} Pass', '{W} Gorge'], depot: ['{W} Fuel Depot', '{W} Supply Dump'], fort: ['Fort {W}', '{W} Keep'], temple: ['{W} Temple', '{W} Ruins'],
  river: ['{W} Ford', '{W} Crossing', '{W} Bridge'], swamp: ['{W} Mire', '{W} Fen Station'], hydro: ['{W} Dam', '{W} Pumping Station'], slag: ['{W} Slag Heaps', '{W} Cinder Flats'],
  rail: ['{W} Junction', '{W} Rail Yards'], refinery: ['{W} Refinery', '{W} Coolant Works'], foundry: ['{W} Foundry', '{W} Droid Works'], array: ['{W} Relay Array', '{W} Comm Spire'],
};
function siteName(t, R, used) {
  const L = SITE_NAMES[t] || ['Position'], P = SITE_PATTERNS[t] || ['{W} Position'];
  for (let k = 0; k < 40; k++) {
    const s = k < 30 && R() < 0.45 ? L[(R() * L.length) | 0] : P[(R() * P.length) | 0].replace('{W}', SITE_WORDS[(R() * SITE_WORDS.length) | 0]);
    if (!used.has(s)) { used.add(s); return s; }
  }
  const s = L[0] + ' ' + (used.size + 1); used.add(s); return s;
}
function segX(a, b, c, d) { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
function buildPlanetGraph(p, seed, used) {
  const R = seededRand(seed), rr = (a, b) => a + R() * (b - a);
  used = used || new Set(); const name = t => siteName(t, R, used);   // (one set for the whole sector: no two sites in it share a name)
  // landing zones at each end, the rest on a jittered grid
  const pts = [{ t: 'lz', x: rr(110, 160), y: rr(130, 370) }, { t: 'lz', x: rr(840, 890), y: rr(130, 370) }];
  const cells = []; for (const cx of [270, 410, 560, 700]) for (const cy of [110, 250, 390]) cells.push([cx, cy]);
  for (let k = cells.length - 1; k > 0; k--) { const j = (R() * (k + 1)) | 0; [cells[k], cells[j]] = [cells[j], cells[k]]; }
  const types = GEN_TYPES[p.biome].slice(); for (let k = types.length - 1; k > 1; k--) { const j = 1 + ((R() * k) | 0); [types[k], types[j]] = [types[j], types[k]]; }
  const inner = cells.slice(0, 9).map(([cx, cy]) => ({ x: cx + rr(-45, 45), y: cy + rr(-35, 35) }));
  // the spaceport goes nearest the middle
  inner.sort((a, b) => Math.hypot(a.x - 500, a.y - 250) - Math.hypot(b.x - 500, b.y - 250));
  inner.forEach((q, i) => { q.t = types[i]; pts.push(q); });
  const ids = pts.map((q, i) => `${p.id}_${i}`);
  // roads: a minimum spanning tree, then a few extra links that don't cross
  const D = (i, j) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y), E = [], deg = pts.map(() => 0);
  const crosses = (i, j) => E.some(([a, b]) => a !== i && a !== j && b !== i && b !== j && segX([pts[i].x, pts[i].y], [pts[j].x, pts[j].y], [pts[a].x, pts[a].y], [pts[b].x, pts[b].y]));
  const inT = new Set([0]);
  while (inT.size < pts.length) { let best = null; for (const i of inT) for (let j = 0; j < pts.length; j++) if (!inT.has(j) && (!best || D(i, j) < best[2])) best = [i, j, D(i, j)]; E.push([best[0], best[1]]); deg[best[0]]++; deg[best[1]]++; inT.add(best[1]); }
  const pairs = []; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (D(i, j) < 250) pairs.push([i, j, D(i, j)]);
  pairs.sort((a, b) => a[2] - b[2]);
  for (const [i, j] of pairs) { if (E.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue; if (deg[i] >= 4 || deg[j] >= 4 || crosses(i, j) || R() < 0.35) continue; E.push([i, j]); deg[i]++; deg[j]++; }
  // who holds what: the Republic from the west, the Confederacy from the east, in proportion to the sector model's control
  const order = pts.map((q, i) => i).sort((a, b) => pts[a].x - pts[b].x);
  const val = i => GEN_VALUE[pts[i].t] || 1, total = sumOf(pts.map((q, i) => i), val);
  const owner = []; let acc = 0;
  for (const i of order) { owner[i] = p.ctl > 0.02 && (acc + val(i) / 2) / total < p.ctl ? REP : CIS; if (owner[i] === REP) acc += val(i); }
  if (p.ctl >= 0.98) order.forEach(i => { owner[i] = REP; }); if (p.ctl <= 0.02) order.forEach(i => { owner[i] = CIS; });
  // two theaters, west and east
  const thNames = GEN_THEATERS[p.biome].slice(); const thA = thNames[seed % thNames.length], thB = thNames[(seed + 1 + (seed >> 3) % (thNames.length - 1)) % thNames.length];
  const medX = pts.map(q => q.x).sort((a, b) => a - b)[5];
  const thIds = [p.id + '_w', p.id + '_e'];
  const P = W.planets[p.id];
  thIds.forEach((tid, k) => { W.theaters[tid] = { id: tid, name: k ? thB : thA, planetId: p.id, nodes: [], posture: { REP: 'attack', CIS: 'attack' }, order: { REP: null, CIS: null }, main: false }; P.theaters.push(tid); });
  pts.forEach((q, i) => {
    const id = ids[i], th = q.x <= medX ? thIds[0] : thIds[1];
    W.nodes[id] = { id, name: q.t === 'lz' ? name('lz') : name(q.t), type: q.t, x: Math.round(q.x), y: Math.round(q.y), theaterId: th, planetId: p.id, owner: owner[i], value: val(i), fort: (GEN_FORT[q.t] || rr(0.2, 0.35)), mapSeed: (R() * 1e9) | 0, battleId: null, lastCapture: -999, prodTimer: 0, aa: NODE_AA[q.t] || 0 };
    W.theaters[th].nodes.push(id); P.nodes.push(id); W.adj[id] = [];
  });
  for (const [i, j] of E) { const a = ids[i], b = ids[j], dur = clamp(Math.round(D(i, j) * 0.33), 40, 85), e = { a, b, dur }; W.edges.push(e); W.adj[a].push(b); W.adj[b].push(a); W.edgeMap[a + '|' + b] = e; W.edgeMap[b + '|' + a] = e; }
  P.lz = { REP: ids[0], CIS: ids[1] };
  const port = ids.find(id => SPACEPORTS.includes(W.nodes[id].type));
  if (port) W.theaters[W.nodes[port].theaterId].main = true; else W.theaters[thIds[0]].main = true;
  for (const tid of thIds) { const T = W.theaters[tid]; for (const side of SIDES) { const v = sumOf(T.nodes, id => W.nodes[id].owner === side ? W.nodes[id].value : 0), t = sumOf(T.nodes, id => W.nodes[id].value) || 1; T.posture[side] = v / t > 0.6 ? 'defend' : 'attack'; } }
  for (const id of P.nodes) { const n = W.nodes[id]; n.gar = garrisonMax(n) * 0.6; }
}
function materializeFront(F) {
  const seed = hashStr(F.id + ':' + W.seed);
  const home = F.entry, mid = F.planets.find(p => p.id !== home.REP && p.id !== home.CIS) || F.planets[1];
  const hp = id => F.planets.find(p => p.id === id);
  W.sector = { id: F.id, name: F.name, lanes: F.lanes.map(l => ({ a: l.a, b: l.b, dur: l.dur })), goal: { REP: null, CIS: null }, home: { REP: home.REP, CIS: home.CIS }, front: mid.id,
    entry: { REP: { sys: home.REP, dur: 60, name: F.name.replace(' Front', '') + ' Corridor', x: hp(home.REP).x - 240, y: hp(home.REP).y + 110 }, CIS: { sys: home.CIS, dur: 55, name: F.name.replace(' Front', '') + ' Run', x: hp(home.CIS).x + 240, y: hp(home.CIS).y - 110 } } };
  W.systems = {}; W.planets = {}; W.theaters = {}; W.nodes = {}; W.edges = []; W.adj = {}; W.edgeMap = {};
  W.battalions = {}; W.fleets = {}; W.battles = {};
  W.supplied = null; W.jediTransit = []; W.jediWounded = []; W.jediDue = []; W.pendingWound = []; W.recon = { REP: {}, CIS: {} }; W.gens = { REP: {}, CIS: {}, ix: { REP: 0, CIS: 0 } }; W.forecast = {}; W.fcWindow = {}; W.weather = {}; W.intel = { REP: {}, CIS: {} };
  const usedNames = new Set();
  F.planets.forEach((p, i) => {
    W.systems[p.id] = { id: p.id, name: p.name, x: p.x, y: p.y, biome: p.biome, desc: `${p.biome === 'desert' ? 'Desert' : p.biome === 'jungle' ? 'Jungle' : 'Industrial'} world on the ${F.name}.`, value: p.value, income: { REP: 12 * p.value, CIS: 12 * p.value }, planetId: p.id, playable: true, orbit: { control: p.orbit, cd: { REP: 0, CIS: 0 }, engaged: false, bombardLog: [] } };
    W.planets[p.id] = { id: p.id, name: p.name, systemId: p.id, biome: p.biome, playable: true, control: p.ctl, droidNet: 0, lz: { REP: null, CIS: null }, siege: { REP: null, CIS: null }, landTimer: { REP: 0, CIS: 0 }, goal: { REP: null, CIS: null }, battle: null, prodTimer: 0, nodes: [], theaters: [], bombardReq: {} };
    buildPlanetGraph(p, seed + i * 7919, usedNames);
  });
  updateControl();
  // the armies, from the sector model's troop counts
  for (const p of F.planets) {
    const P = W.planets[p.id];
    for (const side of SIDES) {
      if (p.g[side] < 100) continue;
      let mine = P.nodes.filter(id => W.nodes[id].owner === side);
      if (!mine.length) { W.nodes[P.lz[side]].owner = side; mine = [P.lz[side]]; }   // a beachhead
      const front = mine.filter(id => neighbors(id).some(m => W.nodes[m].owner !== side));
      const spots = front.concat(mine.filter(id => !front.includes(id)));
      // (the sector model's troop counts were worth more for the Republic — clone quality, FRONT_K.qREP: so are its battalions)
      newBnsFromTroops(side, p.g[side] * (side === REP ? FRONT_K.qREP : 1), p.id, null).forEach((bn, k) => { bn.nodeId = spots[k % spots.length]; bn.status = 'idle'; });
    }
  }
  updateControl();
  // fleets, under the same ids as on the sector model
  for (const c of F.fleets) {
    const at = c.at || (c.move && c.move.to); if (!W.systems[at]) continue;
    const f = mkFleet(c.side, c.name, { sys: at }, c.ships.map(s => s.cls));
    delete W.fleets[f.id]; f.id = c.id; W.fleets[f.id] = f;
    f.ships.forEach((s, i) => { s.hull = s.maxHull * clamp(c.ships[i].hp, 0.05, 1); });
    if (c.troops >= 100) for (const bn of newBnsFromTroops(c.side, c.troops, null, null)) embark(f, bn);
  }
  // each side's best battalion on the front gets a hero
  if (!F.heroesGiven) {
    F.heroesGiven = true;
    for (const side of SIDES) { const bns = Object.values(W.battalions).filter(b => b.side === side && b.nodeId); if (bns.length >= 2) assignJedi(bns.sort((a, b) => bnInf(b) - bnInf(a))[0]); }
  }
  // where the sector model had a ground war going, the shooting has already started
  for (const p of F.planets) {
    if (!p.fight) continue;
    const P = W.planets[p.id];
    for (const id of P.nodes) {
      const n = W.nodes[id]; if (n.battleId) continue;
      const foe = enemyOf(n.owner), atk = neighbors(id).map(m => bnsAt(m, foe)).flat().find(b => b.status === 'idle');
      if (atk && bnsAt(id, n.owner).length) { atk.nodeId = id; startBattle(id, foe, { noAmbush: true }); break; }
    }
  }
  for (const bn of Object.values(W.battalions)) if (bn.status !== 'embarked' && !bn.nodeId && !bn.move) delete W.battalions[bn.id];   // (nowhere to be: never happens, but never leave one floating)
}

// ---- the containers -----------------------------------------------------------------------------------------
// the record that keeps a sector's container while W holds another one
function secHolder(id) { return id === 'varn' ? ensureVarnRec() : (W.galaxy.fronts || []).find(F => F.id === id) || null; }
function secLive(id) { if (id === activeSec()) return true; const R = secHolder(id); return !!(R && R.detail); }
function liveSectorIds() { return ['varn'].concat((W.galaxy.fronts || []).map(F => F.id)).filter(secLive); }
// every sector's record, refreshed from its detailed state every few seconds (the galaxy view, income, the war cabinet)
function allRecs() { const out = (W.galaxy.fronts || []).slice(); if (W.galaxy.varn) out.unshift(W.galaxy.varn); return out; }
function stashDetail() { const R = secHolder(activeSec()), D = {}; for (const k of DETAIL_KEYS) D[k] = W[k]; R.detail = D; }
function loadDetail(id) { const R = secHolder(id), D = R.detail; for (const k of DETAIL_KEYS) W[k] = D[k]; R.detail = null; W.activeSec = id; }
// run fn with sector `id` in W (and the sector being looked at put back afterwards)
function withSector(id, fn) {
  const was = activeSec(), prev = SECCTX;
  if (id === was) { SECCTX = id; try { return fn(); } finally { SECCTX = prev; } }
  if (!secLive(id)) return undefined;
  stashDetail(); loadDetail(id); SECCTX = id;
  try { return fn(); }
  finally { SECCTX = prev; stashDetail(); loadDetail(was); }
}
// opinion at home follows the main campaign blow by blow; on the other fronts it follows only who holds which world
// (as it did when they ran on the sector model): their battles, lost battalions and ships move it very little
const FRONT_AP = 0.05;
function frontDamp(fn) {
  const a = {}, l = {};
  for (const s of SIDES) { a[s] = W.sides[s].approval; l[s] = W.sides[s].stats.infLost; }
  try { return fn(); }
  finally {
    for (const s of SIDES) { const S = W.sides[s]; S.approval = clamp(a[s] + (S.approval - a[s]) * FRONT_AP, 0, 100); S.stats.frontInf = (S.stats.frontInf || 0) + (S.stats.infLost - l[s]); }
  }
}
// the infantry losses opinion at home weighs: the main campaign's in full, the other fronts' at a fifth
function warLosses(S) { return S.stats.infLost - (S.stats.frontInf || 0) * (1 - FRONT_AP); }
// build every sector that hasn't been built yet (a new war builds all of them; an old save, the ones it lacks)
function materializeAllFronts() {
  ensureVarnRec();
  for (const F of W.galaxy.fronts || []) {
    if (secLive(F.id)) continue;
    const was = activeSec();
    stashDetail(); W.activeSec = F.id;
    materializeFront(F); F.snap = null;
    updateControl();
    if (typeof supplyTick === 'function') supplyTick(0.001);
    kickOffFighting(2);
    coarsenInto(F);
    stashDetail(); loadDetail(was);
  }
}
// ---- looking at another sector: a swap -------------------------------------------------------------------------
function activateSector(id) {
  if (!id || id === activeSec()) return false;
  if (!secHolder(id)) return false;
  const was = activeSec();
  // the battle being watched goes back to being fought on paper
  const hb = W.hotBattleId && W.battles[W.hotBattleId];
  if (hb && hb.tac) coolBattle(hb, false);
  W.hotBattleId = null;
  if (!secLive(id)) materializeAllFronts();
  stashDetail(); loadDetail(id);
  updateControl();
  if (typeof fixViewAfterSwap === 'function' && typeof V !== 'undefined') fixViewAfterSwap();
  void was;
  if (typeof warmPlanetTextures === 'function') setTimeout(warmPlanetTextures, 50);
  return true;
}
// a sector loaded while nobody is fighting there: its front-line commanders were about to attack anyway
// (so the roles down to the single soldier have a battle to go to)
function kickOffFighting(max) {
  // (only fights with troops on both sides count: a lone garrison is over in moments)
  let n = Object.values(W.battles).filter(b => b.status === 'active' && battleBns(b, REP).length && battleBns(b, CIS).length).length;
  if (n >= 1) return 0;
  const cands = [];
  for (const id in W.nodes) {
    const node = W.nodes[id]; if (node.battleId || !node.owner) continue;
    const foe = enemyOf(node.owner);
    if (!bnsAt(id, node.owner).some(b => b.status !== 'moving')) continue;
    for (const m of neighbors(id)) {
      const atk = bnsAt(m, foe).filter(b => b.status === 'idle' && bnInf(b) > 150);
      if (atk.length) cands.push({ id, foe, bn: atk[0], score: node.value + rand() * 2 });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const used = new Set(); let started = 0;
  for (const c of cands) {
    if (n >= max) break;
    if (used.has(c.bn.id) || W.nodes[c.id].battleId || c.bn.status !== 'idle' || !bnsAt(c.id, enemyOf(c.foe)).some(b => b.status !== 'moving' && b.status !== 'battle')) continue;   // (re-checked: an earlier fight may have drawn them in)
    used.add(c.bn.id);
    c.bn.nodeId = c.id; c.bn.path = null; startBattle(c.id, c.foe, { noAmbush: true }); n++; started++;
  }
  return started;
}
// keep the active sector's sector-model record up to date (for the galaxy view, income and the polls)
function syncActiveRec() {
  const id = activeSec(), rec = id === 'varn' ? null : frontById(id);
  if (rec) coarsenInto(rec);
}

// Varn Reach's budget while it is on the sector model: the head of state's share for it (the focus), as convoys and battle groups
function varnBudgetRate(side) {
  const S = W.sides[side], base = side === REP ? 88 : 80, pol = 0.5 + 0.9 * S.approval / 100;
  return base * pol * S.focus * 1.7 * FRONT_K.budget / 60 * VARN_BUDGET[side] * ((W.flags && W.flags.varnBudget && W.flags.varnBudget[side]) || 1);
}
// (the Republic's is bigger: it stands in for the Senate's reinforcement convoys, which go to the sector followed in detail)
const VARN_BUDGET = { REP: 1.45, CIS: 0.5 };
// a world's name and control wherever it is: the active sector, Varn Reach frozen, or a sector-model record
function worldName(pid) {
  if (W.planets[pid]) return W.planets[pid].name;
  const V_ = varnW(); if (V_.planets && V_.planets[pid]) return V_.planets[pid].name;
  for (const F of W.galaxy.fronts || []) { const p = F.planets.find(x => x.id === pid); if (p) return p.name; }
  return pid;
}
function worldCtl(pid, side) {
  let c = 0.5;
  if (W.planets[pid]) c = W.planets[pid].control;
  else { const rec = secRec(sectorOfPlanet(pid)), p = rec && rec.planets.find(x => x.id === pid); if (p) c = p.ctl; }
  return side === CIS ? 1 - c : c;
}

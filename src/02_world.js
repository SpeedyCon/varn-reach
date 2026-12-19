// ============================================================================
//  WORLD — one simulation containing every level of the war
// ============================================================================
let W = null;
function nid() { return W.nextId++; }

const BN_NAMES_REP = ['7th', '22nd', '31st', '45th', '52nd', '3rd', '9th', '14th', '75th', '82nd', '73rd', '86th', '91st', '104th', '117th', '126th', '133rd', '148th'];
let bnNameIdx = { REP: 0, CIS: 0 };
function nextBnName(side) {
  if (side === REP) { const n = BN_NAMES_REP[bnNameIdx.REP++ % BN_NAMES_REP.length]; return n + ' Battalion'; }
  return 'Droid Bn ' + (['K', 'V', 'M', 'T', 'R'][Math.floor(bnNameIdx.CIS / 9) % 5]) + '-' + (bnNameIdx.CIS++ % 9 + 1);
}

function groupName(kind, i) {
  if (kind === 'clone_squad') return (i + 1) + ' Squad';
  if (kind === 'b1_platoon') return (i + 1) + ' Platoon';
  return GK[kind].label;
}

function mkGroup(kind, side, coId, bnId, name, strengthFrac) {
  const K = GK[kind];
  const s = Math.max(1, Math.round(K.size * (strengthFrac === undefined ? 1 : strengthFrac)));
  return { id: nid(), kind, side, coId, bnId, name, strength: s, max: K.size, morale: 0.85, hpFrac: 1, offmap: false, order: null };
}
function mkCompany(side, bn, name, kinds, armor, frac) {
  const co = { id: nid(), side, bnId: bn.id, name, armor: !!armor, groups: [], morale: 0.85, order: null, lane: 1 };
  kinds.forEach((k, i) => co.groups.push(mkGroup(k, side, co.id, bn.id, groupName(k, i), frac)));
  return co;
}
function mkBattalion(side, name, planetId, nodeId, frac) {
  const bn = { id: nid(), side, name: name || nextBnName(side), planetId, nodeId, move: null, path: null, companies: [], supply: 1,
    status: 'idle', fleetId: null, order: null, theaterAssign: null, created: W.t, destroyed: false, refit: 0 };
  if (side === REP) {
    // (B Company keeps the battalion's sniper team, C Company its ARF scouts)
    ['A', 'B', 'C', 'D'].forEach(l => bn.companies.push(mkCompany(REP, bn, l + ' Company', Array(6).fill('clone_squad').concat(l === 'A' ? ['hq_rep'] : l === 'B' ? ['sniper_team'] : l === 'C' ? ['scout_team'] : []), false, frac)));
    bn.companies.push(mkCompany(REP, bn, 'Armor', ['atte_plt', 'tx130_plt', 'atrt_sec', 'atap_sec'], true, frac));
    bn.arty = 4; bn.gunships = 4;
  } else {
    // (Company 2 keeps the marksman team, Company 3 the BX commando squad)
    [1, 2, 3, 4].forEach(n => bn.companies.push(mkCompany(CIS, bn, 'Company ' + n, ['b1_platoon', 'b1_platoon', 'b1_platoon', 'b2_squad', 'b2_squad', 'dk_squad'].concat(n === 1 ? ['hq_cis'] : n === 2 ? ['marksman_team'] : n === 3 ? ['bx_squad'] : []), false, frac)));
    bn.companies.push(mkCompany(CIS, bn, 'Armor', ['aat_plt', 'spider_sec', 'stap_sec', 'hailfire_sec', 'og9_sec'], true, frac));
    bn.arty = 3; bn.gunships = 0;
  }
  W.battalions[bn.id] = bn;
  return bn;
}
const JEDI_NAMES = ['Jedi Knight Tarro Venn', 'Jedi Knight Selis Arra', 'Jedi Master Oren Kaldo', 'Jedi Knight Mira Sunteh', 'Jedi Knight Daal Orrin', 'Jedi Knight Ves Calloran', 'Jedi Master Ithra Moon', 'Jedi Knight Bael Corran'];
const ACOLYTE_NAMES = ['Darth Mordan', 'Darth Draven', 'Darth Tarn', 'Darth Valen', 'Darth Nox'];
function assignAcolyte(bn) {
  if (!bn || bn.side !== CIS || allGroups(bn).some(g => GK[g.kind].hero)) return null;
  W.acoIx = W.acoIx || 0;
  const co = bn.companies[0];
  const g = mkGroup('acolyte', CIS, co.id, bn.id, ACOLYTE_NAMES[W.acoIx++ % ACOLYTE_NAMES.length]);
  co.groups.push(g);
  return g;
}
function heroKindOf(side) { return side === REP ? 'jedi' : 'acolyte'; }
function assignJedi(bn) {
  if (bn && bn.side === CIS) return assignAcolyte(bn);
  if (!bn || bn.side !== REP || allGroups(bn).some(g => g.kind === 'jedi')) return null;
  W.jediIx = W.jediIx || 0;
  const co = bn.companies[0];
  const g = mkGroup('jedi', REP, co.id, bn.id, JEDI_NAMES[W.jediIx++ % JEDI_NAMES.length]);
  co.groups.push(g);
  return g;
}

// ---------- lookup helpers ----------
function allGroups(bn) { const r = []; for (const c of bn.companies) for (const g of c.groups) r.push(g); return r; }
function coStrength(co) { let s = 0; for (const g of co.groups) s += g.strength; return s; }
function coMax(co) { let s = 0; for (const g of co.groups) s += g.max; return s; }
function bnInf(bn) { let s = 0; for (const c of bn.companies) if (!c.armor) for (const g of c.groups) s += g.strength; return s; }
function bnInfMax(bn) { let s = 0; for (const c of bn.companies) if (!c.armor) for (const g of c.groups) s += g.max; return s; }
function bnVeh(bn) { let s = 0; for (const c of bn.companies) if (c.armor) for (const g of c.groups) s += g.strength; return s; }
function groupPower(g) { const K = GK[g.kind]; return g.strength * (K.ai + K.aa * 0.6); }
function bnPower(bn) { let p = 0; for (const c of bn.companies) for (const g of c.groups) p += groupPower(g); return p; }
function bnFrac(bn) { const m = bnInfMax(bn); return m ? bnInf(bn) / m : 0; }
function bnMorale(bn) { let s = 0, n = 0; for (const c of bn.companies) if (!c.armor) { s += c.morale * coStrength(c); n += coStrength(c); } return n ? s / n : 0; }
function findCompany(id) { for (const k in W.battalions) { for (const c of W.battalions[k].companies) if (c.id === id) return c; } return null; }
function findGroup(id) { for (const k in W.battalions) { for (const c of W.battalions[k].companies) for (const g of c.groups) if (g.id === id) return g; } return null; }
function bnsAt(nodeId, side) { const r = []; for (const k in W.battalions) { const b = W.battalions[k]; if (!b.destroyed && b.nodeId === nodeId && !b.move && b.status !== 'embarked' && (!side || b.side === side)) r.push(b); } return r; }
function bnsOnPlanet(pid, side) { const r = []; for (const k in W.battalions) { const b = W.battalions[k]; if (!b.destroyed && b.planetId === pid && b.status !== 'embarked' && (!side || b.side === side)) r.push(b); } return r; }
function liveBns(side) { const r = []; for (const k in W.battalions) { const b = W.battalions[k]; if (!b.destroyed && (!side || b.side === side)) r.push(b); } return r; }
function nodeOf(id) { return W.nodes[id]; }
function neighbors(nodeId) { return W.adj[nodeId] || []; }
function edgeDur(a, b) { const e = W.edgeMap[a + '|' + b]; return e ? e.dur : 9999; }
function fleetsAt(sysId, side) { const r = []; for (const k in W.fleets) { const f = W.fleets[k]; if (!f.destroyed && f.loc.sys === sysId && (!side || f.side === side)) r.push(f); } return r; }
function fleetPower(f) { let p = 0; for (const s of f.ships) p += SHIP[s.cls].fp * (0.35 + 0.65 * s.hull / s.maxHull) * (s.sub ? 0.6 + 0.4 * s.sub.weapons : 1); return p + f.fighters * 0.6 + (f.bombers || 0) * 0.9; }
function sideOrbitPower(sysId, side) { let p = 0; for (const f of fleetsAt(sysId, side)) p += fleetPower(f); return p; }

function logEvent(side, lvl, text, opt) {
  // lvl = level the event originates at; ceil = highest level it propagates to
  opt = opt || {};
  const ev = { id: nid(), t: W.t, side, lvl, ceil: opt.ceil || Math.min(8, lvl + 2), text, kind: opt.kind || 'info', ref: opt.ref || null, sec: opt.sec || W.activeSec || 'varn' };
  W.events.push(ev);
  if (W.events.length > 2400) W.events.splice(0, W.events.length - 2000);   // (five sectors' worth)
  return ev;
}

// ---------- Planet Tessaro: the fully playable desert world ----------
const TESSARO_NODES = [
  // id, name, type, x, y, theater, owner, value, fort
  ['anvil', 'LZ Anvil', 'lz', 140, 135, 'khar', REP, 1, 0.1],
  ['ridge', 'Khar Ridge', 'ridge', 290, 155, 'khar', CIS, 1, 0.35],
  ['khar', 'Khar City', 'city', 440, 92, 'khar', CIS, 3, 0.45],
  ['sel', 'Outpost Sel', 'outpost', 245, 262, 'khar', CIS, 1, 0.25],
  ['hammer', 'LZ Hammer', 'lz', 365, 352, 'dune', REP, 1, 0.1],
  ['meret', 'Oasis Meret', 'oasis', 492, 282, 'dune', CIS, 2, 0.25],
  ['dune', 'Dune Station', 'outpost', 600, 180, 'dune', CIS, 1, 0.25],
  ['array', 'Comm Array Tal', 'array', 728, 250, 'dune', CIS, 2, 0.4],
  ['gate', 'Mesa Gate', 'canyon', 585, 388, 'mesas', CIS, 1, 0.4],
  ['depot', 'Canyon Depot', 'depot', 692, 452, 'mesas', CIS, 1, 0.2],
  ['ruun', 'Fort Ruun', 'fort', 800, 382, 'mesas', CIS, 2, 0.6],
  ['foundry', 'Foundry Complex', 'foundry', 902, 292, 'mesas', CIS, 4, 0.5],
];
const TESSARO_EDGES = [
  ['anvil', 'ridge', 55], ['anvil', 'sel', 65], ['ridge', 'khar', 55], ['ridge', 'sel', 50], ['khar', 'dune', 85],
  ['sel', 'meret', 70], ['sel', 'hammer', 60], ['hammer', 'meret', 50], ['meret', 'dune', 65], ['meret', 'gate', 65],
  ['dune', 'array', 70], ['array', 'foundry', 80], ['array', 'ruun', 70], ['gate', 'depot', 50], ['gate', 'ruun', 70],
  ['depot', 'ruun', 55], ['ruun', 'foundry', 55],
];
// Three fully playable worlds. Coordinates are planet-map units (1000 x 500).
const PLANET_DEFS = {
  tessaro: {
    theaters: [['khar', 'Khar Basin'], ['dune', 'Dune Sea'], ['mesas', 'Red Mesas']],
    nodes: TESSARO_NODES, edges: TESSARO_EDGES, lz: { REP: 'anvil', CIS: 'khar' }, main: 'khar',
    posture: { khar: ['attack', 'defend'], dune: ['attack', 'defend'], mesas: ['hold', 'defend'] },
  },
  mirrin: {
    theaters: [['ellis', 'Ellis Coast'], ['delta', 'Kesh Delta']],
    nodes: [
      ['mi_ellis', 'Port Ellis', 'city', 175, 125, 'ellis', REP, 3, 0.4],
      ['mi_canopy', 'LZ Canopy', 'lz', 335, 85, 'ellis', REP, 1, 0.1],
      ['mi_temple', 'Sunstone Temple', 'temple', 255, 268, 'ellis', REP, 1, 0.35],
      ['mi_bridge', 'Delta Bridge', 'river', 455, 222, 'ellis', REP, 2, 0.3],
      ['mi_hydro', 'Hydro Station', 'hydro', 430, 405, 'delta', REP, 2, 0.3],
      ['mi_fort', 'River Fort', 'fort', 628, 330, 'delta', REP, 2, 0.5],
      ['mi_swamp', 'Mire Outpost', 'swamp', 650, 160, 'delta', CIS, 1, 0.2],
      ['mi_kesh', 'Kesh Landing', 'lz', 830, 245, 'delta', CIS, 1, 0.15],
      ['mi_battery', 'Coastal Battery', 'fort', 110, 350, 'ellis', REP, 1, 0.4],
      ['mi_falls', 'Thunder Falls', 'river', 560, 70, 'ellis', CIS, 1, 0.25],
      ['mi_pump', 'Delta Pumpworks', 'hydro', 565, 455, 'delta', REP, 1, 0.3],
      ['mi_cove', "Smugglers' Cove", 'swamp', 785, 420, 'delta', CIS, 1, 0.2],
    ],
    edges: [['mi_ellis', 'mi_canopy', 50], ['mi_ellis', 'mi_temple', 60], ['mi_canopy', 'mi_bridge', 55], ['mi_temple', 'mi_bridge', 50], ['mi_temple', 'mi_hydro', 70],
      ['mi_bridge', 'mi_swamp', 55], ['mi_bridge', 'mi_fort', 60], ['mi_swamp', 'mi_kesh', 50], ['mi_fort', 'mi_hydro', 55], ['mi_kesh', 'mi_fort', 70], ['mi_hydro', 'mi_swamp', 65],
      ['mi_battery', 'mi_temple', 55], ['mi_battery', 'mi_ellis', 70], ['mi_falls', 'mi_canopy', 65], ['mi_falls', 'mi_swamp', 45], ['mi_falls', 'mi_bridge', 55],
      ['mi_pump', 'mi_hydro', 45], ['mi_pump', 'mi_fort', 45], ['mi_cove', 'mi_fort', 55], ['mi_cove', 'mi_kesh', 55], ['mi_cove', 'mi_pump', 65]],
    lz: { REP: 'mi_canopy', CIS: 'mi_kesh' }, main: 'delta',
    posture: { ellis: ['defend', 'attack'], delta: ['defend', 'attack'] },
  },
  kelvarek: {
    theaters: [['ash', 'Ashlands'], ['belt', 'Foundry Belt']],
    nodes: [
      ['ke_cinder', 'LZ Cinder', 'lz', 135, 250, 'ash', CIS, 1, 0.1],
      ['ke_slag', 'Slag Fields', 'slag', 285, 140, 'ash', CIS, 1, 0.2],
      ['ke_rail', 'Mag-rail Junction', 'rail', 300, 362, 'ash', CIS, 1, 0.25],
      ['ke_elev', 'Orbital Elevator', 'elevator', 472, 240, 'ash', CIS, 3, 0.45],
      ['ke_array', 'Signal Spire', 'array', 525, 88, 'ash', CIS, 2, 0.4],
      ['ke_refinery', 'Refinery Row', 'refinery', 568, 402, 'belt', CIS, 1, 0.3],
      ['ke_citadel', 'Kelvarek Citadel', 'fort', 705, 258, 'belt', CIS, 2, 0.65],
      ['ke_foundry', 'Foundry Prime', 'foundry', 865, 330, 'belt', CIS, 4, 0.5],
      ['ke_vents', 'Cooling Vents', 'slag', 410, 450, 'ash', CIS, 1, 0.2],
      ['ke_sidings', 'Ore Sidings', 'rail', 150, 420, 'ash', CIS, 1, 0.25],
      ['ke_coolant', 'Coolant Plant', 'refinery', 690, 120, 'belt', CIS, 1, 0.3],
      ['ke_yards', 'Assembly Yards', 'rail', 800, 195, 'belt', CIS, 1, 0.3],
    ],
    edges: [['ke_cinder', 'ke_slag', 50], ['ke_cinder', 'ke_rail', 60], ['ke_slag', 'ke_elev', 55], ['ke_rail', 'ke_elev', 50], ['ke_rail', 'ke_refinery', 60],
      ['ke_slag', 'ke_array', 70], ['ke_elev', 'ke_citadel', 65], ['ke_refinery', 'ke_citadel', 55], ['ke_refinery', 'ke_foundry', 60], ['ke_citadel', 'ke_foundry', 55],
      ['ke_array', 'ke_foundry', 75], ['ke_array', 'ke_citadel', 60],
      ['ke_vents', 'ke_rail', 45], ['ke_vents', 'ke_refinery', 50], ['ke_sidings', 'ke_cinder', 55], ['ke_sidings', 'ke_rail', 50],
      ['ke_coolant', 'ke_array', 55], ['ke_coolant', 'ke_citadel', 45], ['ke_coolant', 'ke_yards', 45], ['ke_yards', 'ke_citadel', 40], ['ke_yards', 'ke_foundry', 50]],
    lz: { REP: 'ke_cinder', CIS: 'ke_elev' }, main: 'belt',
    posture: { ash: ['attack', 'defend'], belt: ['attack', 'defend'] },
  },
};
const SPACEPORTS = ['city', 'elevator'];
// anti-air emplacements a node starts with (the owner's)
const NODE_AA = { fort: 3, city: 2, foundry: 3, elevator: 3, array: 2, outpost: 1, depot: 1, canyon: 1, lz: 1, oasis: 1, ridge: 1, river: 1, temple: 1, hydro: 2, swamp: 0, slag: 1, rail: 1, refinery: 2 };
const AIRBASE = ['city', 'foundry', 'elevator'];
const LANDABLE = { REP: ['lz', 'city', 'elevator'], CIS: ['city', 'elevator', 'foundry', 'fort', 'lz'] };
const NODE_TYPE_INFO = {
  lz: 'Landing zone — reinforcements and supply arrive here from orbit',
  ridge: 'High ground overlooking the basin',
  city: 'Spaceport city — supply hub for whoever holds it',
  outpost: 'Fortified outpost',
  oasis: 'Water and cover in the dunes',
  array: 'Planetary comm array — boosts droid command signal planet-wide',
  canyon: 'Canyon pass between the mesas',
  depot: 'Supply depot',
  fort: 'Fortress',
  foundry: 'Droid foundry — builds new droid battalions on the planet',
  temple: 'Jungle ruins on a hill — commanding but overgrown',
  river: 'River crossing — bridges and fords are the only way over',
  hydro: 'Hydroelectric station on the delta',
  swamp: 'Swamp outpost — mud, reeds and poor sight lines',
  slag: 'Slag fields — heaps of foundry waste and molten channels',
  rail: 'Mag-rail junction feeding the foundries',
  elevator: 'Orbital elevator — the world\'s spaceport and supply hub',
  refinery: 'Refinery — fuel tanks and pipe galleries',
};

function createWorld(seed) {
  seedRNG(seed || 1977);
  bnNameIdx = { REP: 0, CIS: 0 };
  W = {
    t: 0, nextId: 1, seed: seed || 1977,
    sides: {}, galaxy: null, sector: null, systems: {}, planets: {}, theaters: {}, nodes: {}, edges: [], adj: {}, edgeMap: {},
    battalions: {}, fleets: {}, battles: {}, events: [], msgQ: [], intel: { REP: {}, CIS: {} },
    hotBattleId: null, over: null, acc: {}, stats: { REP: {}, CIS: {} }, ctlHistory: [],
  };
  for (const s of SIDES) {
    W.sides[s] = {
      id: s, credits: s === REP ? 700 : 680, approval: s === REP ? 60 : 58, weariness: 0, focus: 0.6,
      queue: [], lines: 2, buffs: [], cooldowns: {}, incomeRate: 0, history: [],
      stats: { infLost: 0, vehLost: 0, shipsLost: 0, battlesWon: 0, battlesLost: 0, nodesTaken: 0 },
      goal: null, priority: 'tessaro', autoProd: true,
    };
    W.stats[s] = W.sides[s].stats;
  }
  // ---- Galaxy (abstract fronts elsewhere in the war) ----
  W.galaxy = {
    fronts: [
      { id: 'f1', name: 'Coreward Front', b: 0.12, x: 0.42, y: 0.36 },
      { id: 'f2', name: 'Spinward Front', b: -0.05, x: 0.25, y: 0.58 },
      { id: 'f3', name: 'Trailing Front', b: 0.02, x: 0.62, y: 0.28 },
      { id: 'f4', name: 'Deep Rim Front', b: -0.14, x: 0.2, y: 0.28 },
    ],
    sectorPos: { x: 0.71, y: 0.64 },
  };
  // ---- Sector ----
  W.sector = {
    id: 'varn', name: 'Varn Reach',
    lanes: [{ a: 'tessaro', b: 'mirrin', dur: 80 }, { a: 'tessaro', b: 'kelvarek', dur: 95 }, { a: 'mirrin', b: 'kelvarek', dur: 130 }],
    entry: { REP: { sys: 'mirrin', dur: 60, name: 'Core Corridor', x: -40, y: 540 }, CIS: { sys: 'kelvarek', dur: 55, name: 'Outer Rim Run', x: 1040, y: 60 } },
    goal: { REP: null, CIS: null }, home: { REP: 'mirrin', CIS: 'kelvarek' }, front: 'tessaro',
  };
  W.activeSec = 'varn';
  const sysDefs = [
    { id: 'tessaro', name: 'Tessaro', x: 500, y: 310, biome: 'desert', desc: 'Desert world. Droid foundry, comm array and the Khar City spaceport.', value: 3, income: { REP: 45, CIS: 50 } },
    { id: 'mirrin', name: 'Mirrin', x: 215, y: 445, biome: 'jungle', desc: 'Jungle world on the delta, Republic-aligned. Separatist raiders hold a beachhead at Kesh Landing.', value: 2, income: { REP: 40, CIS: 25 } },
    { id: 'kelvarek', name: 'Kelvarek', x: 800, y: 165, biome: 'industrial', desc: 'Separatist foundry world. Its foundries speed droid production sector-wide, and its droid network keeps the garrison under command while the Confederacy holds most of the planet.', value: 3, income: { REP: 35, CIS: 70 } },
  ];
  for (const d of sysDefs) {
    W.systems[d.id] = Object.assign({}, d, { planetId: d.id, playable: true, orbit: { control: 0, cd: { REP: 0, CIS: 0 }, engaged: false, bombardLog: [] } });
    W.planets[d.id] = { id: d.id, name: d.name, systemId: d.id, biome: d.biome, playable: true, control: 0.5, droidNet: d.id === 'kelvarek' ? 0.6 : 0,
      lz: { REP: null, CIS: null }, siege: { REP: null, CIS: null }, landTimer: { REP: 0, CIS: 0 }, goal: { REP: null, CIS: null },
      battle: null, prodTimer: 0, nodes: [], theaters: [], bombardReq: {} };
  }
  // ---- planetary graphs ----
  for (const pid in PLANET_DEFS) {
    const D = PLANET_DEFS[pid], P = W.planets[pid];
    for (const [id, name] of D.theaters) {
      const ps = D.posture[id];
      W.theaters[id] = { id, name, planetId: pid, nodes: [], posture: { REP: ps[0], CIS: ps[1] }, order: { REP: null, CIS: null }, main: id === D.main };
      P.theaters.push(id);
    }
    for (const n of D.nodes) {
      const [id, name, type, x, y, th, owner, value, fort] = n;
      W.nodes[id] = { id, name, type, x, y, theaterId: th, planetId: pid, owner, value, fort, mapSeed: Math.floor(rand() * 1e9), battleId: null, lastCapture: -999, prodTimer: 0, aa: NODE_AA[type] || 0 };
      W.theaters[th].nodes.push(id); P.nodes.push(id); W.adj[id] = [];
    }
    for (const [a, b, dur] of D.edges) {
      const e = { a, b, dur }; W.edges.push(e); W.adj[a].push(b); W.adj[b].push(a);
      W.edgeMap[a + '|' + b] = e; W.edgeMap[b + '|' + a] = e;
    }
    P.lz = Object.assign({}, D.lz);
  }

  // ---- Ground forces ----
  // Tessaro: the Republic has just landed
  const rep7 = mkBattalion(REP, '7th Battalion', 'tessaro', 'ridge'); bnNameIdx.REP = 1;
  const rep22 = mkBattalion(REP, nextBnName(REP), 'tessaro', 'anvil');
  const rep31 = mkBattalion(REP, nextBnName(REP), 'tessaro', 'meret', 0.92);
  const rep45 = mkBattalion(REP, nextBnName(REP), 'tessaro', null);
  const rep52 = mkBattalion(REP, nextBnName(REP), 'tessaro', null);
  const rep61 = mkBattalion(REP, '61st Battalion', 'tessaro', 'ridge', 0.9);
  const rep68 = mkBattalion(REP, '68th Battalion', 'tessaro', null);
  const cisPlace = [['ridge', 1], ['khar', 0.9], ['khar', 0.6], ['meret', 0.85], ['dune', 0.8], ['array', 0.9], ['gate', 0.85], ['ruun', 1], ['foundry', 1], ['foundry', 0.75]];
  for (const [nodeId, frac] of cisPlace) mkBattalion(CIS, null, 'tessaro', nodeId, frac);
  // Mirrin: a Republic world under raid
  mkBattalion(REP, nextBnName(REP), 'mirrin', 'mi_bridge', 0.9);
  mkBattalion(REP, nextBnName(REP), 'mirrin', 'mi_ellis', 0.75);
  mkBattalion(REP, nextBnName(REP), 'mirrin', 'mi_fort', 0.6);
  mkBattalion(CIS, 'Droid Bn M-1', 'mirrin', 'mi_bridge', 0.9);
  mkBattalion(CIS, 'Droid Bn M-2', 'mirrin', 'mi_bridge', 0.65);
  mkBattalion(CIS, 'Droid Bn M-3', 'mirrin', 'mi_kesh', 0.7);
  mkBattalion(CIS, 'Droid Bn M-4', 'mirrin', 'mi_swamp', 0.5);
  // Kelvarek: the Separatist foundry world
  mkBattalion(CIS, 'Droid Bn KV-1', 'kelvarek', 'ke_foundry', 1);
  mkBattalion(CIS, 'Droid Bn KV-2', 'kelvarek', 'ke_citadel', 1);
  mkBattalion(CIS, 'Droid Bn KV-3', 'kelvarek', 'ke_elev', 0.9);
  mkBattalion(CIS, 'Droid Bn KV-4', 'kelvarek', 'ke_array', 0.7);
  for (const k in W.battalions) { const b = W.battalions[k]; b.status = b.nodeId ? 'idle' : 'embarked'; }
  // Jedi generals in the field: one with the 7th on Tessaro, one with the 61st, one on Mirrin
  assignJedi(rep7); assignJedi(rep61);
  assignJedi(Object.values(W.battalions).find(b => b.side === REP && b.planetId === 'mirrin' && b.nodeId === 'mi_bridge'));
  // the Confederacy's dark-side acolytes: one at the Khar Ridge counterattack, one at the Kelvarek citadel
  assignAcolyte(Object.values(W.battalions).find(b => b.side === CIS && b.nodeId === 'ridge'));
  assignAcolyte(Object.values(W.battalions).find(b => b.side === CIS && b.nodeId === 'ke_citadel'));

  // ---- Fleets ----
  const tf = mkFleet(REP, 'Task Force Varn', { sys: 'tessaro' }, ['venator', 'venator', 'arquitens', 'arquitens', 'acclamator', 'acclamator']);
  embark(tf, rep45); embark(tf, rep52); embark(tf, rep68);
  mkFleet(CIS, 'Tessaro Defense Fleet', { sys: 'tessaro' }, ['lucrehulk', 'munificent', 'munificent', 'munificent', 'recusant']);
  mkFleet(REP, 'Mirrin Picket', { sys: 'mirrin' }, ['venator', 'arquitens']);
  mkFleet(CIS, 'Raider Group Kesh', { sys: 'mirrin' }, ['munificent', 'munificent']);
  mkFleet(CIS, 'Kelvarek Home Fleet', { sys: 'kelvarek' }, ['lucrehulk', 'recusant', 'recusant', 'munificent']);

  // ---- Battles already underway ----
  startBattle('ridge', REP, { lanes: [0.24, 0.27, 0.22] });
  startBattle('meret', REP, { lanes: [0.3, 0.22, 0.28] });
  startBattle('mi_bridge', CIS, { lanes: [0.74, 0.7, 0.76] });

  W.sides.REP.goal = { text: 'Take Tessaro, hold Mirrin, then break the Kelvarek foundries', target: 'tessaro', t: 0 };
  W.sides.CIS.goal = { text: 'Hold Tessaro and Kelvarek; drive the Republic off Mirrin', target: 'tessaro', t: 0 };
  logEvent(null, 8, 'War in Varn Reach: Republic task force reaches Tessaro. Landings at LZ Anvil and LZ Hammer.', { ceil: 8, kind: 'major' });
  updateControl();
  for (const s of SIDES) W.sides[s].incomeRate = incomeRate(s);
  if (typeof initCampaign === 'function') initCampaign();
  if (typeof initPolitics === 'function') initPolitics();
  if (typeof initFronts === 'function') initFronts();
  if (typeof materializeAllFronts === 'function' && !(typeof process !== 'undefined' && process.env && process.env.VR_COARSE)) materializeAllFronts();   // (every sector is fought in full detail from the start)
  return W;
}

function mkFleet(side, name, loc, classes) {
  const f = { id: nid(), side, name, loc, ships: [], fighters: 0, bombers: 0, troops: [], stance: 'engage', priority: 'capital', role: 'battle', destroyed: false, orbitAng: rand() * TAU, order: null, retreatTimer: 0,
    focus: null, mode: 'line', strike: null, jump: null, cdStrike: 0 };
  for (const c of classes) addShip(f, c);
  W.fleets[f.id] = f;
  return f;
}
function addShip(f, cls) {
  const S = SHIP[cls];
  const s = { id: nid(), cls, hull: S.hull, maxHull: S.hull, shield: S.shield, maxShield: S.shield, ang: rand() * TAU };
  shipInit(s, f.side);
  f.ships.push(s);
  f.fighters += S.fighters; f.bombers = (f.bombers || 0) + SHIPX[cls].bmb;
  if (S.cls === 'transport' && f.ships.length === 1) f.role = 'transport';
}
function fleetCargo(f) { let c = 0; for (const s of f.ships) c += SHIP[s.cls].cargo; return c; }
function embark(f, bn) { bn.status = 'embarked'; bn.fleetId = f.id; bn.nodeId = null; bn.move = null; if (!f.troops.includes(bn.id)) f.troops.push(bn.id); }

function updateControl() {
  for (const pid in W.planets) {
    const P = W.planets[pid];
    if (P.nodes.length) {
      let tot = 0, rep = 0;
      for (const nid_ of P.nodes) { const n = W.nodes[nid_]; tot += n.value; if (n.owner === REP) rep += n.value; }
      P.control = tot ? rep / tot : 0;
    }
    const holder = P.holder === CIS ? (P.control >= 0.6 ? REP : CIS) : P.holder === REP ? (P.control <= 0.4 ? CIS : REP) : (P.control >= 0.5 ? REP : CIS);
    if (P.holder && P.holder !== holder && W.t > 0) {
      logEvent(holder, 5, `${P.name} is now under ${holder === REP ? 'Republic' : 'Separatist'} control.`, { ceil: 8, kind: 'major' });
      logEvent(enemyOf(holder), 5, `${P.name} has fallen to the enemy.`, { ceil: 8, kind: 'major' });
      politicalShock(holder, enemyOf(holder), 4);
    }
    P.holder = holder;
  }
}

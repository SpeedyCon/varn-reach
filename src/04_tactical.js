// ============================================================================
//  TACTICAL SIMULATION (levels 1-3) — unit-by-unit, only for the battle the
//  view is inside. Starts from the statistical state (heatBattle) and hands
//  its result back when the view leaves (coolBattle).
// ============================================================================
const TAC_DT = 0.1;
const CELL = 6, CW = Math.ceil(MW / CELL), CH = Math.ceil(MH / CELL);
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const ST_ALIVE = 0, ST_DEAD = 1, ST_OFF = 2, ST_GONE = 3; // OFF = droid shut down; GONE = aboard gunship / left map

let TAC_UID = 0;
function mkTac(b, map) {
  const tac = { b, map, t: 0, uid: ++TAC_UID, units: [], groups: new Map(), cos: new Map(), objs: [], relays: [], cps: [],
    cells: { REP: [], CIS: [] }, scells: { REP: [], CIS: [] }, vis: { REP: new Uint8Array(MN), CIS: new Uint8Array(MN) },
    spotted: { REP: [], CIS: [] }, spotHist: { REP: [], CIS: [] }, lastSeen: { REP: new Map(), CIS: new Map() },
    fx: { bolts: [], booms: [], marks: [], smoke: [] }, flow: new Map(), flowBudget: 4,
    pending: [], air: [], acc: {}, nid: 1, globalSig: 0, side: { REP: {}, CIS: {} }, stats: { shots: 0 }, sig: { REP: 1, CIS: 1 } };
  for (const s of SIDES) for (let i = 0; i < CW * CH; i++) { tac.cells[s].push([]); tac.scells[s].push([]); }
  return tac;
}
function tEvery(tac, key, iv, dt) { tac.acc[key] = (tac.acc[key] || 0) + dt; if (tac.acc[key] >= iv) { tac.acc[key] -= iv; return true; } return false; }

// ---------------------------------------------------------------------------
// Heat / cool: the level-of-detail handoff
// ---------------------------------------------------------------------------
function heatBattle(b) {
  if (b.hot || b.status !== 'active' || b.abstractOnly) return b.tac;
  if (!b.mapCache) b.mapCache = genBattleMap(b.mapSeed, b.type, b);
  reheatShift(b);
  const tac = mkTac(b, b.mapCache);
  // objectives
  for (const o of b.objectives) {
    const p = b.mapCache.obj.find(q => q.id === o.id);
    tac.objs.push({ id: o.id, name: o.name, lane: o.lane, kind: o.kind, x: p.x + 0.5, y: p.y + 0.5, owner: o.owner, prog: o.owner === REP ? 1 : -1, ref: o });
  }
  // structures
  const relayObj = tac.objs.find(o => o.kind === 'relay');
  if (b.relayAlive && battleBns(b, CIS).length) { const r = spawnUnit(tac, 'relay', CIS, null, relayObj.x, relayObj.y); tac.relays.push(r); }
  const cpObj = tac.objs.find(o => o.kind === 'hq');
  if (b.cpAlive !== false && battleBns(b, REP).length) { const c = spawnUnit(tac, 'cp', REP, null, cpObj.x, cpObj.y); tac.cps.push(c); }
  tacSpawnAA(tac);
  tacSpawnMortars(tac);
  tacSpawnParked(tac);
  surpriseInit(tac);
  tacWorks(tac);
  if (W.nodes[b.nodeId].shelled && !b.flattened) { b.flattened = true; const sh = W.nodes[b.nodeId].shelled; for (let k = 0; k < Math.min(4, sh.n * 2); k++) flattenArea(tac, laneCX(k % 3) + rrange(-8, 8), uToY(b.defender === CIS ? 0.72 + rand() * 0.18 : 0.12 + rand() * 0.16), 3, true); }
  for (const side of SIDES) for (const bn of battleBns(b, side)) tacSpawnBattalion(tac, bn, false);
  assignReserves(tac);
  tacSpawnInfiltrators(tac);
  tacSpawnTurncoats(tac);
  b.tac = tac; b.hot = true;
  W.hotBattleId = b.id;
  rebuildCells(tac);
  for (const s of SIDES) computeVis(tac, s);
  tac.globalSig = planetSignal(b.planetId);
  for (const u of tac.units) if (u.T.droid) updateSignal(tac, u);
  PLC.vis = null;
  if (typeof pcAttach === 'function') { const pc = pcAttach(tac); if (pc) pcVisTick(tac, pc); }
  return tac;
}

function unitSlotsFromSnap(b, gid) {
  const s = b.snap && b.snap.groups[gid];
  // (a battle last watched on the old, smaller field: stretch its positions onto this one)
  if (s && b.snap.mw !== MW) { const k = MW / (b.snap.mw || 96); for (const q of s) { q.x *= k; q.y *= k; } }
  return s;
}

// ---------------------------------------------------------------------------
// Reserves: no more than FIELD_CAP figures per side stand on the field at once. The companies farthest from the
// fighting wait at their own edge (still part of the battle and of the war's sums) and march in as the line thins.
// ---------------------------------------------------------------------------
function protectedGroup(tg) { return tg.id === PL.grpId || (PL.lvl <= 2 && tg.co && tg.co.id === PL.coId && !PL.observer); }
function fieldCount(tac, side, veh) {
  let n = 0;
  for (const u of tac.units) if (u.side === side && u.st === ST_ALIVE && (veh ? u.T.veh : (u.T.inf && !u.T.hero))) n++;
  return n;
}
function assignReserves(tac) {
  tac.resIx = tac.resIx || 0;
  for (const side of SIDES) for (const veh of [false, true]) {
    const cap = veh ? FIELD_CAP.veh : FIELD_CAP.inf;
    let n = fieldCount(tac, side, veh);
    if (n <= cap) continue;
    const back = tg => { let y = 0, k = 0; for (const u of tg.members) if (u.st === ST_ALIVE) { y += u.y; k++; } y = k ? y / k : 0; return side === REP ? y : MH - 1 - y; };
    const list = [...tac.groups.values()].filter(tg => tg.side === side && !tg.offmap && !GK[tg.kind].hero && !!GK[tg.kind].veh === veh && tg.members.some(u => u.st === ST_ALIVE));
    list.sort((a, c) => back(c) - back(a));       // the farthest back go to the reserve first
    for (const tg of list) {
      if (n <= cap) break;
      if (protectedGroup(tg)) continue;
      let m = 0; for (const u of tg.members) if (u.st === ST_ALIVE) { u.st = ST_GONE; m++; }
      tg.reserve = true; tg.offmap = true; tg.resIx = ++tac.resIx;
      n -= m;
    }
  }
}
// ---- reserves: they wait off the map until a commander sends them in, in waves, to the lane that needs them ----
// The battalion commander decides: the player at L3 (staff can decide for them, or they hold the reserves back and
// commit them by hand); the AI everywhere else. The player's own squad or platoon never waits.
const RES_WAVE = 4;
function resWaiting(tac, side, veh) {
  return [...tac.groups.values()].filter(tg => tg.side === side && tg.reserve && !tg.inbound && (veh === undefined || !!GK[tg.kind].veh === veh)).sort((a, c) => c.resIx - a.resIx);
}
function laneOfX(x) { return clamp((x / (MW / 3)) | 0, 0, 2); }
function resMode(tac, side) { return playerHolds(side, 3, tac.b.id) ? ((tac.b.resMode && tac.b.resMode[side]) || 'staff') : 'staff'; }
function feedReserves(tac) {
  for (const side of SIDES) {
    for (const tg of resWaiting(tac, side)) if (protectedGroup(tg)) bringReserve(tac, tg);
    if (resMode(tac, side) === 'hold') continue;
    const T = tac.resAIT || (tac.resAIT = {});
    if (tac.t < (T[side] || 0)) continue;
    T[side] = tac.t + 8;
    reserveAI(tac, side);
  }
}
// the lane where we're being pushed back or outnumbered
function pressuredLane(tac, side) {
  const own = [0, 0, 0], en = [0, 0, 0];
  for (const u of tac.units) if (u.st === ST_ALIVE && u.side === side && !u.T.struct) own[laneOfX(u.x)]++;
  for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct) en[laneOfX(e.x)]++;
  let best = 1, bs = -1e9;
  for (let l = 0; l < 3; l++) {
    const p = tac.b.lanes[l] ? tac.b.lanes[l].p : 0.5, pushed = side === REP ? 0.5 - p : p - 0.5;
    const sc = en[l] - own[l] * 0.8 + pushed * 40 + rand() * 2;
    if (sc > bs) { bs = sc; best = l; }
  }
  return best;
}
function reserveAI(tac, side) {
  for (const veh of [false, true]) {
    const res = resWaiting(tac, side, veh); if (!res.length) continue;
    const cap = veh ? FIELD_CAP.veh : FIELD_CAP.inf, n = fieldCount(tac, side, veh);
    const per = Math.max(1, res.reduce((a, tg) => a + tg.members.filter(u => u.st === ST_GONE).length, 0) / res.length);
    const emergency = n < cap * 0.45, late = tac.t > 360;
    // a few stay back for a counterattack, until the line is in trouble or the battle drags on
    const keep = emergency || late ? 0 : Math.min(res.length - 1, Math.max(1, Math.round(res.length * 0.2)));
    const avail = res.length - keep; if (avail <= 0) continue;
    const fit = Math.floor((cap - n) / per), want = Math.min(veh ? 2 : RES_WAVE, avail);
    if (fit < Math.min(veh ? 1 : 3, want) && !emergency) continue;      // wait until a real wave fits
    const lane = pressuredLane(tac, side);
    const k = commitReserves(tac, side, lane, Math.max(1, Math.min(want, fit)), veh);
    if (k && !PL.observer && PL.side === side) logEvent(side, 3, `${tac.b.name}: reserves committed: ${k} ${veh ? (k === 1 ? 'vehicle group' : 'vehicle groups') : (k === 1 ? 'squad' : 'squads')} to the ${['left', 'centre', 'right'][side === CIS ? 2 - lane : lane]}.`, { ceil: 4 });
  }
}
// send up to `max` waiting groups (as many as there's room for on the field) to a lane
function commitReserves(tac, side, lane, max, veh) {
  let brought = 0;
  for (const vv of (veh === undefined ? [false, true] : [veh])) {
    const cap = vv ? FIELD_CAP.veh : FIELD_CAP.inf; let n = fieldCount(tac, side, vv);
    for (const tg of resWaiting(tac, side, vv).sort((a, c) => ((a.co && a.co.ac.lane === lane) ? 0 : 1) - ((c.co && c.co.ac.lane === lane) ? 0 : 1))) {
      if (brought >= max) break;
      let m = 0; for (const u of tg.members) if (u.st === ST_GONE) m++;
      if (n + m > cap && n > cap * 0.3) break;
      bringReserve(tac, tg, lane, true); n += m; brought++;
    }
  }
  return brought;
}
function bringReserve(tac, tg, toLane, wave) {
  // (a squad joins its own company: it comes up in that company's lane, and the company finds it a place)
  const side = tg.side, lane = tg.co ? tg.co.ac.lane : toLane !== undefined ? toLane : 1, used = new Map();
  if (tg.co) tg.co.plan = null;
  const ax = clamp(laneCX(lane) + rrange(-MW / 9, MW / 9), 3, MW - 4), ay = uToY(side === REP ? 0.02 + rand() * 0.02 : 0.98 - rand() * 0.02);
  for (const u of tg.members) if (u.st === ST_GONE) {
    const p = findOpenTile(tac.map, ax + rrange(-4, 4), ay + rrange(-2, 2), used);
    u.x = u.px = u.tx = p[0]; u.y = u.py = u.ty = p[1]; u.st = ST_ALIVE; u.sup = 0;
  }
  tg.reserve = false; tg.offmap = false;
  tg.rally = { x: ax, y: clamp(ay + (side === REP ? -10 : 10), 2, MH - 3) };
  // march to the company's part of the line; the company's plan takes over from there
  const fr = tac.b.lanes[lane] ? tac.b.lanes[lane].p : 0.5;
  setGroupOrder(tac, tg, 'move', ax, clamp(uToY(side === REP ? fr - 0.08 : fr + 0.08), 3, MH - 4), { text: 'Reserves moving up' });
  if (!wave && !PL.observer && PL.side === side) logEvent(side, 1, `Reserves: ${tg.ag.name} moves up to the line.`, { ceil: 3, kind: 'info' });
}

function tacSpawnBattalion(tac, bn, arriving) {
  const b = tac.b;
  const laneCount = [0, 0, 0];
  for (const c of bn.companies) {
    const tco = { id: c.id, ac: c, side: bn.side, bn, groups: [], plan: null, aiT: rand() * 3 };
    tac.cos.set(c.id, tco);
    const lane = c.lane;
    const k = laneCount[lane]++;
    c.groups.forEach((g, gi) => {
      if (g.strength < 0.5) return;
      const tg = { id: g.id, ag: g, kind: g.kind, side: bn.side, co: tco, members: [], ftOrd: [], order: null, aiT: rand(), bound: null, offmap: !!g.offmap, leaving: false, rally: null, scale: 1 };
      tco.groups.push(tg); tac.groups.set(g.id, tg);
      // anchor: behind this side's front in the company's lane
      const p = b.lanes[lane].p;
      const veh = !!GK[g.kind].veh;
      const depth = (veh ? 0.16 : 0.085) + 0.035 * (gi % 3) + 0.07 * k + (isReserve(c) ? 0.12 : 0);
      let u = bn.side === REP ? p - depth : p + depth;
      if (arriving) u = bn.side === REP ? 0.02 + rand() * 0.03 : 0.98 - rand() * 0.03;
      u = clamp(u, 0.02, 0.98);
      const span = MW / 3 - 6;
      const lx = laneCX(lane) + ((gi % 6) / 5 - 0.5) * span * 0.9 + rrange(-2, 2);
      const anchor = { x: clamp(lx, 2, MW - 3), y: uToY(u) };
      spawnGroupUnits(tac, tg, anchor, unitSlotsFromSnap(b, g.id));
      const am = ammoMul(bn), sm = specMul(bn, b);
      for (const m of tg.members) { m.ammo = am; m.specMul = sm; }
      if (bn.ionUntil > W.t) for (const m of tg.members) if ((m.T.droid || m.T.veh) && !m.T.struct && !m.T.air) m.stunUntil = tac.t + Math.min(18, bn.ionUntil - W.t) * rrange(0.55, 1);
      placeVeterans(tac, tg);
    });
  }
  // (a battalion arriving in the middle of a battle waits at its edge while the field is full)
  if (arriving) assignReserves(tac);
}

function spawnUnit(tac, k, side, tg, x, y) {
  const T = UT[k];
  // every field a unit may ever carry is declared here, so all units share one object shape (much faster in V8)
  const u = { id: tac.nid++, k, T, side, g: tg, ft: 0, x, y, px: x, py: y, hp: T.hp, maxHp: T.hp, sh: T.shield || 0, st: ST_ALIVE,
    sup: 0, mor: 85, sig: 1, sigLow: 0, tx: x, ty: y, tgt: null, tgt2: null, cd: rand() * 1.5, cd2: rand(), acq: rand() * 0.6, mv: 0, cov: 0, kills: 0, brk: 0, dep: 0, nm: '',
    vet: 0, pc: false, pcBoost: 0, deadT: 0, hitT: -99, shT: 0, depT: 0, stuck: 0, aura: 0, charge: 0, guard: false,
    fireDir: 0, fireDirT: -99, fireDir2: 0, fireDirT2: -99, firedT: -99, supBy: null, inSmoke: false, rallyT: 0, stunUntil: 0, dodge: null,
    stam: -1, swingT: -9, deflT: -9, pushT: -99, heroT: -9, recoverUntil: 0, ammo: 1, specMul: 1, vetRec: null, vetK0: 0, shotA: 0, shotT: -99,
    hid: 0, markT: -99, markSide: '', downT: 0, task: null, jump: null, jumpT: 0, abilT: -99, focus: 0, dugT: 0, dug: false, dfx: 0, dfy: 0, inc: 0, incT: -99, mort: null, trait: '', vehK: 0, heroK: 0, revK: 0 };
  if (side === REP && T.inf) u.nm = 'CT-' + (1000 + Math.floor(rand() * 8999)) + (rand() < 0.45 ? ' “' + pick(CLONE_NICK) + '”' : '');
  if (k === 'jedi' || k === 'acolyte') { u.nm = (tg && tg.ag && tg.ag.name) || UT[k].name; u.stam = 100; }
  if (k === 'cloneCmdr') u.nm = 'Commander ' + pick(['Brak', 'Tally', 'Rook', 'Vance', 'Holt', 'Mace', 'Crane', 'Steel', 'Torch', 'Flint']);
  if (k === 'tactical') u.nm = 'T-series ' + ['TX', 'TA', 'TV', 'TJ'][Math.floor(rand() * 4)] + '-' + (10 + Math.floor(rand() * 89));
  if (tg && tg.ag && W.battalions[tg.ag.bnId]) u.vet = W.battalions[tg.ag.bnId].vet || 0;
  tac.units.push(u);
  return u;
}

function findOpenTile(map, x, y, used) {
  for (let r = 0; r < 10; r++) {
    for (let k = 0; k < 8 + r * 6; k++) {
      const a = k / (8 + r * 6) * TAU + r;
      const xx = Math.round(x + Math.cos(a) * r), yy = Math.round(y + Math.sin(a) * r);
      if (!inMap(xx, yy)) continue;
      const i = tIdx(xx, yy);
      if (!map.pass[i]) continue;
      if (used && (used.get(i) || 0) >= 1) continue;
      if (used) used.set(i, (used.get(i) || 0) + 1);
      return [xx + 0.2 + rand() * 0.6, yy + 0.2 + rand() * 0.6];
    }
  }
  return [clamp(x, 1, MW - 2), clamp(y, 1, MH - 2)];
}

// The battlefield shows half the men: each figure in an infantry squad or platoon stands for 2 troopers.
// (Vehicles, heroes and small command groups are shown one for one.)
let TAC_SCALE = 0.5;
// and at most this many infantry figures (and vehicles) per side on the field at once: the rest wait in reserve
// at their own edge of the field and march in as the line thins (or fly in by gunship)
const FIELD_CAP = { inf: 180, veh: 18 };
// how big a battle is drawn: Large is the full field; Small, about 30–40 figures a side (each one standing for more men)
const BATTLE_SIZES = { large: { name: 'Large', scale: 0.5, inf: 180, veh: 18 }, medium: { name: 'Medium', scale: 0.32, inf: 100, veh: 12 }, small: { name: 'Small', scale: 0.18, inf: 32, veh: 6 } };
let BATTLE_SIZE = 'large';
function setBattleSize(k, save) {
  const B = BATTLE_SIZES[k] || BATTLE_SIZES.large; BATTLE_SIZE = BATTLE_SIZES[k] ? k : 'large';
  TAC_SCALE = B.scale; FIELD_CAP.inf = B.inf; FIELD_CAP.veh = B.veh;
  if (save) try { localStorage.setItem('vr_bsize', BATTLE_SIZE); } catch (e) { /* storage may be off */ }
}
try { if (typeof localStorage !== 'undefined') setBattleSize(localStorage.getItem('vr_bsize') || 'large'); } catch (e) { /* ignore */ }
function spawnGroupUnits(tac, tg, anchor, snapList) {
  const g = tg.ag, K = GK[g.kind];
  const scaled = !K.hero && !K.veh && K.size >= 6;
  // (a small battle still puts at least a man in each fireteam)
  const n = scaled ? Math.max(Math.min(K.fts, Math.round(g.strength)), 1, Math.round(g.strength * TAC_SCALE)) : Math.round(g.strength);
  tg.scale = n > 0 ? g.strength / n : 1;
  const used = new Map();
  for (let i = 0; i < n; i++) {
    const s = snapList && snapList[i];
    let k = (s && s.k && UT[s.k]) ? s.k : K.list[Math.min(i, K.list.length - 1)];
    if (k === 'cloneFlame' && !(s && s.k) && g.id % 2) k = 'cloneJet';   // every other squad brings a jet trooper instead of a flametrooper
    let pos;
    if (s) pos = findOpenTile(tac.map, s.x, s.y, used);
    else {
      const cols = K.veh ? 3 : (g.kind === 'b1_platoon' ? 7 : 5), sp = K.veh ? 3.2 : 1.5;
      pos = findOpenTile(tac.map, anchor.x + ((i % cols) - (cols - 1) / 2) * sp, anchor.y + Math.floor(i / cols) * sp * (tg.side === REP ? 1 : -1) * 0.8, used);
    }
    const u = spawnUnit(tac, k, tg.side, tg, pos[0], pos[1]);
    // fireteams share the figures out evenly, however many there are
    u.ft = s && s.ft !== undefined ? Math.min(s.ft, K.fts - 1) : Math.min(K.fts - 1, Math.floor(i * K.fts / Math.max(1, n)));
    const hf = s ? s.hp : clamp(g.hpFrac + rrange(-0.12, 0.12), 0.3, 1);
    u.hp = u.maxHp * hf;
    if (tg.side === REP) u.mor = s ? s.mor : clamp(g.morale * 100 + rrange(-8, 8), 20, 92);
    if (s && s.nm) u.nm = s.nm;
    if (s && s.pc) u.pc = true;
    if (tg.offmap) u.st = ST_GONE;
    tg.members.push(u);
  }
  tg.rally = { x: anchor.x, y: clamp(anchor.y + (tg.side === REP ? 12 : -12), 2, MH - 3) };
  // default orders: hold where they stand, facing the enemy
  for (let ft = 0; ft < K.fts; ft++) {
    const mem = tg.members.filter(u => u.ft === ft && u.st === ST_ALIVE);
    if (!mem.length) continue;
    const cx = sumOf(mem, u => u.x) / mem.length, cy = sumOf(mem, u => u.y) / mem.length;
    tg.ftOrd[ft] = { type: 'hold', x: cx, y: cy, t: 0, flow: null };
    for (const u of mem) { u.tx = u.x; u.ty = u.y; }
  }
}

function coolBattle(b, ending) {
  const tac = b.tac; if (!tac) return;
  if (PLC.ride) { const u = pcUnit(tac); if (u) pcDismount(tac, u, true); }
  syncAbstract(tac, true);
  if (ending) veteransAfterFight(tac);
  const snap = { t: W.t, groups: {}, lanes: b.lanes.map(l => l.p), mw: MW };
  for (const tg of tac.groups.values()) {
    snap.groups[tg.id] = tg.members.filter(u => u.st === ST_ALIVE || u.st === ST_GONE).map(u => ({ x: u.x, y: u.y, hp: u.hp / u.maxHp, mor: u.mor, ft: u.ft, nm: u.nm, k: u.k, pc: !!u.pc }));
    tg.ag.offmap = tg.offmap && !tg.reserve;   // (reserves still fight in the statistical battle)
  }
  b.snap = ending ? null : snap;
  b.relayAlive = tac.relays.some(r => r.st === ST_ALIVE);
  b.cpAlive = tac.cps.some(r => r.st === ST_ALIVE);
  // keep what the debrief needs: why hits landed, bolts deflected
  if (tac.why) { b.why = b.why || { REP: whyZero(), CIS: whyZero() }; for (const s of SIDES) for (const k in tac.why[s]) b.why[s][k] += tac.why[s][k]; }
  b.deflected = (b.deflected || 0) + (tac.stats.deflected || 0);
  if (tac.credit) { b.credit = b.credit || { REP: {}, CIS: {} }; for (const s of SIDES) for (const k in tac.credit[s]) b.credit[s][k] = (b.credit[s][k] || 0) + tac.credit[s][k]; }
  if (tac.stats.airDown) { b.airDown = b.airDown || { REP: 0, CIS: 0 }; for (const s of SIDES) b.airDown[s] += tac.stats.airDown[s]; }
  b.hotTime = (b.hotTime || 0) + tac.t;
  b.hot = false; b.tac = null; if (b.mapCache) b.mapCache.smoke = null;
  if (W.hotBattleId === b.id) W.hotBattleId = null;
}

function reheatShift(b) {
  // the statistical model may have moved fronts since the snapshot: shift units with their lane
  if (!b.snap) return;
  for (const gid in b.snap.groups) {
    const g = findGroup(+gid); if (!g) continue;
    const co = findCompany(g.coId); if (!co) continue;
    const l = co.lane, dp = b.lanes[l].p - (b.snap.lanes[l] || b.lanes[l].p);
    if (Math.abs(dp) < 0.01) continue;
    for (const s of b.snap.groups[gid]) s.y = clamp(s.y - dp * (MH - 1), 1, MH - 2);
  }
}

function syncAbstract(tac, full) {
  // live strengths flow up to the rest of the war every couple of seconds
  for (const tg of tac.groups.values()) {
    const alive = tg.members.filter(u => u.st === ST_ALIVE || u.st === ST_GONE);
    tg.ag.strength = Math.min(tg.ag.max || 1e9, alive.length * (tg.scale || 1));
    if (alive.length) tg.ag.hpFrac = sumOf(alive, u => u.hp / u.maxHp) / alive.length;
    if (tg.side === REP && GK[tg.kind].inf && alive.length) tg.ag.morale = sumOf(alive, u => u.mor) / alive.length / 100;
  }
  for (const tco of tac.cos.values()) { const gs = tco.ac.groups.filter(g => g.strength > 0); if (gs.length) tco.ac.morale = sumOf(gs, g => g.morale) / gs.length; const am = ammoMul(tco.bn); for (const tg of tco.groups) for (const m of tg.members) m.ammo = am; }
  computeFronts(tac);
  for (const o of tac.objs) if (o.ref && o.kind === 'cp') o.ref.owner = o.owner;
  tac.b.relayAlive = tac.relays.some(r => r.st === ST_ALIVE);
}

function tacWorks(tac) {
  const b = tac.b, n = W.nodes[b.nodeId], def = b.defender, map = tac.map;
  tac.mines = new Map();
  if (n.mines && n.minesBy === def) {
    const u0 = def === CIS ? 0.6 : 0.4;
    for (let i = 0; i < n.mines * 7; i++) { const x = (rand() * (MW - 8) + 4) | 0, y = uToY(u0 + (rand() - 0.5) * 0.12) | 0; const ti = tIdx(x, y); if (map.pass[ti]) tac.mines.set(ti, def); }
  }
  if (n.barricades && !b.barricaded) {
    b.barricaded = true;
    for (const o of tac.objs) {
      if (o.kind !== 'cp' || (def === CIS ? yToU(o.y) < 0.5 : yToU(o.y) > 0.5)) continue;
      for (let k = 0; k < n.barricades; k++) {
        const fy = o.y + (def === CIS ? 4 + k * 2 : -4 - k * 2), fx = o.x + (rand() - 0.5) * 6;
        for (let j = -1; j <= 1; j++) { const x = clamp(Math.round(fx + j * 1.5), 1, MW - 2), y = clamp(Math.round(fy), 1, MH - 2), i = tIdx(x, y); if (map.pass[i] && !map.ob[i] && !tac.objs.some(q => Math.hypot(q.x - x, q.y - y) < 2)) map.ob[i] = OB_BARR; }
      }
    }
    recomputeMap(map); mapChanged(map, 0, 0, MW - 1, MH - 1);
  }
}
function tacRemoveBattalion(tac, bn) {
  for (const c of bn.companies) {
    const tco = tac.cos.get(c.id); if (!tco) continue;
    for (const tg of tco.groups) {
      const alive = tg.members.filter(u => u.st === ST_ALIVE || u.st === ST_GONE);
      tg.ag.strength = alive.length;
      for (const u of tg.members) if (u.st === ST_ALIVE) u.st = ST_GONE;
      tac.groups.delete(tg.id);
    }
    tac.cos.delete(c.id);
  }
  tac.units = tac.units.filter(u => !(u.g && u.g.co && u.g.co.bn === bn));
}
function tacWithdrawBattalion(tac, bn) {
  for (const c of bn.companies) {
    const tco = tac.cos.get(c.id); if (!tco) continue;
    for (const tg of tco.groups) { tg.leaving = true; setGroupOrder(tac, tg, 'retreat', tg.co.side === REP ? laneCX(c.lane) : laneCX(c.lane), tg.side === REP ? MH - 1 : 0); }
  }
  bn.withdrawT = tac.t;
  logEvent(bn.side, 3, `${bn.name} is withdrawing from ${tac.b.name}.`, { ceil: 5 });
}
function checkWithdrawals(tac) {
  for (const s of SIDES) for (const bn of battleBns(tac.b, s)) {
    if (!bn.pendingMove) continue;
    let left = 0, total = 0;
    for (const c of bn.companies) { const tco = tac.cos.get(c.id); if (!tco) continue; for (const tg of tco.groups) for (const u of tg.members) if (u.st === ST_ALIVE) { total++; if ((s === REP && u.y > MH - 3) || (s === CIS && u.y < 2)) { u.st = ST_GONE; left++; } } }
    if (total === 0 || tac.t - bn.withdrawT > 35) {
      const target = bn.pendingMove.target; bn.pendingMove = null;
      tacRemoveBattalion(tac, bn);
      bn.status = 'idle';
      orderBattalionMove(bn, target, true);
    }
  }
}

// ---------------------------------------------------------------------------
// Main tactical step
// ---------------------------------------------------------------------------
function tacticalStep(tac, dt) {
  tac.t += dt;
  if (PLC.tacId === tac.uid) PLC.tacT = tac.t;   // (the player's own timers keep pace with this battle's clock)
  tac.flowBudget = 3;
  rebuildCells(tac);
  if (tEvery(tac, 'vis', 0.6, dt)) { for (const s of SIDES) computeVis(tac, s); }
  if (PLC.ref && PLC.ref.st === ST_ALIVE && tEvery(tac, 'pcvis', 0.25, dt) && tac.units.includes(PLC.ref)) pcVisTick(tac, PLC.ref);
  if (tEvery(tac, 'sig', 1, dt)) { tac.globalSig = planetSignal(tac.b.planetId); for (const u of tac.units) if (u.T.droid && u.st === ST_ALIVE) updateSignal(tac, u); }
  const doMorale = tEvery(tac, 'mor', 0.5, dt);
  const units = tac.units;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.st !== ST_ALIVE) continue;
    if (u.T.struct) { u.px = u.x; u.py = u.y; continue; }
    if (u.stunUntil > tac.t) { u.px = u.x; u.py = u.y; u.mv = 0; continue; }
    if (u.k === 'dk' && u.dep && u.sh < u.T.shield && tac.t - (u.shT || 0) > 3 && !(u.shOff > tac.t)) u.sh = Math.min(u.T.shield, u.sh + 30 * dt);   // (fried by an ion blast: no shield for a while)
    // suppression decay: faster in cover, while returning fire, near a leader, when rallied or in smoke
    if (u.sup > 0) {
      if (u.T.droid) u.sup = Math.max(0, u.sup - dt * (u.k === 'b1' || u.k === 'oom' ? SUP.b1Decay : SUP.droidDecay));
      else u.sup = Math.max(0, u.sup - dt * (SUP.decay + (u.cov > 0.3 ? SUP.coverDecay : 0) + (u.firedT !== undefined && tac.t - u.firedT < 1.6 ? SUP.fireDecay : 0) + (u.aura > tac.t ? SUP.leaderDecay : 0) + (u.rallyT > tac.t ? SUP.rallyDecay : 0) + (u.inSmoke ? SUP.smokeDecay : 0)));
    }
    if (doMorale && u.side === REP && u.T.inf) moraleTick(tac, u, 0.5);
    if (u.T.hero) heroTick(tac, u, dt);
    if (u.jump) { jetTick(tac, u); continue; }
    if (u.pc && pcControlled()) { pcTick(tac, u, dt); continue; }
    unitOrders(tac, u);
    moveUnit(tac, u, dt);
    u.acq -= dt;
    if (u.acq <= 0) {
      const slow = u.T.droid ? (u.sig >= 0.5 ? 1 : u.sig >= 0.25 ? 1.8 : 3.5) : 1;
      u.acq = rrange(0.45, 0.75) * slow;
      u.tgt = acquireTarget(tac, u, u.T.w);
      if (u.T.w2) u.tgt2 = acquireTarget(tac, u, u.T.w2);
    }
    weaponTick(tac, u, dt, false);
    if (u.T.w2) weaponTick(tac, u, dt, true);
  }
  if (tEvery(tac, 'sep', 0.3, dt)) separate(tac);
  if (tEvery(tac, 'aura', 1, dt)) { auraTick(tac); smokeTick(tac); }
  if (tEvery(tac, 'rout', 2, dt)) routCheck(tac);
  if (tEvery(tac, 'reserve', 3, dt)) feedReserves(tac);
  if (tEvery(tac, 'support', 0.5, dt)) supportTick(tac, 0.5);
  if (tEvery(tac, 'mark', 1, dt)) { markTick(tac); stealthAI(tac); flamerTick(tac); infilTick(tac); if (tac.strikeRep && tac.strikeRep.length) strikeReports(tac); }
  // AI layers (skipped where the player holds that level)
  for (const tg of tac.groups.values()) { tg.aiT -= dt; if (tg.aiT <= 0) { tg.aiT = tg.side === REP ? 1 : 1.5; groupAI(tac, tg); } }
  for (const tco of tac.cos.values()) { tco.aiT -= dt; if (tco.aiT <= 0) { tco.aiT = 3; companyAI(tac, tco); } }
  for (const s of SIDES) { const S = tac.side[s]; S.aiT = (S.aiT || 0) - dt; if (S.aiT <= 0) { S.aiT = 4; if (!playerHolds(s, 3, tac.b.id)) battalionAIHot(tac, s); } }
  pendingTick(tac, dt);
  mortarTick(tac, dt);
  surpriseTick(tac, dt);
  chargeTick(tac);
  airTick(tac, dt);
  tacAirTick(tac, dt);
  if (tEvery(tac, 'obj', 0.5, dt)) objectivesTick(tac, 0.5);
  if (tEvery(tac, 'sync', 2, dt)) { syncAbstract(tac, false); checkWithdrawals(tac); if (tac.b.status === 'active') checkBattleEnd(tac.b); }
  if (tEvery(tac, 'compact', 5, dt)) compactTac(tac);
  if (tEvery(tac, 'rec', REC.every, dt)) {
    if (tac.hlLater && tac.hlLater.length) for (let i = 0; i < tac.hlLater.length; i++) if (tac.t >= tac.hlLater[i].at) { const h = tac.hlLater.splice(i--, 1)[0]; highlight(tac, h.x, h.y, h.score, h.label); }
    recTick(tac);
  }
  if (W.mode === 'last' && typeof lastStandTick === 'function') lastStandTick(tac, dt);
  fxTick(tac, dt);
}

function compactTac(tac) {
  const now = tac.t;
  tac.units = tac.units.filter(u => u.st === ST_ALIVE || u.st === ST_GONE || (now - (u.deadT || now)) < 45);
  for (const tg of tac.groups.values()) tg.members = tg.members.filter(u => u.st === ST_ALIVE || u.st === ST_GONE || (now - (u.deadT || now)) < 45);
  if (tac.flow.size > 70) { const arr = [...tac.flow.values()].sort((a, b) => a.used - b.used); for (const f of arr.slice(0, arr.length - 50)) tac.flow.delete(f.key); }
}

function separate(tac) {
  // soft personal space: units drift apart instead of stacking on one tile
  const map = tac.map;
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE || u.T.struct || (u.pc && pcControlled())) continue;
    const r = u.T.veh ? 1.8 : u.T.droid ? 1.15 : 0.9;
    let px = 0, py = 0, n = 0;
    for (const v of unitsNear(tac, u.side, u.x, u.y, r, _near)) {
      if (v === u) continue;
      let dx = u.x - v.x, dy = u.y - v.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 0.01) { dx = rand() - 0.5; dy = rand() - 0.5; d = 0.1; }
      const push = (r - d) / r;
      px += dx / d * push; py += dy / d * push; n++;
    }
    if (!n) continue;
    const l = Math.sqrt(px * px + py * py) || 1, m = Math.min(0.22, l * 0.12);
    const nx = clamp(u.x + px / l * m, 0.05, MW - 0.05), ny = clamp(u.y + py / l * m, 0.05, MH - 0.05);
    const ti = tIdx(u.x | 0, u.y | 0), ni = tIdx(nx | 0, ny | 0);
    if (ni === ti || stepOK(map, ti, ni)) { u.x = nx; u.y = ny; if (!u.mv) { u.tx += px / l * m; u.ty += py / l * m; } }
  }
}

function rebuildCells(tac) {
  for (const s of SIDES) for (const c of tac.cells[s]) c.length = 0;
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE) continue;
    const c = clamp((u.y / CELL) | 0, 0, CH - 1) * CW + clamp((u.x / CELL) | 0, 0, CW - 1);
    tac.cells[u.side][c].push(u);
  }
}
function unitsNear(tac, side, x, y, r, out) {
  out = out || []; out.length = 0;
  const c0 = clamp(((x - r) / CELL) | 0, 0, CW - 1), c1 = clamp(((x + r) / CELL) | 0, 0, CW - 1);
  const r0 = clamp(((y - r) / CELL) | 0, 0, CH - 1), r1 = clamp(((y + r) / CELL) | 0, 0, CH - 1);
  const r2 = r * r, cells = tac.cells[side];
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) for (const u of cells[cy * CW + cx]) { const dx = u.x - x, dy = u.y - y; if (dx * dx + dy * dy <= r2 && u.st === ST_ALIVE) out.push(u); }
  return out;
}
const _near = [];

// ---------------------------------------------------------------------------
// Line of sight and visibility
// ---------------------------------------------------------------------------
function groundH(map, x, y) { return map.h[tIdx(clamp(x | 0, 0, MW - 1), clamp(y | 0, 0, MH - 1))]; }
function eyeZ(u, map) { return groundH(map, u.x, u.y) + (u.T.veh ? 1.6 : u.T.struct ? 1.4 : 0.85); }
function los(map, ax, ay, az, bx, by, bz, thru) {   // (thru: droid sensors see through smoke)
  const dx = bx - ax, dy = by - ay, d = Math.sqrt(dx * dx + dy * dy);
  const n = Math.ceil(d * 1.5);
  if (n <= 1) return true;
  const ex = bx | 0, ey = by | 0, sx = ax | 0, sy = ay | 0;
  for (let k = 1; k < n; k++) {
    const f = k / n, x = (ax + dx * f) | 0, y = (ay + dy * f) | 0;
    if ((x === sx && y === sy) || (x === ex && y === ey)) continue;
    const i = y * MW + x, z = az + (bz - az) * f;
    if (!thru && map.smoke && map.smoke[i]) return false;
    const P = OBP[map.ob[i]];
    const top = map.h[i] + (P.los ? P.h : 0);
    if (top > z) return false;
  }
  return true;
}
function unitLOS(tac, a, b) { return los(tac.map, a.x, a.y, eyeZ(a, tac.map), b.x, b.y, groundH(tac.map, b.x, b.y) + (b.T.veh ? 1.2 : b.T.struct ? 1.2 : 0.6), droidEyes(a)); }
function droidEyes(u) { return u.side === CIS && !u.T.hero; }   // droid sensors see through smoke

// a sniper who stops and puts an eye to the scope sees a good deal farther
const SCOPE = 1.3;
function scoped(u) { return u.T.cls === 'sniper' && !u.mv && !u.jump; }
// the enemy flamethrowers each side knows about (refreshed every second)
const FLAME_KEEP = 9;
function flamerTick(tac) {
  const F = tac.flamers || (tac.flamers = { REP: [], CIS: [] }), H = tac.heroSeen || (tac.heroSeen = { REP: [], CIS: [] });
  for (const side of SIDES) {
    F[side].length = 0; H[side].length = 0;
    for (const e of tac.spotted[side]) { if (e.st !== ST_ALIVE) continue; if (WPN[e.T.w] && WPN[e.T.w].flame) F[side].push(e); if (e.T.hero) H[side].push(e); }
  }
}
// an enemy Jedi or acolyte close by: troops with any sense keep out of reach of the blade and shoot it together
const HERO_KEEP = 7.5;
function heroNear(tac, side, x, y, r) {
  const H = tac.heroSeen && tac.heroSeen[side]; if (!H) return null;
  for (const h of H) if (h.st === ST_ALIVE && Math.abs(h.x - x) < r && Math.abs(h.y - y) < r && Math.hypot(h.x - x, h.y - y) < r) return h;
  return null;
}
function flamerNear(tac, side, x, y, r) {
  for (const f of tac.flamers[side]) if (f.st === ST_ALIVE && Math.abs(f.x - x) < r && Math.abs(f.y - y) < r && Math.hypot(f.x - x, f.y - y) < r) return f;
  return null;
}
function computeVis(tac, side) {
  const vis = tac.vis[side], map = tac.map;
  tac.visVer = (tac.visVer || 0) + 1;
  for (let i = 0; i < MN; i++) if (vis[i] === 2) vis[i] = 1;
  const done = new Set();
  const observe = (u) => {
    const sc = scoped(u), key = ((u.x / 3) | 0) + ((u.y / 3) | 0) * 100 + (sc ? 1e5 : 0);
    if (done.has(key)) return; done.add(key);
    viewshed(map, vis, u.x, u.y, eyeZ(u, map), u.T.sight * (sc ? SCOPE : 1) * sightMul(W.t, tac.b.planetId), droidEyes(u));
  };
  for (const tg of tac.groups.values()) {
    if (tg.side !== side || tg.offmap) continue;
    const seenFt = new Set();
    for (const u of tg.members) if (u.st === ST_ALIVE && !seenFt.has(u.ft)) { seenFt.add(u.ft); observe(u); }
  }
  for (const u of tac.units) if (u.side === side && u.st === ST_ALIVE && (u.T.struct || u.T.veh)) observe(u);
  if (tac.flares && tac.flares.length) flareVis(tac, side);
  for (const u of tac.units) if (u.side === side && u.st === ST_ALIVE && u.T.force) forceSense(tac, u, vis);
  // spotted enemy lists
  const foe = enemyOf(side), sp = tac.spotted[side]; sp.length = 0;
  for (const c of tac.scells[side]) c.length = 0;
  const memo = tac.lastSeen[side];
  for (const u of tac.units) {
    if (u.side !== foe || u.st !== ST_ALIVE) continue;
    if (u.disg && side === REP) continue;   // (a droid in clone armour: just another trooper, as far as the clones can tell)
    if (vis[tIdx(u.x | 0, u.y | 0)] === 2) {
      if (u.T.stealth && !detects(tac, side, u)) { u.hid |= HIDBIT[side]; continue; }
      u.hid &= ~HIDBIT[side];
      sp.push(u);
      tac.scells[side][clamp((u.y / CELL) | 0, 0, CH - 1) * CW + clamp((u.x / CELL) | 0, 0, CW - 1)].push(u);
      memo.set(u.id, { x: u.x, y: u.y, k: u.k, t: tac.t, id: u.id });
    }
  }
  if (memo.size > 3000) { for (const [id, m] of memo) if (tac.t - m.t > 30) memo.delete(id); }
  const hist = tac.spotHist[side];
  hist.push({ t: tac.t, list: sp.map(u => ({ id: u.id, k: u.k, x: u.x, y: u.y, hp: u.hp / u.maxHp, side: u.side, sig: u.sig, dep: u.dep })) });
  if (hist.length > 10) hist.shift();
}
// a Jedi (or a Sith) feels the enemies close around him through walls, smoke and the dark
function forceSense(tac, u, vis) {
  for (const e of unitsNear(tac, enemyOf(u.side), u.x, u.y, u.T.force, [])) if (!e.T.struct) vis[tIdx(e.x | 0, e.y | 0)] = 2;
}
function viewshed(map, vis, ox, oy, oz, R, thru) {
  const rays = Math.ceil(R * 6);
  vis[tIdx(ox | 0, oy | 0)] = 2;
  for (let k = 0; k < rays; k++) {
    const a = k / rays * TAU, dx = Math.cos(a), dy = Math.sin(a);
    let maxS = -1e9, px = -1, py = -1;
    for (let s = 1; s <= R; s += 0.7) {
      const x = (ox + dx * s) | 0, y = (oy + dy * s) | 0;
      if (x < 0 || y < 0 || x >= MW || y >= MH) break;
      if (x === px && y === py) continue; px = x; py = y;
      const i = y * MW + x, g = map.h[i];
      const sl = (g + 0.6 - oz) / s;
      if (sl >= maxS) vis[i] = 2;
      const P = OBP[map.ob[i]];
      const top = g + (P.los ? P.h : 0) + (P.conceal || 0) + (!thru && map.smoke && map.smoke[i] ? 6 : 0);
      const bs = (top - oz) / s;
      if (bs > maxS) maxS = bs;
    }
  }
}
function spottedBy(tac, side, u) { return tac.vis[side][tIdx(u.x | 0, u.y | 0)] === 2 && !(u.T.stealth && (u.hid & HIDBIT[side])); }
// ---- stealth: scouts and commando droids are only spotted from close by ----
const HIDBIT = { REP: 1, CIS: 2 };
const _stNear = [];
function stealthRange(tac, u) {
  const i = tIdx(u.x | 0, u.y | 0), P = OBP[tac.map.ob[i]];
  let r = 26 * u.T.stealth;
  if (!u.mv) r *= 0.7;                                      // holding still
  if (P.conceal || tac.map.scov[i] > 0.3 || u.inSmoke) r *= 0.7;   // in brush, a trench, rubble or smoke
  if (tac.t - u.firedT < 1.5) r *= 2;                        // a muzzle flash gives you away
  if (u.abilT > tac.t) r *= 0.4;                             // cloaked
  return r;
}
function detects(tac, side, u) {
  const r = stealthRange(tac, u);
  for (const v of unitsNear(tac, side, u.x, u.y, r, _stNear)) if (v.st === ST_ALIVE && !v.T.struct) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Signal and morale
// ---------------------------------------------------------------------------
function updateSignal(tac, u) {
  if (u.side === REP) { u.sig = 1; return; }   // (reprogrammed: they answer to no relay)
  let s = tac.globalSig;
  for (const r of tac.relays) if (r.st === ST_ALIVE && Math.abs(r.x - u.x) + Math.abs(r.y - u.y) < 52 && Math.hypot(r.x - u.x, r.y - u.y) < UT.relay.relay) { s = 1; break; }
  if (s < 0.75) {
    const g = u.g;
    if (g) for (const m of g.members) if (m.k === 'oom' && m.st === ST_ALIVE && Math.hypot(m.x - u.x, m.y - u.y) < UT.oom.relay) { s = Math.max(s, 0.75); break; }
    if (s < 0.75) for (const m of unitsNear(tac, CIS, u.x, u.y, UT.oom.relay, _near)) if (m.k === 'oom') { s = 0.75; break; }
  }
  if (s < 0.9) for (const m of unitsNear(tac, CIS, u.x, u.y, UT.tactical.relay, _near)) if (m.k === 'tactical' && m.st === ST_ALIVE) { s = Math.max(s, 0.9); break; }
  if (u.k === 'oom') s = Math.max(s, 0.75);
  u.sig = s;
  const eff = u.T.sigRes ? s * 1.8 : s;
  if (eff < 0.15) { u.sigLow += 1; if (u.sigLow > 30 && rand() < 0.012) { u.st = ST_OFF; u.deadT = tac.t; u.hp = 0; W.stats.CIS[u.T.veh ? 'vehLost' : 'infLost'] += (u.g && u.g.scale) || 1; tac.b.losses.CIS += (u.g && u.g.scale) || 1; } }
  else u.sigLow = 0;
}
function sigAcc(u) { if (!u.T.droid) return 1; const s = u.T.sigRes ? Math.min(1, u.sig * 1.8) : u.sig; return s >= 0.5 ? 1 : s >= 0.25 ? 0.65 : 0.45; }

function moraleTick(tac, u, dt) {
  const g = u.g;
  let leader = false;
  if (g) for (const m of g.members) if (m.T.leader && m.st === ST_ALIVE && m !== u && Math.abs(m.x - u.x) + Math.abs(m.y - u.y) < 14) { leader = true; break; }
  if (u.T.leader) leader = true;
  const rec = (u.sup < 0.4 ? 0.9 : u.sup < SUP.smallCap ? 0.35 : 0) + (leader ? 0.5 : 0) + (u.aura > tac.t ? 0.6 : 0) + (u.cov > 0.3 ? 0.3 : 0) + (u.rallyT > tac.t ? 2.5 : 0) + (g && g.offmap ? 4 : 0);
  const drain = u.sup > SUP.smallCap ? (u.sup - SUP.smallCap) * 3.5 : 0;
  u.mor = clamp(u.mor + (rec - drain) * dt * 2, 0, 92);
  if (!u.brk && u.mor < 16) u.brk = 1;
  else if (u.brk && u.mor > 48) u.brk = 0;
}

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------
function nearestPassable(map, x, y) {
  for (let r = 0; r < 14; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const xx = x + dx, yy = y + dy;
    if (inMap(xx, yy) && map.pass[tIdx(xx, yy)]) return [xx, yy];
  }
  return [x, y];
}
const _heap = new FHeap(16384);
const N8OFF = N8.map(([dx, dy]) => dy * MW + dx);
function moveMasks(map) {
  // per tile: bitmask of the 8 moves that are legal (passable, walkable slope, no corner cutting) + edge costs
  if (map.masks && map.masksVer === map.ver) return map;
  const m = new Uint8Array(MN), ec = new Float32Array(MN * 8);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x; if (!map.pass[i]) continue;
    let bits = 0;
    for (let k = 0; k < 8; k++) {
      const xx = x + N8[k][0], yy = y + N8[k][1];
      if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      const j = yy * MW + xx;
      if (!map.pass[j] || Math.abs(map.h[i] - map.h[j]) > 1) continue;
      if (k >= 4) { const a1 = y * MW + xx, a2 = yy * MW + x; if (!map.pass[a1] || !map.pass[a2] || Math.abs(map.h[i] - map.h[a1]) > 1 || Math.abs(map.h[i] - map.h[a2]) > 1) continue; }
      bits |= 1 << k;
      ec[i * 8 + k] = (k >= 4 ? 1.414 : 1) * ((map.cost[i] + map.cost[j]) * 0.5 + Math.abs(map.h[i] - map.h[j]) * 0.4);
    }
    m[i] = bits;
  }
  map.masks = m; map.ecost = ec; map.masksVer = map.ver;
  return map;
}
function dijkstra(map, goal) {
  moveMasks(map);
  const M = map.masks, EC = map.ecost;
  const dist = new Float64Array(MN).fill(1e9);
  dist[goal] = 0; _heap.clear(); _heap.push(0, goal);
  while (_heap.n) {
    const i = _heap.pop(), d = _heap.lastP;
    if (d > dist[i]) continue;
    const bits = M[i];
    for (let k = 0; k < 8; k++) {
      if (!(bits & (1 << k))) continue;
      const j = i + N8OFF[k], nd = d + EC[i * 8 + k];
      if (nd < dist[j]) { dist[j] = nd; _heap.push(nd, j); }
    }
  }
  return dist;
}
function getFlow(tac, x, y) {
  let cx = clamp(Math.round(x), 0, MW - 1), cy = clamp(Math.round(y), 0, MH - 1);
  if (!tac.map.pass[tIdx(cx, cy)]) [cx, cy] = nearestPassable(tac.map, cx, cy);
  const key = tIdx(cx, cy);
  let f = tac.flow.get(key);
  if (f) { f.used = tac.t; return f; }
  if (tac.flowBudget <= 0) return null;
  tac.flowBudget--;
  f = { key, x: cx, y: cy, dist: dijkstra(tac.map, key), used: tac.t };
  tac.flow.set(key, f);
  return f;
}

function moveUnit(tac, u, dt) {
  u.px = u.x; u.py = u.y;
  const T = u.T;
  if (!T.spd) return;
  const o = u.g && u.g.ftOrd[u.ft];
  const retreating = u.brk || (o && o.type === 'retreat');
  if (u.k === 'dk') {
    if (u.tgt && !retreating) { u.dep = 1; u.mv = 0; return; } // stop and deploy the shield to fight
    if (u.dep) { u.dep = 0; u.depT = tac.t + 0.9; }
    if (u.depT && tac.t < u.depT) { u.mv = 0; return; }
  }
  if (T.deploy && u.tgt && u.tgt.st === ST_ALIVE && !retreating && !u.dodge) { u.mv = 0; return; }   // plant the third leg and fire
  let tx = u.tx, ty = u.ty, crawl = 1;
  if (u.dodge) { if (u.dodge.until > tac.t && Math.hypot(u.dodge.x - u.x, u.dodge.y - u.y) > 0.3) { tx = u.dodge.x; ty = u.dodge.y; crawl = 1.15; } else u.dodge = null; }
  // don't walk into a known flamethrower's reach: stop short (or back off) and shoot it instead
  if (!u.dodge && !retreating && !u.pc && T.inf && !T.hero && !(WPN[T.w] && WPN[T.w].flame) && tac.flamers) {
    const f = flamerNear(tac, u.side, tx, ty, FLAME_KEEP);
    if (f) { let fx = tx - f.x, fy = ty - f.y, fd = Math.hypot(fx, fy); if (fd < 1) { fx = u.x - f.x; fy = u.y - f.y; fd = Math.hypot(fx, fy) || 1; } tx = f.x + fx / fd * FLAME_KEEP; ty = f.y + fy / fd * FLAME_KEEP; }
  }
  if (!u.dodge && !retreating && !u.pc && T.inf && !T.hero && u.k !== 'b1' && u.k !== 'oom') {
    const h = heroNear(tac, u.side, tx, ty, HERO_KEEP);
    if (h) { let fx = tx - h.x, fy = ty - h.y, fd = Math.hypot(fx, fy); if (fd < 1) { fx = u.x - h.x; fy = u.y - h.y; fd = Math.hypot(fx, fy) || 1; } tx = h.x + fx / fd * HERO_KEEP; ty = h.y + fy / fd * HERO_KEEP; }
  }
  // a soldier doesn't walk past an enemy he can see, or right up to one he isn't assaulting: he stops short of the
  // first one lying across his way and fights it out there (broken and retreating troops still run for it)
  let blocked = false;
  if (!u.dodge && !retreating && !u.pc && !u.task && !T.hero && !T.air && !u.jump && !u.disg && (T.inf || T.veh)) {
    if (!(u.blkT > tac.t) || u.blkTx !== tx || u.blkTy !== ty) { u.blkT = tac.t + 0.3; u.blkTx = tx; u.blkTy = ty; u.blk = foeAcross(tac, u, tx, ty, o); }
    if (u.blk) { tx = u.blk.x; ty = u.blk.y; blocked = true; }
  }
  if (u.side === REP && u.sup > SUP.pinned && !retreating && !u.T.hero && !u.dodge) { // pinned: only a short crawl to cover
    if (Math.hypot(tx - u.x, ty - u.y) > 4) { u.mv = 0; return; }
    crawl = 0.35;
  }
  if (u.k === 'b1' && u.sup > SUP.b1Halt && !retreating && !u.dodge) { u.mv = 0; return; } // B1s under heavy fire stop and shoot back
  if (u.brk && u.g && u.g.rally) { tx = u.g.rally.x; ty = u.g.rally.y; }
  const dx = tx - u.x, dy = ty - u.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.2) { u.mv = 0; if (u.k === 'dk' && !u.dep && u.tgt) u.dep = 1; return; }
  if (T.jump && !retreating && tac.t > u.jumpT && u.sup < 0.6 && ((d > 9 && o && (o.type === 'assault' || o.type === 'move')) || u.stuck > 6) && jetSafe(tac, u, tx, ty) && jetStart(tac, u, tx, ty)) return;
  let spd = T.spd * (1 - 0.5 * u.sup) * crawl;
  if (T.droid) { const s = T.sigRes ? Math.min(1, u.sig * 1.8) : u.sig; spd *= s >= 0.5 ? 1 : s >= 0.25 ? 0.65 : 0; }
  if (u.k === 'b1' && u.tgt && o && o.type !== 'move' && o.type !== 'retreat' && !u.brk && !u.dodge) spd *= o.type === 'assault' ? 0.3 : 0.15;   // B1s stand and shoot, edging forward
  const ti = tIdx(u.x | 0, u.y | 0);
  spd /= tac.map.cost[ti];
  const step = spd * dt;
  if (step <= 0) { u.mv = 0; return; }
  // which way: straight to the spot when the way is clear, else along a path to it (04_nav)
  const dir = navSteer(tac, u, tx, ty, d, o);
  if (!dir) { u.mv = 0; return; }
  const vx = dir[0], vy = dir[1], vl = 1;
  const s = Math.min(step, d);
  let nx = u.x + vx / vl * s, ny = u.y + vy / vl * s;
  nx = clamp(nx, 0.05, MW - 0.05); ny = clamp(ny, 0.05, MH - 0.05);
  const ni = tIdx(nx | 0, ny | 0);
  if (ni !== ti && !stepOK(tac.map, ti, ni)) {
    // slide along obstacles
    const ax = clamp(u.x + vx / vl * s, 0.05, MW - 0.05), ai = tIdx(ax | 0, u.y | 0);
    const ay = clamp(u.y + vy / vl * s, 0.05, MH - 0.05), aj = tIdx(u.x | 0, ay | 0);
    if (ai === ti || stepOK(tac.map, ti, ai)) { nx = ax; ny = u.y; }
    else if (aj === ti || stepOK(tac.map, ti, aj)) { nx = u.x; ny = ay; }
    else { u.stuck = (u.stuck || 0) + 1; if (u.stuck > 25) { const p = nearestPassable(tac.map, Math.round(tx), Math.round(ty)); u.tx = p[0] + 0.5; u.ty = p[1] + 0.5; u.stuck = 0; } u.mv = 0; return; }
  }
  // (walking only when he really gets somewhere: no marching on the spot against a wall)
  const moved = Math.abs(nx - u.x) + Math.abs(ny - u.y);
  u.x = nx; u.y = ny; u.mv = moved > step * 0.25 ? 1 : 0;
  if (ni !== ti && tac.mines.size) { const m = tac.mines.get(ni); if (m && m !== u.side && !u.T.struct) { tac.mines.delete(ni); explode(tac, nx, ny, 1.4, 110, 0.7, null, null, null, { side: m, atDmg: 600, credit: 'mines' }); } }
}

// where a soldier heading for (tx, ty) should stop instead, or null: short of the nearest enemy his side can see that
// lies across his way (he'd go past it within a few tiles) or that his spot is right up against. How far short
// depends on what he's doing: an assault closes to point-blank, a move or a hold keeps its distance and fights.
const BLOCK = { lat: 3.5, latVeh: 5, assault: 3, blade: 1, move: 8, hold: 6, veh: 3, reach: 18 };
function foeAcross(tac, u, tx, ty, o) {
  const dx = tx - u.x, dy = ty - u.y, L = Math.hypot(dx, dy);
  if (L < 1.2) return null;
  const veh = !!u.T.veh, ux = dx / L, uy = dy / L, ty0 = o ? o.type : 'move', Wp = WPN[u.T.w];
  let s = (ty0 === 'assault' ? (u.T.w2 === 'vibro' ? BLOCK.blade : BLOCK.assault) : ty0 === 'move' ? BLOCK.move : BLOCK.hold) + (veh ? BLOCK.veh : 0);
  if (Wp && Wp.rng < 12) s = Math.min(s, Wp.rng * 0.7);   // (a flamethrower has to get in close to do anything)
  const W = veh ? BLOCK.latVeh : BLOCK.lat, R = Math.min(L + s, BLOCK.reach), cells = tac.scells[u.side];
  if (!cells) return null;
  const c0 = clamp(((u.x - R) / CELL) | 0, 0, CW - 1), c1 = clamp(((u.x + R) / CELL) | 0, 0, CW - 1);
  const r0 = clamp(((u.y - R) / CELL) | 0, 0, CH - 1), r1 = clamp(((u.y + R) / CELL) | 0, 0, CH - 1);
  let best = L;
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) for (const e of cells[cy * CW + cx]) {
    if (e.st !== ST_ALIVE || e.T.air || e.jump || (e.T.struct && !e.T.w)) continue;
    const ex = e.x - u.x, ey = e.y - u.y, along = ex * ux + ey * uy;
    if (along < 0.5 || along > R) continue;
    const lat = Math.abs(ex * uy - ey * ux);
    let stop = L;
    if (along < L - 0.5 && lat < W) stop = along - s;   // his spot lies beyond it: he'd go right past it
    else if (lat < s) {                               // his spot is up against it: stop where he'd come within s
      const now = Math.hypot(ex, ey), there = Math.hypot(tx - e.x, ty - e.y);
      if (there < s) stop = now > s ? along - Math.sqrt(s * s - lat * lat) : there < now - 1 ? 0 : L;
    }
    if (stop < best) best = stop;
  }
  if (best >= L - 0.05) return null;
  best = Math.max(0, best);
  return { x: u.x + ux * best, y: u.y + uy * best };
}

// unit-level response to its fireteam order
function unitOrders(tac, u) {
  if (u.task) { u.tx = u.task.e.x + 0.5; u.ty = u.task.e.y + 0.3; u.cov = 0; return; }
  const o = u.g && u.g.ftOrd[u.ft];
  if (!o) return;
  // cover value toward the threat at current spot (for morale/suppression recovery)
  if (u.T.inf && !u.mv) u.cov = coverAt(tac.map, u.x, u.y, o.fx === undefined ? 0 : o.fx, o.fy === undefined ? (u.side === REP ? -1 : 1) : o.fy);
  else u.cov = 0;
  // holding a spot for a while, troops dig in: a scrape and a few sandbags toward the enemy
  if (u.T.inf && !u.T.hero && !u.mv && (o.type === 'hold' || o.type === 'suppress')) {
    if (!u.dugT) { u.dugT = tac.t; u.dfx = o.fx || 0; u.dfy = o.fy === undefined ? (u.side === REP ? -1 : 1) : o.fy; }
    if (!u.dug && tac.t - u.dugT > 20) { u.dug = true; if (u.cov < 0.32) u.cov = 0.32; }
    else if (u.dug && u.cov < 0.32) u.cov = 0.32;
  } else if (u.dugT) { u.dugT = 0; u.dug = false; }
}

// ---------------------------------------------------------------------------
// Fire, damage, suppression
// ---------------------------------------------------------------------------
function coverAt(map, x, y, fx, fy) {
  const xi = x | 0, yi = y | 0;
  let c = map.scov[tIdx(xi, yi)];
  const l = Math.hypot(fx, fy) || 1;
  const ox = Math.round(fx / l), oy = Math.round(fy / l);
  const xx = xi + ox, yy = yi + oy;
  if (inMap(xx, yy)) { const j = tIdx(xx, yy); c = Math.max(c, OBP[map.ob[j]].cov); if (map.h[j] > map.h[tIdx(xi, yi)]) c = Math.max(c, 0.45); }
  return c;
}
function acquireTarget(tac, u, wk) {
  if (u.disg) return null;   // (in disguise: hold fire)
  if (tac.beast) { const Bt = beastTarget(tac, u, WPN[wk]); if (Bt) return Bt; }   // (a giant creature close by comes first)
  const Wp = WPN[wk], R = Wp.rng, cells = tac.scells[u.side];
  const c0 = clamp(((u.x - R) / CELL) | 0, 0, CW - 1), c1 = clamp(((u.x + R) / CELL) | 0, 0, CW - 1);
  const r0 = clamp(((u.y - R) / CELL) | 0, 0, CH - 1), r1 = clamp(((u.y + R) / CELL) | 0, 0, CH - 1);
  // the best few candidates, best first; the target is the first of them he can actually see (only the best three
  // used to be looked at: with those behind a wall, a soldier with an enemy in plain view held his fire)
  let n = 0;
  const R2 = R * R;
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
    const list = cells[cy * CW + cx];
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (e.st !== ST_ALIVE || e.doomT > tac.t) continue;
      const dx = e.x - u.x, dy = e.y - u.y, d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      if (Wp.min && d2 < Wp.min * Wp.min) continue;
      let sc = Math.sqrt(d2) + rand() * 4;
      const hard = e.T.veh || e.T.struct;
      if (Wp.snipe) {
        sc = Math.sqrt(d2) * 0.25 + rand() * 3;
        if (e.T.leader) sc -= 22;
        const ew = WPN[e.T.w];
        if (ew && (ew.at || ew.heavy || ew.snipe || ew.lob || ew.flame) || e.T.medic || e.T.repair) sc -= 9;
        if (e.T.hero) sc += 30;
        if (hard) sc += 80;
      } else if (Wp.lob) {
        let n = 0; for (const v of unitsNear(tac, e.side, e.x, e.y, 2.2, _lobNear)) if (v.T.inf) n++;
        sc = Math.sqrt(d2) * 0.3 - n * 6 + rand() * 3 + (hard ? (Wp.atDmg ? -25 : 40) : 0) + (e.T.hero ? 20 : 0);
      } else {
        if (hard) sc += Wp.at ? -28 : 22; else if (Wp.at) sc += e.T.hero ? -10 : u.T.veh ? 4 : 14;
        if (e.T.leader && (!e.T.droid || u.pc)) sc -= 4;   // the AI's clones don't pick the commander droid out of a crowd (the player can)
        if (!u.pc && WPN[e.T.w] && WPN[e.T.w].flame && d2 < 324) sc -= d2 < 100 ? 12 : 7;   // a flamethrower that close is the first thing to kill
        if (!u.pc && e.T.hero && d2 < 196 && u.k !== 'b1') sc -= 8;   // a blade coming at us: everyone shoots it (no one bolt gets through, but a hail of them does)
      }
      if (n < ACQ_N || sc < ACQ_S[n - 1]) {
        let j = n < ACQ_N ? n++ : ACQ_N - 1;
        while (j > 0 && ACQ_S[j - 1] > sc) { ACQ_S[j] = ACQ_S[j - 1]; ACQ_E[j] = ACQ_E[j - 1]; j--; }
        ACQ_S[j] = sc; ACQ_E[j] = e;
      }
    }
  }
  // (a grenade launcher lobs its rounds over walls and into trenches: an enemy his side has spotted will do)
  let found = Wp.lob && n ? ACQ_E[0] : null;
  for (let k = 0; k < n; k++) if (!found && unitLOS(tac, u, ACQ_E[k])) found = ACQ_E[k];
  for (let k = 0; k < n; k++) ACQ_E[k] = null;
  return found;
}
const ACQ_N = 16, ACQ_E = new Array(ACQ_N).fill(null), ACQ_S = new Float64Array(ACQ_N);

function weaponTick(tac, u, dt, secondary) {
  if (u.disg) return;
  const wk = secondary ? u.T.w2 : u.T.w;
  const Wp = WPN[wk];
  if (secondary) u.cd2 -= dt; else u.cd -= dt;
  const cd = secondary ? u.cd2 : u.cd;
  if (cd > 0) return;
  let tgt = secondary ? u.tgt2 : u.tgt;
  if (tgt && (tgt.st !== ST_ALIVE || tgt.doomT > tac.t || (tgt.x - u.x) ** 2 + (tgt.y - u.y) ** 2 > Wp.rng * Wp.rng)) { tgt = null; if (secondary) u.tgt2 = null; else u.tgt = null; u.acq = Math.min(u.acq, 0.05); }   // (gone: look for the next one now)
  if (u.k === 'dk' && !u.dep && u.mv) return; // droidekas fire when deployed
  if (Wp.deploy) { if (u.mv) { u.movedT = tac.t; return; } if (tac.t - (u.movedT || -9) < 2) return; }   // the AT-AP's gun needs two seconds planted
  if (u.T.droid && sigAcc(u) <= 0.3 && rand() < 0.5) { if (secondary) u.cd2 = Wp.rof; else u.cd = Wp.rof; return; }
  const o = u.g && u.g.ftOrd[u.ft];
  if (!tgt) {
    if (!secondary && o && o.type === 'suppress' && o.sx !== undefined && !u.brk) {
      const d = Math.hypot(o.sx - u.x, o.sy - u.y);
      if (d <= Wp.rng) { fireArea(tac, u, Wp, o.sx, o.sy); u.cd = Wp.rof * rrange(0.8, 1.2); }
    }
    return;
  }
  if (o && o.type === 'retreat' && rand() < 0.7) return;
  if (Wp.flame) flameFire(tac, u, Wp, tgt.x, tgt.y);
  else if (Wp.lob) lobFire(tac, u, Wp, tgt.x, tgt.y, false);
  else fireAt(tac, u, Wp, tgt);
  const next = Wp.rof * rrange(0.85, 1.2) * (u.brk ? 1.8 : 1) * (Wp.at && tgt.T.inf && !u.T.veh ? 3 : 1) * u.ammo * (u.trait === 'hothead' ? 0.8 : 1);
  if (secondary) u.cd2 = next; else u.cd = next;
}

function fireAt(tac, u, Wp, e, accMul, base) {
  const p = Wp.melee ? (base || Wp.base || 0.72) * (e.T.inf ? 1 : 0.6) * (e.T.hero ? 0.5 : 1) * (u.stam >= 0 && u.stam < 15 ? 0.6 : 1) : hitChance(tac, u, Wp, e, accMul, base);
  if (Wp.melee && u.stam >= 0) { u.stam = Math.max(0, u.stam - 2); u.swingT = tac.t; }
  let hit = rand() < p;
  // a Jedi deflects blaster bolts, and sends some of them back
  if (hit && e.T.deflect && !Wp.at && !Wp.splash && !Wp.melee) {
    // deflecting costs stamina; repeaters (droidekas, rotary guns) are hard to block; an exhausted Jedi mostly can't
    let dfl = e.guard ? 0.82 : e.T.deflect * (e.mv ? 0.85 : 1);
    if (Wp.heavy) dfl *= 0.5;
    if (e.stam >= 0 && e.stam < 15) dfl *= 0.35;
    // a hail of fire from many guns: each bolt is harder to catch (shots in about the last second and a half)
    e.inc = e.inc * Math.exp(-(tac.t - e.incT) / 1.5) + 1; e.incT = tac.t;
    if (e.inc > 4) dfl /= 1 + 0.07 * (e.inc - 4);
    // one blade can't cover two directions: crossfire gets through
    const fa = Math.atan2(u.y - e.y, u.x - e.x);
    if (tac.t - e.shotT < 1.5 && Math.abs(angDiff(e.shotA, fa)) > 1.1) dfl *= 0.55;
    if (tac.t - e.shotT > 0.4 || Math.abs(angDiff(e.shotA, fa)) < 1.1) { e.shotA = fa; e.shotT = tac.t; }
    if (rand() < dfl) {
      hit = false; e.deflT = tac.t;
      if (e.stam >= 0) e.stam = Math.max(0, e.stam - (Wp.heavy ? 5 : 3) * (e.guard ? 0.75 : 1));
      tac.stats.deflected = (tac.stats.deflected || 0) + 1;
      if (rand() < (e.guard ? 0.45 : 0.25) && Math.hypot(u.x - e.x, u.y - e.y) < 26) { const fl = addBolt(tac, e, u.x, u.y, { dmg: Wp.dmg }, true, true); boltHit(tac, e, u, Wp.dmg * 0.9, false, fl); }
      addBolt(tac, u, e.x, e.y, Wp, false);
      return false;
    }
  }
  // remember where fire comes from (crossfire), and why hits land (for the debrief)
  const ang = Math.atan2(u.y - e.y, u.x - e.x);
  e.fireDir = e.fireDir && tac.t - e.fireDirT < 3 && Math.abs(angDiff(e.fireDir, ang)) < 0.6 ? e.fireDir : (e.fireDir2 = e.fireDir, e.fireDirT2 = e.fireDirT, ang);
  e.fireDirT = tac.t;
  if (hit && !e.T.beast) { const M = HM, W_ = tac.why || (tac.why = { REP: whyZero(), CIS: whyZero() }), w = W_[e.side]; w.n++; if (M.open) w.open++; if (M.cross) w.cross++; if (M.high) w.high++; if (M.armor) w.armor++; if (M.cover) w.cover++; if (M.flank) w.flank++; }
  let ix = e.x, iy = e.y;
  if (!hit) { const a = rand() * TAU, m = Wp.splash ? 1.5 + rand() * 3 : 0.6 + rand() * 1.4; ix += Math.cos(a) * m; iy += Math.sin(a) * m; }
  tac.stats.shots++;
  const fl = addBolt(tac, u, ix, iy, Wp, hit, hit || !!Wp.splash);
  if (Wp.splash) {
    // a rocket bursts where (and when) it gets there
    tac.pending.push({ at: tac.t + fl, kind: 'blast', side: u.side, src: u, x: ix, y: iy, Wp, direct: hit ? e : null });
  } else {
    if (hit && Wp.melee) {
      damageUnit(tac, e, Wp.dmg, false, u);   // (a blade lands as it swings)
      // every life a blade takes costs the wielder: a long spree wears a hero out and sends them back to recover
      if (u.stam >= 0 && e.st !== ST_ALIVE) u.stam = Math.max(0, u.stam - 7);
    } else if (hit) boltHit(tac, u, e, Wp.dmg * (Wp.snipe && u.focus > tac.t ? 1.45 : 1), false, fl);   // (a steadied sniper picks a weak point)
    supNear(tac, u.side, ix, iy, 1.1, Wp.sup * (HM.cross ? 1.5 : 1), u, !!(Wp.heavy || HM.cross));
  }
  u.firedT = tac.t; u.firedMain = Wp === WPN[u.T.w];
  return hit;
}
function whyZero() { return { n: 0, open: 0, cross: 0, high: 0, armor: 0, cover: 0, flank: 0 }; }
// ---- specialists' weapons ----
const _lobNear = [], _flameNear = [];
// a grenade launcher: an arcing round that bursts where it lands — over walls, into trenches
function lobFire(tac, u, Wp, tx, ty, aimed) {
  if (Wp.salvo && !lobFire.inner) { lobFire.inner = true; try { for (let k = 0; k < Wp.salvo; k++) lobFire(tac, u, Wp, tx + gauss() * 0.8, ty + gauss() * 0.8, aimed); } finally { lobFire.inner = false; } return; }
  const d = Math.hypot(tx - u.x, ty - u.y);
  let sc = aimed ? 0.4 + d * 0.05 : (2 + d * 0.2) * (u.mv ? 1.5 : 1) * (1 + 0.8 * u.sup) / (1 + 0.1 * (u.vet || 0));
  if (u.T.droid) sc /= Math.max(0.35, sigAcc(u));
  const e = unitsNear(tac, enemyOf(u.side), tx, ty, 1.5, _lobNear)[0];
  if (e && e.markT > tac.t && e.markSide === u.side) sc *= 0.6;   // a scout has it marked
  const a = rand() * TAU, m = Math.abs(gauss()) * sc * 0.7;
  const x = clamp(tx + Math.cos(a) * m, 0.5, MW - 0.5), y = clamp(ty + Math.sin(a) * m, 0.5, MH - 0.5);
  const fl = 0.35 + Math.hypot(x - u.x, y - u.y) / 22;
  tac.pending.push({ at: tac.t + fl, kind: 'lob', side: u.side, x, y, src: u, r: Wp.splash, dmg: Wp.sdmg, sup: Wp.sup, atDmg: Wp.atDmg, wk: Wp.salvo ? 'missile' : null });
  if (tac.fx.bolts.length < 900) tac.fx.bolts.push({ x0: u.x, y0: u.y, z0: eyeZ(u, tac.map), x1: x, y1: y, z1: groundH(tac.map, x, y) + 0.3, t0: tac.t, dur: fl, side: u.side, heavy: false, arc: 2 + d * 0.16, lob: true, w: Wp.key, k: u.k });
  tac.stats.shots++; u.firedT = tac.t; u.firedMain = Wp === WPN[u.T.w];
}
// a flamethrower: everything in the cone burns; walls stop it, cover hardly does; it breaks nerves
function flameFire(tac, u, Wp, ax, ay) {
  const a0 = Math.atan2(ay - u.y, ax - u.x), foe = enemyOf(u.side);
  for (const e of unitsNear(tac, foe, u.x, u.y, Wp.rng, _flameNear)) {
    if (e.T.struct) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d > 0.9 && Math.abs(angDiff(Math.atan2(e.y - u.y, e.x - u.x), a0)) > Wp.cone) continue;
    if (d > 1.5 && !unitLOS(tac, u, e)) continue;
    const dmg = Wp.dmg * (1 - 0.35 * d / Wp.rng) * (e.T.inf ? 1 - 0.2 * (e.cov || 0) : 1);
    damageUnit(tac, e, dmg, false, u);
    supUnit(e, Wp.sup, u, true);
    if (e.side === REP && e.T.inf) e.mor -= 1.5;
  }
  if (tac.fx.booms.length < 190) for (let k = 0; k < 2; k++) { const r = (0.3 + rand() * 0.7) * Wp.rng, a = a0 + (rand() - 0.5) * Wp.cone * 1.5; tac.fx.booms.push({ x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, r: 0.5 + rand() * 0.4, t0: tac.t, dur: 0.45, kind: 'flame' }); }
  tac.stats.shots++; u.firedT = tac.t;
}
// ---- jetpacks: hop over walls, cliffs and rivers ----
function jetStart(tac, u, tx, ty) {
  const R = u.T.jump || 14; let d = Math.hypot(tx - u.x, ty - u.y);
  if (d < 2) return false;
  if (d > R) { tx = u.x + (tx - u.x) / d * R; ty = u.y + (ty - u.y) / d * R; }
  const p = findOpenTile(tac.map, clamp(tx, 1, MW - 2), clamp(ty, 1, MH - 2));
  d = Math.hypot(p[0] - u.x, p[1] - u.y);
  u.jump = { x0: u.x, y0: u.y, x1: p[0], y1: p[1], t0: tac.t, dur: 0.45 + d / 11, h: 1.6 + d * 0.13 };
  u.jumpT = tac.t + (u.pc ? 9 : 12);
  addBoom(tac, u.x, u.y, 0.6, 'jet');
  return true;
}
function jetTick(tac, u) {
  const J = u.jump, f = (tac.t - J.t0) / J.dur;
  u.px = u.x; u.py = u.y;
  if (f >= 1) { u.x = J.x1; u.y = J.y1; u.jump = null; u.mv = 0; addBoom(tac, u.x, u.y, 0.7, 'jet'); return; }
  u.x = J.x0 + (J.x1 - J.x0) * f; u.y = J.y0 + (J.y1 - J.y0) * f; u.mv = 1;
}
function jetSafe(tac, u, tx, ty) {
  const R = u.T.jump || 14, d = Math.hypot(tx - u.x, ty - u.y), k = d > R ? R / d : 1;
  const lx = u.x + (tx - u.x) * k, ly = u.y + (ty - u.y) * k;
  for (const e of unitsNear(tac, enemyOf(u.side), lx, ly, 11, _jumpNear)) if (!e.T.struct) return false;   // don't land among the enemy
  return true;
}
const _jumpNear = [];
function jetHeight(u, t) { const J = u.jump; if (!J) return 0; const f = clamp((t - J.t0) / J.dur, 0, 1); return Math.sin(Math.PI * f) * J.h; }
// ---- medics and repair droids ----
const _supNear = [];
function canGoDown(tac, e) {
  if (!e.T.inf || e.T.hero || e.pc || e.T.struct) return false;
  if (e.side === REP && !e.T.droid) { if (rand() > 0.3) return false; }
  else if (e.k === 'b1') { if (rand() > 0.3) return false; }
  else return false;
  for (const m of unitsNear(tac, e.side, e.x, e.y, 10, _supNear)) if (m !== e && (e.side === REP ? m.T.medic : m.T.repair)) return true;
  return false;
}
function reviveUnit(tac, e, by) {
  if (e.st !== ST_OFF || !e.downT) return false;
  e.st = ST_ALIVE; e.hp = e.maxHp * (e.T.droid ? 0.5 : 0.35); e.downT = 0; e.deadT = 0; e.sup = 0.3;
  if (by && by.revK !== undefined) by.revK++;
  if (e.side === REP) e.mor = Math.max(e.mor, 45);
  const sc = (e.g && e.g.scale) || 1;
  W.stats[e.side].infLost = Math.max(0, W.stats[e.side].infLost - sc); tac.b.losses[e.side] = Math.max(0, tac.b.losses[e.side] - sc);
  if (e.g && !e.g.members.includes(e)) e.g.members.push(e);
  if (!tac.units.includes(e)) tac.units.push(e);
  addBoom(tac, e.x, e.y, 0.8, e.T.droid ? 'repair' : 'heal');
  return true;
}
function revivable(m, e) { return m.T.medic ? (e.side === REP && e.T.inf && !e.T.droid) : e.k === 'b1'; }
function supportTick(tac, dt) {
  for (const u of tac.units) if (u.st === ST_OFF && u.downT > 0 && tac.t - u.downT > 28) { u.st = ST_DEAD; u.downT = 0; }
  for (const m of tac.units) if (m.st === ST_ALIVE && (m.T.medic || m.T.repair) && !(m.pc && pcControlled())) supportAct(tac, m, dt);
}
function supportAct(tac, m, dt) {
  // a downed comrade close by: go to him and get him back on his feet
  if (m.task) {
    const e = m.task.e;
    if (e.st !== ST_OFF || !e.downT || tac.t > m.task.until || m.sup > 0.75) m.task = null;
    else if (Math.hypot(e.x - m.x, e.y - m.y) < 1.4) { m.task.work += dt; if (m.task.work >= 3) { reviveUnit(tac, e, m); m.task = null; } return; }
    else return;
  }
  if (m.sup < 0.6) {
    let best = null, bd = 12;
    for (const e of tac.units) if (e.side === m.side && e.st === ST_OFF && e.downT > 0 && revivable(m, e)) { const d = Math.hypot(e.x - m.x, e.y - m.y); if (d < bd && !tac.units.some(o => o !== m && o.task && o.task.e === e)) { bd = d; best = e; } }
    if (best) { m.task = { kind: 'revive', e: best, until: tac.t + 20, work: 0 }; return; }
  }
  // patch up (or repair) whoever is hurt close by — not while they're still being shot at
  let tgt = null, worst = 0.85;
  for (const e of unitsNear(tac, m.side, m.x, m.y, 5, _supNear)) {
    if (e === m || e.T.struct || e.T.hero) continue;
    if (m.T.medic ? !(e.T.inf && !e.T.droid) : !(e.T.droid || e.T.veh)) continue;
    if (tac.t - e.hitT < 3) continue;
    const f = e.hp / e.maxHp; if (f < worst) { worst = f; tgt = e; }
  }
  if (tgt) { tgt.hp = Math.min(tgt.maxHp * 0.9, tgt.hp + (m.T.medic ? 12 : tgt.T.veh ? 40 : 16) * dt); if (rand() < 0.12) addBoom(tac, tgt.x, tgt.y, 0.5, m.T.medic ? 'heal' : 'repair'); m.healT = tac.t; m.healAt = tgt; }
}
// ---- ARF scouts mark what they see: everyone's fire (and the guns) do better against it ----
const _markNear = [];
function markTick(tac) {
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE || !u.T.spotter) continue;
    let n = 0;
    for (const e of unitsNear(tac, enemyOf(u.side), u.x, u.y, u.T.sight * 0.95, _markNear)) {
      if (e.T.stealth && (e.hid & HIDBIT[u.side])) continue;
      if (!unitLOS(tac, u, e)) continue;
      e.markT = tac.t + 4; e.markSide = u.side;
      if (++n >= 24) break;
    }
  }
}
function markedNear(tac, side, x, y, r) { for (const e of unitsNear(tac, enemyOf(side), x, y, r, _markNear)) if (e.markT > tac.t && e.markSide === side) return true; return false; }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
function fireArea(tac, u, Wp, x, y) {
  // suppressive fire at an area: mostly pins enemies there, rarely hits anything
  if (Wp.at && !u.T.veh) return; // AT teams don't spend rockets on area fire
  const a = rand() * TAU, m = rand() * 3;
  const ix = x + Math.cos(a) * m, iy = y + Math.sin(a) * m;
  const lucky = rand() < 0.025, burst = Wp.splash && rand() < 0.4;
  const fl = addBolt(tac, u, ix, iy, Wp, false, lucky || burst);
  supNear(tac, u.side, ix, iy, 2.2, Wp.sup * 1.2, u, !!Wp.heavy);
  u.firedT = tac.t;
  if (lucky) { const v = unitsNear(tac, enemyOf(u.side), ix, iy, 1.0, _near); if (v.length && spottedBy(tac, u.side, v[0])) boltHit(tac, u, v[0], Wp.dmg * 0.7, !!Wp.at, fl); }
  if (burst) tac.pending.push({ at: tac.t + fl, kind: 'blast', side: u.side, src: u, x: ix, y: iy, Wp, dmul: 0.6 });
}
// Suppression. Each shot adds less as suppression builds, and rifle fire alone (no crossfire, no heavy
// weapon) can't push a squad past SUP.smallCap — so a firefight slows troops without freezing them.
// Heavy weapons, explosions and crossfire can pin. Droids feel it too: B1s halt, B2s and droidekas shrug it off.
const SUP = { smallCap: 0.62, pinned: 0.68, b1Halt: 0.5, decay: 0.1, coverDecay: 0.08, fireDecay: 0.05, leaderDecay: 0.03, rallyDecay: 0.6, smokeDecay: 0.3, b1Decay: 0.22, droidDecay: 0.8 };
const SUP_TAKE = { b1: 1.0, oom: 0.6, b2: 0.22, dk: 0.12, tactical: 0.4 };
function supNear(tac, shooterSide, x, y, r, amt, src, heavy) {
  const foe = enemyOf(shooterSide);
  for (const v of unitsNear(tac, foe, x, y, r, _near)) supUnit(v, amt, src, heavy);
}
function supUnit(v, amt, src, heavy) {
  if (v.T.struct) return;
  if (v.T.veh) amt *= 0.15;
  else if (v.T.droid) amt *= SUP_TAKE[v.k] || 0.4;
  else if (v.T.hero) amt *= 0.3;
  if (v.trait === 'steady') amt *= 0.6; else if (v.trait === 'hothead') amt *= 0.8;
  if (src && src.g && amt > 0.01) { // who is pinning whom (for the tooltip and the squad panel)
    const L = v.supBy || (v.supBy = []);
    const e = L.find(q => q.g === src.g.id);
    if (e) { e.t = W.t; e.n++; } else { L.unshift({ g: src.g.id, nm: src.g.ag ? src.g.ag.name : UT[src.k].name, k: src.k, t: W.t, n: 1 }); if (L.length > 4) L.pop(); }
  }
  const cap = heavy ? 1 : SUP.smallCap;
  if (v.sup >= cap) return;
  v.sup = Math.min(cap, v.sup + amt * Math.pow(1 - v.sup, 1.2));
}
// the groups that have been firing on this unit in the last few seconds
function pinnersOf(v, tac) {
  if (!v.supBy) return [];
  return v.supBy.filter(q => W.t - q.t < 4).map(q => { const tg = tac && tac.groups.get(q.g); return { nm: tg ? tg.ag.name : q.nm, k: q.k, n: q.n, g: q.g }; });
}

function damageUnit(tac, e, dmg, at, src) {
  if (e.st !== ST_ALIVE) return;
  e.hitT = tac.t;
  // which way the hit threw him (a blast throws him away from it; a bolt, away from the shooter)
  if (e.blastT === tac.t) e.hitA = e.blastA; else if (src && src.x !== undefined && (src.x !== e.x || src.y !== e.y)) e.hitA = Math.atan2(e.y - src.y, e.x - src.x);
  if (e.T.armor && !at) dmg *= e.T.armor === 'H' ? 0.03 : e.T.armor === 'M' ? 0.12 : 0.45;   // (L: a speeder or a scout walker: blasters still hurt)
  if (e.trait === 'lucky') dmg *= 0.8;
  if (e.T.beast) { beastHurt(tac, e, dmg, src); return; }
  if (e.pc && PLC.ride && e.hp - dmg <= 0) { e.hp = 0; pcVehicleWrecked(tac, e); return; }
  if (e.sh > 0 && !at) { const absorbed = Math.min(e.sh, dmg * 0.85); e.sh -= absorbed; dmg -= absorbed; e.shT = tac.t; }
  if (e.pc && PLC.tutArmor) dmg = Math.min(dmg * PLC.tutArmor, e.maxHp * 0.4);   // (the guided battle: the player's soldier is hard to kill)
  e.hp -= dmg;
  if (e.hp <= 0) killUnit(tac, e, src);
}
function creditSrc(side, credit) { return { side, kills: 0, credit, g: null, k: credit, x: 0, y: 0 }; }
function killUnit(tac, e, src) {
  e.st = ST_DEAD; e.hp = 0; e.deadT = tac.t;
  if (src && src.side !== e.side) { src.kills++; if (e.T.veh && src.vehK !== undefined) src.vehK++; if (e.T.hero && src.heroK !== undefined) src.heroK++; }
  if (src && src.pc && src.side !== e.side && !e.T.struct && !PL.observer && PL.lvl === 0) playerKill(tac, e);   // (one of yours)
  tac.kc = (tac.kc || 0) + 1;
  // moments for the highlight reel
  if (e.T.hero) highlight(tac, e.x, e.y, 9, `${e.nm || e.T.name} falls`);
  else if (e.T.veh) highlight(tac, e.x, e.y, e.T.hp > 1500 ? 5 : 3, `${e.side === REP ? 'Republic' : 'Separatist'} ${e.T.name} destroyed`);
  else if (e.k === 'relay' || e.k === 'cp') highlight(tac, e.x, e.y, 7, e.k === 'relay' ? 'The droid control relay goes up' : 'The command post is destroyed');
  else if (e.T.struct) highlight(tac, e.x, e.y, 2, `${e.T.name} destroyed`);
  else if (e.k === 'cloneCmdr' || e.k === 'tactical') highlight(tac, e.x, e.y, 3, `${e.nm || e.T.name} is down`);
  if (src && src.credit && !e.T.struct && src.side !== e.side) {
    const C = tac.credit || (tac.credit = { REP: {}, CIS: {} }); C[src.side][src.credit] = (C[src.side][src.credit] || 0) + 1;
    // (for the strike reports: troopers and vehicles each kind of fire support has killed)
    const T2 = tac.strikeTally || (tac.strikeTally = { REP: {}, CIS: {} }), key = src.credit + (e.T.veh ? 'V' : 'I');
    T2[src.side][key] = (T2[src.side][key] || 0) + (e.T.veh ? 1 : (e.g && e.g.scale) || 1);
  }
  if (isMortar(e)) mortarLost(tac, e, src);
  if (e.k === 'aagun') { const n = W.nodes[tac.b.nodeId]; n.aa = Math.max(0, (n.aa || 0) - 1); const A = battleAir(tac.b); A.aaKilled[enemyOf(e.side)]++; logEvent(enemyOf(e.side), 2, `${tac.b.name}: enemy anti-air emplacement destroyed — the sky opens up.`, { ceil: 5, kind: 'good' }); logEvent(e.side, 2, `${tac.b.name}: anti-air emplacement lost.`, { ceil: 5, kind: 'bad' }); }
  const sc = (e.g && e.g.scale) || 1;
  W.stats[e.side][e.T.veh ? 'vehLost' : 'infLost'] += e.T.struct ? 0 : sc;
  tac.b.losses[e.side] += e.T.struct ? 0 : sc;
  if (e.T.veh || e.T.struct) addBoom(tac, e.x, e.y, e.T.struct ? 3 : 2.2, 'big');
  if (e.side === REP && e.T.inf) {
    for (const v of unitsNear(tac, REP, e.x, e.y, 7, _near)) if (v.T.inf) v.mor -= v.g === e.g ? 7 : 3;
    if (e.T.leader && e.g) { for (const m of e.g.members) m.mor -= 12; logEvent(REP, 1, `${e.g.ag.name}: sergeant down! ${e.nm}`, { ceil: 2, kind: 'bad' }); }
  }
  if (e.k === 'relay') { tac.b.relayAlive = false; logEvent(REP, 3, `${tac.b.name}: droid control relay destroyed!`, { ceil: 6, kind: 'good' }); logEvent(CIS, 3, `${tac.b.name}: control relay destroyed — droids falling back on local command.`, { ceil: 6, kind: 'bad' }); for (const u of tac.units) if (u.T.droid && u.st === ST_ALIVE) updateSignal(tac, u); }
  if (e.k === 'cp') { tac.b.cpAlive = false; logEvent(REP, 3, `${tac.b.name}: forward command post destroyed.`, { ceil: 5, kind: 'bad' }); for (const u of tac.units) if (u.side === REP && u.st === ST_ALIVE) u.mor -= 10; }
  if (e.T.veh) logEvent(e.side, 2, `${tac.b.name}: ${e.T.name} destroyed.`, { ceil: 4, kind: 'bad' });
  if (e.k === 'jedi' || e.k === 'acolyte') heroFallen(e, tac.b);
  if (e.vetRec) veteranFell(tac, e);
  if (e.k === 'cloneCmdr') { for (const v of unitsNear(tac, REP, e.x, e.y, 14, _near)) if (v.T.inf) v.mor -= 10; logEvent(REP, 2, `${tac.b.name}: ${e.nm} is down!`, { ceil: 4, kind: 'bad' }); logEvent(CIS, 2, `${tac.b.name}: clone commander eliminated.`, { ceil: 4, kind: 'good' }); }
  if (canGoDown(tac, e)) { e.st = ST_OFF; e.downT = tac.t; }   // a medic (or a repair droid) close by may still get him up
  if (e.k === 'tactical') { logEvent(CIS, 2, `${tac.b.name}: tactical droid destroyed — local coordination lost.`, { ceil: 4, kind: 'bad' }); logEvent(REP, 2, `${tac.b.name}: tactical droid destroyed!`, { ceil: 4, kind: 'good' }); for (const v of tac.units) if (v.T.droid && v.st === ST_ALIVE && Math.hypot(v.x - e.x, v.y - e.y) < 20) updateSignal(tac, v); }
}
// ---- heroes ----
function heroFallen(u, b) {
  const g = u.g && u.g.ag;
  // everyone who saw it falters
  const tac = b && b.tac;
  if (tac) for (const v of unitsNear(tac, u.side, u.x, u.y, 18, [])) if (v.T.inf && !v.T.hero) { v.mor -= 22; supUnit(v, 0.5, null, false); }
  if (tac) for (const v of unitsNear(tac, enemyOf(u.side), u.x, u.y, 18, [])) if (v.T.inf) v.mor = Math.min(100, v.mor + 10);
  if (g && rand() < 0.4) {
    W.pendingWound = W.pendingWound || [];
    W.pendingWound.push({ id: g.id, where: b ? b.planetId : null, why: 'cut down at ' + (b ? b.name.replace('Battle of ', '') : 'the front') });
    logEvent(u.side, 1, `${u.nm || 'A hero'} is down! ${u.side === REP ? 'Clones drag the Jedi' : 'Droids drag the Sith'} clear of the fighting.`, { ceil: 8, kind: 'major' });
    logEvent(enemyOf(u.side), 1, `${u.side === REP ? 'A Jedi' : 'A Sith'} has been cut down${b ? ' at ' + b.name.replace('Battle of ', '') : ''}!`, { ceil: 6, kind: 'good' });
  } else jediKilled(u.nm || 'A Jedi', b ? b.name : '', u.side);
}
function forcePush(tac, u) {
  let n = 0;
  for (const v of unitsNear(tac, enemyOf(u.side), u.x, u.y, 4.6, [])) {
    if (v.st !== ST_ALIVE || v.T.struct) continue;
    const d = Math.hypot(v.x - u.x, v.y - u.y) || 0.1;
    if (v.T.veh) { supUnit(v, 0.6, u, true); continue; }
    damageUnit(tac, v, v.k === 'dk' ? 100 : rand() < 0.3 ? 45 : 12, false, u);
    supUnit(v, 0.9, u, true);
    if (v.st === ST_ALIVE) { const kx = (v.x - u.x) / d * 1.8, ky = (v.y - u.y) / d * 1.8; const nx = clamp(v.x + kx, 0.1, MW - 0.1), ny = clamp(v.y + ky, 0.1, MH - 0.1); if (tac.map.pass[tIdx(nx | 0, ny | 0)]) { v.x = nx; v.y = ny; } if (v.k === 'dk') { v.dep = 0; v.sh = 0; } }
    n++;
  }
  addBoom(tac, u.x, u.y, 3.2, 'push');
  u.pushT = tac.t;
  return n;
}
function forceLightning(tac, u, ax, ay) {
  // arcs into every enemy in a cone toward (ax, ay), up to 8.5 tiles
  let dx = ax - u.x, dy = ay - u.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  let n = 0;
  for (const v of unitsNear(tac, enemyOf(u.side), u.x, u.y, 8.5, [])) {
    if (v.st !== ST_ALIVE || v.T.struct) continue;
    const vx = v.x - u.x, vy = v.y - u.y, d = Math.hypot(vx, vy) || 0.1;
    if ((vx * dx + vy * dy) / d < 0.55) continue;
    damageUnit(tac, v, v.T.veh ? 45 : 30, !!v.T.veh, u); supUnit(v, 0.7, u, true);
    tac.fx.bolts.push({ x0: u.x, y0: u.y, z0: eyeZ(u, tac.map), x1: v.x, y1: v.y, z1: groundH(tac.map, v.x, v.y) + 0.6, t0: tac.t, dur: 0.35, side: u.side, heavy: true, hit: true, zap: true });
    if (++n >= 5) break;
  }
  u.pushT = tac.t;
  return n;
}
function heroTick(tac, u, dt) {
  // stamina comes back when the Jedi isn't blocking; wounds close slowly out of the line of fire
  if (u.stam >= 0) u.stam = Math.min(100, u.stam + dt * (tac.t - Math.max(u.deflT || -9, u.swingT || -9) > 2 ? 6 : 1) * (u.guard && u.recoverUntil > tac.t ? 1.6 : 1));
  if (tac.t - (u.hitT || -99) > 8 && u.hp < u.maxHp * 0.65) u.hp = Math.min(u.maxHp * 0.65, u.hp + 1.1 * dt);
  if (u.pc && pcControlled()) return;
  if (tac.t - (u.heroT || -9) < 0.5) return;
  u.heroT = tac.t;
  // tired or hurt: fall back behind the clone line to recover
  // (badly wounded: out of the fight for a good while, behind the clone line)
  if ((u.stam >= 0 && u.stam < 22) || u.hp < u.maxHp * 0.4) u.recoverUntil = Math.max(u.recoverUntil, tac.t + (u.hp < u.maxHp * 0.28 ? 22 : 9));
  if (u.recoverUntil > tac.t) { const c = u.g && u.g.rally; u.tx = c ? c.x : u.x; u.ty = c ? c.y : clamp(u.y + (u.side === REP ? 10 : -10), 1, MH - 2); u.charge = 0; u.guard = true; return; }
  u.guard = false;
  // fresh and whole, a hero goes looking for the fight; tired or hurt, only what comes close
  let near = 0, best = null, bd = (u.stam < 0 || u.stam > 50) && u.hp > u.maxHp * 0.6 ? 9.5 : 6.5;
  const reach = u.k === 'acolyte' ? 8.5 : 4.2;   // (lightning reaches further than a push)
  for (const v of unitsNear(tac, enemyOf(u.side), u.x, u.y, 10, _near)) {
    if (v.st !== ST_ALIVE || v.T.struct) continue;
    const d = Math.hypot(v.x - u.x, v.y - u.y);
    if (d < reach && v.T.inf) near++;
    if (v.T.inf && d < bd && spottedBy(tac, u.side, v)) { bd = d; best = v; }
  }
  if (near >= (u.k === 'acolyte' ? 3 : 4) && tac.t - (u.pushT || -99) > 18 && (u.stam < 0 || u.stam > 35)) { if (u.k === 'acolyte') forceLightning(tac, u, best ? best.x : u.x, best ? best.y : u.y + (u.side === REP ? -3 : 3)); else forcePush(tac, u); if (u.stam >= 0) u.stam -= 30; }
  if (best && !u.brk && u.hp > u.maxHp * 0.4) { u.tx = best.x; u.ty = best.y; u.charge = tac.t + 0.8; }
}
function auraTick(tac) {
  for (const L of tac.units) {
    if (L.st !== ST_ALIVE) continue;
    if (L.T.aura) for (const v of unitsNear(tac, L.side, L.x, L.y, 10, _near)) v.aura = tac.t + 1.3;
    // a born leader: the troopers around him shake off being pinned
    if (L.trait === 'leader') for (const v of unitsNear(tac, L.side, L.x, L.y, 6, _near)) if (v !== L && v.T.inf && v.sup > 0.2) v.sup = Math.max(0.2, v.sup - 0.05);
  }
}

function explode(tac, x, y, r, dmg, sup, src, direct, Wp, opts) {
  opts = opts || {};
  const kc0 = tac.kc || 0;
  const side = src ? src.side : opts.side;
  if (!src && opts.credit) src = creditSrc(side, opts.credit);
  addBoom(tac, x, y, r, r > 3 ? 'big' : 'med');
  if (direct && Wp) damageUnit(tac, direct, Wp.dmg, !!Wp.at, src);
  for (const s of SIDES) {
    if (s === side && !opts.ff) continue;
    for (const v of unitsNear(tac, s, x, y, r, [])) {
      if (v === direct) continue;
      if (s === side && v !== src) opts.ffN = (opts.ffN || 0) + 1;
      const f = 1 - Math.hypot(v.x - x, v.y - y) / r;
      v.blastT = tac.t; v.blastA = Math.atan2(v.y - y, v.x - x);
      if (v.T.inf) { const c = coverAt(tac.map, v.x, v.y, x - v.x, y - v.y); damageUnit(tac, v, dmg * f * (1 - c * (opts.lob ? 0.2 : 0.5)) * (v.T.hero ? 1.35 : 1), false, src); }
      else damageUnit(tac, v, (opts.atDmg || dmg * 1.2) * f, true, src);
    }
    for (const v of unitsNear(tac, s, x, y, r * 2, [])) supUnit(v, sup * (s === side ? 0.3 : 1), src, true);
  }
  if (tac.beast && direct !== tac.beast) beastExplode(tac, x, y, r, dmg, opts, src);
  { const nk = (tac.kc || 0) - kc0; if (nk >= 3) highlight(tac, x, y, 1 + nk * 0.8, `${nk} caught in one blast`); }
  if (r >= 1.8 && rand() < 0.35) addCrater(tac, x, y);
}
function addCrater(tac, x, y) {
  const i = tIdx(clamp(x | 0, 0, MW - 1), clamp(y | 0, 0, MH - 1)), map = tac.map;
  if (map.ob[i] || isLiquid(map.terr[i]) || map.terr[i] === T_FORD) return;
  map.scov[i] = Math.max(map.scov[i], 0.3);
  map.craters.push({ x, y, r: 0.5 + rand() * 0.4 });
  map.craterVer = (map.craterVer || 0) + 1;
}

// ---------------------------------------------------------------------------
// Effects (visual only)
// ---------------------------------------------------------------------------
// a bolt on its way: how long it flies (a hit lands, and a kill happens, when it gets there). A bolt that carries a hit
// or a blast is always drawn; misses from rapid-fire guns are thinned out.
function boltTime(d, Wp) { return Math.max(0.08, d / (Wp.at || Wp.splash ? 26 : 45)); }
function addBolt(tac, u, x, y, Wp, hit, force) {
  const B = tac.fx.bolts, d = Math.hypot(x - u.x, y - u.y), dur = boltTime(d, Wp);
  if (B.length > (force ? 1500 : 900)) return dur;
  if (!force && Wp.rof < 0.3 && rand() < 0.5) return dur;
  B.push({ x0: u.x, y0: u.y, z0: eyeZ(u, tac.map), x1: x, y1: y, z1: groundH(tac.map, x, y) + 0.5, t0: tac.t, dur, side: u.side, heavy: !!(Wp.at || Wp.splash), hit, w: Wp.key, k: u.k });
  return dur;
}
// a hit on its way to e: it lands in fl seconds. Meanwhile his side's shooters can tell a man who's about to go down
// and pick someone else (no pouring fire into the doomed).
function boltHit(tac, src, e, dmg, at, fl, side) {
  tac.pending.push({ at: tac.t + fl, kind: 'bolt', side: src ? src.side : side, src, tgt: e, dmg, atk: !!at });
  if (!e.T.veh && !e.T.struct && !(e.sh > 0)) { e.inbound = (e.inbound || 0) + dmg * (e.trait === 'lucky' ? 0.8 : 1); if (e.inbound >= e.hp) e.doomT = tac.t + fl + 0.15; }
}
function boltLands(tac, p) {
  const e = p.tgt;
  if (e.inbound) e.inbound = Math.max(0, e.inbound - p.dmg * (e.trait === 'lucky' ? 0.8 : 1));
  if (e.st === ST_ALIVE) damageUnit(tac, e, p.dmg, p.atk, p.src);
}
function addBoom(tac, x, y, r, kind) { if (tac.fx.booms.length < 200) tac.fx.booms.push({ x, y, r, t0: tac.t, dur: kind === 'big' ? 1.2 : 0.7, kind }); }
function fxTick(tac) {
  const t = tac.t;
  tac.fx.bolts = tac.fx.bolts.filter(b => t - b.t0 < b.dur + 0.05);
  tac.fx.booms = tac.fx.booms.filter(b => t - b.t0 < b.dur);
  tac.fx.marks = tac.fx.marks.filter(m => t < m.until);
}

// ---------------------------------------------------------------------------
// Orders: groups and fireteams
// ---------------------------------------------------------------------------
function groupCentroid(tg, ft) {
  let x = 0, y = 0, n = 0;
  for (const u of tg.members) if (u.st === ST_ALIVE && (ft === undefined || u.ft === ft)) { x += u.x; y += u.y; n++; }
  return n ? { x: x / n, y: y / n, n } : null;
}
function threatDir(tac, tg, x, y) {
  // direction toward the nearest spotted enemy cluster, else toward the enemy edge
  const sp = tac.spotted[tg.side];
  let best = null, bd = 900;
  for (let k = 0; k < sp.length; k += 3) { const e = sp[k]; const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd) { bd = d; best = e; } }
  if (best) { const l = Math.hypot(best.x - x, best.y - y) || 1; return { fx: (best.x - x) / l, fy: (best.y - y) / l }; }
  return { fx: 0, fy: tg.side === REP ? -1 : 1 };
}

function setFTOrder(tac, tg, ft, type, x, y, opt) {
  opt = opt || {};
  const K = GK[tg.kind];
  x = clamp(x, 1, MW - 2); y = clamp(y, 1, MH - 2);
  const mem = tg.members.filter(u => u.ft === ft && u.st === ST_ALIVE);
  const face = opt.fx !== undefined ? (() => { const l = Math.hypot(opt.fx, opt.fy) || 1; return { fx: opt.fx / l, fy: opt.fy / l }; })() : threatDir(tac, tg, x, y);
  const o = { type, x, y, t: tac.t, flow: undefined, fx: face.fx, fy: face.fy, sx: opt.sx, sy: opt.sy, src: opt.src || 'ai' };
  if (type === 'suppress' && opt.sx === undefined) { o.sx = x; o.sy = y; const c = groupCentroid(tg, ft); if (c) { o.x = c.x; o.y = c.y; } }
  tg.ftOrd[ft] = o;
  if (type === 'hold' || type === 'suppress') {
    // hold in place (or at x,y): take the best cover nearby
    const c = groupCentroid(tg, ft);
    const hx = type === 'suppress' ? o.x : x, hy = type === 'suppress' ? o.y : y;
    assignSlots(tac, tg, mem, hx, hy, face, K, c && Math.hypot(c.x - hx, c.y - hy) < 2.5);
  } else assignSlots(tac, tg, mem, x, y, face, K, false);
  // (the distance map to where the team is going is worked out only if one of them is far away: 04_nav)
  o.flow = null;
  return o;
}

function assignSlots(tac, tg, mem, x, y, face, K, inPlace) {
  const map = tac.map;
  const px = -face.fy, py = face.fx; // perpendicular (line abreast)
  const n = mem.length;
  const veh = !!K.veh, droid = tg.side === CIS && !veh;
  const spacing = veh ? 3.4 : droid ? 2.1 : 1.9;
  const claimed = new Set();
  mem.forEach((u, i) => {
    let sx, sy;
    if (inPlace) { sx = u.x; sy = u.y; }
    else if (droid && n > 8) {
      const cols = Math.ceil(Math.sqrt(n * 2)), r = Math.floor(i / cols), c = i % cols;
      sx = x + px * (c - (cols - 1) / 2) * spacing - face.fx * r * spacing;
      sy = y + py * (c - (cols - 1) / 2) * spacing - face.fy * r * spacing;
    } else {
      const off = (i - (n - 1) / 2) * spacing;
      sx = x + px * off + (rand() - 0.5) * 0.6; sy = y + py * off + (rand() - 0.5) * 0.6;
    }
    let bx = clamp(sx | 0, 0, MW - 1), by = clamp(sy | 0, 0, MH - 1);
    if (!droid && !veh) {
      // clones look for cover toward the threat within ~2 tiles
      let best = -1;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = bx + dx, yy = by + dy; if (!inMap(xx, yy)) continue;
        const i2 = tIdx(xx, yy); if (!map.pass[i2] || claimed.has(i2)) continue;
        const sc = coverAt(map, xx + 0.5, yy + 0.5, face.fx, face.fy) * 3 - Math.hypot(dx, dy) * 0.35 + (map.h[i2] * 0.15);
        if (sc > best) { best = sc; bx = xx; by = yy; }
      }
    }
    if (!map.pass[tIdx(bx, by)]) { const p = nearestPassable(map, bx, by); bx = p[0]; by = p[1]; }
    claimed.add(tIdx(bx, by));
    u.tx = bx + 0.5 + (droid ? (rand() - 0.5) * 0.4 : 0); u.ty = by + 0.5 + (droid ? (rand() - 0.5) * 0.4 : 0);
  });
}

function setGroupOrder(tac, tg, type, x, y, opt) {
  opt = opt || {};
  tg.order = { type, x, y, t: tac.t, src: opt.src || 'ai', text: opt.text };
  tg.bound = null; tg.planKey = null;
  const K = GK[tg.kind];
  if (playerHolds(tg.side, 1, tg.id) && opt.src !== 'player') return; // the player's own squad: this is just their objective
  if (type === 'retreat') { for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, 'retreat', x + (f - (K.fts - 1) / 2) * 3, y); return; }
  // immediate plan; squad AI refines it (bounding overwatch etc.)
  groupAI(tac, tg, true);
}

// ---------------------------------------------------------------------------
// Squad / platoon AI (level 1 when the player doesn't hold it)
// ---------------------------------------------------------------------------
function contactNear(tac, side, x, y, r) {
  const sp = tac.spotted[side]; let n = 0, cx = 0, cy = 0;
  for (const e of sp) { const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < r * r) { n++; cx += e.x; cy += e.y; } }
  return n ? { n, x: cx / n, y: cy / n } : null;
}

// ---- special teams: snipers keep their distance and pick officers; scouts and commando droids work the flanks ----
function teamAI(tac, tg, K, c, force) {
  if (!force && tac.t < (tg.teamT || 0)) return;
  tg.teamT = tac.t + 3;
  const side = tg.side, lane = tg.co ? tg.co.ac.lane : 1, fr = tac.b.lanes[lane] ? tac.b.lanes[lane].p : 0.5;
  const ct = contactNear(tac, side, c.x, c.y, 60);
  if (K.role === 'raider') { raiderAI(tac, tg, K, c, force); return; }
  if (K.role === 'sniper' || K.role === 'support') {
    // overwatch: about 32 tiles from the nearest enemy (heavy guns: their own standoff), on high ground or behind cover; never in the assault
    const SO = K.standoff || 32;
    let near = null, nd = 1e9;
    for (const e of tac.spotted[side]) { if (e.st !== ST_ALIVE || e.T.struct) continue; const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < nd) { nd = d; near = e; } }
    const eye = tg.members.find(u => u.st === ST_ALIVE);
    if (near && nd < 60 && nd > SO - 5 && nd < SO + 8 && !force && tg.perched && eye && unitLOS(tac, eye, near)) return;   // a good spot that sees the enemy: stay put and shoot
    let ax, ay;
    if (near && nd < 60) { const k = (nd - SO) / (nd || 1); ax = c.x + (near.x - c.x) * k; ay = c.y + (near.y - c.y) * k; tg.perched = true; }
    else { ax = laneCX(lane) + ((tg.id % 3) - 1) * 10; ay = uToY(side === REP ? fr - 0.12 : fr + 0.12); }
    const look = knownFoes(tac, side, ax, ay, 44, 6);
    const spot = bestPerch(tac, clamp(ax, 3, MW - 4), clamp(ay, 3, MH - 4), near || ct, look);
    const face = ct ? { fx: ct.x - spot.x, fy: ct.y - spot.y } : { fx: 0, fy: side === REP ? -1 : 1 };
    for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, 'hold', spot.x + (f ? 2.2 : -2.2), spot.y, face);
    return;
  }
  const hurt = tg.members.some(u => u.st === ST_ALIVE && tac.t - u.hitT < 4);
  // BX commando droids hunt: the nearest officer, heavy weapon, sniper or medic they can find
  if (side === CIS && !hurt) {
    let prey = null, bs = 1e9;
    for (const e of tac.spotted[side]) {
      if (e.st !== ST_ALIVE || e.T.veh || e.T.struct || e.T.hero) continue;
      const d = Math.hypot(e.x - c.x, e.y - c.y); if (d > 45) continue;
      const ew = WPN[e.T.w];
      const s = d - (e.T.leader ? 14 : 0) - (ew && (ew.snipe || ew.at || ew.heavy || ew.lob || ew.flame) || e.T.medic ? 8 : 0);
      if (s < bs) { bs = s; prey = e; }
    }
    if (prey) { for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, 'assault', prey.x + (f ? 1.3 : -1.3), prey.y, { fx: prey.x - c.x, fy: prey.y - c.y }); return; }
  }
  // scouts slip round the flank and watch the enemy line from about 20 tiles, in cover; hit, they pull back
  let near = null, nd = 1e9;
  for (const e of tac.spotted[side]) { if (e.st !== ST_ALIVE || e.T.struct) continue; const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < nd) { nd = d; near = e; } }
  const flankX = lane === 0 ? 8 : lane === 2 ? MW - 9 : laneCX(1) + (tg.id % 2 ? -MW / 7 : MW / 7);
  let sx = flankX, sy = uToY(side === REP ? fr - (hurt ? 0.1 : 0.02) : fr + (hurt ? 0.1 : 0.02));
  if (near && nd < 40) { const want = hurt ? 30 : 20, k = (nd - want) / (nd || 1); sx = c.x + (near.x - c.x) * k; sy = c.y + (near.y - c.y) * k; }
  const spot = bestPerch(tac, clamp(sx, 3, MW - 4), clamp(sy, 3, MH - 4), near || ct);
  for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, Math.hypot(spot.x - c.x, spot.y - c.y) > 5 ? 'move' : 'hold', spot.x + (f ? 2 : -2), spot.y, ct ? { fx: ct.x - spot.x, fy: ct.y - spot.y } : null);
}
// the best spot near (x,y): high ground and cover toward the threat
// fast vehicles (AT-RTs, STAPs): hang off the enemy's flank ~18 tiles out, shoot what's exposed, swing round again every
// few seconds; pull back toward their own line when half of them are badly hurt
function raiderAI(tac, tg, K, c, force) {
  if (!force && tg.raidT && tac.t - tg.raidT < 6) return;
  tg.raidT = tac.t;
  const side = tg.side, alive = tg.members.filter(u => u.st === ST_ALIVE); if (!alive.length) return;
  let near = null, nd = 1e9;
  for (const e of tac.spotted[side]) { if (e.st !== ST_ALIVE || e.T.struct) continue; const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < nd) { nd = d; near = e; } }
  const lane = tg.co ? tg.co.ac.lane : 1, fr = tac.b.lanes[lane] ? tac.b.lanes[lane].p : 0.5;
  const hurt = alive.filter(u => u.hp < u.maxHp * 0.45).length >= alive.length / 2;
  let ax, ay;
  if (hurt || !near || nd > 70) { ax = laneCX(lane) + ((tg.id % 3) - 1) * 14; ay = uToY(side === REP ? fr - (hurt ? 0.2 : 0.06) : fr + (hurt ? 0.2 : 0.06)); }
  else {
    const flank = tg.id % 2 ? 1 : -1, ang = Math.atan2(c.y - near.y, c.x - near.x) + flank * (0.7 + rand() * 0.5);
    ax = near.x + Math.cos(ang) * 18; ay = near.y + Math.sin(ang) * 18;
  }
  ax = clamp(ax, 3, MW - 4); ay = clamp(ay, 3, MH - 4);
  for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, 'move', ax + (f ? 3 : -3), ay, near ? { fx: near.x - ax, fy: near.y - ay } : { fx: 0, fy: side === REP ? -1 : 1 });
}
function bestPerch(tac, x, y, threat, look) {
  // with targets to watch (snipers), a spot that actually sees them counts for a lot more than height
  const map = tac.map, n = look && look.length ? 26 : 16, R = look && look.length ? 9 : 7;
  let best = { x, y }, bs = -1e9;
  for (let k = 0; k < n; k++) {
    const a = rand() * TAU, r = k ? 1 + rand() * R : 0;
    const px = clamp(x + Math.cos(a) * r, 2, MW - 3), py = clamp(y + Math.sin(a) * r, 2, MH - 3), i = tIdx(px | 0, py | 0);
    if (!map.pass[i]) continue;
    let s = map.h[i] * 1.2 + coverAt(map, px, py, threat ? threat.x - px : 0, threat ? threat.y - py : 0) * 2.5 + (OBP[map.ob[i]].conceal ? 0.8 : 0) - r * 0.06;
    if (look && look.length) s += Math.min(3, seesFrom(map, px, py, look)) * 1.8;
    if (s > bs) { bs = s; best = { x: px, y: py }; }
  }
  return best;
}
// how many of the points in `look` a standing trooper at (x,y) could see
function seesFrom(map, x, y, look) {
  const z = groundH(map, x, y) + 0.85; let n = 0;
  for (const e of look) if (los(map, x, y, z, e.x, e.y, groundH(map, e.x, e.y) + 0.6)) n++;
  return n;
}
// the enemies a side knows about near (x,y): in sight now or seen in the last 40 s, nearest first
function knownFoes(tac, side, x, y, r, max) {
  const out = [];
  for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct) { const d = Math.hypot(e.x - x, e.y - y); if (d < r) out.push({ x: e.x, y: e.y, d }); }
  if (out.length < max) for (const m of tac.lastSeen[side].values()) { if (tac.t - m.t > 40) continue; const d = Math.hypot(m.x - x, m.y - y); if (d < r && !out.some(o => Math.abs(o.x - m.x) < 2 && Math.abs(o.y - m.y) < 2)) out.push({ x: m.x, y: m.y, d }); }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, max);
}
// commando droids and scouts close to the enemy cloak now and then
function stealthAI(tac) {
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE || !u.T.stealth || u.pc || tac.t < u.abilT + 14) continue;
    const ct = contactNear(tac, u.side, u.x, u.y, 22);
    if (ct) u.abilT = tac.t + 6;
  }
}
function groupAI(tac, tg, force) {
  if (tg.offmap) return;
  if (tg.infil) { infilAI(tac, tg); return; }   // (droids in clone armour have their own plan)
  const K = GK[tg.kind], ord = tg.order;
  if (!ord) return;
  if (playerHolds(tg.side, 1, tg.id) && !force) return;
  if (ord.type === 'board' || tg.inbound) return;
  const c = groupCentroid(tg); if (!c) return;
  // a pinned or shaken squad helps itself: the sergeant rallies it, or it pops smoke toward the threat
  if (tg.side === REP && K.inf && !K.hero && !playerHolds(REP, 1, tg.id)) {
    const alive = tg.members.filter(u => u.st === ST_ALIVE);
    const pinned = alive.filter(u => u.sup > SUP.pinned).length, avgM = sumOf(alive, u => u.mor) / Math.max(1, alive.length);
    if (alive.length >= 3 && (pinned >= alive.length * 0.4 || avgM < 38)) {
      if ((avgM < 45 || tg.broken) && !((tg.rallyCd || 0) > tac.t)) rallyGroup(tac, tg);
      else if (pinned >= alive.length * 0.4 && smokeLeft(tg) > 0 && tac.t - (tg.smokeT || -99) > 30) {
        const ct = contactNear(tac, tg.side, c.x, c.y, 26);
        if (ct) { tg.smokeT = tac.t; throwSmoke(tac, tg, c.x + (ct.x - c.x) * 0.3, c.y + (ct.y - c.y) * 0.3); }
      }
    }
  }
  if (tg.side === CIS && K.inf && !K.hero && smokeLeft(tg) > 0 && tac.t - (tg.smokeT || -99) > 40 && !playerHolds(CIS, 1, tg.id) && (ord.type === 'move' || ord.type === 'assault' || ord.type === 'retreat')) {
    const alive = tg.members.filter(u => u.st === ST_ALIVE);
    const hurt = alive.filter(u => u.sup > 0.2).length, open = alive.filter(u => (u.cov || 0) < 0.2).length;
    // (losses over the last 20 s count too: droids shrug off suppression but not dying)
    if (!tg.lossMark || tac.t - tg.lossMark.t > 20) tg.lossMark = { t: tac.t, n: alive.length };
    const bleeding = tg.lossMark.n - alive.length >= 2;
    if (alive.length >= 3 && (hurt >= alive.length * 0.3 || bleeding || ord.type === 'retreat') && open >= alive.length * 0.4) {
      const ct = contactNear(tac, tg.side, c.x, c.y, 26);
      if (ct) { tg.smokeT = tac.t; throwSmoke(tac, tg, c.x + (ct.x - c.x) * 0.35, c.y + (ct.y - c.y) * 0.35); }
    }
  }
  if (tg.side === REP && tg.kind === 'clone_squad' && !playerHolds(REP, 1, tg.id) && tac.t - (tg.ionT || -99) > 20) {
    const ct = contactNear(tac, REP, c.x, c.y, 11);
    if (ct) { let dk = 0, n = 0, veh = 0; for (const e of unitsNear(tac, CIS, ct.x, ct.y, 3, _near)) { if (e.stunUntil > tac.t) continue; if (e.T.veh) veh++; if (!e.T.droid) continue; n++; if (e.k === 'dk' && e.dep && !(e.shOff > tac.t)) dk++; }
      const ownArmour = unitsNear(tac, REP, ct.x, ct.y, 4.2, []).some(v => v.T.veh && !v.T.air);   // (it would fry our own vehicles too)
      if ((dk || veh || n >= 10) && !ownArmour) for (let f = 0; f < K.fts; f++) if (throwGrenade(tac, tg, f, ct.x, ct.y, true)) { tg.ionT = tac.t; break; } }
  }
  // morale collapse (clones)
  if (tg.side === REP && K.inf) {
    const alive = tg.members.filter(u => u.st === ST_ALIVE);
    const avg = sumOf(alive, u => u.mor) / alive.length;
    if (avg < 22 && !tg.broken) { tg.broken = true; for (let f = 0; f < K.fts; f++) setFTOrder(tac, tg, f, 'retreat', tg.rally.x + (f - 1.5) * 2.5, tg.rally.y); logEvent(REP, 1, `${tg.ag.name} (${tg.co.ac.name}) is falling back — morale broken.`, { ceil: 3, kind: 'bad' }); return; }
    if (tg.broken) { if (avg > 55) { tg.broken = false; tg.planKey = null; } else return; }
  }
  if (K.role && ord.type !== 'retreat') { teamAI(tac, tg, K, c, force); return; }
  const P = { x: ord.x, y: ord.y };
  const key = ord.type + '|' + Math.round(P.x) + '|' + Math.round(P.y);
  if (ord.type === 'retreat') return;
  if (ord.type === 'hold' || ord.type === 'defend') {
    if (tg.planKey === key && !force) return;
    tg.planKey = key;
    const face = threatDir(tac, tg, P.x, P.y);
    const px = -face.fy, py = face.fx;
    for (let f = 0; f < K.fts; f++) { const off = (f - (K.fts - 1) / 2) * (K.veh ? 6 : 5); setFTOrder(tac, tg, f, 'hold', P.x + px * off, P.y + py * off, face); }
    return;
  }
  if (ord.type === 'suppress') {
    if (tg.planKey === key && !force) return;
    tg.planKey = key;
    // (fire at the spot from where the team is, or from just inside its range of it — never walk up to it)
    const lead = tg.members.find(u => u.st === ST_ALIVE), rng = ((lead && WPN[lead.T.w]) || WPN.rifle).rng, stand = rng * 0.8;
    for (let f = 0; f < K.fts; f++) {
      const fc = groupCentroid(tg, f) || c, d = Math.hypot(P.x - fc.x, P.y - fc.y), k = d > stand ? (d - stand) / d : 0;
      setFTOrder(tac, tg, f, 'suppress', fc.x + (P.x - fc.x) * k, fc.y + (P.y - fc.y) * k, { sx: P.x, sy: P.y });
    }
    return;
  }
  // move / assault
  const key2 = key;
  const dist = Math.hypot(P.x - c.x, P.y - c.y);
  const face = threatDir(tac, tg, P.x, P.y);
  const px = -face.fy, py = face.fx;
  if (dist < 4) {
    if (tg.planKey !== key2 + 'arr') { tg.planKey = key2 + 'arr'; for (let f = 0; f < K.fts; f++) { const off = (f - (K.fts - 1) / 2) * 5; setFTOrder(tac, tg, f, 'hold', P.x + px * off, P.y + py * off, face); } }
    return;
  }
  const contact = contactNear(tac, tg.side, c.x, c.y, 26);
  const canBound = tg.side === REP && K.fts >= 4 && ord.type === 'assault' && contact;
  if (!canBound) {
    if (tg.planKey === key2 && !force) return;
    tg.planKey = key2;
    for (let f = 0; f < K.fts; f++) { const off = (f - (K.fts - 1) / 2) * (K.veh ? 6 : tg.side === CIS ? 6 : 4); setFTOrder(tac, tg, f, ord.type === 'move' ? 'move' : 'assault', P.x + px * off, P.y + py * off, face); }
    return;
  }
  // bounding overwatch: one element moves while the other suppresses
  if (!tg.bound || tg.bound.key !== key2) tg.bound = { key: key2, phase: 0, t: -99 };
  const B = tg.bound;
  const mover = B.phase % 2 === 0 ? [0, 1] : [2, 3], cover = B.phase % 2 === 0 ? [2, 3] : [0, 1];
  const arrived = mover.every(f => { const o = tg.ftOrd[f]; if (!o) return true; const mm = tg.members.filter(u => u.ft === f && u.st === ST_ALIVE); return mm.every(u => Math.hypot(u.tx - u.x, u.ty - u.y) < 1.2 || u.sup > 0.68); });
  if (B.t < 0 || arrived || tac.t - B.t > 14) {
    B.phase++; B.t = tac.t;
    const nm = B.phase % 2 === 0 ? [0, 1] : [2, 3], nc = B.phase % 2 === 0 ? [2, 3] : [0, 1];
    const cc = groupCentroid(tg, nc[0]) || c;
    const dx = P.x - cc.x, dy = P.y - cc.y, dl = Math.hypot(dx, dy) || 1;
    const leap = Math.min(dl, 9);
    const wx = cc.x + dx / dl * leap, wy = cc.y + dy / dl * leap;
    nm.forEach((f, j) => setFTOrder(tac, tg, f, 'assault', wx + px * (j ? 3 : -3), wy + py * (j ? 3 : -3), face));
    nc.forEach(f => { const fc = groupCentroid(tg, f); if (fc) setFTOrder(tac, tg, f, 'suppress', fc.x, fc.y, { sx: contact.x, sy: contact.y, fx: face.fx, fy: face.fy }); });
  }
}

// ---------------------------------------------------------------------------
// Company AI (level 2 when the player doesn't hold it)
//  Each company in a lane gets its own stretch of it and a place in depth: the first one or two hold (or attack)
//  the line, the rest stay about 15-20 tiles behind as a second line that takes over. Attacks go in phases: close to
//  striking distance of the enemy line, soften it (base of fire, mortars, artillery, smoke), assault into it, then dig
//  in on what was taken before moving on. Nobody walks past an enemy line that is still standing. A clone company
//  that is spent falls back behind the next line; droids keep coming in waves. Defenders counterattack an
//  objective they lost while it's weakly held. Tanks stay just behind their infantry.
// ---------------------------------------------------------------------------
function laneObjectives(tac, lane) { return tac.objs.filter(o => o.lane === lane && o.kind === 'cp').sort((a, b) => b.y - a.y); } // Republic-side first
function coAlive(tco) { let n = 0; for (const g of tco.groups) if (!g.offmap) for (const u of g.members) if (u.st === ST_ALIVE) n++; return n; }
function coFrac(tco) { const n = coAlive(tco); if (n > (tco.n0 || 0)) tco.n0 = n; return tco.n0 ? n / tco.n0 : 1; }
function coMorale(tco) { let n = 0, m = 0; for (const g of tco.groups) for (const u of g.members) if (u.st === ST_ALIVE && u.T.inf && !u.T.droid && !u.T.hero) { n++; m += u.mor; } return n ? m / n : 100; }
function coCentroid(tco) { let x = 0, y = 0, n = 0; for (const g of tco.groups) if (!g.offmap) for (const u of g.members) if (u.st === ST_ALIVE && !u.T.hero && !u.T.struct) { x += u.x; y += u.y; n++; } return n ? { x: x / n, y: y / n, n } : null; }
// the enemy's line in a strip of the field: the third-nearest of their troops we can see (a straggler or two don't count)
function enemyLineIn(tac, side, x0, x1) {
  const ys = [];
  for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct && e.x >= x0 && e.x < x1) ys.push(e.y);
  if (ys.length < 3) return null;
  ys.sort((a, b) => side === REP ? b - a : a - b);   // (the Republic's edge is +y: the enemy nearest it has the largest y)
  return { y: ys[2], n: ys.length };
}
function laneContact(tac, side, x0, x1) {
  let n = 0, x = 0, y = 0;
  for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct && e.x >= x0 && e.x < x1) { n++; x += e.x; y += e.y; }
  return n >= 2 ? { x: x / n, y: y / n, n } : null;
}
function countNear(tac, side, x, y, r) { let n = 0; for (const u of unitsNear(tac, side, x, y, r, _near)) if (u.st === ST_ALIVE && !u.T.struct) n++; return n; }
function spottedNear(tac, side, x, y, r) { let n = 0; for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct && (e.x - x) ** 2 + (e.y - y) ** 2 < r * r) n++; return n; }
function laneState(tac, side, lane) { const L = tac.laneSt || (tac.laneSt = {}); return L[side + lane] || (L[side + lane] = { fallback: 0 }); }
function lanePeers(tac, side, lane) {
  return [...tac.cos.values()].filter(c => c.side === side && c.ac.lane === lane && !c.ac.armor && !isReserve(c.ac) && coAlive(c) > 0)
    .sort((a, b) => (((a.backUntil || 0) > tac.t) - ((b.backUntil || 0) > tac.t)) || a.id - b.id);
}
// a company's place in its lane: on the front line or the one behind, and which stretch of it
function coSlot(tac, tco) {
  const peers = lanePeers(tac, tco.side, tco.ac.lane);
  let i = peers.indexOf(tco); if (i < 0) i = peers.length;
  // the front: two companies in good shape (a spent droid company keeps attacking, and a fresh one joins it)
  let k1 = 0, ok = 0;
  for (const c of peers) { k1++; if (tco.side === REP || coFrac(c) >= 0.45) ok++; if (ok >= 2) break; }
  const front = i < k1;
  return { front, j: front ? i : i - k1, n: front ? Math.max(1, k1) : Math.max(1, peers.length - k1), peers, k1 };
}
// the lane the side puts its weight behind when attacking (droids: their chosen main sector)
function mainEffort(tac, side) {
  const b = tac.b;
  if (side === CIS) return b.cisFocus ? b.cisFocus.lane : null;
  if (playerHolds(side, 3, b.id)) return null;          // the player's battalion attacks the way they ordered
  const M = tac.main || (tac.main = {});
  if (M[side] && tac.t - M[side].t < 90) return M[side].lane;
  let best = null, bs = -1;
  for (let l = 0; l < 3; l++) {
    if (!laneObjectives(tac, l).some(o => o.owner !== side)) continue;
    let own = 0, foe = 0;
    for (const u of tac.units) if (u.st === ST_ALIVE && u.side === side && !u.T.struct && laneOfX(u.x) === l) own++;
    for (const e of tac.spotted[side]) if (e.st === ST_ALIVE && !e.T.struct && laneOfX(e.x) === l) foe++;
    const sc = (own + 1) / (foe + 1);
    if (sc > bs) { bs = sc; best = l; }
  }
  M[side] = { lane: best, t: tac.t };
  if (best !== null && PL.side === side && !PL.observer) logEvent(side, 3, `${b.name}: the main attack goes in on the ${LANE_NAMES[best].toLowerCase()}; the other sectors pin the enemy down.`, { ceil: 4 });
  return best;
}
// soften the enemy line before an assault: mortars now, the battalion's guns when they're free
function requestPrep(tac, side, x, y, main) {
  const P = tac.prep || (tac.prep = { REP: null, CIS: null });
  P[side] = { x, y, t: tac.t, main };
  if (typeof requestMortar === 'function') requestMortar(tac, side, x, y, main ? 6 : 3, 'he');
}
// clones cover the last dash with smoke laid in front of the enemy line
function screenAssault(tac, tco, x, y) {
  const back = tco.side === REP ? 1 : -1;
  const tg = tco.groups.find(g => !g.offmap && GK[g.kind].inf && !GK[g.kind].hero && smokeLeft(g) > 0 && g.members.some(u => u.st === ST_ALIVE));
  if (tg && tac.t - (tg.smokeT || -99) > 20) { tg.smokeT = tac.t; throwSmoke(tac, tg, x, y + back * 4); }
  // and the mortars drop a wider screen across the front of the assault
  if (tco.side === REP && tac.t - (tco.mSmokeT || -99) > 45 && typeof requestMortar === 'function') { tco.mSmokeT = tac.t; requestMortar(tac, REP, x, y + back * 5, 2, 'smoke'); }
}
function coPlan(tac, tco) {
  const ac = tco.ac, side = tco.side, ord = ac.order || { type: 'defend', lane: ac.lane }, lane = ac.lane;
  const back = side === REP ? 1 : -1, frontY = uToY(tac.b.lanes[lane].p);
  if (ord.type === 'move' && ord.x !== undefined) return { type: 'move', x: ord.x, y: ord.y };
  if (ord.type === 'retreat' || tco.bn.pendingMove) return { type: 'retreat', x: laneCX(lane), y: side === REP ? MH - 2 : 1 };
  if (ord.type === 'reserve') return { type: 'move', x: laneCX(lane), y: clamp(frontY + back * 22, 3, MH - 4) };
  const S = coSlot(tac, tco), w = MW / 3, lx0 = lane * w, lx1 = lx0 + w, LS = laneState(tac, side, lane);
  const spread = (cx, gap) => clamp(cx + (S.j - (S.n - 1) / 2) * gap, lx0 + 4, lx1 - 4);
  const objs = laneObjectives(tac, lane);
  // a clone company that's spent or shaken falls back behind the next line; the one behind steps up
  if (side === REP && S.front && (tco.backUntil || 0) <= tac.t && (coFrac(tco) < 0.42 || coMorale(tco) < 32) && S.peers.length > 1) {
    tco.backUntil = tac.t + 70; LS.fallback = tac.t + 45; tco.atk = null;
    logEvent(side, 2, `${tac.b.name}: ${ac.name} falls back to regroup; the next line takes over.`, { ceil: 3 });
    return coPlan(tac, tco);
  }
  if (ord.type === 'attack') {
    // dig in on an objective just taken before going on
    if (tco.atk && tco.atk.obj && tco.atk.obj.owner === side) {
      if (!tco.atk.held) tco.atk.held = tac.t;
      if (tac.t - tco.atk.held < (side === REP ? 30 : 12)) return { type: 'defend', phase: 'dig', x: spread(tco.atk.obj.x, 22), y: tco.atk.obj.y, text: 'Dig in on the objective' };
    }
    return attackPlan(tac, tco, S, objs, spread, lx0, lx1, null);
  }
  // ---- defend ----
  const own = side === REP ? objs.filter(o => o.owner === REP).pop() : objs.find(o => o.owner === CIS);
  const my = own ? { x: own.x, y: own.y } : { x: laneCX(lane), y: clamp(frontY + back * 4, 3, MH - 4) };
  const fb = LS.fallback > tac.t;
  const mainY = clamp(my.y + (fb ? back * 15 : 0), 3, MH - 4);
  // counterattack an objective we lost here, while it's weakly held and our line still stands
  if (S.front && !fb) {
    const lost = objs.filter(o => o.lostBy === side && o.owner !== side && tac.t - (o.lostT || -1e9) < 300)
      .sort((a, c) => Math.abs(a.y - my.y) - Math.abs(c.y - my.y))[0];
    if (lost) {
      const ours = sumOf(S.peers.slice(0, S.k1), coAlive), theirs = spottedNear(tac, side, lost.x, lost.y, 13);
      if (theirs <= ours * 0.8) { const P = attackPlan(tac, tco, S, objs, spread, lx0, lx1, lost); P.text = 'Counterattack!'; return P; }
    }
  }
  if (S.front) return { type: 'defend', phase: fb ? 'line2' : 'line', x: spread(my.x, 22), y: mainY };
  return { type: 'defend', phase: 'depth', x: spread(laneCX(lane), 20), y: clamp(mainY + back * 15, 3, MH - 4) };
}
// an attack in phases (or a counterattack on one objective: goalObj)
function attackPlan(tac, tco, S, objs, spread, lx0, lx1, goalObj) {
  const side = tco.side, lane = tco.ac.lane, back = side === REP ? 1 : -1;
  let G = null;
  if (goalObj) G = { x: goalObj.x, y: goalObj.y, obj: goalObj };
  else {
    const next = side === REP ? objs.find(o => o.owner !== REP) : objs.slice().reverse().find(o => o.owner !== CIS);
    if (next) G = { x: next.x, y: next.y, obj: next };
    else if (side === REP && lane === 1 && tac.relays.some(r => r.st === ST_ALIVE)) { const r = tac.relays.find(r => r.st === ST_ALIVE); G = { x: r.x, y: r.y + 3 }; }
    else { const ct = laneContact(tac, side, lx0, lx1); if (ct) G = { x: ct.x, y: ct.y, hunt: true }; }
  }
  if (!G) {   // nothing left to take in this lane: hold the last objective taken
    const own = side === REP ? objs.filter(o => o.owner === REP).pop() : objs.find(o => o.owner === CIS);
    return { type: 'defend', phase: 'line', x: spread(own ? own.x : laneCX(lane), 22), y: own ? own.y : uToY(tac.b.lanes[lane].p) };
  }
  // the line behind follows ~18 tiles back, in its own stretch
  if (!S.front) {
    let fy = 0, fn = 0; for (const c of S.peers.slice(0, S.k1)) { const cc = coCentroid(c); if (cc) { fy += cc.y; fn++; } }
    const y = fn ? fy / fn : G.y + back * 22;
    return { type: 'support', phase: 'follow', x: spread(laneCX(lane), 20), y: clamp(y + back * 18, 3, MH - 4) };
  }
  const sx = spread(G.x, 22);
  const gk = (G.obj ? 'o' + G.obj.id : 'h') + (goalObj ? 'c' : '');
  if (!tco.atk || tco.atk.goal !== gk) tco.atk = { goal: gk, obj: G.obj || null, ph: 'advance', t: tac.t };
  const st = tco.atk, c = coCentroid(tco) || { x: sx, y: G.y + back * 20 };
  const ef = enemyLineIn(tac, side, sx - 11, sx + 11);
  // their line counts when it stands between us and the goal (or on it)
  const ahead = ef && (side === REP ? ef.y > G.y - 3 && ef.y < c.y + 4 : ef.y < G.y + 3 && ef.y > c.y - 4);
  const LD = ahead ? clamp(ef.y + back * 11, 3, MH - 4) : G.y;
  const main = goalObj ? true : (() => { const m = mainEffort(tac, side); return m === null || m === lane; })();
  if (st.ph === 'advance') {
    if (!ahead) { st.ph = 'assault'; st.t = tac.t; }
    else if (Math.abs(c.y - LD) < 5 || contactNear(tac, side, c.x, c.y, 13)) { st.ph = 'prep'; st.t = tac.t; requestPrep(tac, side, sx, ef.y, main); }
  }
  if (st.ph === 'prep') {
    const own = countNear(tac, side, sx, LD, 16), odds = (own + 1) / ((ahead ? spottedNear(tac, side, sx, ef.y, 12) : 0) + 1);
    const need = side === REP ? (main ? 20 : 50) : (main ? 6 : 18);
    const go = !ahead || ef.n < 4 || (tac.t - st.t > need && (main || odds > 1.1 || tac.t - st.t > 90));
    if (go) { st.ph = 'assault'; st.t = tac.t; if (side === REP && ahead) screenAssault(tac, tco, sx, ef.y); }
  }
  if (st.ph === 'assault' && side === REP && !main && ahead && tac.t - st.t > 50) {
    // a pinning attack that stalls goes back to firing from its line instead of bleeding out
    const own = countNear(tac, side, sx, ef.y + back * 6, 14), theirs = spottedNear(tac, side, sx, ef.y, 12);
    if (own < theirs * 0.8) { st.ph = 'prep'; st.t = tac.t; }
  }
  if (st.ph === 'advance') return { type: 'attack', phase: 'advance', x: sx, y: LD, ex: sx, ey: ahead ? ef.y : G.y };
  if (st.ph === 'prep') return { type: 'attack', phase: 'prep', x: sx, y: LD, ex: sx, ey: ahead ? ef.y : G.y, text: main ? 'Prepare the assault' : 'Pin them down' };
  // the assault closes on their line to point-blank range, never past it; once the line gives, on to the objective
  const ay = ahead ? clamp(ef.y + back * (side === REP ? 3 : 1.5), 3, MH - 4) : G.y;
  return { type: 'attack', phase: 'assault', x: sx, y: ay, ex: sx, ey: ahead ? ef.y : G.y, text: G.hunt ? 'Clear the sector' : 'Assault' };
}
function companyAI(tac, tco) {
  if (playerHolds(tco.side, 2, tco.id)) return;
  const groups = tco.groups.filter(g => !g.offmap && g.members.some(u => u.st === ST_ALIVE));
  if (!groups.length) return;
  if (tco.ac.armor) { armorCoAI(tac, tco, groups); return; }
  const P = coPlan(tac, tco);
  const key = P.type + '|' + (P.phase || '') + '|' + Math.round(P.x / 3) + '|' + Math.round(P.y / 3);
  if (tco.plan === key && tac.t - (tco.planT || 0) < 25) return;
  tco.plan = key; tco.planT = tac.t; tco.ph = P.phase || P.type;
  issueCoOrders(tac, tco, groups, P);
}
function issueCoOrders(tac, tco, groups, P) {
  const side = tco.side, back = side === REP ? 1 : -1, text = P.text ? { text: P.text } : undefined;
  if (P.type === 'retreat') { for (const g of groups) setGroupOrder(tac, g, 'retreat', P.x, P.y); return; }
  if (P.type === 'move') { groups.forEach((g, i) => setGroupOrder(tac, g, 'move', P.x + (i - (groups.length - 1) / 2) * 6, P.y)); return; }
  const special = groups.filter(g => GK[g.kind].hero || g.kind === 'hq_rep' || g.kind === 'hq_cis');
  const teams = groups.filter(g => GK[g.kind].role && !special.includes(g));
  let inf = groups.filter(g => !GK[g.kind].veh && !special.includes(g) && !teams.includes(g));
  const veh = groups.filter(g => GK[g.kind].veh && !teams.includes(g));
  for (const g of teams) setGroupOrder(tac, g, 'hold', P.x, P.y + back * 6);   // (snipers, scouts and raiders run themselves)
  // squads down to two men drop back with the command section to regroup
  const spent = inf.filter(g => g.members.filter(u => u.st === ST_ALIVE).length <= 2 && g.members.length >= 5);
  inf = inf.filter(g => !spent.includes(g));
  for (const g of spent) setGroupOrder(tac, g, 'hold', P.x + rrange(-3, 3), clamp(P.y + back * 10, 3, MH - 4), { text: 'Regroup' });
  const n = inf.length, gap = side === REP ? 6 : 6.5, lat = (i, k, m) => P.x + (i - ((m || n) - 1) / 2) * gap + (k || 0);
  const hq = (y) => { for (const g of special) if (!GK[g.kind].hero) setGroupOrder(tac, g, 'hold', P.x, clamp(y, 3, MH - 4), { text: 'Command post' }); };
  const heroes = special.filter(g => GK[g.kind].hero);
  if (P.type === 'defend' || P.type === 'support') {
    inf.forEach((g, i) => setGroupOrder(tac, g, 'hold', lat(i), clamp(P.y + (i % 2 ? back * 2 : 0), 3, MH - 4), text));
    for (const g of heroes) setGroupOrder(tac, g, 'hold', P.x, clamp(P.y + back * 3, 3, MH - 4));
    hq(P.y + back * 7);
    veh.forEach((g, i) => setGroupOrder(tac, g, 'hold', P.x + (i - (veh.length - 1) / 2) * 10, clamp(P.y + back * 9, 3, MH - 4)));
    return;
  }
  if (P.phase === 'advance') {
    inf.forEach((g, i) => setGroupOrder(tac, g, side === CIS ? 'assault' : 'move', lat(i), P.y, { text: 'Advance' }));
    for (const g of heroes) setGroupOrder(tac, g, 'move', P.x, clamp(P.y + back * 2, 3, MH - 4));
    hq(P.y + back * 9);
    veh.forEach((g, i) => setGroupOrder(tac, g, 'assault', P.x + (i - (veh.length - 1) / 2) * 10, clamp(P.y + back * 11, 3, MH - 4)));
    return;
  }
  if (P.phase === 'prep') {
    // in position short of their line: everyone fires; the guns and mortars do the rest
    inf.forEach((g, i) => setGroupOrder(tac, g, 'hold', lat(i), clamp(P.y + (i % 2 ? back * 1.5 : 0), 3, MH - 4), text));
    for (const g of heroes) setGroupOrder(tac, g, 'hold', P.x, clamp(P.y + back * 2, 3, MH - 4));
    hq(P.y + back * 8);
    veh.forEach((g, i) => setGroupOrder(tac, g, 'hold', P.x + (i - (veh.length - 1) / 2) * 10, clamp(P.y + back * 8, 3, MH - 4)));
    return;
  }
  // assault: clones keep one or two squads as a base of fire and bound the rest in; droids go in as one wave
  for (const g of heroes) setGroupOrder(tac, g, 'assault', P.x, P.y, { text: 'Lead the assault' });
  hq(P.y + back * 10);
  if (side === REP) {
    const contact = contactNear(tac, side, P.x, P.y, 22);
    const nBase = contact && n >= 4 ? 2 : (contact && n >= 3 ? 1 : 0);
    inf.forEach((g, i) => {
      if (i < nBase) { const c = groupCentroid(g); const far = !c || Math.abs(c.y - P.y) > 18; if (far) setGroupOrder(tac, g, 'move', P.x + (i ? 6 : -6), clamp(P.y + back * 12, 3, MH - 4), { text: 'Base of fire' }); else setGroupOrder(tac, g, 'suppress', P.ex + (i ? 5 : -5), P.ey, { text: 'Base of fire' }); }
      else { const k = i - nBase, m = n - nBase; setGroupOrder(tac, g, 'assault', lat(k, 0, m), P.y, text); }
    });
  } else inf.forEach((g, i) => setGroupOrder(tac, g, 'assault', lat(i) + rrange(-2, 2), P.y + rrange(-2, 2), text));
  veh.forEach((g, i) => setGroupOrder(tac, g, 'assault', P.x + (i - (veh.length - 1) / 2) * 10, clamp(P.y + back * 12, 3, MH - 4)));
}
// armor fights with its infantry: just behind the front companies of its lane, never out ahead of them
function armorCoAI(tac, tco, groups) {
  const side = tco.side, lane = tco.ac.lane, back = side === REP ? 1 : -1, ord = tco.ac.order || { type: 'defend' };
  let P;
  if (ord.type === 'retreat' || tco.bn.pendingMove) P = { t: 'retreat', x: laneCX(lane), y: side === REP ? MH - 2 : 1 };
  else if (ord.type === 'move' && ord.x !== undefined) P = { t: 'move', x: ord.x, y: ord.y };
  else {
    const S = lanePeers(tac, side, lane).slice(0, 2);
    let x = 0, y = 0, n = 0; for (const c of S) { const cc = coCentroid(c); if (cc) { x += cc.x * cc.n; y += cc.y * cc.n; n += cc.n; } }
    const atk = ord.type === 'attack';
    if (n) P = { t: atk ? 'assault' : 'hold', x: x / n, y: clamp(y / n + back * (atk ? 7 : 10), 3, MH - 4) };
    else P = { t: 'hold', x: laneCX(lane), y: clamp(uToY(tac.b.lanes[lane].p) + back * 8, 3, MH - 4) };
  }
  const key = P.t + '|' + Math.round(P.x / 4) + '|' + Math.round(P.y / 4);
  if (tco.plan === key && tac.t - (tco.planT || 0) < 20) return;
  tco.plan = key; tco.planT = tac.t;
  groups.forEach((g, i) => setGroupOrder(tac, g, P.t, clamp(P.x + (i - (groups.length - 1) / 2) * 9, 3, MW - 4), P.y,
    { text: P.t === 'assault' ? 'Armor: support the infantry' : P.t === 'hold' ? 'Armor: behind the line' : undefined }));
}

// ---------------------------------------------------------------------------
// Battalion AI, hot (level 3 when the player doesn't hold it)
// ---------------------------------------------------------------------------
function battalionAIHot(tac, side) {
  const b = tac.b;
  aiBattleLanes(side, b);
  if (side === CIS && !W.noCisTactics) cisTactics(tac);
  // fire support on spotted concentrations
  const S = b.support[side];
  const bns = battleBns(b, side);
  const pr = tac.prep && tac.prep[side];
  if (!S.arty && bns.some(x => x.arty > 0) && pr && pr.main && tac.t - pr.t < 25 && !unitsNear(tac, side, pr.x, pr.y, 7, _near).length) { callArtillery(tac, side, pr.x, pr.y, false); pr.main = false; }
  if (!S.arty && bns.some(x => x.arty > 0)) { const t = bestCluster(tac, side, 10, 8, false, true); if (t) { const heavy = side === REP && tac.spotted.REP.some(e => (e.k === 'dk' || e.T.veh) && Math.hypot(e.x - t.x, e.y - t.y) < 6); callArtillery(tac, side, t.x, t.y, heavy && rand() < 0.6); } }
  if (!S.air && (side === REP ? bns.some(x => x.gunships > 0) : true)) { const t = bestCluster(tac, side, 12, 16, true); if (t) callAirStrike(tac, side, t.x, t.y); }
  if (canBombard(W.planets[b.planetId].systemId, side)) {
    const relay = tac.relays.find(r => r.st === ST_ALIVE && spottedBy(tac, side, r));
    if (side === REP && relay) callOrbital(tac, side, relay.x, relay.y);
    else { const t = bestCluster(tac, side, 12, 22, true, true); if (t) { if (side === REP && rand() < 0.4) callIonStrike(tac, side, t.x, t.y); else callOrbital(tac, side, t.x, t.y); } }
  }
}
// ---- Separatist battle doctrine: mass on one sector, time the droidekas, hold the forts ----
function cisTactics(tac) {
  const b = tac.b, side = CIS;
  const cos = [...tac.cos.values()].filter(t => t.side === CIS && !t.ac.armor);
  if (!cos.length) return;
  // 1) one main sector: where the clones are thinnest (sticky for 90 s)
  if (b.posture.CIS === 'attack' && (!b.cisFocus || tac.t - b.cisFocus.t > 90)) {
    const repLoad = [0, 0, 0];
    for (const t of tac.cos.values()) if (t.side === REP && !t.ac.armor) repLoad[t.ac.lane] += coStrength(t.ac);
    const lane = repLoad.indexOf(Math.min(...repLoad));
    b.cisFocus = { lane, t: tac.t };
    logEvent(CIS, 3, `${b.name}: main assault on the ${LANE_NAMES[lane]} sector.`, { ceil: 4 });
  }
  if (b.posture.CIS === 'attack' && b.cisFocus && tEvery(tac, 'cisMass', 40, 4)) {
    // pull one more company into the main sector from the quietest other one
    const others = cos.filter(t => t.ac.lane !== b.cisFocus.lane && !isReserve(t.ac));
    const quiet = others.sort((a, c) => coStrength(c.ac) - coStrength(a.ac))[0];
    if (quiet && others.filter(t => t.ac.lane === quiet.ac.lane).length > 1) { quiet.ac.lane = b.cisFocus.lane; quiet.ac.order = { type: 'attack', lane: b.cisFocus.lane, t: W.t, text: `Mass on the ${LANE_NAMES[b.cisFocus.lane]} sector` }; quiet.plan = null; }
  }
  // 2) droidekas roll in when the clones are pinned, or when they are close
  for (const t of cos) {
    if (tac.t - (t.dkT || -99) < 60) continue;
    const dks = t.groups.filter(g => g.kind === 'dk_squad' && g.members.some(u => u.st === ST_ALIVE));
    if (!dks.length) continue;
    const c = groupCentroid(t.groups.find(g => g.members.some(u => u.st === ST_ALIVE)) || dks[0]);
    if (!c) continue;
    let pinned = 0, near = 0, sx = 0, sy = 0;
    for (const v of unitsNear(tac, REP, c.x, c.y, 18, _near)) { if (!v.T.inf || v.st !== ST_ALIVE) continue; near++; sx += v.x; sy += v.y; if (v.sup > 0.6) pinned++; }
    if (near >= 4 && (pinned >= near * 0.4 || near >= 10)) { t.dkT = tac.t; droidekaRush(tac, t, sx / near, sy / near); }
  }
  // 3) vulture droids go for the walkers first
  const S = b.support.CIS;
  if (!S.air) { const t = bestCluster(tac, side, 12, 12, true); if (t && (t.n >= 20 || tac.spotted.CIS.some(e => e.T.veh && Math.hypot(e.x - t.x, e.y - t.y) < 8))) callAirStrike(tac, side, t.x, t.y); }
}
// ---- clone companies that lose their nerve run ----
function routCheck(tac) {
  for (const t of tac.cos.values()) {
    if (t.side !== REP || t.ac.armor) continue;
    let n = 0, m = 0;
    for (const g of t.groups) for (const u of g.members) if (u.st === ST_ALIVE && u.T.inf) { n++; m += u.mor; }
    if (n < 4) continue;
    const avg = m / n;
    if (!t.routed && avg < 20) {
      t.routed = tac.t;
      for (const g of t.groups) setGroupOrder(tac, g, 'retreat', laneCX(t.ac.lane), MH - 2, { text: 'Routing!' });
      for (const v of tac.units) if (v.side === REP && v.T.inf && v.st === ST_ALIVE && v.g && v.g.co !== t && Math.abs(Math.floor(v.x / (MW / 3)) - t.ac.lane) <= 1) v.mor -= 6;
      W.sides.REP.approval -= 0.3;
      logEvent(REP, 2, `${tac.b.name}: ${t.ac.name} is routing!`, { ceil: 4, kind: 'bad' });
      logEvent(CIS, 2, `${tac.b.name}: a clone company breaks and runs.`, { ceil: 4, kind: 'good' });
    } else if (t.routed && avg > 55 && tac.t - t.routed > 20) { t.routed = 0; t.plan = null; logEvent(REP, 2, `${tac.b.name}: ${t.ac.name} has rallied.`, { ceil: 4, kind: 'good' }); }
  }
}
function bestCluster(tac, side, safety, minCount, preferVehicles, lead) {
  const sp = tac.spotted[side]; if (!sp.length) return null;
  const grid = new Map();
  // with a slow strike (orbital fire, artillery), aim where a moving crowd will be when it lands: troops standing still,
  // pinned, or dug in count in full; troops on the move count for little
  for (const e of sp) { const k = ((e.x / 8) | 0) + ((e.y / 8) | 0) * 20; const r = grid.get(k) || { n: 0, x: 0, y: 0 }; const w = (lead && e.mv && !(e.sup > 0.5) ? 0.35 : 1) * (e.inSmoke || e.sup > SUP.pinned ? 1.4 : 1); r.n += (e.T.veh ? (preferVehicles ? 8 : 3) : 1) * w; r.x += e.x; r.y += e.y; r.c = (r.c || 0) + 1; grid.set(k, r); }
  let best = null;
  for (const r of grid.values()) { if (r.n < minCount) continue; const x = r.x / r.c, y = r.y / r.c; if (unitsNear(tac, side, x, y, safety, _near).length) continue; if (!best || r.n > best.n) best = { n: r.n, x, y }; }
  return best;
}
function aiBattleLanes(side, b) {
  // shared with the statistical model: lane assignment, reserves, morale
  const keepSupport = b.support[side];
  const fake = { REP: Object.assign({}, b.support.REP), CIS: Object.assign({}, b.support.CIS) };
  fake[side].arty = 99; fake[side].air = 99;
  const saved = b.support; b.support = fake;
  try { aiBattleCold(side, b); } finally { b.support = saved; b.support[side] = keepSupport; }
}

// ---------------------------------------------------------------------------
// Fire support, gunships, grenades
// ---------------------------------------------------------------------------
// Air strikes and orbital fire are stratagems: rare, and devastating when they land on a crowd or a tank column.
const STRIKE = { airCd: { REP: 240, CIS: 210 }, bombs: 6, bombR: 3.2, bombDmg: 330, bombAT: 1300, orbCd: 320, orbR: 7, orbDmg: 460, orbAT: 3600 };
// after a strike lands, tell whoever called it what it did (a well-timed one should feel like it)
function strikeWatch(tac, side, credit, after, label) {
  const T2 = tac.strikeTally || (tac.strikeTally = { REP: {}, CIS: {} });
  (tac.strikeRep || (tac.strikeRep = [])).push({ side, credit, at: tac.t + after, i0: T2[side][credit + 'I'] || 0, v0: T2[side][credit + 'V'] || 0, label });
}
function strikeReports(tac) {
  const T2 = tac.strikeTally || { REP: {}, CIS: {} };
  for (let i = tac.strikeRep.length - 1; i >= 0; i--) {
    const r = tac.strikeRep[i]; if (tac.t < r.at) continue;
    tac.strikeRep.splice(i, 1);
    // (two strikes of a kind can overlap: the later report then only counts what came after the earlier one)
    const ni = Math.round((T2[r.side][r.credit + 'I'] || 0) - r.i0), nv = (T2[r.side][r.credit + 'V'] || 0) - r.v0;
    for (const q of tac.strikeRep) if (q.side === r.side && q.credit === r.credit) { q.i0 = Math.max(q.i0, T2[r.side][r.credit + 'I'] || 0); q.v0 = Math.max(q.v0, T2[r.side][r.credit + 'V'] || 0); }
    const what = [ni ? `${ni} ${r.side === REP ? 'droids' : 'troopers'}` : '', nv ? `${nv} ${nv === 1 ? 'vehicle' : 'vehicles'}` : ''].filter(Boolean).join(' and ');
    logEvent(r.side, 3, `${tac.b.name}: ${r.label} ${what ? 'destroyed ' + what : 'hit nothing'}.`, { ceil: 6, kind: ni >= 30 || nv ? 'good' : ni ? '' : 'bad' });
    if (typeof toast === 'function' && !PL.observer && PL.side === r.side && PL.lvl >= 1 && PL.lvl <= 5 && typeof hotBattle === 'function' && hotBattle() === tac.b)
      toast(`${r.label} ${what ? 'destroyed ' + what : 'hit nothing'}.`);
  }
}
function callArtillery(tac, side, x, y, ion) {
  const b = tac.b; if (b.support[side].arty > 0) return false;
  b.support[side].arty = side === REP ? 55 : 45;
  const n = side === REP ? 13 : 15;
  tac.fx.marks.push({ x, y, r: 4.5, side, kind: 'arty', until: tac.t + 11 });
  const spread = markedNear(tac, side, x, y, 8) ? 1.5 : 2.8;   // a scout has eyes on the target: the guns walk it in tighter
  for (let i = 0; i < n; i++) tac.pending.push({ at: tac.t + 6 + rand() * 4, kind: ion ? 'ionshell' : 'shell', side, x: x + gauss() * spread, y: y + gauss() * spread, credit: 'arty' });
  if (ion) tac.fx.marks[tac.fx.marks.length - 1].kind = 'ion';
  logEvent(side, 3, `${b.name}: ${ion ? 'ion' : side === REP ? 'artillery' : 'Hailfire'} barrage called.`, { ceil: 3 });
  strikeWatch(tac, side, 'arty', 14, ion ? 'The ion barrage' : side === REP ? 'The artillery barrage' : 'The Hailfire barrage');
  return true;
}
function callAirStrike(tac, side, x, y) {
  const b = tac.b; if (b.support[side].air > 0) return false;
  const A = battleAir(b), why = airCanStrike(b, side);
  const fightersOnly = why && A[side].ftr >= 1 && airSup(b, side) > -0.5;
  if (why && !fightersOnly) { tac.lastAirWhy = why; return false; }
  b.support[side].air = STRIKE.airCd[side] * (fightersOnly ? 0.5 : 1);
  const n = fightersOnly ? 2 : clamp(Math.round(A[side].atk / 1.2), 2, 4);
  const kind = fightersOnly ? (side === REP ? 'fighter' : 'vulture') : (side === REP ? 'laat' : 'hmp');
  const sy = side === REP ? MH + 10 : -10;
  const ang = Math.atan2(y - sy, (x + (rand() - 0.5) * 20) - x);
  const dir = { x: Math.cos(ang), y: Math.sin(ang) };
  for (let i = 0; i < n; i++) { const off = (i - (n - 1) / 2) * 3.2; tac.air.push({ kind, side, mode: 'strike', x: x - dir.x * (60 + i * 6) - dir.y * off, y: y - dir.y * (60 + i * 6) + dir.x * off, vx: dir.x, vy: dir.y, spd: fightersOnly ? 20 : 14, tx: x - dir.y * off, ty: y + dir.x * off, t0: tac.t, fireT: 0, z: fightersOnly ? 7 : 5, hp: fightersOnly ? 1 : 2, bombs: fightersOnly ? 0 : STRIKE.bombs }); }
  tac.fx.marks.push({ x, y, r: 6, side, kind: 'air', until: tac.t + 7 });
  logEvent(side, 3, `${b.name}: ${n} ${kind === 'laat' ? 'gunship' + (n > 1 ? 's' : '') : kind === 'hmp' ? 'droid gunship' + (n > 1 ? 's' : '') : 'fighters'} inbound for a strike.`, { ceil: 3 });
  strikeWatch(tac, side, 'air', 16, 'The air strike');
  return true;
}
function callOrbital(tac, side, x, y) {
  const sys = W.planets[tac.b.planetId].systemId;
  if (!canBombard(sys, side)) return false;
  W.systems[sys].orbit.cd[side] = STRIKE.orbCd;
  W.systems[sys].orbit.bombardLog.push({ t: W.t, side, nodeId: tac.b.nodeId });
  tac.fx.marks.push({ x, y, r: 8, side, kind: 'orbital', until: tac.t + 6 });
  tac.pending.push({ at: tac.t + 5, kind: 'orbital', side, x, y, credit: 'orbital' });
  logEvent(side, 3, `${tac.b.name}: orbital strike authorized — impact in 5 seconds.`, { ceil: 6, kind: 'good' });
  tac.hlLater = tac.hlLater || []; tac.hlLater.push({ at: tac.t + 5, x, y, score: 8, label: 'Orbital strike' });
  strikeWatch(tac, side, 'orbital', 9, 'The orbital strike');
  logEvent(enemyOf(side), 3, `${tac.b.name}: incoming orbital fire!`, { ceil: 5, kind: 'bad' });
  return true;
}
function tacOrbitalStrike(tac, side, ion) {
  // a bombardment ordered from the planetary/orbital level while this battle is being watched
  if (ion) { tacIonBarrage(tac, side); return; }
  let t = null;
  if (side === REP) { const r = tac.relays.find(r => r.st === ST_ALIVE); if (r) t = { x: r.x, y: r.y }; }
  if (!t) t = bestCluster(tac, side, 12, 10);
  if (!t) t = { x: laneCX(1), y: side === REP ? 12 : MH - 12 };
  tac.fx.marks.push({ x: t.x, y: t.y, r: 8, side, kind: ion ? 'ion' : 'orbital', until: tac.t + 6 });
  tac.pending.push({ at: tac.t + 5, kind: ion ? 'ion' : 'orbital', side, x: t.x, y: t.y, credit: 'orbital' });
  if (!ion) strikeWatch(tac, side, 'orbital', 9, 'The bombardment');
}
// three ion shots from orbit, a moment apart, into the thickest knots of the enemy's droids and vehicles
function tacIonBarrage(tac, side) {
  const foe = enemyOf(side), C = tac.units.filter(v => v.side === foe && v.st === ST_ALIVE && !v.T.struct && !v.T.air && (v.T.droid || v.T.veh)), pts = [];
  for (let k = 0; k < 3 && C.length; k++) {
    let best = null, bn = 0;
    const stepI = Math.max(1, (C.length / 70) | 0);
    for (let i = 0; i < C.length; i += stepI) {
      const c = C[i]; if (pts.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 11)) continue;
      let n = 0; for (const v of C) { const dx = v.x - c.x, dy = v.y - c.y; if (dx * dx + dy * dy < 49) n += v.T.veh ? 3 : 1; }
      if (n > bn) { bn = n; best = c; }
    }
    if (!best || (k && bn < 3)) break;
    pts.push({ x: best.x, y: best.y });
  }
  if (!pts.length) pts.push({ x: laneCX(1), y: side === REP ? 12 : MH - 12 });
  pts.forEach((p, i) => {
    tac.fx.marks.push({ x: p.x, y: p.y, r: 8, side, kind: 'ion', until: tac.t + 6 + i * 0.8 });
    tac.pending.push({ at: tac.t + 5 + i * 0.8, kind: 'ion', side, x: p.x, y: p.y, dur: 18, report: i === pts.length - 1 ? pts.length : 0 });
  });
}
function callIonStrike(tac, side, x, y) {
  const sys = W.planets[tac.b.planetId].systemId;
  if (!canBombard(sys, side)) return false;
  W.systems[sys].orbit.cd[side] = STRIKE.orbCd;
  W.systems[sys].orbit.bombardLog.push({ t: W.t, side, nodeId: tac.b.nodeId, ion: true });
  tac.fx.marks.push({ x, y, r: 8, side, kind: 'ion', until: tac.t + 9 });
  tac.pending.push({ at: tac.t + 5, kind: 'ion', side, x, y });
  logEvent(side, 3, `${tac.b.name}: ion strike from orbit — impact in 5 seconds.`, { ceil: 6, kind: 'good' });
  logEvent(enemyOf(side), 3, `${tac.b.name}: incoming ion fire!`, { ceil: 5, kind: 'bad' });
  return true;
}
// an ion pulse: droids and vehicles in the blast shut down for a while; droideka shields drop
function ionPulse(tac, x, y, r, side, dur, ff) {
  let n = 0;
  for (const s of SIDES) {
    if (s === side && !ff) continue;   // (a thrown ion grenade doesn't care whose electronics it fries)
    for (const v of unitsNear(tac, s, x, y, r, [])) {
      if (v.T.struct || v.T.air || !(v.T.droid || v.T.veh)) continue;
      v.stunUntil = tac.t + dur * (v.T.veh ? 0.7 : 1) * (1 - Math.hypot(v.x - x, v.y - y) / r * 0.4);
      if (s === side) { if (v.pc && typeof toast === 'function') toast(`Your own ion blast shorted out your ${v.T.name}!`); else if (ff && typeof ff === 'object') ff.n = (ff.n || 0) + 1; continue; }
      n++; if (v.k === 'dk') { v.sh = 0; v.dep = 0; v.shOff = tac.t + dur * 2.5; } if (v.T.droid && !v.T.veh && rand() < 0.12) killUnit(tac, v, creditSrc(side, 'ion'));
    }
  }
  addBoom(tac, x, y, r * 0.6, 'ion');
  return n;
}
// a grenade that caught our own people: tell the player when it was theirs (their soldier, or a squad they command)
function ffNote(tac, p, n, what) {
  if (!n || typeof toast !== 'function' || typeof hotBattle !== 'function' || hotBattle() !== tac.b || PL.observer) return;
  const u = p.src;
  if (!u || u.side !== PL.side) return;
  if (u.pc) toast(`Friendly fire — your ${what} caught ${n} of our own`);
  else if (u.g && playerHolds(u.side, 1, u.g.id)) toast(`Friendly fire — ${u.g.ag ? u.g.ag.name : 'the squad'}'s ${what} caught ${n} of our own`);
}
// the battlefield's look changed here: the renderer keeps a short log so it repaints only those parts
function mapChanged(map, x0, y0, x1, y1) {
  map.renderVer = (map.renderVer || 0) + 1;
  const L = map.dirty || (map.dirty = []);
  L.push({ v: map.renderVer, x0: Math.floor(x0), y0: Math.floor(y0), x1: Math.ceil(x1), y1: Math.ceil(y1) });
  if (L.length > 300) L.splice(0, L.length - 200);
}
// heavy fire levels buildings and rock piles: less cover, more rubble
function flattenArea(tac, x, y, r, quiet) {
  const map = tac.map;
  let changed = 0;
  for (let yy = Math.max(0, (y - r) | 0); yy <= Math.min(MH - 1, (y + r) | 0); yy++) for (let xx = Math.max(0, (x - r) | 0); xx <= Math.min(MW - 1, (x + r) | 0); xx++) {
    if ((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 > r * r) continue;
    const i = tIdx(xx, yy);
    if (map.ob[i] && map.ob[i] !== OB_DISH && rand() < 0.75) { map.ob[i] = OB_NONE; if (!isLiquid(map.terr[i]) && map.terr[i] !== T_FORD) map.terr[i] = T_RUBBLE; changed++; }
    map.scov[i] = Math.min(map.scov[i], 0.25);
  }
  if (!changed) return;
  recomputeMap(map);
  mapChanged(map, x - r - 1, y - r - 1, x + r + 1, y + r + 1);
  tac.flow.clear();
  for (const tg of tac.groups.values()) for (const o of tg.ftOrd) if (o) o.flow = null;
  for (const u of tac.units) u.nav = null;   // (paths found before the ground changed)
}
function throwGrenade(tac, tg, ft, x, y, ion) {
  const mem = tg.members.filter(u => u.ft === ft && u.st === ST_ALIVE && u.T.inf);
  if (!mem.length) return false;
  tg.gren = tg.gren || {}; tg.ionG = tg.ionG || {};
  if (ion && (tg.side !== REP || tg.ionG[ft])) return false;
  if ((tg.gren[ft] || 0) > tac.t) return false;
  let thrower = mem[0], bd = 1e9;
  for (const u of mem) { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; thrower = u; } }
  if (bd > 11) return false;
  tg.gren[ft] = tac.t + 18; if (ion) tg.ionG[ft] = 1;
  const a = rand() * TAU, m = rand() * bd * 0.12;
  tac.pending.push({ at: tac.t + 1.1, kind: ion ? 'iongren' : 'grenade', side: tg.side, x: x + Math.cos(a) * m, y: y + Math.sin(a) * m, src: thrower, sx: thrower.x, sy: thrower.y, t0: tac.t });
  thrower.throwT = tac.t; thrower.throwA = Math.atan2(y - thrower.y, x - thrower.x);
  return true;
}
// ---- smoke: blocks sight and fire through it; troops inside shake off suppression faster ----
const SMOKE_KITS = { clone_squad: 2, hq_rep: 2, scout_team: 1, b1_platoon: 1, b2_squad: 1, hq_cis: 2, bx_squad: 1 };
function smokeLeft(tg) { if (tg.smoke === undefined) tg.smoke = SMOKE_KITS[tg.kind] || 0; return tg.smoke; }
function throwSmoke(tac, tg, x, y) {
  if (smokeLeft(tg) <= 0) return false;
  const c = groupCentroid(tg); if (!c) return false;
  let d = Math.hypot(x - c.x, y - c.y);
  if (d > 12) { x = c.x + (x - c.x) / d * 12; y = c.y + (y - c.y) / d * 12; d = 12; }
  tg.smoke--;
  tac.pending.push({ at: tac.t + 0.8 + d * 0.05, kind: 'smoke', side: tg.side, x, y });
  logEvent(tg.side, 1, `${tg.ag.name}: smoke out!`, { ceil: 2 });
  return true;
}
function addSmoke(tac, x, y, r, dur, side) {
  tac.fx.smoke.push({ x, y, r, t0: tac.t, until: tac.t + dur, side });
  rebuildSmoke(tac);
}
function rebuildSmoke(tac) {
  const map = tac.map;
  if (!tac.fx.smoke.length) { map.smoke = null; return; }
  const m = map.smoke && map.smoke.length === MN ? map.smoke.fill(0) : new Uint8Array(MN);
  for (const c of tac.fx.smoke) {
    const r = c.r * Math.min(1, (tac.t - c.t0) / 2 + 0.4) * (c.until - tac.t < 5 ? Math.max(0.3, (c.until - tac.t) / 5) : 1);
    for (let y = Math.max(0, (c.y - r) | 0); y <= Math.min(MH - 1, (c.y + r) | 0); y++)
      for (let x = Math.max(0, (c.x - r) | 0); x <= Math.min(MW - 1, (c.x + r) | 0); x++) if ((x + 0.5 - c.x) ** 2 + (y + 0.5 - c.y) ** 2 <= r * r) m[y * MW + x] = 1;
  }
  map.smoke = m;
}
function smokeTick(tac) {
  const had = tac.fx.smoke.length;
  tac.fx.smoke = tac.fx.smoke.filter(c => c.until > tac.t);
  if (had) rebuildSmoke(tac);
  const m = tac.map.smoke;
  for (const u of tac.units) if (u.st === ST_ALIVE) u.inSmoke = !!(m && m[tIdx(u.x | 0, u.y | 0)]);
}
// ---- rally: a sergeant (or the clone commander) gets the squad's heads up ----
function groupLeader(tac, tg) {
  for (const m of tg.members) if (m.st === ST_ALIVE && m.T.leader) return m;
  const c = groupCentroid(tg); if (!c) return null;
  for (const v of unitsNear(tac, tg.side, c.x, c.y, 14, _near)) if (v.k === 'cloneCmdr' || v.T.hero) return v;
  return null;
}
function rallyGroup(tac, tg) {
  if (tg.side !== REP) return 'Droids do not need rallying.';
  if ((tg.rallyCd || 0) > tac.t) return `The squad can rally again in ${Math.ceil(tg.rallyCd - tac.t)} s.`;
  const L = groupLeader(tac, tg);
  if (!L) return 'No sergeant or officer left to rally them.';
  let n = 0;
  for (const u of tg.members) if (u.st === ST_ALIVE && Math.hypot(u.x - L.x, u.y - L.y) < 16) { u.rallyT = tac.t + 7; u.mor = Math.min(92, u.mor + 14); if (u.brk && u.mor > 30) u.brk = 0; n++; }
  if (tg.broken && n) { tg.broken = false; tg.planKey = null; }
  tg.rallyCd = tac.t + 40;
  addBoom(tac, L.x, L.y, 2.2, 'rally');
  logEvent(REP, 1, `${tg.ag.name}: ${L.nm ? L.nm.split(' ')[0] : 'the sergeant'} rallies the squad.`, { ceil: 2, kind: 'good' });
  return null;
}
function gunshipExtract(tac, tg) {
  if (tg.side !== REP || tg.offmap) return false;
  const bn = tg.co.bn; if (bn.gunships < 1) return false;
  if (!airLiftOK(tac.b, REP)) { tac.lastAirWhy = 'the enemy owns the sky — gunships would be shot down'; return false; }
  const busy = tac.air.filter(a => a.kind === 'laat' && a.mode !== 'strike' && a.bnId === bn.id).length;
  if (busy >= bn.gunships) return false;
  const c = groupCentroid(tg); if (!c) return false;
  const lz = findOpenTile(tac.map, c.x, c.y);
  tac.air.push({ kind: 'laat', side: REP, mode: 'extract', bnId: bn.id, g: tg, x: c.x + 10, y: MH + 12, tx: lz[0], ty: lz[1], spd: 11, state: 'in', z: 6, hold: 0, hp: 3 });
  for (let f = 0; f < 4; f++) setFTOrder(tac, tg, f, 'retreat', lz[0] + (f - 1.5), lz[1]);
  tg.order = { type: 'board', x: lz[0], y: lz[1], t: tac.t, text: 'Board gunship' };
  logEvent(REP, 2, `${tg.ag.name}: LAAT/i inbound for extraction.`, { ceil: 3 });
  return true;
}
function gunshipInsert(tac, tg, x, y) {
  if (tg.side !== REP || !tg.offmap) return false;
  const bn = tg.co.bn; if (bn.gunships < 1) return false;
  if (!airLiftOK(tac.b, REP)) { tac.lastAirWhy = 'the enemy owns the sky — gunships would be shot down'; return false; }
  const busy = tac.air.filter(a => a.kind === 'laat' && a.mode !== 'strike' && a.bnId === bn.id).length;
  if (busy >= bn.gunships) return false;
  const lz = findOpenTile(tac.map, x, y);
  tac.air.push({ kind: 'laat', side: REP, mode: 'insert', bnId: bn.id, g: tg, x: lz[0] - 8, y: MH + 12, tx: lz[0], ty: lz[1], spd: 11, state: 'in', z: 6, hold: 0, hp: 3 });
  tg.inbound = true;
  logEvent(REP, 2, `${tg.ag.name}: gunship insertion under way.`, { ceil: 3 });
  return true;
}
function droidekaRush(tac, tco, x, y) {
  const dks = tco.groups.filter(g => g.kind === 'dk_squad' && g.members.some(u => u.st === ST_ALIVE));
  for (const g of dks) setGroupOrder(tac, g, 'assault', x, y, { src: 'player' });
  return dks.length > 0;
}

function pendingTick(tac) {
  const now = tac.t, keep = [];
  for (const p of tac.pending) {
    if (p.at > now) { keep.push(p); continue; }
    if (p.kind === 'shell') explode(tac, p.x, p.y, 2.1, 75, 0.65, null, null, null, { side: p.side, atDmg: 220, credit: p.credit || 'arty' });
    else if (p.kind === 'bomb') { explode(tac, p.x, p.y, STRIKE.bombR, STRIKE.bombDmg, 1, null, null, null, { side: p.side, atDmg: STRIKE.bombAT, credit: p.credit || 'air' }); if (rand() < 0.5) addCrater(tac, p.x, p.y); }
    else if (p.kind === 'ion') {
      tac.ionN = (tac.ionN || 0) + ionPulse(tac, p.x, p.y, 8, p.side, p.dur || 15);
      if (p.report !== 0) {   // (the last shot of a barrage, or a single strike)
        const n = tac.ionN; tac.ionN = 0;
        logEvent(p.side, 3, n ? `${tac.b.name}: ion fire shut down ${n} enemy ${p.side === REP ? (n === 1 ? 'droid' : 'droids and vehicles') : (n === 1 ? 'vehicle' : 'vehicles')} for a few seconds.` : `${tac.b.name}: the ion strike hit no droids or vehicles.`, { ceil: 5, kind: n ? 'good' : 'bad' });
      }
    }
    else if (p.kind === 'iongren') { const ff = {}; ionPulse(tac, p.x, p.y, 2.6, p.side, 8, ff); ffNote(tac, p, ff.n, 'ion grenade'); }
    else if (p.kind === 'ionshell') { ionPulse(tac, p.x, p.y, 2.4, p.side, 10); explode(tac, p.x, p.y, 1.2, 20, 0.4, null, null, null, { side: p.side, atDmg: 60, credit: 'ion' }); }
    else if (p.kind === 'smoke') addSmoke(tac, p.x, p.y, p.r || 3.4, p.dur || 26, p.side);
    else if (p.kind === 'bolt') boltLands(tac, p);
    else if (p.kind === 'blast') { const W0 = p.Wp, k = p.dmul || 1; explode(tac, p.x, p.y, W0.splash, W0.sdmg * k, W0.sup, p.src, p.direct && p.direct.st === ST_ALIVE ? p.direct : null, W0, { side: p.side }); }
    else if (p.kind === 'grenade') { const o = { side: p.side, atDmg: 60, ff: true }; explode(tac, p.x, p.y, 2.0, 120, 0.55, p.src && p.src.st === ST_ALIVE ? p.src : null, null, null, o); ffNote(tac, p, o.ffN, 'thermal detonator'); }
    else if (p.kind === 'lob') explode(tac, p.x, p.y, p.r, p.dmg, p.sup, p.src && p.src.st === ST_ALIVE ? p.src : null, null, null, { side: p.side, atDmg: p.atDmg || p.dmg * 1.6, lob: true });
    else if (p.kind === 'mshell' || p.kind === 'msmoke' || p.kind === 'mflare') mortarLand(tac, p);
    else if (p.kind === 'crashBlast') { explode(tac, p.x, p.y, 3.6, 320, 1, null, null, null, { atDmg: 1400 }); addCrater(tac, p.x, p.y); }
    else if (p.kind === 'orbital') {
      // a turbolaser salvo: the main impact and a ring of secondary hits — nothing in the middle survives
      explode(tac, p.x, p.y, STRIKE.orbR, STRIKE.orbDmg, 1, null, null, null, { side: p.side, atDmg: STRIKE.orbAT, credit: 'orbital' });
      for (let k = 0; k < 7; k++) { const a2 = k / 7 * TAU + rand() * 0.4, rr2 = 4 + rand() * 3.5; /* (the ring reaches troops who ran from the centre) */ tac.pending.push({ at: tac.t + 0.15 + k * 0.1, kind: 'orbital2', side: p.side, x: p.x + Math.cos(a2) * rr2, y: p.y + Math.sin(a2) * rr2 }); }
      for (let k = 0; k < 8; k++) addCrater(tac, p.x + gauss() * 3, p.y + gauss() * 3);
      flattenArea(tac, p.x, p.y, 4);
    }
    else if (p.kind === 'orbital2') explode(tac, p.x, p.y, 3.2, 230, 0.9, null, null, null, { side: p.side, atDmg: 1600, credit: 'orbital' });
  }
  tac.pending = keep;
  // troops who see the strike coming try to get out of the way
  for (const p of keep) {
    if (p.warned || p.at - now > (p.kind === 'shell' ? 3.5 : p.kind === 'orbital' ? 3.5 : p.kind === 'mshell' ? 1.4 : 2.5) || (p.kind !== 'shell' && p.kind !== 'orbital' && p.kind !== 'ion' && p.kind !== 'mshell')) continue;
    p.warned = true;
    const r = p.kind === 'orbital' ? 9 : p.kind === 'ion' ? 8 : 3;
    for (const s of SIDES) for (const v of unitsNear(tac, s, p.x, p.y, r, [])) {
      if (!canSeeStrike(tac, v, now) || rand() > dodgeChance(tac, v)) continue;
      const d = Math.hypot(v.x - p.x, v.y - p.y) || 0.5, k = (r + 1.5 - d) / d;
      const nx = clamp(v.x + (v.x - p.x) * k, 1, MW - 2), ny = clamp(v.y + (v.y - p.y) * k, 1, MH - 2);
      if (tac.map.pass[tIdx(nx | 0, ny | 0)]) { v.dodge = { x: nx, y: ny, until: now + 4.5 }; tac.dodged = (tac.dodged || 0) + 1; }
    }
  }
}
// Can this trooper see a strike coming? Not from inside smoke; not while pinned flat (a B1 under heavy fire just stands
// there); not if it's stunned. A trooper locked in a close fight rarely looks up (that's in dodgeChance).
function canSeeStrike(tac, v, now) {
  if (v.T.struct || (v.pc && pcControlled()) || v.stunUntil > now || v.inSmoke || v.st !== ST_ALIVE) return false;
  if (!v.T.hero && !v.T.veh && (v.sup > SUP.pinned || (v.k === 'b1' && v.sup > SUP.b1Halt))) return false;
  return true;
}
function dodgeChance(tac, v) {
  let pr = v.T.hero ? 0.9 : v.side === REP ? (v.T.veh ? 0.5 : 0.75) : v.k === 'b1' ? 0.35 * sigAcc(v) : v.T.veh ? 0.45 : v.k === 'b2' ? 0.3 : 0.45;
  if (v.tgt && v.tgt.st === ST_ALIVE && Math.hypot(v.tgt.x - v.x, v.tgt.y - v.y) < 9) pr *= 0.4;   // busy in a close fight
  return pr;
}
// gunships coming in on a bombing run can be seen and heard: troops along the bomb line run for the sides
function warnBombRun(tac, a) {
  const nb = a.bombs === undefined ? 3 : a.bombs, half = nb * 0.8 + 0.6, R = STRIKE.bombR + 1.2, now = tac.t;
  for (const v of unitsNear(tac, enemyOf(a.side), a.tx, a.ty, half + R + 2, [])) {
    if (!canSeeStrike(tac, v, now) || rand() > dodgeChance(tac, v)) continue;
    const rx = v.x - a.tx, ry = v.y - a.ty, along = rx * a.vx + ry * a.vy, off = -rx * a.vy + ry * a.vx;
    if (Math.abs(along) > half + R) continue;
    const sg = off >= 0 ? 1 : -1, need = R + 1.5 - Math.abs(off);
    if (need <= 0) continue;
    const nx = clamp(v.x - a.vy * sg * need, 1, MW - 2), ny = clamp(v.y + a.vx * sg * need, 1, MH - 2);
    if (tac.map.pass[tIdx(nx | 0, ny | 0)]) { v.dodge = { x: nx, y: ny, until: now + 4.5 }; tac.dodged = (tac.dodged || 0) + 1; }
  }
}
function airTick(tac, dt) {
  const keep = [];
  for (const a of tac.air) {
    if (a.down) {
      a.x += a.vx * a.spd * 0.6 * dt; a.y += a.vy * a.spd * 0.6 * dt; a.z = Math.max(0, a.z - dt * 4);
      if (a.z <= 0) { explode(tac, a.x, a.y, 1.6, 40, 0.5, null, null, null, { side: enemyOf(a.side), atDmg: 100 }); continue; }
      keep.push(a); continue;
    }
    if (a.mode === 'strike') {
      a.x += a.vx * a.spd * dt; a.y += a.vy * a.spd * dt;
      const d = Math.hypot(a.x - a.tx, a.y - a.ty);
      if (!a.warned && d < 38 && (a.bombs === undefined || a.bombs > 0) && (a.kind === 'laat' || a.kind === 'hmp')) { a.warned = true; warnBombRun(tac, a); }
      a.fireT -= dt;
      if (d < 14 && a.fireT <= 0) {
        a.fireT = a.kind === 'fighter' || a.kind === 'vulture' ? 0.12 : 0.15;
        const foes = unitsNear(tac, enemyOf(a.side), a.x + a.vx * 4, a.y + a.vy * 4, 4, []);
        if (foes.length) { const e = a.aaTarget && a.aaTarget.st === ST_ALIVE && Math.hypot(a.aaTarget.x - a.x, a.aaTarget.y - a.y) < 8 ? a.aaTarget : pick(foes); const W2 = WPN.laatGun; tac.fx.bolts.push({ x0: a.x, y0: a.y, z0: a.z, x1: e.x, y1: e.y, z1: groundH(tac.map, e.x, e.y) + 0.4, t0: tac.t, dur: 0.12, side: a.side, heavy: false, hit: true }); if (rand() < (e.T.struct ? 0.5 : 0.45)) boltHit(tac, creditSrc(a.side, 'air'), e, W2.dmg * (e.T.struct ? 4 : 2), !!e.T.struct, 0.12); supUnit(e, 0.35, null, true); }
        const nb = a.bombs === undefined ? 3 : a.bombs;
        // the stick of bombs starts short of the aim point and walks across it
        if (d < 3 + nb * 0.8 && !a.bombed && nb > 0) { a.bombed = true; const sx = a.tx - a.vx * nb * 0.8, sy = a.ty - a.vy * nb * 0.8; for (let k = 0; k < nb; k++) tac.pending.push({ at: tac.t + 0.2 + k * 0.12, kind: 'bomb', side: a.side, x: sx + a.vx * (k * 1.6) + gauss() * 0.6, y: sy + a.vy * (k * 1.6) + gauss() * 0.6, credit: 'air' }); }
      }
      if (a.x < -30 || a.y < -30 || a.x > MW + 30 || a.y > MH + 30) continue;
      keep.push(a); continue;
    }
    // gunship transport legs
    const tx = a.state === 'out' ? a.tx + 6 : a.tx, ty = a.state === 'out' ? MH + 14 : a.ty;
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    if (a.state === 'in' || a.state === 'out') {
      const s = Math.min(d, a.spd * dt); a.x += dx / (d || 1) * s; a.y += dy / (d || 1) * s;
      a.z = a.state === 'in' ? Math.max(1.5, Math.min(6, d * 0.4)) : Math.min(6, a.z + dt * 3);
      if (a.state === 'out' && d < 1) { if (a.mode === 'extract') { a.g.offmap = true; logEvent(REP, 2, `${a.g.ag.name} extracted.`, { ceil: 3 }); } continue; }
      if (a.state === 'in' && d < 0.5) { a.state = 'land'; a.hold = 0; }
      keep.push(a); continue;
    }
    if (a.state === 'land') {
      a.hold += dt;
      const tg = a.g;
      if (a.mode === 'extract') {
        for (const u of tg.members) if (u.st === ST_ALIVE && Math.hypot(u.x - a.x, u.y - a.y) < 2.6) u.st = ST_GONE;
        if (!tg.members.some(u => u.st === ST_ALIVE) || a.hold > 14) { a.state = 'out'; for (const u of tg.members) if (u.st === ST_ALIVE) { /* left behind */ } }
      } else if (a.hold > 0.8 && !a.dropped) {
        a.dropped = true;
        const used = new Map();
        for (const u of tg.members) if (u.st === ST_GONE) { const p = findOpenTile(tac.map, a.x, a.y, used); u.x = u.px = p[0]; u.y = u.py = p[1]; u.st = ST_ALIVE; u.tx = u.x; u.ty = u.y; }
        tg.offmap = false; tg.inbound = false; tg.reserve = false;
        setGroupOrder(tac, tg, 'hold', a.x, a.y);
        logEvent(REP, 2, `${tg.ag.name} on the ground.`, { ceil: 3, kind: 'good' });
      }
      if (a.mode === 'insert' && a.hold > 3) a.state = 'out';
      // door gunners
      a.fireT = (a.fireT || 0) - dt;
      if (a.fireT <= 0) { a.fireT = 0.3; const foes = unitsNear(tac, CIS, a.x, a.y, 14, []); if (foes.length) { const e = pick(foes); tac.fx.bolts.push({ x0: a.x, y0: a.y, z0: a.z + 0.5, x1: e.x, y1: e.y, z1: groundH(tac.map, e.x, e.y) + 0.4, t0: tac.t, dur: 0.15, side: REP, heavy: false, hit: true }); if (rand() < 0.3) boltHit(tac, null, e, 45, false, 0.15, REP); supUnit(e, 0.2, null, true); } }
      keep.push(a);
    }
  }
  tac.air = keep;
}

// ---------------------------------------------------------------------------
// Objectives, fronts
// ---------------------------------------------------------------------------
function objectivesTick(tac, dt) {
  for (const o of tac.objs) {
    if (o.kind !== 'cp') continue;
    let r = 0, c = 0;
    for (const u of unitsNear(tac, REP, o.x, o.y, 5, _near)) if (u.T.inf && !u.brk) r++;
    for (const u of unitsNear(tac, CIS, o.x, o.y, 5, _near)) if (u.T.inf) c++;
    const prev = o.owner;
    if (r >= 2 && c === 0) o.prog = Math.min(1, o.prog + dt * 0.11 * Math.min(3, r / 2));
    else if (c >= 2 && r === 0) o.prog = Math.max(-1, o.prog - dt * 0.11 * Math.min(3, c / 3));
    if (o.prog >= 1) o.owner = REP; else if (o.prog <= -1) o.owner = CIS;
    o.contested = r > 0 && c > 0;
    if (o.owner !== prev) {
      o.lostBy = prev; o.lostT = tac.t;
      if (o.kind === 'cp') highlight(tac, o.x, o.y, 3, `${o.owner === REP ? 'Clones' : 'Droids'} take objective ${o.name}`);
      if (o.ref) { o.ref.owner = o.owner; objectiveChanged(tac.b, o.ref, prev); }
      for (const u of unitsNear(tac, REP, o.x, o.y, 12, _near)) u.mor += o.owner === REP ? 10 : -6;
    }
  }
}
function computeFronts(tac) {
  const b = tac.b;
  for (let l = 0; l < 3; l++) {
    const us = { REP: [], CIS: [] };
    for (const u of tac.units) if (u.st === ST_ALIVE && u.T.inf && laneOf(u.x) === l) us[u.side].push(yToU(u.y));
    let p = b.lanes[l].p;
    if (us.REP.length && us.CIS.length) {
      us.REP.sort((a, c) => a - c); us.CIS.sort((a, c) => a - c);
      const re = us.REP[Math.floor(us.REP.length * 0.8)], ce = us.CIS[Math.floor(us.CIS.length * 0.2)];
      p = (re + ce) / 2;
    } else if (us.REP.length) { us.REP.sort((a, c) => a - c); p = Math.max(p, us.REP[Math.floor(us.REP.length * 0.8)]); }
    else if (us.CIS.length) { us.CIS.sort((a, c) => a - c); p = Math.min(p, us.CIS[Math.floor(us.CIS.length * 0.2)]); }
    // keep consistent with objective ownership
    for (const o of tac.objs) if (o.lane === l && o.kind === 'cp') {
      const ou = yToU(o.y);
      if (o.owner === REP) p = Math.max(p, ou + 0.02);
    }
    for (const o of tac.objs) if (o.lane === l && o.kind === 'cp') { const ou = yToU(o.y); if (o.owner === CIS && ou > 0.1) p = Math.min(p, ou - 0.02); }
    b.lanes[l].p = clamp(p, 0.03, 0.97);
  }
}

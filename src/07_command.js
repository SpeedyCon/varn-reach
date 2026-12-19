// ============================================================================
//  CHAIN OF COMMAND — orders travel down with delay, reports travel up with
//  delay. Every level (player or AI) acts on its own delayed, noisy picture.
// ============================================================================

// ---- orders -----------------------------------------------------------------
// the player's last few orders (the guided battle watches them to tick off its steps)
const ORDER_LOG = { n: 0, list: [] };
function sendOrder(side, fromLvl, text, apply, opt) {
  opt = opt || {};
  if (opt.player) { ORDER_LOG.list.push({ n: ++ORDER_LOG.n, lvl: fromLvl, text }); if (ORDER_LOG.list.length > 24) ORDER_LOG.list.shift(); }
  const delay = (ORDER_DELAY[fromLvl] || 0) * (opt.mult || 1);
  const m = { id: nid(), side, lvl: fromLvl, text, t: W.t, at: W.t + delay, apply, player: !!opt.player, to: opt.to || '', sec: W.activeSec || 'varn' };
  W.msgQ.push(m);
  if (opt.player) logEvent(side, fromLvl, `Order sent${opt.to ? ' to ' + opt.to : ''}: ${text}`, { ceil: fromLvl, kind: 'order' });
  return m;
}
function processMessages() {
  if (!W.msgQ.length) return;
  const now = W.t, rest = [];
  for (const m of W.msgQ) {
    if (m.at <= now) {
      if (typeof m.apply !== 'function') continue;
      const go = () => { try { m.apply(); } catch (e) { console.error('order failed', e); } };
      // (an order for a unit in another sector is carried out there)
      if (m.sec && m.sec !== (W.activeSec || 'varn') && typeof withSector === 'function') withSector(m.sec, go); else go();
    }
    else rest.push(m);
  }
  W.msgQ = rest;
}

// ---- intel snapshots (belief states) ------------------------------------------
const SNAP_EVERY = { 4: 2, 5: 5, 6: 1, 7: 5, 8: 10 };
function intelTick(dt) {
  for (const side of SIDES) {
    const I = W.intel[side];
    for (const lvl of [4, 5, 6, 7, 8]) {
      const key = 'intel' + side + lvl;
      if (!I[lvl]) I[lvl] = { cur: null, q: [], mem: {} };
      if (every(key, SNAP_EVERY[lvl], dt) || !I[lvl].cur) {
        W._intelSide = side;
        const snap = makeSnapshot(side, lvl, I[lvl].mem);
        W._intelSide = null;
        snap.at = W.t + REPORT_DELAY[lvl];
        if (!I[lvl].cur) I[lvl].cur = snap; else I[lvl].q.push(snap);
      }
      while (I[lvl].q.length && I[lvl].q[0].at <= W.t) I[lvl].cur = I[lvl].q.shift();
    }
  }
}
function belief(side, lvl) {
  const I = W.intel[side] && W.intel[side][lvl];
  return I && I.cur;
}
function noisy(v, lvl) { const n = (INTEL_NOISE[lvl] || 0) * (W._intelSide && typeof intelNoiseMul === 'function' ? intelNoiseMul(W._intelSide) : 1); return Math.max(0, v * (1 + gauss() * n)); }
function roundEst(v) { if (v < 20) return Math.round(v); if (v < 200) return Math.round(v / 10) * 10; return Math.round(v / 50) * 50; }

function makeSnapshot(side, lvl, mem) {
  if (lvl === 4 || lvl === 5) return planetSnapshot(side, lvl, mem);
  if (lvl === 6) return orbitSnapshot(side, lvl, mem);
  if (lvl === 7) return sectorSnapshot(side, lvl, mem);
  return galaxySnapshot(side, lvl);
}

function bnPos(bn) {
  if (bn.move) { const a = W.nodes[bn.move.from], b = W.nodes[bn.move.to], f = clamp(bn.move.t / bn.move.dur, 0, 1); return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) }; }
  const n = W.nodes[bn.nodeId]; return n ? { x: n.x, y: n.y } : { x: 0, y: 0 };
}

function enemyVisibleOnPlanet(side) {
  // nodes we can observe: own nodes, nodes with own forces, and their neighbours (every world)
  const seen = new Set();
  for (const id in W.nodes) if (W.nodes[id].owner === side) { seen.add(id); for (const m of neighbors(id)) seen.add(m); }
  for (const bn of liveBns(side)) { if (bn.status === 'embarked') continue; const at = bn.nodeId || (bn.move && bn.move.to); if (at) { seen.add(at); for (const m of neighbors(at)) seen.add(m); } }
  return seen;
}

function planetSnapshot(side, lvl, mem) {
  const snap = { t: W.t, lvl, nodes: {}, bns: [], battles: [], control: {} };
  for (const pid in W.planets) snap.control[pid] = W.planets[pid].control;
  for (const id in W.nodes) snap.nodes[id] = { owner: W.nodes[id].owner, battleId: W.nodes[id].battleId };
  const seen = enemyVisibleOnPlanet(side);
  for (const bn of liveBns()) {
    if (bn.status === 'embarked' || !bn.planetId || (!bn.nodeId && !bn.move)) continue;
    const p = bnPos(bn);
    const own = bn.side === side;
    const visible = own || (bn.nodeId && seen.has(bn.nodeId)) || (bn.move && (seen.has(bn.move.to) || seen.has(bn.move.from)));
    if (!visible) continue;
    const inf = bnInf(bn), veh = bnVeh(bn);
    const rec = { id: bn.id, side: bn.side, planetId: bn.planetId, name: own ? bn.name : (bn.side === REP ? 'Clone battalion' : 'Droid battalion'), x: p.x, y: p.y, nodeId: bn.nodeId,
      move: bn.move ? { from: bn.move.from, to: bn.move.to, f: bn.move.t / bn.move.dur } : null, status: bn.status,
      inf: own ? inf : roundEst(noisy(inf, lvl)), veh: own ? veh : Math.round(noisy(veh, lvl)), max: bnInfMax(bn),
      supply: own ? bn.supply : null, morale: own ? bnMorale(bn) : null, est: !own, frac: own ? bnFrac(bn) : null, t: W.t };
    snap.bns.push(rec);
    if (!own) mem[bn.id] = rec;
  }
  // remember recently seen enemy units that are now out of sight
  for (const id in mem) {
    const r = mem[id];
    if (snap.bns.find(b => b.id === r.id)) continue;
    const bn = W.battalions[id];
    if (!bn || bn.destroyed || W.t - r.t > 150) { delete mem[id]; continue; }
    snap.bns.push(Object.assign({}, r, { stale: true }));
  }
  for (const k in W.battles) {
    const b = W.battles[k];
    if (b.status !== 'active' || b.abstractOnly) continue;
    const own = battleInf(b, side), foe = battleInf(b, enemyOf(side));
    snap.battles.push({ id: b.id, nodeId: b.nodeId, planetId: b.planetId, name: b.name, lanes: b.lanes.map(l => l.p), posture: Object.assign({}, b.posture),
      str: { [side]: own, [enemyOf(side)]: roundEst(noisy(foe, lvl)) }, relay: b.relayAlive, attacker: b.attacker, startT: b.startT, sig: b.sig });
  }
  return snap;
}

function fleetRec(f, own, lvl) {
  return { id: f.id, side: f.side, name: own ? f.name : (f.side === REP ? 'Republic fleet' : 'Separatist fleet'), stance: own ? f.stance : null,
    ships: f.ships.map(s => ({ id: s.id, cls: s.cls, hull: own ? s.hull / s.maxHull : clamp(noisy(s.hull / s.maxHull, lvl), 0.05, 1), shield: own ? s.shield / s.maxShield : null, ang: s.ang })),
    fighters: own ? f.fighters : Math.round(noisy(f.fighters, lvl)), troops: own ? f.troops.length : null, power: own ? fleetPower(f) : noisy(fleetPower(f), lvl), loc: Object.assign({}, f.loc), t: W.t };
}
function presence(side, sysId) {
  const P = W.planets[sysId];
  const own = side === REP ? P.control : 1 - P.control;
  return fleetsAt(sysId, side).length > 0 || own > 0.25 || bnsOnPlanet(sysId, side).length > 0;
}
function orbitSnapshot(side, lvl, mem) {
  const snap = { t: W.t, lvl, systems: {} };
  for (const sid in W.systems) {
    const S = W.systems[sid];
    const vis = presence(side, sid);
    const rec = { control: vis ? S.orbit.control : null, engaged: S.orbit.engaged, fleets: [] };
    for (const f of fleetsAt(sid)) { if (f.side === side || vis) rec.fleets.push(fleetRec(f, f.side === side, lvl)); }
    snap.systems[sid] = rec;
  }
  return snap;
}
function sectorSnapshot(side, lvl, mem) {
  const snap = { t: W.t, lvl, systems: {}, transit: [] };
  for (const sid in W.systems) {
    const S = W.systems[sid], P = W.planets[sid];
    const vis = presence(side, sid);
    const rec = { control: vis ? P.control : (mem['c' + sid] !== undefined ? mem['c' + sid] : null), orbit: vis ? S.orbit.control : null, fleets: [], vis,
      ground: { [side]: sumOf(bnsOnPlanet(sid, side), bnInf), [enemyOf(side)]: vis ? roundEst(noisy(sumOf(bnsOnPlanet(sid, enemyOf(side)), bnInf), lvl)) : null } };
    if (vis) mem['c' + sid] = P.control;
    for (const f of fleetsAt(sid)) {
      if (f.side === side) rec.fleets.push(fleetRec(f, true, lvl));
      else if (vis) { const r = fleetRec(f, false, lvl); rec.fleets.push(r); mem['f' + f.id] = Object.assign({}, r, { sys: sid }); }
    }
    snap.systems[sid] = rec;
  }
  for (const k in W.fleets) { const f = W.fleets[k]; if (!f.destroyed && !f.loc.sys && f.side === side) snap.transit.push(fleetRec(f, true, lvl)); }
  // enemy fleets in hyperspace whose departure (or arrival point) we watch: tracked vectors
  snap.inbound = [];
  for (const k in W.fleets) { const f = W.fleets[k]; if (f.destroyed || f.loc.sys || f.side === side) continue; const seen = (W.systems[f.loc.from] && presence(side, f.loc.from)) || (W.systems[f.loc.to] && presence(side, f.loc.to) && f.loc.t1 - W.t < 40); if (seen) snap.inbound.push({ id: f.id, from: f.loc.from, to: f.loc.to, eta: f.loc.t1 - W.t, power: noisy(fleetPower(f), lvl) }); }
  // last-known enemy fleets
  snap.lastSeen = [];
  for (const key in mem) if (key[0] === 'f') {
    const r = mem[key], f = W.fleets[r.id];
    if (!f || f.destroyed || W.t - r.t > 300) { delete mem[key]; continue; }
    if (!snap.systems[r.sys].fleets.find(x => x.id === r.id)) snap.lastSeen.push(r);
  }
  return snap;
}
function galaxySnapshot(side, lvl) {
  const S = W.sides[side], E = W.sides[enemyOf(side)];
  const snap = { t: W.t, lvl, credits: S.credits, approval: S.approval, income: S.incomeRate * 60, queue: S.queue.map(q => Object.assign({}, q)),
    enemyApproval: clamp(noisy(E.approval, lvl), 0, 100), fronts: W.galaxy.fronts.map(f => ({ id: f.id, name: f.name, b: f.b + gauss() * 0.05, x: f.x, y: f.y })), systems: {},
    ground: { [side]: sumOf(liveBns(side), bnInf), [enemyOf(side)]: roundEst(noisy(sumOf(liveBns(enemyOf(side)), bnInf), lvl)) },
    ships: { [side]: sumOf(liveFleets(side), f => f.ships.length), [enemyOf(side)]: Math.round(noisy(sumOf(liveFleets(enemyOf(side)), f => f.ships.length), lvl)) },
    stats: Object.assign({}, S.stats), enemyStats: { infLost: roundEst(noisy(E.stats.infLost, lvl)) } };
  for (const sid in W.systems) snap.systems[sid] = { control: clamp(noisy(W.planets[sid].control, lvl * 0.3), 0, 1), orbit: W.systems[sid].orbit.control };
  return snap;
}
function liveFleets(side) { const r = []; for (const k in W.fleets) { const f = W.fleets[k]; if (!f.destroyed && (!side || f.side === side)) r.push(f); } return r; }

// ---- what a side can see of events at a given level ---------------------------
function visibleEvents(side, lvl, n) {
  const out = [];
  for (let i = W.events.length - 1; i >= 0 && out.length < (n || 40); i--) {
    const e = W.events[i];
    if (e.side && side && e.side !== side) continue;
    if (lvl < e.lvl || lvl > e.ceil) continue;
    // below the sector level you hear about the sector you are fighting in; at the sector level, the one you are looking at
    const es = e.sec || 'varn';
    if (lvl <= 6 && es !== (W.activeSec || 'varn')) continue;
    if (lvl === 7 && es !== SECVIEW.id) continue;
    const delay = lvl > e.lvl ? REPORT_DELAY[lvl] : 0;
    if (e.t + delay > W.t) continue;
    out.push(e);
  }
  return out;
}

// ============================================================================
//  STRATEGIC SIMULATION — theater movement, supply, landings, orbit, fleets,
//  production, economy, politics. Runs every 0.5 s of world time.
// ============================================================================
const STRAT_DT = 0.5;
const MAX_BN_PER_BATTLE = 2;

function every(key, interval, dt) {
  if (typeof SECCTX !== 'undefined' && SECCTX) key += '@' + SECCTX;   // (each sector keeps its own clocks)
  W.acc[key] = (W.acc[key] || 0) + dt;
  if (W.acc[key] >= interval) { W.acc[key] -= interval; return true; }
  return false;
}

function strategicStep(dt) {
  // every sector of the war in full detail, one after the other (09_sectors), then what belongs to the whole war
  if (typeof liveSectorIds === 'function' && W.galaxy && W.galaxy.fronts) { for (const id of liveSectorIds()) withSector(id, () => id === 'varn' ? sectorStep(dt, id) : frontDamp(() => sectorStep(dt, id))); }
  else sectorStep(dt, 'varn');
  globalStep(dt);
}
// one sector's war: its battalions, battles, worlds, orbits, fleets, supply — and its commanders
function sectorStep(dt, id) {
  const main = id === 'varn', mine = id === ((typeof PL !== 'undefined' && PL.sector) || 'varn');
  // battalions moving along routes
  for (const bn of liveBns()) if (bn.move) moveTick(bn, dt);
  roadClashTick();
  // battles: statistical resolution for every battle nobody is watching
  if (every('battles', 1, dt)) {
    for (const k in W.battles) {
      const b = W.battles[k];
      if (b.status !== 'active') continue;
      promoteReserves(b);
      if (!b.hot) abstractTick(b, 1);
      for (const s of SIDES) for (const key of ['arty', 'air', 'orb']) b.support[s][key] = Math.max(0, (b.support[s][key] || 0) - 1);
    }
    airWarTick(1);
    for (const pid in W.planets) planetTick(W.planets[pid], 1);
    garrisonTick(1);
    if (every('replace', 5, 1)) replacementsTick(5);
    for (const sid in W.systems) orbitTick(W.systems[sid], 1);
    // the economy, politics and the reinforcement votes run with Varn Reach, the main campaign (production arrives there)
    if (main) { economyTick(1); if (typeof politicsTick === 'function') politicsTick(1); reinforceTick(); }
    if (mine) requestsTick();   // (the player's requests go up the chain where his command is)
    if (every('gens', 30, 1)) generalsTick();
  }
  fleetTransitTick(dt);
  if (every('supply', 4, dt)) supplyTick(4);
  if (every('merge', 2, dt)) mergeFleets();
  if (every('consol', 20, dt)) consolidateBattalions();
  if (main && every('victory', 5, dt)) victoryCheck();
  if (main && every('camp', 1, dt) && typeof campaignTick === 'function') campaignTick();
  if (every('heroes', 5, dt)) heroesTick(5);
  if (every('logi', 5, dt)) logisticsTick(5);
  // the other fronts get their share of the war budget as convoys; each sector's record is kept up to date
  if (typeof secHolder === 'function' && W.galaxy && W.galaxy.fronts) {
    const R = secHolder(id);
    if (!main && R && typeof activeFrontBudget === 'function') activeFrontBudget(R, dt);
    if (R && every('secSync', 10, dt)) coarsenInto(R);
  }
  if (typeof intelTick === 'function') intelTick(dt);
  if (typeof aiTick === 'function') aiTick(dt);
}
// the whole war: the sectors still on the sector model, fleets between sectors, the war cabinet, the heads of state
function globalStep(dt) {
  if (W.apQ && W.apQ.length) { for (const q of W.apQ) W.sides[q.side].approval = clamp(W.sides[q.side].approval + q.d, 0, 100); W.apQ = []; }   // (worlds of other fronts that changed hands)
  frontsTick(dt);
  if (typeof aiGlobalTick === 'function') { if (typeof withSector === 'function' && W.galaxy && W.galaxy.fronts) withSector('varn', () => aiGlobalTick(dt)); else aiGlobalTick(dt); }
}

// ---------------------------------------------------------------------------
// Theater: battalion movement along routes
// ---------------------------------------------------------------------------
function findPath(from, to) {
  if (from === to) return [];
  const dist = {}, prev = {}, Q = [from]; dist[from] = 0;
  while (Q.length) {
    Q.sort((a, b) => dist[a] - dist[b]);
    const u = Q.shift();
    if (u === to) break;
    for (const v of neighbors(u)) {
      const nd = dist[u] + edgeDur(u, v);
      if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; if (!Q.includes(v)) Q.push(v); }
    }
  }
  if (dist[to] === undefined) return null;
  const path = []; let c = to;
  while (c !== from) { path.unshift(c); c = prev[c]; }
  return path;
}

function orderBattalionMove(bn, target, force) {
  if (bn.destroyed || bn.status === 'embarked') return false;
  const from = bn.move ? bn.move.to : bn.nodeId;
  if (!from) return false;
  const path = findPath(from, target);
  if (!path) return false;
  if (bn.move) { bn.path = path; return true; } // re-route after current leg
  if (!path.length) return true;
  // leaving a battle?
  if (bn.status === 'battle') {
    const b = W.battles[W.nodes[bn.nodeId].battleId];
    if (b && b.hot && b.tac && !force) { tacWithdrawBattalion(b.tac, bn); bn.pendingMove = { target }; return true; }
    if (b && b.hot && b.tac) tacRemoveBattalion(b.tac, bn);
  }
  bn.path = path;
  startLeg(bn);
  return true;
}
function startLeg(bn) {
  const next = bn.path.shift();
  bn.move = { from: bn.nodeId, to: next, t: 0, dur: edgeDur(bn.nodeId, next) * (0.75 + 0.25 * (1 - bnFrac(bn))) };
  bn.status = 'moving';
  bn.nodeId = null;
}
// Two enemy columns on the same road, heading toward each other, meet halfway. They clash: the
// weaker is driven back to where it came from, the stronger follows it in, and the real battle
// is fought there — the same rule as fleets meeting in hyperspace.
function roadFrac(bn) { return clamp(bn.move.t / Math.max(1, bn.move.dur), 0, 1); }
function roadClashTick() {
  const mv = [];
  for (const bn of liveBns()) if (bn.move && !bn.move.knock && bn.status !== 'embarked') mv.push(bn);
  if (mv.length < 2) return;
  for (const a of mv) {
    if (a.side !== REP || !a.move || a.move.knock) continue;
    for (const b of mv) {
      if (b.side !== CIS || !b.move || b.move.knock || !a.move || a.move.knock) continue;
      if (a.move.from !== b.move.to || a.move.to !== b.move.from) continue;
      if (roadFrac(a) + roadFrac(b) < 1) continue;   // not met yet
      const A = mv.filter(x => x.side === REP && x.move && !x.move.knock && x.move.from === a.move.from && x.move.to === a.move.to);
      const B = mv.filter(x => x.side === CIS && x.move && !x.move.knock && x.move.from === b.move.from && x.move.to === b.move.to);
      resolveRoadClash(A, B);
    }
  }
}
function resolveRoadClash(A, B) {
  const pa = sumOf(A, bnPower), pb = sumOf(B, bnPower);
  // a short, sharp meeting engagement
  for (const [mine, pm, pt] of [[A, pa, pb], [B, pb, pa]]) {
    const ratio = clamp(pt / Math.max(1, pm), 0.3, 2.5);
    for (const bn of mine) { bnTakeLosses(bn, bnInf(bn) * 0.03 * ratio); for (const g of allGroups(bn)) g.morale = Math.max(0.2, g.morale - 0.05 * ratio); }
  }
  const strong = pa >= pb ? A : B, weak = strong === A ? B : A;
  const origin = weak[0].move.from, dest = weak[0].move.to;
  let back = 0;
  for (const bn of weak) {
    const fr = roadFrac(bn), dur = bn.move.dur;
    back = Math.max(back, fr * dur);
    bn.move = { from: dest, to: origin, t: (1 - fr) * dur, dur, knock: true };
    bn.path = null; bn.thrownBack = { node: origin, t: W.t };
  }
  // the stronger column, already marching on the weak side's start point, arrives just behind it
  for (const bn of strong) { const rem = Math.max(back + 5, (1 - roadFrac(bn)) * bn.move.dur); bn.move.t = Math.max(0, bn.move.dur - rem); bn.move.knock = true; }
  const nName = id => W.nodes[id].name, nm = L => L.map(x => x.name).join(' + ');
  logEvent(strong[0].side, 4, `On the road between ${nName(origin)} and ${nName(dest)}, the ${nm(strong)} ran into an enemy column and drove it back to ${nName(origin)}. The fight continues there.`, { ceil: 6, kind: 'good' });
  logEvent(weak[0].side, 4, `On the road to ${nName(dest)}, the ${nm(weak)} met a stronger enemy column and was driven back to ${nName(origin)} — the enemy is following.`, { ceil: 6, kind: 'bad' });
  W.roadClashes = (W.roadClashes || 0) + 1;
}
function moveTick(bn, dt) {
  bn.move.t += dt * (typeof weatherSlow === 'function' ? weatherSlow(W.nodes[bn.move.to].planetId) : 1);
  if (bn.move.t >= bn.move.dur) {
    const to = bn.move.to;
    bn.move = null;
    arriveNode(bn, to);
  }
}
function arriveNode(bn, nodeId) {
  bn.nodeId = nodeId;
  const node = W.nodes[nodeId];
  const enemy = enemyOf(bn.side);
  if (node.battleId) {
    const b = W.battles[node.battleId];
    if (battleBns(b, bn.side).length >= MAX_BN_PER_BATTLE) { bn.status = 'reserve'; bn.path = null; }
    else joinBattle(b, bn);
    bn.path = null;
    return;
  }
  const foes = bnsAt(nodeId, enemy).filter(x => x.status !== 'moving');
  if (foes.length) { bn.path = null; startBattle(nodeId, node.owner === bn.side ? enemy : bn.side); node.securing = null; return; }
  if (node.owner !== bn.side) {
    // every objective keeps a garrison: an empty one has to be secured, and the owner can still contest it
    if ((node.gar || 0) > 1) {
      if (!node.securing || node.securing.side !== bn.side) {
        node.securing = { side: bn.side, t0: W.t, gar0: node.gar };
        logEvent(bn.side, 4, `${bn.name} assaults the garrison of ${node.name}.`, { ceil: 6 });
        logEvent(node.owner, 4, `${node.name}: the garrison is under attack.`, { ceil: 6, kind: 'bad' });
      }
      bn.status = 'securing';
      return;
    }
    captureNode(node, bn.side);
  }
  bn.status = 'idle';
  if (bn.path && bn.path.length) startLeg(bn);
}
function captureNode(node, side) {
  const prev = node.owner; node.owner = side; node.lastCapture = W.t;
  recordNode(node, side, prev); recordPlayerNode(node, side, prev); meritNode(node, side);
  node.securing = null; node.gar = garrisonMax(node) * 0.2; node.aa = Math.min(node.aa || 0, 1);
  W.sides[side].stats.nodesTaken++;
  logEvent(side, 4, `${node.name} secured.`, { ceil: 7, kind: 'good' });
  if (prev) logEvent(prev, 4, `${node.name} lost to enemy forces.`, { ceil: 7, kind: 'bad' });
  for (const bn of bnsAt(node.id, side)) if (bn.status === 'securing') { bn.status = 'idle'; if (bn.path && bn.path.length) startLeg(bn); }
  updateControl();
}
// ---- garrisons ----------------------------------------------------------------------
// counted in the owner's own infantry (clones or droids); fortifications make them tougher
const GAR = { base: 22, perValue: 24, droidMul: 2.4, regen: 0.04 / 60, secureK: 0.0022, lossK: 0.0042 };
function garrisonMax(n) { return (GAR.base + GAR.perValue * n.value) * (1 + n.fort) * (n.owner === CIS ? GAR.droidMul : 1); }
function bnTakeLosses(bn, n) {
  const gs = allGroups(bn).filter(g => !GK[g.kind].veh && !GK[g.kind].hero && g.strength > 0);
  const tot = sumOf(gs, g => g.strength); if (!tot) return 0;
  const k = Math.min(1, n / tot);
  for (const g of gs) g.strength = Math.max(0, g.strength * (1 - k));
  W.sides[bn.side].stats.infLost += Math.min(n, tot);
  return Math.min(n, tot);
}
function garrisonTick(dt) {
  for (const id in W.nodes) {
    const n = W.nodes[id];
    const mx = garrisonMax(n);
    if (n.gar === undefined) n.gar = mx;
    if (n.fortDmg) n.fortDmg = Math.max(0, n.fortDmg - dt * 0.0006 * (n.battleId ? 0.3 : 1));
    const sec = n.securing && !n.battleId ? bnsAt(id, n.securing.side).filter(b => b.status === 'securing') : null;
    if (sec && sec.length) {
      const pow = sumOf(sec, b => bnInf(b) * (b.side === REP ? 1 : DROID_EQ));
      const garPow = n.gar * (n.owner === REP ? 1 : DROID_EQ) * (1 + n.fort);
      n.gar = Math.max(0, n.gar - pow * GAR.secureK * dt / (n.owner === REP ? 1 : DROID_EQ) / (1 + n.fort * 0.6));
      const loss = garPow * GAR.lossK * dt / (n.securing.side === REP ? 1 : DROID_EQ);
      for (const b of sec) bnTakeLosses(b, loss * bnInf(b) / Math.max(1, sumOf(sec, x => bnInf(x))));
      if (n.gar <= 0.5) captureNode(n, n.securing.side);
    } else {
      if (n.securing) { for (const b of bnsAt(id, n.securing.side)) if (b.status === 'securing') b.status = 'idle'; n.securing = null; }
      if (n.owner && !n.battleId && (!W.supplied || W.supplied[n.owner].has(id))) n.gar = Math.min(mx, n.gar + mx * GAR.regen * dt);
    }
  }
}
function promoteReserves(b) {
  if (b.abstractOnly) return;
  for (const s of SIDES) {
    const res = bnsAt(b.nodeId, s).filter(x => x.status === 'reserve' || x.status === 'idle');
    while (res.length && battleBns(b, s).length < MAX_BN_PER_BATTLE) joinBattle(b, res.shift());
  }
}

function consolidateBattalions() {
  // depleted battalions at the same node merge into one (keeps the map readable)
  for (const id in W.nodes) for (const s of SIDES) {
    const here = bnsAt(id, s).filter(b => b.status === 'idle' || b.status === 'reserve').sort((a, b) => bnInf(b) - bnInf(a));
    for (let i = here.length - 1; i > 0; i--) {
      const weak = here[i], strong = here[0];
      if (bnFrac(weak) > 0.45 || weak === strong) continue;
      const rifle = strong.companies.filter(c => !c.armor).length;
      for (const c of weak.companies) {
        if (coStrength(c) < 1) continue;
        if (!c.armor && rifle >= 7) continue;
        c.bnId = strong.id; for (const g of c.groups) g.bnId = strong.id;
        if (c.armor) { const arm = strong.companies.find(x => x.armor); arm.groups.push(...c.groups); for (const g of c.groups) g.coId = arm.id; }
        else strong.companies.splice(strong.companies.length - 1, 0, c);
      }
      for (const c of weak.companies) for (const g of c.groups.slice()) if (GK[g.kind].hero && g.strength >= 0.5 && g.bnId !== strong.id) { c.groups.splice(c.groups.indexOf(g), 1); attachGroup(g, strong); }
      weak.companies = []; weak.destroyed = true; weak.status = 'merged';
      logEvent(s, 4, `${weak.name} remnants merged into ${strong.name}.`, { ceil: 5 });
    }
  }
}

// ---------------------------------------------------------------------------
// Supply lines
// ---------------------------------------------------------------------------
function supplySources(side) {
  const src = [];
  for (const id in W.nodes) {
    const n = W.nodes[id];
    if (n.owner !== side || (n.sabotaged && n.sabotaged > W.t)) continue;
    const c = sideOrbit(W.planets[n.planetId].systemId, side);
    if (n.type === 'lz' && c > -0.6) src.push(id);
    if (SPACEPORTS.includes(n.type) && c > -0.6) src.push(id);
    if (n.type === 'foundry' && side === CIS) src.push(id);
  }
  return src;
}
function suppliedNodes(side) {
  const ok = new Set(supplySources(side)), Q = [...ok];
  while (Q.length) {
    const u = Q.shift();
    for (const v of neighbors(u)) if (!ok.has(v) && W.nodes[v].owner === side) { ok.add(v); Q.push(v); }
  }
  return ok;
}
function supplyTick(dt) {
  W.supplied = { REP: suppliedNodes(REP), CIS: suppliedNodes(CIS) };
  for (const bn of liveBns()) {
    if (bn.status === 'embarked' || !bn.planetId) { bn.supply = 1; continue; }
    const S = W.supplied[bn.side];
    const at = bn.nodeId || (bn.move && bn.move.from);
    let ok = at && S.has(at);
    if (!ok && at) ok = neighbors(at).some(n => S.has(n)) && (bn.status === 'battle' || bn.status === 'moving');
    bn.supplied = !!ok;
    bn.supply = clamp(bn.supply + (ok ? 0.03 : -0.006) * dt, 0, 1);
    if (bn.supply < 0.3 && !ok) for (const g of allGroups(bn)) if (!GK[g.kind].hero) g.strength *= (1 - 0.0006 * dt); // siege attrition
    // encircled: clones lose heart, and both sides hear about it
    if (!ok && bn.side === REP && !(W.flags && W.flags.noCut)) for (const g of allGroups(bn)) if (g.kind === 'clone_squad') g.morale = Math.max(0.25, g.morale - 0.0035 * dt);
    if (!ok && !bn.cutT && bn.nodeId) {
      bn.cutT = W.t;
      if (W.t - (bn.cutLogT || -1e9) < 400) continue;
      bn.cutLogT = W.t;
      const where = W.nodes[bn.nodeId].name;
      logEvent(bn.side, 4, `The ${bn.name} is CUT OFF at ${where} — no supply. Ammunition and ${bn.side === REP ? 'morale' : 'power cells'} will run low.`, { ceil: 6, kind: 'bad' });
      logEvent(enemyOf(bn.side), 4, `We have cut off an enemy battalion at ${where}.`, { ceil: 6, kind: 'good' });
    } else if (ok && bn.cutT) bn.cutT = 0;
  }
}

// ---------------------------------------------------------------------------
// Planet: landings, foundry production, statistical ground war on other worlds
// ---------------------------------------------------------------------------
function sideOrbit(sysId, side) { const c = W.systems[sysId].orbit.control; return side === REP ? c : -c; }

function landingNode(P, side) {
  if (!P.nodes.length) return null;
  let lz = P.lz[side];
  const ok = id => id && W.nodes[id].owner === side && !W.nodes[id].battleId;
  if (ok(lz) && LANDABLE[side].includes(W.nodes[lz].type)) return lz;
  for (const t of LANDABLE[side]) for (const id of P.nodes) if (W.nodes[id].type === t && ok(id)) return id;
  // no friendly ground at all: an assault landing on a landing zone (fight for it if it's held)
  if (lz && W.nodes[lz].type === 'lz') return lz;
  return P.nodes.find(id => W.nodes[id].type === 'lz') || null;
}

// where the troops aboard a fleet are meant to go down (reinforcements are sent for a world; else the sector's troop priority)
function fleetLandTarget(f) {
  const g = (W.sector.troopTarget && W.sector.troopTarget[f.side]) || W.sector.goal[f.side] || null;
  if (f.loc.sys && f.loc.sys === g) return g;   // at the world the troops are needed on: land
  // troops kept aboard at a friendly world for a long time, with the way to their destination shut: they go down here
  if (f.loc.sys !== f.lsSys) { f.lsSys = f.loc.sys; f.lsT = W.t; }
  if (f.loc.sys && W.t - f.lsT > 240) {
    const tgt = f.landAt && W.planets[f.landAt] ? f.landAt : g;
    const here = W.planets[W.systems[f.loc.sys].planetId], ownHere = f.side === REP ? here.control : 1 - here.control;
    if (tgt && tgt !== f.loc.sys && sideOrbit(tgt, f.side) < -0.3 && ownHere >= 0.5) return f.loc.sys;
  }
  if (f.landAt && W.planets[f.landAt] && W.t - (f.landAtT || 0) < DAY_LEN) return f.landAt;
  return g;
}
function planetTick(P, dt) {
  // landings from fleets in orbit — only troops meant for this world go down here
  for (const side of SIDES) {
    const fl = fleetsAt(P.systemId, side).filter(f => f.troops.length && (!fleetLandTarget(f) || fleetLandTarget(f) === P.id));
    if (!fl.length) { P.landTimer[side] = 0; continue; }
    const c = sideOrbit(P.systemId, side);
    if (c <= -0.6) { P.landBlocked = P.landBlocked || {}; P.landBlocked[side] = true; continue; }
    if (P.landBlocked) P.landBlocked[side] = false;
    const interval = c >= 0.6 ? 18 : 45;
    P.landTimer[side] += dt;
    P.landInterval = P.landInterval || {}; P.landInterval[side] = interval;
    if (P.landTimer[side] >= interval) {
      P.landTimer[side] = 0;
      const f = fl[0], bn = W.battalions[f.troops.shift()];
      if (!bn) continue;
      const lossy = c < 0.6;
      if (lossy) for (const g of allGroups(bn)) if (!GK[g.kind].hero) g.strength *= 0.88;
      bn.fleetId = null; bn.planetId = P.id;
      const lz = landingNode(P, side);
      if (!lz) { f.troops.unshift(bn.id); bn.fleetId = f.id; continue; }
      bn.status = 'idle'; bn.nodeId = null; bn.move = null;
      arriveNode(bn, lz);
      logEvent(side, 5, `${bn.name} lands at ${W.nodes[lz].name}, ${P.name}${lossy ? ' under fire (12% losses)' : ''}.`, { ceil: 7, kind: 'good' });
    }
  }
  // droid foundries build new battalions on the planet
  for (const id of P.nodes) {
    const fnd = W.nodes[id];
    if (fnd.type !== 'foundry' || fnd.owner !== CIS || fnd.battleId) continue;
    fnd.prodTimer = (fnd.prodTimer || 0) + dt * (W.sides.CIS.approval < 25 ? 0.5 : 1) * foundrySurge();
    P.prodTimer = fnd.prodTimer;
    // (the foundries of the other fronts are smaller works: they speed up nothing and build no battalions of their own)
    if (inVarn() && fnd.prodTimer >= 300 && bnsOnPlanet(P.id, CIS).length < 8) {
      fnd.prodTimer = 0;
      const bn = mkBattalion(CIS, null, P.id, null, 0.65);
      bn.status = 'idle';
      arriveNode(bn, id);
      logEvent(CIS, 5, `${fnd.name}: ${bn.name} rolls off the line.`, { ceil: 6, kind: 'good' });
      logEvent(REP, 5, `Intelligence: new droid battalion reported at ${fnd.name} (${P.name}).`, { ceil: 6, kind: 'bad' });
    }
  }
  updateControl();
}
// ---------------------------------------------------------------------------
// Orbit: fleet combat, control, bombardment
// ---------------------------------------------------------------------------
function nearestFriendlySystem(side, from, f) {
  let best = null, bd = Infinity;
  for (const l of W.sector.lanes) {
    const other = l.a === from ? l.b : (l.b === from ? l.a : null);
    if (!other) continue;
    const sc = l.dur + (sideOrbit(other, side) < -0.3 ? 500 : 0) + (sideOrbitPower(other, enemyOf(side)) > (f ? fleetPower(f) : 0) ? 400 : 0) + (f && f.fled && f.fled.sys === other && W.t - f.fled.t < 900 ? 800 : 0);
    if (sc < bd) { bd = sc; best = other; }
  }
  return best;
}

function canBombard(sysId, side) { return sideOrbit(sysId, side) >= 0.6 && W.systems[sysId].orbit.cd[side] <= 0; }
function canBombardNode(nodeId, side) { return !shieldCovers(nodeId, side); }
function orbitalBombard(side, nodeId, ion) {
  const node = W.nodes[nodeId]; if (!node) return false;
  const sys = W.systems[W.planets[node.planetId].systemId];
  if (!node || !canBombard(sys.id, side)) return false;
  if (side === REP && SPACEPORTS.includes(node.type) && W.sides.REP.pol && W.sides.REP.pol.noCityBombard > W.t) { logEvent(REP, 6, `Bombardment of ${node.name} refused: the Civilian Protection Act bans strikes on cities.`, { ceil: 7, kind: 'bad' }); if (W.planets[node.planetId].bombardReq) W.planets[node.planetId].bombardReq[side] = null; return false; }
  const dome = shieldCovers(nodeId, side);
  if (dome) { logEvent(side, 6, `Bombardment of ${node.name} blocked: the planetary shield at ${dome.name} covers it.`, { ceil: 7, kind: 'bad' }); if (W.planets[node.planetId].bombardReq) W.planets[node.planetId].bombardReq[side] = null; return false; }
  // (a longer wait than before, but each bombardment hits far harder: about the same toll per hour as it used to be)
  sys.orbit.cd[side] = typeof STRIKE !== 'undefined' ? STRIKE.orbCd * ((W.flags && W.flags.orbMul) || 0.56) : 180;
  sys.orbit.bombardLog.push({ t: W.t, side, nodeId, ion: !!ion });
  const b = node.battleId ? W.battles[node.battleId] : null;
  const foe = enemyOf(side);
  if (b && b.hot && b.tac) { tacOrbitalStrike(b.tac, side, ion); }
  else if (ion) {
    // ion fire: droids and vehicles shut down for a while, some for good
    const victims = b ? battleBns(b, foe) : bnsAt(nodeId, foe);
    // (droids stay shut down, or slow and blind as they reboot, for a couple of minutes: long enough to matter)
    for (const bn of victims) { bn.ionUntil = W.t + (foe === CIS ? 150 : 90); if (foe === CIS) for (const g of allGroups(bn)) if (!GK[g.kind].hero) { const lost = g.strength * 0.06; g.strength -= lost; if (GK[g.kind].veh) W.stats.CIS.vehLost += lost; else W.stats.CIS.infLost += lost; } }
    if (b && foe === CIS) b.relayStun = W.t + 120;
  } else {
    const victims = b ? battleBns(b, foe) : bnsAt(nodeId, foe);
    for (const bn of victims) for (const g of allGroups(bn)) { if (GK[g.kind].hero) { jediAbstractHit(b || { name: node.name, planetId: node.planetId }, g, 400); continue; } const k = GK[g.kind].veh ? 0.24 : 0.2; const lost = g.strength * k; g.strength -= lost; if (GK[g.kind].veh) W.stats[bn.side].vehLost += lost; else W.stats[bn.side].infLost += lost; }
    if (b && side === REP) b.relayAlive = false;
    // the position itself: forts cracked, garrison thinned, anti-air knocked out, cover flattened
    if (node.owner === foe) {
      node.fortDmg = Math.min(0.75, (node.fortDmg || 0) + 0.25);
      node.mines = 0; node.barricades = Math.max(0, (node.barricades || 0) - 1); node.fortBonus = Math.max(0, (node.fortBonus || 0) - 0.1);
      node.gar = (node.gar || 0) * 0.65;
      node.aa = Math.max(0, (node.aa || 0) - 1);
      node.shelled = { t: W.t, n: ((node.shelled && W.t - node.shelled.t < DAY_LEN) ? node.shelled.n : 0) + 1 };
      if (b) b.fort = Math.max(0, b.fort * 0.75);
    }
  }
  logEvent(side, 5, `Orbital ${ion ? 'ion strike' : 'bombardment'} on ${node.name}${!ion && node.owner === foe && !b ? ': fortifications cracked, garrison and anti-air hit' : ''}.`, { ceil: 7, kind: 'good' });
  logEvent(foe, 5, `${node.name} under orbital ${ion ? 'ion fire — droids shutting down!' : 'bombardment!'}`, { ceil: 7, kind: 'bad' });
  if (side === REP && SPACEPORTS.includes(node.type)) { W.sides.REP.approval = clamp(W.sides.REP.approval - 3, 0, 100); if (typeof blocShift === 'function') blocShift(REP, 'core', -3); logEvent(REP, 8, 'Senate outcry over the bombardment of a populated city (−3 approval; the Core Worlds are livid).', { ceil: 8, kind: 'bad' }); }
  return true;
}

// ---------------------------------------------------------------------------
// Sector: fleets in hyperspace
// ---------------------------------------------------------------------------
function laneBetween(a, b) { return W.sector.lanes.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a)); }
function sendFleet(f, dest) {
  if (f.destroyed || !f.loc.sys || f.loc.sys === dest) return false;
  const lane = laneBetween(f.loc.sys, dest);
  if (!lane) return false;
  const from = f.loc.sys;
  f.loc = { from, to: dest, t0: W.t, t1: W.t + lane.dur };
  f.stance = f.stance === 'withdraw' ? 'hold' : f.stance;
  logEvent(f.side, 7, `${f.name} jumps to hyperspace: ${W.systems[from].name} → ${W.systems[dest].name}.`, { ceil: 8 });
  return true;
}
// ---- hyperspace interception: hostile fleets on the same lane going opposite ways must fight.
// The weaker force is dragged back to where it came from; the stronger follows it there, and the
// real battle is fought over that system.
function laneFrac(f) { return clamp((W.t - f.loc.t0) / Math.max(1, f.loc.t1 - f.loc.t0), 0, 1); }
function interceptTick() {
  const tr = [];
  for (const k in W.fleets) { const f = W.fleets[k]; if (!f.destroyed && !f.loc.sys && f.loc.from !== 'entry' && W.systems[f.loc.from] && !f.loc.knock) tr.push(f); }
  if (tr.length < 2) return;
  for (const a of tr) {
    if (a.side !== REP || a.destroyed || a.loc.sys || a.loc.knock) continue;
    for (const b of tr) {
      if (b.side !== CIS || b.destroyed || b.loc.sys || b.loc.knock || a.loc.knock) continue;
      if (a.loc.from !== b.loc.to || a.loc.to !== b.loc.from) continue;
      if (laneFrac(a) + laneFrac(b) < 1) continue; // not met yet
      // everyone of each side on this lane, same direction, takes part
      const A = tr.filter(f => f.side === REP && !f.destroyed && !f.loc.sys && !f.loc.knock && f.loc.from === a.loc.from && f.loc.to === a.loc.to);
      const B = tr.filter(f => f.side === CIS && !f.destroyed && !f.loc.sys && !f.loc.knock && f.loc.from === b.loc.from && f.loc.to === b.loc.to);
      resolveInterception(A, B);
    }
  }
}
function resolveInterception(A, B) {
  const pa = sumOf(A, fleetPower), pb = sumOf(B, fleetPower);
  // a short, sharp exchange as the interdiction field drags both out of hyperspace
  for (const [mine, theirs, pm, pt] of [[A, B, pa, pb], [B, A, pb, pa]]) {
    const ratio = clamp(pt / Math.max(1, pm), 0.3, 2.5);
    for (const f of mine) { for (const s of f.ships) { s.hull -= s.maxHull * 0.035 * ratio; if (s.shield !== undefined) s.shield *= 0.6; } f.fighters *= 1 - 0.08 * ratio; f.bombers = (f.bombers || 0) * (1 - 0.06 * ratio); }
  }
  const strong = pa >= pb ? A : B, weak = strong === A ? B : A;
  const origin = weak[0].loc.from, dest = weak[0].loc.to, lane = laneBetween(origin, dest), dur = lane ? lane.dur : 80;
  let back = 0;
  for (const f of weak) {
    const fr = laneFrac(f);
    back = Math.max(back, fr * dur);
    f.loc = { from: dest, to: origin, t0: W.t - (1 - fr) * dur, t1: W.t + fr * dur, knock: true };
    f.thrownBack = { sys: origin, dest, t: W.t, foe: strong === A ? pa : pb };
  }
  // the stronger force (already flying toward the weak side's origin) arrives just behind it
  for (const f of strong) { f.loc.t1 = Math.max(W.t + back + 6, Math.min(f.loc.t1, W.t + back + 20)); f.loc.knock = true; f.pursuit = { sys: origin, t: W.t }; }
  const sName = s => W.systems[s].name, nm = L => L.map(f => f.name).join(' + ');
  const txtS = `Hyperspace interception between ${sName(origin)} and ${sName(dest)}: ${nm(strong)} forces ${nm(weak)} back to ${sName(origin)} and follows it in. The battle will be fought there.`;
  logEvent(strong[0].side, 7, txtS, { ceil: 8, kind: 'major' });
  logEvent(weak[0].side, 7, `Intercepted in hyperspace between ${sName(origin)} and ${sName(dest)}! ${nm(weak)} is dragged back toward ${sName(origin)} with ${nm(strong)} on its heels.`, { ceil: 8, kind: 'major' });
  for (const L of [A, B]) for (const f of L) cullShips(f, W.systems[origin]);
  W.intercepts = (W.intercepts || 0) + 1;
}
function fleetTransitTick() {
  if (!(W.flags && W.flags.noIntercept)) interceptTick();
  for (const k in W.fleets) {
    const f = W.fleets[k];
    if (f.destroyed || f.loc.sys) continue;
    if (W.t >= f.loc.t1) {
      const to = f.loc.to;
      // reinforcements from outside the sector hold at the jump point rather than arrive alone into a superior enemy fleet
      if (f.loc.from === 'entry') {
        const foe = sideOrbitPower(to, enemyOf(f.side));
        let mine = sideOrbitPower(to, f.side);
        for (const k2 in W.fleets) { const g = W.fleets[k2]; if (!g.destroyed && g !== f && g.side === f.side && !g.loc.sys && g.loc.from === 'entry' && g.loc.to === to && (g.loc.holding || W.t >= g.loc.t1 - 0.01)) mine += fleetPower(g); }
        if (foe > 10 && foe <= mine * 1.3) for (const k2 in W.fleets) { const g = W.fleets[k2]; if (!g.destroyed && g !== f && g.side === f.side && !g.loc.sys && g.loc.from === 'entry' && g.loc.to === to && g.loc.holding) g.loc.t1 = W.t; } // everyone waiting goes in together
        if (foe > 10 && foe > mine * 1.3) {
          if (!f.loc.holding) logEvent(f.side, 7, `${f.name} holds at the jump point outside ${W.systems[to].name}: enemy fleet in orbit.`, { ceil: 8, kind: 'bad' });
          f.loc.holding = true; f.loc.t1 = W.t + 10;
          continue;
        }
      }
      const from = f.loc.from, refitted = f.loc.refit;
      f.loc = { sys: to }; f.arrivedT = W.t; f.lastFrom = W.systems[from] ? from : null;
      if (refitted) { for (const s of f.ships) { s.hull = s.maxHull; s.shield = s.maxShield; shipInit(s, f.side); } f.fighters = sumOf(f.ships, s => SHIP[s.cls].fighters); f.bombers = sumOf(f.ships, s => SHIPX[s.cls].bmb); f.fled = null; logEvent(f.side, 7, `${f.name} is back from refit, repaired and rearmed.`, { ceil: 8, kind: 'good' }); }
      f.orbitAng = rand() * TAU;
      logEvent(f.side, 7, `${f.name} arrives at ${W.systems[to].name}.`, { ceil: 8, kind: 'info' });
      if (fleetsAt(to, enemyOf(f.side)).length) logEvent(enemyOf(f.side), 6, `Enemy fleet dropping out of hyperspace at ${W.systems[to].name}!`, { ceil: 8, kind: 'bad' });
    }
  }
}
function mergeFleets() {
  for (const sid in W.systems) for (const s of SIDES) {
    const fl = fleetsAt(sid, s).filter(f => !f.jump && f.stance !== 'withdraw' && !f.ships.some(x => x.detached) && !(f.troops.length && fleetLandTarget(f) !== sid));
    if (fl.length < 2) continue;
    fl.sort((a, b) => fleetPower(b) - fleetPower(a));
    const main = fl[0];
    for (const f of fl.slice(1)) {
      if (f.landAt && (!main.landAt || (f.landAtT || 0) > (main.landAtT || 0))) { main.landAt = f.landAt; main.landAtT = f.landAtT; }
      main.ships.push(...f.ships); main.fighters += f.fighters; main.bombers = (main.bombers || 0) + (f.bombers || 0); main.troops.push(...f.troops);
      for (const id of f.troops) { const bn = W.battalions[id]; if (bn) bn.fleetId = main.id; }
      f.ships = []; f.troops = []; f.destroyed = true; f.merged = main.id;
    }
    main.role = 'battle';
  }
}

// ---------------------------------------------------------------------------
// Galactic: economy, production, politics, other fronts
// ---------------------------------------------------------------------------
function sectorIncome(side) {
  let inc = 0;
  // Varn Reach's worlds: from the detailed model, or from its sector-model record while another sector is active
  if (W.activeSec && W.activeSec !== 'varn') {
    if (W.galaxy.varn) for (const p of W.galaxy.varn.planets) { const own = side === REP ? p.ctl : 1 - p.ctl; inc += (p.income ? p.income[side] : 30) * 0.6 * clamp((own - 0.3) / 0.5, 0, 1); }
    return inc;
  }
  for (const sid in W.systems) {
    const S = W.systems[sid], P = W.planets[S.planetId];
    const own = side === REP ? P.control : 1 - P.control;
    inc += S.income[side] * 0.6 * clamp((own - 0.3) / 0.5, 0, 1);
  }
  return inc;
}
function prodSpeed(side) {
  const S = W.sides[side];
  let m = 1;
  if (S.approval < 25) m *= 0.5;
  if (side === CIS) {
    let f = 0; if (inVarn()) for (const id in W.nodes) if (W.nodes[id].type === 'foundry' && W.nodes[id].owner === CIS) f++;
    m *= 1 + 0.25 * f;
  }
  for (const b of S.buffs) if (b.until > W.t && b.prod) m *= b.prod;
  return m;
}
function incomeRate(side) {
  const S = W.sides[side];
  const base = side === REP ? 88 : (W.flags && W.flags.cisBase) || 76;
  const pol = 0.5 + 0.9 * S.approval / 100;
  const ind = S.pol ? (0.75 + 0.25 * S.pol.budget.ind / BUDGET_DEF.ind) * buffMul(S, 'income') : 1;
  return Math.max(0, base * pol * S.focus * 1.7 + sectorIncome(side) + frontsIncome(side)) * ind / 60; // per second
}

function economyTick(dt) {
  for (const side of SIDES) {
    const S = W.sides[side];
    S.incomeRate = incomeRate(side);
    S.credits += S.incomeRate * dt;
    // production lines
    const sp = prodSpeed(side);
    let active = 0;
    for (const q of S.queue) {
      if (active >= S.lines) break;
      active++;
      const ship = !!SHIP[q.id], army = q.id === 'bn' || q.id === 'armor';
      const lineMul = ship ? budgetMul(side, 'fleet') * buffMul(S, 'prodFleet') : army ? budgetMul(side, 'army') * buffMul(S, 'prodArmy') : 1;
      q.prog += dt / q.time * sp * lineMul * (W.diffProd ? W.diffProd[side] || 1 : 1);
    }
    const done = S.queue.filter(q => q.prog >= 1);
    S.queue = S.queue.filter(q => q.prog < 1);
    for (const q of done) deliverProduction(side, q);
    S.buffs = S.buffs.filter(b => b.until > W.t);
    for (const k in S.cooldowns) S.cooldowns[k] = Math.max(0, S.cooldowns[k] - dt);
    // politics: war weariness, casualties, other fronts
    // the wider war: how the other fronts have gone since this campaign began
    const fronts = W.galaxy.fronts.concat(W.activeSec && W.activeSec !== 'varn' && W.galaxy.varn ? [W.galaxy.varn] : []);
    const avgB = sumOf(fronts, f => f.b - (f.b0 || 0)) / fronts.length * 0.5;
    const sgn = side === REP ? 1 : -1;
    S.weariness += dt / 60 * (side === REP ? 0.4 : 0.25);
    // drift, the other fronts, and a pull back toward normal politics
    let d = (-0.2 + 3 * avgB * sgn * (W.flags && W.flags.frontW !== undefined ? W.flags.frontW : 1) + (50 - S.approval) * 0.012) / 60 * dt;
    const lost = typeof warLosses === 'function' ? warLosses(S) : S.stats.infLost, prev = S.lastLost || 0;
    if (side === REP) d -= (lost - prev) / 100 * 0.7; else d -= (lost - prev) / 1000 * 0.6;
    S.lastLost = lost;
    S.approval = clamp(S.approval + d, 0, 100);
  }
  // (the other fronts are real campaigns now: see 09_fronts.js)
  if (every('hist', 10, dt)) for (const s of SIDES) { const S = W.sides[s]; S.history.push({ t: W.t, ap: S.approval, cr: S.credits }); if (S.history.length > 360) S.history.shift(); }
}

function queueProduction(side, id) {
  const S = W.sides[side], item = PROD[side].find(p => p.id === id);
  if (!item || S.credits < item.cost) return false;
  if (S.queue.length >= 6) return false;
  S.credits -= item.cost;
  S.queue.push({ id: item.id, name: item.name, time: item.time, prog: 0, t: W.t });
  return true;
}

// what the head of state builds goes to the sector the war is followed in, in full detail
// (Varn Reach normally; while another sector is followed, Varn Reach is paid for on the sector model: varnBudgetRate)
function deliverProduction(side, q) {
  const E = W.sector.entry[side];
  const loc = { from: 'entry', to: E.sys, t0: W.t, t1: W.t + E.dur };
  if (q.id === 'bn') {
    const bn = mkBattalion(side, null, null, null);
    if (side === REP && W.sides.REP.pol && W.sides.REP.pol.greenUntil > W.t) bn.vet = -1;
    const f = mkFleet(side, side === REP ? 'Transport group ' + bn.name.split(' ')[0] : 'Convoy ' + bn.name.split(' ').pop(), loc, [side === REP ? 'acclamator' : 'recusant']);
    f.role = 'transport'; embark(f, bn);
    logEvent(side, 8, `${bn.name} ready — inbound via the ${E.name}.`, { ceil: 8, kind: 'good' });
  } else if (q.id === 'armor') {
    const bns = liveBns(side).filter(b => b.status !== 'embarked');
    bns.sort((a, b) => bnVeh(a) - bnVeh(b));
    const bn = bns[0];
    if (bn) {
      const arm = bn.companies.find(c => c.armor);
      // refill the most worn-down vehicle group; a new platoon of the main type when they're all whole
      const g = arm.groups.slice().sort((x, y) => x.strength / x.max - y.strength / y.max)[0] || arm.groups[0];
      const add = GK[g.kind].size;
      if (g.strength < g.max - 0.01) g.strength = Math.min(g.max, g.strength + add); else arm.groups.push(mkGroup(arm.groups[0].kind, side, arm.id, bn.id, GK[arm.groups[0].kind].label + ' (new)'));
      logEvent(side, 8, `${q.name} delivered to ${bn.name}.`, { ceil: 8, kind: 'good' });
    }
  } else if (SHIP[q.id]) {
    mkFleet(side, SHIP[q.id].short + ' reinforcement', loc, [q.id]);
    logEvent(side, 8, `New ${SHIP[q.id].name} commissioned — inbound via the ${E.name}.`, { ceil: 8, kind: 'good' });
  }
}

const POLICY = {
  REP: [
    { id: 'funding', name: 'Emergency war funding', desc: '+450 credits now. −7 Senate approval (the Core Worlds hate it). Costs 5 political capital.', cd: 180, capCost: 5, run: S => { S.credits += 450; S.approval -= 5; blocShift(REP, 'core', -4); } },
    { id: 'address', name: 'Address the Senate', desc: '+5 approval. Costs 20 political capital.', cd: 140, capCost: 20, run: S => { S.approval += 5; } },
    { id: 'kamino', name: 'Expand Kamino output', desc: '−280 credits, −3 approval: production 35% faster for 5 min.', cd: 300, cost: 280, run: S => { S.approval -= 3; S.buffs.push({ prod: 1.35, until: W.t + 300, name: 'Kamino surge' }); } },
  ],
  CIS: [
    { id: 'funding', name: 'Pressure the Banking Clan', desc: '+500 credits now. −6 confidence (the Banking Clan most of all). Costs 5 political capital.', cd: 180, capCost: 5, run: S => { S.credits += 500; S.approval -= 4; blocShift(CIS, 'ibc', -6); } },
    { id: 'address', name: 'Rally the Council', desc: '+5 confidence. Costs 20 political capital.', cd: 140, capCost: 20, run: S => { S.approval += 5; } },
    { id: 'kamino', name: 'Overclock the foundries', desc: '−220 credits: production 40% faster for 5 min.', cd: 300, cost: 220, run: S => { S.buffs.push({ prod: 1.4, until: W.t + 300, name: 'Foundry overclock' }); } },
  ],
};
function runPolicy(side, id) {
  const S = W.sides[side], P = POLICY[side].find(p => p.id === id);
  if (!P || (S.cooldowns[id] || 0) > 0 || (P.cost && S.credits < P.cost) || (P.capCost && S.pol && S.pol.cap < P.capCost)) return false;
  if (P.cost) S.credits -= P.cost;
  if (P.capCost && S.pol) S.pol.cap -= P.capCost;
  P.run(S); S.approval = clamp(S.approval, 0, 100);
  S.cooldowns[id] = P.cd * (typeof polCooldownMul === 'function' ? polCooldownMul(side) : 1);
  logEvent(side, 8, `${P.name}.`, { ceil: 8, kind: 'info' });
  return true;
}

function victoryCheck() {
  if (W.over) return;
  for (const s of SIDES) {
    if (W.sides[s].approval <= 0) { W.over = { winner: enemyOf(s), why: s === REP ? 'The Senate has lost confidence in the war. The Republic sues for peace in Varn Reach.' : 'The Separatist Council fractures. The Confederacy abandons Varn Reach.' }; break; }
    // (Varn Reach decided: every world and orbit there — read from the sector model while another sector is followed)
    let all = true;
    for (const sid of ['tessaro', 'mirrin', 'kelvarek']) { if (varnCtl(sid, s) < 0.95 || varnOrbit(sid, s) < 0.6) all = false; }
    if (all) { W.over = { winner: s, why: `${FAC[s].short} control every world and every orbit in Varn Reach.` }; break; }
  }
  if (W.over) logEvent(null, 8, 'SECTOR DECIDED — ' + W.over.why, { ceil: 8, kind: 'major' });
}

function foundrySurge() { let m = 1; for (const b of W.sides.CIS.buffs) if (b.until > W.t && b.foundry) m *= b.foundry; return m; }

// ---- replacements: battalions resting at a supplied, quiet node get new troops (Kamino / the foundries pay) ----
function replacementsTick(dt) {
  for (const bn of liveBns()) {
    if (bn.status !== 'idle' || bn.move || !bn.nodeId) continue;
    const node = W.nodes[bn.nodeId];
    if (node.battleId || (W.supplied && !W.supplied[bn.side].has(bn.nodeId))) continue;
    if (neighbors(bn.nodeId).some(m => bnsAt(m, enemyOf(bn.side)).length)) continue; // not right on the front line
    const S = W.sides[bn.side];
    const rate = (bn.side === REP ? 0.006 : 0.008) * dt * (typeof budgetMul === 'function' ? budgetMul(bn.side, 'army') : 1) * (typeof cmdMul === 'function' ? cmdMul(bn.side, node.planetId, 'repl') : 1);
    const per = bn.side === REP ? 0.55 : 0.22;   // credits per soldier
    for (const g of allGroups(bn)) {
      if (g.strength >= g.max || g.strength <= 0) continue;
      const add = Math.min(g.max - g.strength, g.max * rate);
      if (S.credits < add * per * (GK[g.kind].veh ? 25 : 1)) continue;
      S.credits -= add * per * (GK[g.kind].veh ? 25 : 1);
      g.strength += add;
      if (g.kind === 'clone_squad') g.morale = clamp(g.morale + 0.02, 0, 0.9);
    }
    if (bn.side === REP && (bn.gunships || 0) < 4 && S.credits > 30) { bn.gunships = Math.min(4, (bn.gunships || 0) + 0.04 * dt); S.credits -= 0.6 * dt; }
  }
}

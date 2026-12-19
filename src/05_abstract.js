// ============================================================================
//  BATTLES — creation, statistical (level-of-detail) resolution, conclusion
//  A battle is always "live". When nobody watches it, it is resolved here,
//  statistically. When the view enters it (levels 1-3) it is handed to the
//  tactical simulation, starting from exactly this state (see 04_tactical.js).
// ============================================================================
const OBJ_U = [0.32, 0.56, 0.8];
const RELAY_U = 0.91, CP_U = 0.06;

function battleBns(b, side) {
  if (b.abstractOnly) return bnsOnPlanet(b.planetId, side).filter(x => x.status !== 'embarked');
  return bnsAt(b.nodeId, side).filter(x => x.status === 'battle');
}
function battleCompanies(b, side) { const r = []; for (const bn of battleBns(b, side)) for (const c of bn.companies) r.push(c); return r; }
function battleInf(b, side) { let s = 0; for (const bn of battleBns(b, side)) s += bnInf(bn); return s; }

function startBattle(nodeId, attacker, opts) {
  opts = opts || {};
  const node = W.nodes[nodeId];
  const defender = enemyOf(attacker);
  const p0 = attacker === REP ? 0.16 : 0.84;
  const lanes = (opts.lanes || [p0, p0, p0]).map(p => ({ p, pStart: p }));
  const b = { id: nid(), nodeId, planetId: node.planetId, name: 'Battle of ' + node.name, type: node.type, lanes,
    objectives: [], attacker, defender, fort: nodeFort(node),
    posture: { REP: attacker === REP ? 'attack' : 'defend', CIS: attacker === CIS ? 'attack' : 'defend' },
    startT: W.t, status: 'active', winner: null, support: { REP: { arty: 25, air: 40, orb: 0 }, CIS: { arty: 30, air: 45, orb: 0 } },
    hot: false, tac: null, snap: null, relayAlive: true, cpAlive: true, startInf: { REP: 0, CIS: 0 }, losses: { REP: 0, CIS: 0 },
    order: { REP: null, CIS: null }, lastReport: 0, mapSeed: node.mapSeed };
  for (let l = 0; l < 3; l++) for (let k = 0; k < 3; k++) {
    const u = OBJ_U[k];
    b.objectives.push({ id: 'o' + l + k, name: OBJ_NAMES[l][k], lane: l, u, owner: lanes[l].p > u ? REP : CIS, kind: 'cp', prog: 0 });
  }
  b.objectives.push({ id: 'relay', name: 'RELAY', lane: 1, u: RELAY_U, owner: CIS, kind: 'relay', prog: 0 });
  b.objectives.push({ id: 'cp', name: 'CP', lane: 1, u: CP_U, owner: REP, kind: 'hq', prog: 0 });
  node.battleId = b.id;
  W.battles[b.id] = b;
  for (const bn of bnsAt(nodeId)) joinBattle(b, bn);
  b.startInf = { REP: battleInf(b, REP), CIS: battleInf(b, CIS) };
  if (!opts.noAmbush) checkAmbush(b);
  minesAtStart(b);
  logEvent(attacker, 4, `${b.name} begins — ${FAC[attacker].short} attacking.`, { ceil: 6, kind: 'battle', ref: b.id });
  logEvent(defender, 4, `${b.name}: enemy assault on ${node.name}.`, { ceil: 6, kind: 'battle', ref: b.id });
  return b;
}

function laneLoad(b, side) {
  const load = [0, 0, 0];
  for (const c of battleCompanies(b, side)) if (!c.armor && !isReserve(c)) load[c.lane] += coStrength(c);
  return load;
}
function isReserve(c) { return c.order && (c.order.type === 'reserve' || c.order.type === 'retreat'); }

function joinBattle(b, bn) {
  bn.status = 'battle';
  if (b.abstractOnly) return;
  const load = laneLoad(b, bn.side);
  const order = bn.side === REP ? [1, 0, 2, 1] : [1, 0, 2, 1];
  let i = 0;
  for (const c of bn.companies) {
    if (c.armor) { c.lane = 1; continue; }
    // fill the least-loaded lanes first, biased to the default pattern
    let best = order[i % 4], bl = Infinity;
    for (let l = 0; l < 3; l++) { const v = load[l] - (l === order[i % 4] ? 30 : 0); if (v < bl) { bl = v; best = l; } }
    c.lane = best; load[best] += coStrength(c); i++;
    c.order = { type: b.posture[bn.side] === 'attack' ? 'attack' : 'defend', lane: c.lane, t: W.t, text: (b.posture[bn.side] === 'attack' ? 'Attack' : 'Defend') + ' — ' + LANE_NAMES[c.lane] + ' sector' };
  }
  if (b.startInf) b.startInf[bn.side] += bnInf(bn);
  if (b.hot && b.tac) tacSpawnBattalion(b.tac, bn, true);
  logEvent(bn.side, 4, `${bn.name} joins ${b.name}.`, { ceil: 5, ref: b.id });
}

// ---------------------------------------------------------------------------
// Command signal for droids
// ---------------------------------------------------------------------------
function planetSignal(planetId) {
  // global signal: droid control ship in orbit (unless the Republic owns orbit) + planetary comm array
  const sys = W.systems[W.planets[planetId].systemId];
  let s = 0;
  const hasControlShip = fleetsAt(sys.id, CIS).some(f => f.ships.some(x => SHIP[x.cls].control));
  if (hasControlShip && sys.orbit.control < 0.6) s = Math.max(s, 0.6 * (sys.orbit.control > 0.2 ? 0.75 : 1));
  // communications frigates relay a weaker signal while the orbit is not lost
  if (sys.orbit.control < 0.6 && fleetsAt(sys.id, CIS).some(f => f.ships.some(x => SHIP[x.cls].relay))) s = Math.max(s, 0.42);
  for (const id of W.planets[planetId].nodes) { const n = W.nodes[id]; if (n.type === 'array' && n.owner === CIS && !n.battleId) s = Math.max(s, 0.45); }
  // a Separatist foundry world is wired for droids: full signal while the Confederacy holds most of it
  const P = W.planets[planetId];
  if (P.droidNet && P.control < 0.5) s = Math.max(s, P.droidNet);
  if (typeof cmdSig === 'function') s = Math.min(1, s + cmdSig(planetId));
  if (P.sliced && P.sliced > W.t) s = Math.max(0, s - 0.2);
  return s;
}
function abstractSignal(b) {
  let s = planetSignal(b.planetId);
  if (b.relayAlive && !b.abstractOnly) s = 1;
  // commander droids: assume a platoon's OOM survives while the platoon is above ~45%
  let pl = 0, ok = 0;
  for (const c of battleCompanies(b, CIS)) for (const g of c.groups) if (g.kind === 'b1_platoon') { pl++; if (g.strength / g.max > 0.45) ok++; }
  if (pl) s = Math.max(s, 0.75 * ok / pl);
  if (b.abstractOnly) s = Math.max(s, 0.55);
  if (b.relayStun > W.t) s *= 0.45;   // (an ion strike knocked the relays out for a while)
  return s;
}
function sigEff(sig, resilient) {
  if (resilient) sig = Math.min(1, sig * 1.8);
  return sig >= 0.5 ? 1 : (sig >= 0.25 ? 0.65 : 0.42);
}
function laneBroken(b, l, side) { const p = b.lanes[l].p; return side === REP ? p > 0.8 && b.posture.REP === 'attack' : p < 0.2 && b.posture.CIS === 'attack'; }
// difficulty: the side the player is fighting gets the enemy multiplier
function diffMul(side) { return (W.diff && W.diff[side]) || 1; }

// ---------------------------------------------------------------------------
// Statistical resolution tick
// ---------------------------------------------------------------------------
function groupEff(g, bn, side, sig) {
  let e = (0.45 + 0.55 * bn.supply) * (1 + 0.06 * (bn.vet || 0));
  if (side === REP && !GK[g.kind].veh) e *= 0.35 + 0.65 * clamp((g.morale - 0.15) / 0.6, 0, 1);
  if (side === CIS) e *= sigEff(sig, g.kind === 'b2_squad' || g.kind === 'aat_plt' || g.kind === 'og9_sec');
  if (bn.ionUntil > W.t) e *= side === CIS ? 0.4 : (GK[g.kind].veh ? 0.4 : 1);
  return e;
}

function abstractTick(b, dt) {
  if (b.status !== 'active') return;
  const bnR = battleBns(b, REP), bnC = battleBns(b, CIS);
  if (!bnR.length || !bnC.length) { endBattle(b, bnR.length ? REP : CIS, 'field abandoned'); return; }
  const sig = abstractSignal(b);
  b.sig = sig;
  const nL = b.lanes.length;
  // gather by lane
  const L = [];
  for (let l = 0; l < nL; l++) L.push({ REP: { inf: [], veh: [], ai: 0, aa: 0 }, CIS: { inf: [], veh: [], ai: 0, aa: 0 } });
  for (const side of SIDES) {
    for (const bn of (side === REP ? bnR : bnC)) for (const c of bn.companies) {
      if (isReserve(c)) continue;
      const lane = b.abstractOnly ? 0 : c.lane;
      for (const g of c.groups) {
        if (g.strength <= 0.01 || g.offmap) continue;
        const K = GK[g.kind], e = groupEff(g, bn, side, sig);
        const rec = L[lane][side];
        rec.ai += g.strength * K.ai * e; rec.aa += g.strength * K.aa * e;
        (K.veh ? rec.veh : rec.inf).push({ g, c, bn });
      }
    }
  }
  const supportBonus = { REP: 1, CIS: 1 };
  // ambushes and battalion specialities change everything in the battle
  const amb = { REP: ambushMul(b, REP), CIS: ambushMul(b, CIS) };
  // ambushes, battalion specialities and heroes leading from the front change the whole fight
  if (amb.REP !== 1 || amb.CIS !== 1 || bnR.some(x => x.spec || heroMul(x) > 1) || bnC.some(x => x.spec || heroMul(x) > 1))
    for (let l = 0; l < nL; l++) for (const side of SIDES) { const F = L[l][side]; if (!F.inf.length && !F.veh.length) continue; let m = 0, n = 0; for (const r of F.inf.concat(F.veh)) { m += specMul(r.bn, b) * heroMul(r.bn); n++; } const k = amb[side] * (n ? m / n : 1); F.ai *= k; F.aa *= k; }
  for (let l = 0; l < nL; l++) {
    const lane = b.lanes[l], F = L[l];
    const hasR = F.REP.inf.length + F.REP.veh.length > 0, hasC = F.CIS.inf.length + F.CIS.veh.length > 0;
    if (hasR && hasC) {
      for (const side of SIDES) {
        const S = F[side], T = F[enemyOf(side)], tSide = enemyOf(side);
        let cover = tSide === REP ? ABS_K.cloneCover : ABS_K.droidCover;
        if (b.defender === tSide && !b.abstractOnly) cover *= 1.08 * (1 + b.fort * 0.8) * (b.prep && b.prep[side] > W.t ? 0.75 : 1);
        if (b.posture[tSide] === 'attack') cover *= 0.78;
        if (b.defender === tSide && typeof cmdMul === 'function') cover *= cmdMul(tSide, b.planetId, 'def');
        // a broken-through neighbouring sector lets the attacker hit this one from the side
        const flank = (l > 0 && laneBroken(b, l - 1, side)) || (l < nL - 1 && laneBroken(b, l + 1, side)) ? 1.25 : 1;
        const dInf = S.ai * ABS_K.inf * dt * supportBonus[side] * flank * diffMul(side) * weatherMul(b.planetId) * (typeof cmdMul === 'function' ? cmdMul(side, b.planetId, 'dmg') * cmdMul(tSide, b.planetId, 'loss') : 1) / cover;
        const dVeh = (S.aa * ABS_K.arm + S.ai * ABS_K.inf * 0.015) * dt;
        applyLosses(b, T.inf, dInf, tSide);
        applyLosses(b, T.veh.length ? T.veh : T.inf, T.veh.length ? dVeh : dVeh * 0.2, tSide);
      }
      // front movement
      const PR = F.REP.ai + F.REP.aa * 0.5, PC = F.CIS.ai + F.CIS.aa * 0.5;
      const r = (PR - PC) / Math.max(1e-6, PR + PC);
      const biasR = 0.05 + (b.defender === CIS ? b.fort * 0.25 : 0), biasC = 0.05 + (b.defender === REP ? b.fort * 0.25 : 0);
      let drive = 0;
      if (b.posture.REP === 'attack' && r > biasR) drive += r - biasR;
      if (b.posture.CIS === 'attack' && r < -biasC) drive += r + biasC;
      if (b.posture.REP !== 'attack' && b.posture.CIS !== 'attack' && Math.abs(r) > 0.55) drive = r * 0.4;
      // counterattack: a defender who clearly outweighs the attacker in a sector pushes back
      if (b.posture.REP !== 'attack' && r > biasR + 0.2) drive += (r - biasR - 0.2) * 0.6;
      if (b.posture.CIS !== 'attack' && r < -biasC - 0.2) drive += (r + biasC + 0.2) * 0.6;
      lane.p = clamp(lane.p + ABS_K.front * drive * dt, 0.03, 0.97);
      lane.contact = true;
    } else {
      lane.contact = false;
      if (hasR && !hasC && b.posture.REP === 'attack') lane.p = clamp(lane.p + 0.012 * dt, 0.03, 0.97);
      if (hasC && !hasR && b.posture.CIS === 'attack') lane.p = clamp(lane.p - 0.012 * dt, 0.03, 0.97);
    }
  }
  // morale recovery for clones (slow while the sector is in contact)
  for (const bn of bnR) for (const c of bn.companies) {
    const inContact = !b.abstractOnly && b.lanes[c.lane] && b.lanes[c.lane].contact;
    const mm = typeof cmdMul === 'function' ? cmdMul(REP, b.planetId, 'morale') : 1;
    for (const g of c.groups) { if (g.kind === 'clone_squad') g.morale = clamp(g.morale + (inContact ? 0.0015 : 0.004) * mm * dt, 0, 0.9); }
    c.morale = c.groups.length ? sumOf(c.groups, g => g.morale) / c.groups.length : 0.8;
  }
  // signal loss: with no relay at all, the odd isolated droid shuts down; the rest just fight badly
  if (sig < 0.25 && !b.relayAlive) for (const bn of bnC) for (const g of allGroups(bn)) if (GK[g.kind].inf && g.kind !== 'b2_squad') {
    const lost = g.strength * 0.0025 * dt; g.strength = Math.max(0, g.strength - lost); b.losses.CIS += lost; W.stats.CIS.infLost += lost;
  }
  updateObjectivesFromFronts(b);
  checkBattleEnd(b);
}

function applyLosses(b, recs, dmg, side) {
  if (!recs.length || dmg <= 0) return;
  let tot = 0; for (const r of recs) tot += r.g.strength;
  if (tot <= 0) return;
  for (const r of recs) {
    const g = r.g, K = GK[g.kind];
    const share = g.strength / tot;
    if (K.hero) { if (g.strength >= 0.5) jediAbstractHit(b, g, dmg * share); continue; }
    const lost = Math.min(g.strength, dmg * share / K.tough);
    g.strength -= lost;
    if (g.strength < 0.35) g.strength = 0;
    b.losses[side] += lost;
    if (K.veh) W.stats[side].vehLost += lost; else W.stats[side].infLost += lost;
    if (side === REP && g.kind === 'clone_squad') g.morale = clamp(g.morale - lost / g.max * 1.6, 0, 1);
  }
}

function updateObjectivesFromFronts(b) {
  if (b.abstractOnly) return;
  for (const o of b.objectives) {
    if (o.kind === 'hq') continue;
    const p = b.lanes[o.lane].p;
    const prev = o.owner;
    if (o.kind === 'relay') {
      if (b.relayAlive && p > o.u - 0.02) { b.relayAlive = false; logEvent(REP, 3, `${b.name}: droid control relay overrun.`, { ceil: 5, kind: 'good', ref: b.id }); logEvent(CIS, 3, `${b.name}: control relay lost!`, { ceil: 5, kind: 'bad', ref: b.id }); }
      continue;
    }
    if (p > o.u + 0.015) o.owner = REP; else if (p < o.u - 0.015) o.owner = CIS;
    if (o.owner !== prev) objectiveChanged(b, o, prev);
  }
}
function objectiveChanged(b, o, prev) {
  logEvent(o.owner, 2, `${b.name}: OBJ ${o.name} taken.`, { ceil: 4, kind: 'good', ref: b.id });
  logEvent(prev, 2, `${b.name}: OBJ ${o.name} lost.`, { ceil: 4, kind: 'bad', ref: b.id });
}

function checkBattleEnd(b) {
  if (b.status !== 'active' || W.mode === 'last') return;   // (Last Stand ends on its own terms)
  const inf = { REP: battleInf(b, REP), CIS: battleInf(b, CIS) };
  for (const s of SIDES) {
    const floor = Math.max(12, 0.1 * (b.startInf[s] || 0));
    if (inf[s] < floor) { endBattle(b, enemyOf(s), 'enemy force destroyed or routed'); return; }
  }
  if (b.abstractOnly) {
    const p = b.lanes[0].p;
    if (p > 0.97) { endBattle(b, REP, 'planet secured'); return; }
    if (p < 0.03) { endBattle(b, CIS, 'planet secured'); return; }
    return;
  }
  const cps = b.objectives.filter(o => o.kind === 'cp');
  if (cps.every(o => o.owner === REP) && !b.relayAlive) { endBattle(b, REP, 'all objectives taken'); return; }
  if (cps.every(o => o.owner === CIS) && b.lanes.every(l => l.p < 0.08)) { endBattle(b, CIS, 'all objectives taken'); return; }
}

function endBattle(b, winner, reason) {
  if (b.status !== 'active') return;
  if (b.hot && b.tac) coolBattle(b, true);
  b.status = 'over'; b.winner = winner; b.endT = W.t; b.reason = reason;
  const loser = enemyOf(winner);
  W.sides[winner].stats.battlesWon++; W.sides[loser].stats.battlesLost++;
  if (b.abstractOnly) {
    const P = W.planets[b.planetId]; P.battle = null;
    for (const bn of bnsOnPlanet(P.id, loser)) destroyBattalion(bn, 'overrun on ' + P.name);
    logEvent(winner, 5, `${P.name}: ground resistance broken. ${FAC[winner].short} hold the planet.`, { ceil: 8, kind: 'major' });
    logEvent(loser, 5, `${P.name}: our ground forces have been overrun.`, { ceil: 8, kind: 'major' });
    politicalShock(winner, loser, 6);
    return;
  }
  const node = W.nodes[b.nodeId];
  node.battleId = null;
  const prevOwner = node.owner;
  node.owner = winner; node.lastCapture = W.t;
  recordBattle(b, winner); recordPlayerBattle(b, winner); meritBattleEnd(b, winner);
  specAfterBattle(b); woundedAfterBattle(b, winner); if (!b.tac) veteransAbstract(b);
  if (prevOwner !== winner) { recordNode(node, winner, prevOwner); recordPlayerNode(node, winner, prevOwner); meritNode(node, winner); }
  if (prevOwner !== winner) node.gar = garrisonMax(node) * 0.2; else node.gar = Math.max(node.gar || 0, garrisonMax(node) * 0.35);
  node.securing = null;
  for (const bn of bnsAt(b.nodeId, winner)) { bn.status = 'idle'; for (const c of bn.companies) c.order = null; if ((bn.vet || 0) < 3 && rand() < 0.2) { bn.vet = (bn.vet || 0) + 1; logEvent(winner, 3, `${bn.name} is blooded: veteran ${'★'.repeat(bn.vet)}.`, { ceil: 5, kind: 'good' }); } }
  for (const bn of bnsAt(b.nodeId, loser)) retreatBattalion(bn, b.nodeId);
  for (const o of b.objectives) if (o.kind === 'cp') o.owner = winner;
  const txt = `${b.name} ${winner === b.attacker ? 'won' : 'held'} (${reason}). ${node.name} is ${winner === REP ? 'Republic' : 'Separatist'}-held.`;
  logEvent(winner, 4, txt, { ceil: 8, kind: 'major', ref: b.id });
  logEvent(loser, 4, `${b.name} lost (${reason}). Withdrawing from ${node.name}.`, { ceil: 8, kind: 'major', ref: b.id });
  politicalShock(winner, loser, prevOwner !== winner ? 1 + node.value * 0.8 : 0.8);
  updateControl();
}

function politicalShock(winner, loser, mag) {
  const sw = W.sides[winner], sl = W.sides[loser];
  sw.approval = clamp(sw.approval + mag * 0.35, 0, 100);
  sl.approval = clamp(sl.approval - mag * 0.5, 0, 100);
}

function retreatBattalion(bn, fromNode) {
  // fall back to the nearest friendly node not under attack; else surrender
  const seen = new Set([fromNode]); let frontier = [fromNode], target = null;
  for (let depth = 0; depth < 6 && !target; depth++) {
    const nf = [];
    for (const n of frontier) for (const m of neighbors(n)) {
      if (seen.has(m)) continue; seen.add(m);
      const node = W.nodes[m];
      if (node.owner === bn.side && !node.battleId && bnsAt(m, enemyOf(bn.side)).length === 0) { target = m; break; }
      if (node.owner === bn.side) nf.push(m);
    }
    frontier = nf;
  }
  if (!target) { destroyBattalion(bn, 'cut off and overrun'); return; }
  for (const g of allGroups(bn)) if (!GK[g.kind].hero) g.strength *= 0.93; // losses in the withdrawal
  bn.status = 'idle';
  for (const c of bn.companies) c.order = null;
  orderBattalionMove(bn, target, true);
  logEvent(bn.side, 4, `${bn.name} falls back to ${W.nodes[target].name}.`, { ceil: 5, kind: 'bad' });
}

function destroyBattalion(bn, why) {
  rescueJedi(bn, why);
  bn.destroyed = true; bn.status = 'destroyed';
  for (const g of allGroups(bn)) { if (GK[g.kind].veh) W.stats[bn.side].vehLost += g.strength; else W.stats[bn.side].infLost += g.strength; g.strength = 0; }
  logEvent(bn.side, 4, `${bn.name} destroyed — ${why}.`, { ceil: 8, kind: 'bad' });
  logEvent(enemyOf(bn.side), 4, `Enemy ${bn.name} destroyed.`, { ceil: 7, kind: 'good' });
  W.sides[bn.side].approval = clamp(W.sides[bn.side].approval - (bn.side === REP ? 3 : 1.5), 0, 100);
}

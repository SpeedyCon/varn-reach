// ============================================================================
//  AI COMMANDERS — one at every level, on both sides. Any level the player
//  does not hold is run here. Each AI only uses its own level's belief state.
// ============================================================================
const PL = { side: REP, lvl: 1, observer: false, omni: false, delegate: false, started: false,
  bnId: null, coId: null, grpId: null, theaterId: 'khar', sysId: 'tessaro', planetId: 'tessaro' };

function playerBattleId() {
  const bn = W.battalions[PL.bnId];
  if (!bn || !bn.nodeId) return null;
  const n = W.nodes[bn.nodeId];
  return n && n.battleId && bn.status === 'battle' ? n.battleId : null;
}
// Neither side has a separate planetary commander for the player to be: the General runs his theaters
// and, with them, the campaign for his whole world (level 5).
function generalRunsPlanet(side) { return side === REP || side === CIS; }
function lvlHeld(lvl) { return PL.lvl === lvl || (lvl === 5 && PL.lvl === 4 && generalRunsPlanet(PL.side)); }
function topLvl() { return PL.lvl === 4 && generalRunsPlanet(PL.side) ? 5 : PL.lvl; }
function myLvlText() { return topLvl() !== PL.lvl ? `L${PL.lvl} and L${topLvl()}` : `L${PL.lvl}`; }
function playerHolds(side, lvl, ref) {
  if (!PL.started || PL.observer || PL.delegate || PL.side !== side || !lvlHeld(lvl)) return false;
  if (lvl < 7 && !inMySector()) return false;
  if (lvl === 1) return ref === PL.grpId;
  if (lvl === 2) return ref === PL.coId;
  if (lvl === 3) return ref === playerBattleId();
  if (lvl === 4) return myTheaters().includes(ref);
  if (lvl === 5) return ref === PL.planetId;
  if (lvl === 6) return !PL.captain && ref === PL.sysId;
  if (lvl === 7) return (PL.sector || 'varn') === (ref || W.activeSec || 'varn');
  return true;
}
// (the player's command is in one sector: there the ranks he holds are his; in every other sector the AI holds them)
function inMySector() { return (PL.sector || 'varn') === (W.activeSec || 'varn'); }

// the head of state of each side (once for the whole war; his production goes to Varn Reach)
function aiGlobalTick(dt) {
  for (const side of SIDES) { if (W.calib) continue; if (every('ai8' + side, 15, dt) && !playerHolds(side, 8)) aiGalaxy(side); }
}
// every commander below him, in the sector being simulated
function aiTick(dt) {
  for (const side of SIDES) {
    if (W.calib) { if (every('ai3' + side, 6, dt)) for (const k in W.battles) { const b = W.battles[k]; if (b.status === 'active' && !b.abstractOnly && !b.hot) aiBattleCold(side, b); } continue; }
    if (every('ai7' + side, 10, dt) && !playerHolds(side, 7)) aiSector(side);
    if (every('ai6' + side, 4, dt)) for (const sid in W.systems) if (!playerHolds(side, 6, sid)) aiOrbit(side, sid);
    for (const pid in W.planets) if (every('ai5' + side + pid, 10, dt) && !playerHolds(side, 5, pid)) aiPlanet(side, pid);
    if (every('ai4' + side, 5, dt)) for (const th in W.theaters) if (!playerHolds(side, 4, th)) aiTheater(side, th);
    if (every('ai3' + side, 6, dt)) for (const k in W.battles) {
      const b = W.battles[k];
      if (b.status === 'active' && !b.abstractOnly && !b.hot && !playerHolds(side, 3, b.id)) aiBattleCold(side, b);
    }
  }
}

// ---------------------------------------------------------------------------
// L8 — Chancellor / Head of State
// ---------------------------------------------------------------------------
function aiGalaxy(side) {
  const S = W.sides[side], B = belief(side, 8);
  if (!B) return;
  const foe = enemyOf(side);
  S.focus = S.approval < 35 ? 0.5 : 0.62;
  if (typeof aiPolitics === 'function') aiPolitics(side);
  if (S.approval < 42 && !S.cooldowns.address) runPolicy(side, 'address');
  if (S.credits < 180 && S.approval > 55 && !S.cooldowns.funding) runPolicy(side, 'funding');
  if (S.credits > 650 && S.approval > 48 && !S.cooldowns.kamino) runPolicy(side, 'kamino');
  if (!S.autoProd) return;
  const myBns = liveBns(side).length, cap = side === REP ? 14 : 18;
  // fighting value per infantryman (firepower x toughness), clones ~2.5x a droid
  const fv = s => s === REP ? 2.5 : 1;
  const groundRatio = (B.ground[side] * fv(side)) / Math.max(1, (B.ground[foe] || 1) * fv(foe));
  const fleetRatio = sumOf(liveFleets(side), fleetPower) / Math.max(1, sumOf(liveFleets(foe), fleetPower) * (1 + gauss() * 0.15));
  const capital = side === REP ? 'venator' : 'lucrehulk', escort = side === REP ? 'arquitens' : 'munificent';
  const cost = id => PROD[side].find(p => p.id === id).cost;
  if (S.queue.length >= 2) return;
  let want = null;
  if (fleetRatio < 0.85) want = S.credits >= cost(capital) || fleetRatio > 0.6 ? (S.credits >= cost(capital) ? capital : escort) : 'save';
  else if (groundRatio < 1.1 && myBns < cap) want = 'bn';
  else if (fleetRatio < 1.2) want = S.credits >= cost(capital) ? capital : escort;
  else if (myBns < cap) want = rand() < 0.6 ? 'bn' : 'armor';
  else want = 'armor';
  if (want === 'save') { S.saving = true; return; }
  S.saving = false;
  if (want && S.credits >= cost(want)) queueProduction(side, want);
}

// ---------------------------------------------------------------------------
// L7 — Sector command: where the fleets and transports go
// ---------------------------------------------------------------------------
function aiSector(side) {
  const B = belief(side, 7); if (!B) return;
  const foe = enemyOf(side);
  const SH = W.sector.home || { REP: 'mirrin', CIS: 'kelvarek' };
  const home = SH[side], front = W.sector.front || 'tessaro', enemyHome = SH[foe];
  const pw = sid => sumOf(B.systems[sid].fleets.filter(f => f.side === side), f => f.power);
  // enemy strength: what we see, what we saw recently, and a cautious guess for systems we have no eyes on
  const fw = sid => {
    const known = sumOf(B.systems[sid].fleets.filter(f => f.side === foe), f => f.power);
    const last = sumOf((B.lastSeen || []).filter(f => f.sys === sid), f => f.power * (W.t - f.t < 600 ? 1 : 0.7));
    let est = known + last;
    if (!B.systems[sid].vis && !last) est = Math.max(est, sid === enemyHome ? 30 : 14);
    return est;
  };
  const own = sid => { const c = W.planets[sid].control; return side === REP ? c : 1 - c; };
  // battle-fleet priority: the campaign plan; an enemy fleet at home overrides it; a secured front moves it on
  let prio = (typeof campaignTarget === 'function' && campaignTarget(side)) || front;
  const fleetThreat = fw(home) > pw(home) * 1.2 && fw(home) > 8;
  const groundThreat = own(home) < 0.4;
  const dirW = typeof directiveFor === 'function' ? directiveFor(side, null) : null;
  if (dirW && dirW.world && W.planets[dirW.world]) prio = dirW.world;
  if (fleetThreat) prio = home;
  else if (prio === front && own(front) > 0.88 && sideOrbit(front, side) > 0.6) prio = enemyHome;
  else if (prio === enemyHome && own(front) < 0.5 && W.planets[front].nodes.some(id => W.nodes[id].battleId)) prio = front;
  W.sector.prioT = W.sector.prioT || {};
  const was = W.sector.goal[side];
  if (was && prio !== was && !fleetThreat && W.t - (W.sector.prioT[side] || -999) < 300) prio = was;
  if (prio !== was) W.sector.prioT[side] = W.t;
  // troops go where the ground war needs them most: unmet objectives, outnumbered fronts, a threatened home
  const P_ = typeof curPhase === 'function' && inVarn() ? curPhase() : null;
  const need = sid => {
    let sc = 0;
    if (P_) sc += 2 * P_.obj[side].filter(o => !objMet(o) && ((o.node && W.nodes[o.node].planetId === sid) || o.planet === sid)).length;
    const r = typeof groundRatio === 'function' ? groundRatio(side, sid) : 1;
    if (r < 1) sc += 1.5; if (r < 0.6) sc += 1; if (r > 2.5) sc -= 2;
    if (sid === home && own(home) < 0.7) sc += 3;
    if (sid === prio) sc += 0.75;
    if (sideOrbit(sid, side) <= -0.6 && pw(sid) < fw(sid)) sc -= 2.5;   // can't land through a hostile orbit
    return sc;
  };
  let troopPrio = groundThreat && sideOrbit(home, side) > -0.6 ? home : prio;
  { let best = troopPrio, bs = need(troopPrio) + 0.5; for (const sid in W.systems) { const v = need(sid); if (v > bs) { bs = v; best = sid; } } troopPrio = best; }
  if (W.sector.goal[side] !== prio) {
    W.sector.goal[side] = prio;
    const P = W.planets[prio];
    sendOrder(side, 7, `Priority: ${P.name}. ${prio === enemyHome ? 'Take the offensive.' : prio === home ? 'Defend the home system.' : 'Win orbit and support the ground campaign.'}`, () => { P.goal[side] = { text: prio === home ? `Hold ${P.name}` : `Take ${P.name}`, t: W.t }; });
  }
  W.sector.troopTarget = W.sector.troopTarget || {}; W.sector.troopTarget[side] = troopPrio;
  if (troopPrio !== prio && W.sector.troopGoal !== side + troopPrio) {
    W.sector.troopGoal = side + troopPrio;
    sendOrder(side, 7, `Reinforcements to ${W.planets[troopPrio].name}: the ground war there is going badly.`, () => {});
  }
  // a quiet world with idle battalions: surplus troops re-embark for wherever the troops are needed
  const troopRoute = sideOrbit(troopPrio, side) > -0.3 || pw(troopPrio) >= fw(troopPrio);
  for (const sid in W.systems) {
    if (!troopRoute) break;   // the way to the troops' destination is shut: they stay on the ground until it opens
    if (sid === troopPrio || own(sid) < 0.95 || bnsOnPlanet(sid, foe).length || sideOrbit(sid, side) < 0.3) continue;
    const onPlanet = bnsOnPlanet(sid, side).filter(b => b.status === 'idle' && !b.move && b.nodeId && bnFrac(b) > 0.4 && !playerUnitLocked(b) && !(PL.started && !PL.observer && PL.side === side && PL.lvl <= 5 && (b.id === PL.bnId || (PL.lvl >= 4 && PL.planetId === sid))));
    if (onPlanet.length <= 2) continue;
    onPlanet.sort((a, b) => bnInf(a) - bnInf(b));
    for (const f of fleetsAt(sid, side)) {
      let free = fleetCargo(f) - f.troops.length;
      while (free > 0 && onPlanet.length > 2) {
        const bn = onPlanet.pop();
        embark(f, bn); free--; f.landAt = troopPrio; f.landAtT = W.t;
        logEvent(side, 7, `${bn.name} re-embarks at ${W.planets[sid].name} for ${W.planets[troopPrio].name}.`, { ceil: 8 });
      }
    }
  }
  // an enemy fleet at home: send just enough to beat it, from systems that can spare the ships
  let needHome = fleetThreat ? fw(home) * 1.3 - pw(home) : 0;
  const spare = {}; for (const sid in W.systems) spare[sid] = pw(sid) - fw(sid) * 1.1;
  const free = liveFleets(side).filter(f => f.loc.sys && !(f.order && f.order.player && W.t - f.order.t < 120) && !(f.scriptedUntil && W.t < f.scriptedUntil));
  free.sort((a, b) => fleetPower(b) - fleetPower(a));
  // the Separatist Council keeps its home fleet over the foundry world until the third phase
  const reserveFrac = side === CIS && W.campaign && W.campaign.phase < 2 && !(dirW && dirW.kind === 'total') ? 0.4 : 0;
  const totalPw = sumOf(liveFleets(side), fleetPower);
  for (const f of free) {
    const at = f.loc.sys, fp = fleetPower(f);
    if (!at || f.destroyed) continue;   // already sent with a group this round
    const transport = f.ships.every(s => SHIP[s.cls].cls === 'transport');
    let dest = f.troops.length && (transport || troopPrio === home) ? troopPrio : prio;
    if (fleetThreat && at === home) dest = home;
    else if (needHome > 0 && !transport && spare[at] - fp > 0) { dest = home; needHome -= fp; spare[at] -= fp; }
    if (at === dest) continue;
    // fleet discipline: stay a while after arriving, and don't bounce straight back where we came from
    const urgent = dest === home && fleetThreat;
    const ferrying = f.troops.length && fleetLandTarget(f) !== at;
    if (!urgent && !ferrying && f.arrivedT && W.t - f.arrivedT < 150) continue;
    if (!urgent && f.lastFrom === dest && W.t - (f.arrivedT || 0) < 360) continue;
    if (!urgent && W.systems[at].orbit.engaged && fleetPower(f) >= fw(at) * 0.8) continue; // don't leave a fight we are winning
    if (reserveFrac && at === home && dest !== home && pw(home) - fp < totalPw * reserveFrac) continue;
    // home guard: stay while enemy ships are present at home
    if (at === home && fw(home) > 0 && fw(home) < fleetPower(f) * 1.5 && dest !== home) continue;
    // never jump into a fight we expect to lose: gather first (everyone here heading the same way jumps together)
    const mates = free.filter(g => g !== f && g.loc.sys === at && !g.destroyed && (g.troops.length && g.ships.every(s => SHIP[s.cls].cls === 'transport') ? troopPrio : prio) === dest);
    const arriving = fleetPower(f) + pw(dest) + sumOf(mates, fleetPower), foeAt = fw(dest);
    if (arriving < foeAt * 1.05) continue;
    // regroup rule: don't go back to a system we just fled (or were thrown back from) unless clearly stronger now
    // each failed attack on the same system makes the next one wait longer and need more
    const nFled = f.fled && f.fled.sys === dest ? (f.fled.n || 1) : 0;
    const fledFrom = (nFled && W.t - f.fled.t < 900 * (1 + 0.6 * (nFled - 1))) || (f.thrownBack && f.thrownBack.dest === dest && W.t - f.thrownBack.t < 600);
    if (!urgent && fledFrom && arriving < Math.max(foeAt, (nFled && f.fled.foe) || (f.thrownBack && f.thrownBack.foe) || 0) * (1.6 + 0.4 * Math.max(0, nFled - 1))) continue;
    if (!urgent && nFled >= 2 && W.t - f.fled.t < DAY_LEN * 2 && arriving < Math.max(foeAt, f.fled.foe) * (1.6 + 0.4 * (nFled - 1))) continue;
    // an enemy fleet is already coming down this lane at us: stay and meet it here (with the planet's guns), don't swap systems
    const comingAtUs = (B.inbound || []).filter(x => x.to === at && x.from === dest);
    if (!(W.flags && W.flags.noRegroup) && !urgent && comingAtUs.length) continue;
    // an enemy fleet is about to arrive here: don't leave the system bare as it drops in
    const arrivingHere = sumOf((B.inbound || []).filter(x => x.to === at && x.eta < 60), x => x.power);
    if (!(W.flags && W.flags.noRegroup) && !urgent && arrivingHere > 0 && pw(at) - fp < arrivingHere * 0.8 && pw(at) >= arrivingHere * 0.6) continue;
    // transports wait until orbit is not hostile, unless escorted in the same jump
    if (f.troops.length && transport && sideOrbit(dest, side) < -0.3 && pw(dest) + sumOf(mates.filter(g => !g.ships.every(s => SHIP[s.cls].cls === 'transport')), fleetPower) < foeAt) continue;
    sendFleet(f, dest);
    if (arriving - fleetPower(f) > pw(dest)) for (const g of mates) if (g.loc.sys === at) sendFleet(g, dest);
  }
}

// ---------------------------------------------------------------------------
// L6 — Admiral: stance, targets, bombardment
// ---------------------------------------------------------------------------
function aiOrbit(side, sid) {
  const fl = fleetsAt(sid, side); if (!fl.length) return;
  const B = belief(side, 6); if (!B) return;
  const rec = B.systems[sid];
  const foeRecs = rec.fleets.filter(f => f.side !== side);
  const P6 = W.planets[W.systems[sid].planetId];
  let defMine = 0, defTheirs = 0;
  if (P6 && P6.nodes) for (const id of P6.nodes) { const k = ORBITAL_DEF[id]; if (!k || k === 'shield') continue; const v = k === 'ion' ? 6 : 8; if (W.nodes[id].owner === side) defMine += v; else if (W.nodes[id].owner === enemyOf(side)) defTheirs += v; }
  const mine = sumOf(fl, fleetPower) + defMine * 0.5, theirs = sumOf(foeRecs, f => f.power) + (foeRecs.length ? defTheirs : 0);
  const E = W.systems[sid].orbit.eng;
  const foeReal = fleetsAt(sid, enemyOf(side));
  const punch = (ships, key) => sumOf(ships, s => SHIP[s.cls].fp * SHIPX[s.cls][key]);
  for (const f of fl) {
    if (f.order && f.order.player && W.t - f.order.t < 60) continue;
    if (f.jump || f.ships.some(isCaptainShip) && f.ships.length === 1) continue;
    if (!theirs) { f.stance = 'engage'; f.mode = 'line'; f.focus = null; continue; }
    const r = mine / Math.max(1, theirs);
    // which range suits us? compare our broadside punch to our long-range punch, relative to theirs
    const myShips = [].concat(...fl.map(g => g.ships)), foeShips = [].concat(...foeRecs.map(g => g.ships));
    const adv = (punch(myShips, 'br') / Math.max(1, punch(foeShips, 'br'))) / Math.max(0.1, punch(myShips, 'lr') / Math.max(1, punch(foeShips, 'lr')));
    let stance = r >= 0.75 ? (adv >= 1 || r >= 1.6 ? 'engage' : 'hold') : r >= 0.45 ? 'hold' : 'withdraw';
    if (stance !== f.stance && stance !== 'withdraw' && (f.stanceT || 0) > W.t - 40) stance = f.stance;   // no flip-flopping
    if (stance !== f.stance) f.stanceT = W.t;
    f.stance = stance;
    // formation: under the planetary guns when outgunned; escorts screen transports and the control ship
    const ctl = f.ships.some(s => SHIP[s.cls].control);
    f.mode = r < 0.9 && canGuns(f) ? 'guns' : (f.troops.length || (ctl && f.ships.length > 2 && E && E.range < 0.6)) ? 'screen' : 'line';
    // focus fire: the Republic hunts the control ship, the droids hunt carriers; else the weakest big ship
    if (E) {
      let best = null, bs = -1;
      for (const g of foeReal) for (const s of g.ships) {
        const S = SHIP[s.cls];
        let sc = S.fp * (1.6 - s.hull / s.maxHull);
        if (side === REP && S.control) sc *= r > 0.6 ? 2.5 : 1.2;
        if (side === CIS && S.fighters) sc *= 1.6;
        if (g.mode === 'screen' && screened(s, g)) sc *= 0.6;
        if (S.cls === 'transport' && g.troops.length) sc *= 1.5;
        if (sc > bs) { bs = sc; best = s; }
      }
      const cur = f.focus && foeReal.some(g => g.ships.some(s => s.id === f.focus));
      if (!cur || (f.focusT || 0) < W.t - 60) { f.focus = best ? best.id : null; f.focusT = W.t; }
      // bomber strike when the fighters have cover, or to finish a crippled control ship
      const myF = sumOf(fl, g => g.fighters), foeF = sumOf(foeReal, g => g.fighters);
      const tgt = f.focus && findShip(f.focus);
      if ((f.bombers || 0) >= 1.5 && (f.cdStrike || 0) <= W.t && tgt && (myF >= foeF * 0.9 || (SHIP[tgt.s.cls].control && tgt.s.hull < tgt.s.maxHull * 0.5))) fleetOrder(f, 'strike', f.focus, true);
      // emergency jump when the battle is lost and the flagship is crippled
      const flag = f.ships.slice().sort((x, y) => SHIP[y.cls].fp - SHIP[x.cls].fp)[0];
      if (r < 0.35 && flag && flag.hull < flag.maxHull * 0.35 && W.t - E.t0 > 60) fleetOrder(f, 'jump', null, true);
    }
    const foeControlShip = foeShips.some(s => SHIP[s.cls].control);
    const foeTroops = foeReal.some(x => x.troops.length);
    if (side === REP) f.priority = foeControlShip && r > 1 ? 'transports' : 'capital';
    else f.priority = foeTroops ? 'transports' : 'capital';
  }
  // bombardment
  if (canBombard(sid, side) && W.planets[sid].playable) {
    const P = W.planets[sid];
    let target = P.bombardReq && P.bombardReq[side];
    if (!target) {
      let best = null, bs = 0;
      for (const k in W.battles) {
        const b = W.battles[k];
        if (b.status !== 'active' || b.planetId !== W.systems[sid].planetId || b.abstractOnly || shieldCovers(b.nodeId, side)) continue;
        const ratio = battleInf(b, side) / Math.max(1, battleInf(b, enemyOf(side)));
        let sc = (b.attacker === side ? 2 : 1) / ratio;
        if (side === REP && SPACEPORTS.includes(W.nodes[b.nodeId].type) && W.sides.REP.approval < 60) sc *= 0.2;
        if (side === REP && SPACEPORTS.includes(W.nodes[b.nodeId].type) && W.sides.REP.pol && W.sides.REP.pol.noCityBombard > W.t) sc = 0;
        if (sc > bs) { bs = sc; best = b.nodeId; }
      }
      target = bs > 0.9 ? best : null;
    }
    if (!target && P.bombardReq) target = P.bombardReq[side];
    if (target) { const b = W.nodes[target].battleId && W.battles[W.nodes[target].battleId]; orbitalBombard(side, target, side === REP && b && rand() < 0.3); if (P.bombardReq) P.bombardReq[side] = null; }
  }
}

// ---------------------------------------------------------------------------
// L5 — Planetary command (Tessaro)
// ---------------------------------------------------------------------------
function theaterStrength(side, th, B) {
  let mine = 0, foe = 0;
  for (const b of B.bns) {
    const node = b.nodeId || (b.move && b.move.to);
    if (!node || W.nodes[node].theaterId !== th) continue;
    const p = b.inf * (b.side === REP ? 1 : DROID_EQ);
    if (b.side === side) mine += p; else foe += p * (b.stale ? 0.8 : 1);
  }
  return { mine, foe };
}
function aiPlanet(side, pid) {
  const P = W.planets[pid], B = belief(side, 5); if (!B) return;
  const foe = enemyOf(side);
  if (!bnsOnPlanet(pid, side).length && !P.nodes.some(id => W.nodes[id].owner === side)) return; // nothing of ours on this world yet
  // main effort: theater with the most valuable enemy-held objectives adjacent to our ground (campaign objectives weigh extra)
  const objNodes = typeof phaseObjectiveNodes === 'function' ? phaseObjectiveNodes(side) : [];
  let main = null, ms = -1;
  for (const th of P.theaters) {
    let v = 0;
    for (const id of W.theaters[th].nodes) {
      const n = W.nodes[id];
      if (n.owner === foe && neighbors(id).some(m => W.nodes[m].owner === side)) v += n.value;
      if (n.owner === side && n.battleId) v += n.value * 1.5;
      if (objNodes.includes(id)) v += n.owner === side ? 1 : 2;
    }
    if (v > 0) v += clamp(genScore(theaterGen(side, th)), -4, 6) * 0.35;
    if (v > ms) { ms = v; main = th; }
  }
  P.mainEff = P.mainEff || {};
  const prevMain = P.mainEff[side];
  if (prevMain && prevMain.th !== main && W.theaters[prevMain.th] && W.t - prevMain.t < 300) main = prevMain.th;
  if (!prevMain || prevMain.th !== main) P.mainEff[side] = { th: main, t: W.t };
  const dir = typeof directiveFor === 'function' ? directiveFor(side, pid) : null;
  if (dir && dir.node && W.nodes[dir.node] && W.nodes[dir.node].planetId === pid) main = W.nodes[dir.node].theaterId;
  for (const th of P.theaters) {
    const T = W.theaters[th], st = theaterStrength(side, th, B);
    const r = st.mine / Math.max(1, st.foe);
    const cur = T.posture[side];
    const thr = typeof cmdMul === 'function' ? cmdMul(side, pid, 'thr') : 1;
    let post = r > (cur === 'attack' ? 1.0 : 1.25) * thr ? 'attack' : (r < (cur === 'defend' ? 0.95 : 0.75) * thr ? 'defend' : 'hold');
    if (th === main && (r > 0.85 || st.mine < 1)) post = 'attack';
    if (side === CIS && post === 'attack' && r < 1.15) post = 'hold';
    if (dir && dir.kind === 'caution' && post === 'attack' && r < 1.6) post = 'hold';
    if (dir && dir.kind === 'total' && post === 'hold') post = 'attack';
    T.postT = T.postT || {};
    if (cur && post !== cur && W.t - (T.postT[side] || -999) < 180) post = cur;
    if (T.posture[side] !== post || !T.order[side]) {
      T.postT[side] = W.t;
      const ptxt = { attack: 'Attack', defend: 'Defend', hold: 'Hold and probe' }[post];
      sendOrder(side, 5, `${T.name}: ${ptxt}${th === main ? ' (main effort)' : ''}`, () => { T.posture[side] = post; T.main = th === main; T.order[side] = { text: `${ptxt}${th === main ? ' — main effort' : ''}`, t: W.t }; });
      T.posture[side] = T.posture[side] || post;
    }
  }
  // landing zone nearest the main effort
  let bestLz = null, bd = Infinity;
  for (const id of P.nodes) {
    const n = W.nodes[id];
    if (n.owner !== side || n.battleId) continue;
    if (!LANDABLE[side].includes(n.type)) continue;
    const tgt = W.theaters[main].nodes[0];
    const path = findPath(id, tgt);
    const d = path ? sumOf(path.map((x, i) => edgeDur(i ? path[i - 1] : id, x))) : 999;
    if (d < bd) { bd = d; bestLz = id; }
  }
  if (bestLz) P.lz[side] = bestLz;
  // free battalions in quiet theaters (nothing left to take or hold) go to the main effort
  const hasWork = th => W.theaters[th].nodes.some(id => (W.nodes[id].owner === foe) || W.nodes[id].battleId || neighbors(id).some(m => W.nodes[m].owner === foe && bnsAt(m, foe).length));
  for (const bn of bnsOnPlanet(pid, side)) {
    if (bn.status !== 'idle' || bn.move || bn.theaterAssign === main) continue;
    if (bn.assignT && W.t - bn.assignT < 300) continue;
    if (bn.postT && W.t - bn.postT < 240) continue;
    if (playerHolds(side, 4, W.nodes[bn.nodeId] && W.nodes[bn.nodeId].theaterId)) continue;
    const th = W.nodes[bn.nodeId] && W.nodes[bn.nodeId].theaterId;
    if (!th || th === main) continue;
    const quiet = !hasWork(th) || (W.theaters[th].posture[side] !== 'attack' && bnsAt(bn.nodeId, side).length > 1);
    if (quiet && !isLastGuard(bn)) {
      bn.theaterAssign = main; bn.assignT = W.t;
      sendOrder(side, 5, `${bn.name}: redeploy to ${W.theaters[main].name}`, () => {});
    }
  }
  // siege: a strong enemy city is starved rather than stormed
  P.siege[side] = null;
  for (const id of P.nodes) {
    const n = W.nodes[id];
    if (n.owner !== foe || !SPACEPORTS.includes(n.type)) continue;
    const est = sumOf(B.bns.filter(b => b.nodeId === id && b.side === foe), b => b.inf);
    const mineNear = sumOf(B.bns.filter(b => b.side === side && b.nodeId && neighbors(id).includes(b.nodeId)), b => b.inf);
    if (est * (side === REP ? DROID_EQ : 1) > mineNear * (side === REP ? 1 : DROID_EQ) * 1.4) P.siege[side] = id;
  }
  // request orbital fire: first where we are attacking and stuck, else soften the strongest garrison next to our lines
  if (sideOrbit(P.systemId, side) >= 0.6) {
    P.bombardReq = P.bombardReq || {};
    P.bombardReq[side] = null;
    for (const b of B.battles) if (b.planetId === pid && b.attacker === side && (b.str[side] || 0) < (b.str[foe] || 0) * (side === REP ? 0.5 : 2)) { P.bombardReq[side] = b.nodeId; break; }
    if (!P.bombardReq[side]) {
      let best = null, bs = 0;
      for (const id of P.nodes) {
        const n = W.nodes[id];
        if (n.owner !== foe || !neighbors(id).some(m => W.nodes[m].owner === side)) continue;
        if (side === REP && SPACEPORTS.includes(n.type) && W.sides.REP.approval < 60) continue;
        const est = sumOf(B.bns.filter(b => b.nodeId === id && b.side === foe), b => b.inf);
        if (est > bs) { bs = est; best = id; }
      }
      if (best && bs > 200) P.bombardReq[side] = best;
    }
  }
}

// ---------------------------------------------------------------------------
// L4 — Theater general: battalions between objectives, reserves, supply
// ---------------------------------------------------------------------------
function inTheater(bn, th) {
  const at = bn.nodeId || (bn.move && bn.move.to);
  return at && W.nodes[at] && W.nodes[at].theaterId === th;
}
// AI moves go through here: no flip-flopping between two nodes, and the player's own unit is not yanked out of its fight
function aiMove(bn, target) {
  if (!bn || bn.destroyed) return false;
  if (playerUnitLocked(bn)) return false;
  const L = bn.lastLeg, here = bn.nodeId || (bn.move && bn.move.to);
  if (L && L.from === target && L.to === here && W.t - L.t < 150) return false;
  const ok = orderBattalionMove(bn, target);
  if (ok) bn.lastLeg = { from: here, to: target, t: W.t };
  return ok;
}
function playerUnitLocked(bn) {
  if (typeof PL === 'undefined' || PL.observer || PL.lvl > 3 || bn.id !== PL.bnId || bn.side !== PL.side) return false;
  if (bn.status !== 'battle') return false;
  const b = W.battles[W.nodes[bn.nodeId] && W.nodes[bn.nodeId].battleId];
  if (!b || b.status !== 'active') return false;
  // only a collapsing fight frees the player's battalion
  return battleInf(b, bn.side) * (bn.side === REP ? 1 : DROID_EQ) > battleInf(b, enemyOf(bn.side)) * (bn.side === REP ? DROID_EQ : 1) * 0.3;
}
function aiTheater(side, th) {
  const T = W.theaters[th], B = belief(side, 4); if (!B) return;
  const foe = enemyOf(side), P = W.planets[T.planetId];
  const unitP = s => s === REP ? 1 : DROID_EQ;
  // enemy strength at a node: battalions we know of, plus its garrison behind its fortifications
  const estAt = id => {
    const n = W.nodes[id];
    // fresh scout reports beat guesswork
    const sc = n.scouted && n.scouted[side];
    if (sc && W.t - sc.t < 300 && n.owner === foe) return (sc.inf * unitP(foe) + sc.gar * unitP(foe) * (sc.inf < 1 ? 1 : 0.2)) * (1 + sc.fort * 0.8);
    const bns = sumOf(B.bns.filter(b => b.side === foe && (b.nodeId === id || (b.move && b.move.to === id && b.move.f > 0.6))), b => b.inf * unitP(foe) * (b.stale ? 0.8 : 1));
    // a garrison counts in full only at an otherwise empty objective (it doesn't join big battles)
    const gar = n.owner === foe ? (n.gar || 0) * unitP(foe) * (bns < 1 ? 1 : 0.2) : 0;
    return (bns + gar) * (1 + n.fort * 0.8);
  };
  T.op = T.op || {}; T.cool = T.cool || {};
  T.ops = T.ops || {}; T.ops[side] = T.ops[side] || [];
  if (T.op[side] && !T.ops[side].includes(T.op[side])) T.ops[side].push(T.op[side]);
  T.op[side] = null;
  const ops = T.ops[side];
  let op = null;
  const mine = bnsOnPlanet(T.planetId, side).filter(bn => inTheater(bn, th) || bn.theaterAssign === th);
  // battalions reassigned to this theater stage at the nearest friendly node bordering it
  const border = new Set();
  for (const id of T.nodes) for (const m of neighbors(id)) if (W.nodes[m].owner === side) border.add(m);
  for (const id of T.nodes) if (W.nodes[id].owner === side) border.add(id);
  const inOp = new Set(); for (const o of ops) for (const id of o.force) inOp.add(id);
  for (const bn of mine) if (bn.theaterAssign === th && bn.status === 'idle' && !bn.move && !border.has(bn.nodeId) && !inOp.has(bn.id)) {
    let best = null, bd = Infinity;
    for (const id of border) { const p = findPath(bn.nodeId, id); if (p && p.length < bd) { bd = p.length; best = id; } }
    if (best) sendOrder(side, 4, `${bn.name}: move up to ${W.nodes[best].name} to join the ${T.name} front`, () => aiMove(bn, best));
  }
  const posted = bn => bn.postT && W.t - bn.postT < 240 && bn.nodeId === bn.post;
  const idle = mine.filter(bn => bn.status === 'idle' && !bn.move && bnFrac(bn) > 0.3 && (inTheater(bn, th) || border.has(bn.nodeId)) && !inOp.has(bn.id) && !posted(bn));
  // ---- 1) battles in this theater: reinforce where we're losing; call off hopeless attacks ----
  for (const b of B.battles) {
    if (W.nodes[b.nodeId].theaterId !== th) continue;
    const ours = (b.str[side] || 0) * unitP(side), theirs = (b.str[foe] || 0) * unitP(foe);
    const battle = W.battles[b.id];
    if (!battle || battle.status !== 'active') continue;
    if (ours < theirs * 1.1 && idle.length && battleBns(battle, side).length < MAX_BN_PER_BATTLE) {
      idle.sort((a, c) => (findPath(a.nodeId, b.nodeId) || []).length - (findPath(c.nodeId, b.nodeId) || []).length);
      const bn = idle.shift();
      if (bn && !isLastGuard(bn)) {
        sendOrder(side, 4, `${bn.name}: reinforce ${battle.name} (we are outnumbered there)`, () => aiMove(bn, b.nodeId));
        bn.orderedAt = W.t;
      }
    }
    if (battle.attacker === side && ours < theirs * 0.3 && W.t - battle.startT > 150) {
      for (const bn of battleBns(battle, side)) {
        const back = neighbors(b.nodeId).find(m => W.nodes[m].owner === side && !W.nodes[m].battleId);
        if (back) sendOrder(side, 4, `${bn.name}: break off the attack on ${W.nodes[b.nodeId].name} — it has failed`, () => aiMove(bn, back));
      }
      for (const o of ops) if (o.target === b.nodeId) { T.cool[side + b.nodeId] = W.t + 300; o.dead = true; }
    }
  }
  // ---- 2) running operations: stage, attack together, then consolidate ----
  for (op of ops) {
    if (op.dead) continue;
    const tn = W.nodes[op.target];
    op.force = op.force.filter(id => W.battalions[id] && !W.battalions[id].destroyed && W.battalions[id].planetId === T.planetId);
    if (tn.owner === side && !tn.battleId && !tn.securing) {
      if (op.phase !== 'hold') {
        op.phase = 'hold'; op.t = W.t;
        for (const id of op.force) { const bn = W.battalions[id]; bn.post = op.target; bn.postT = W.t; }
        // the weakest battalion stays as the new garrison for a good while
        const stay = op.force.map(id => W.battalions[id]).filter(bn => bn.nodeId === op.target).sort((a, c) => bnInf(a) - bnInf(c))[0];
        if (stay) { stay.post = op.target; stay.postT = W.t + 480; }
        T.order[side] = { text: `Consolidate at ${tn.name}`, t: W.t };
      }
      if (W.t - op.t > 120) op.dead = true;
    } else if (!op.force.length || W.t - op.t0 > 720) {
      T.cool[side + op.target] = W.t + 300; op.dead = true;
    } else if (op.phase === 'stage') {
      const here = op.force.map(id => W.battalions[id]);
      const ready = here.every(bn => bn.nodeId === op.stage && !bn.move);
      // most commanders scout the objective while the force forms up
      if (op.scout && !scoutedRecently(side, op.target)) {
        const busy = here.some(bn => bn.task && bn.task.kind === 'recon');
        if (!busy) { const sc = here.find(bn => bn.nodeId === op.stage && !bn.move && bn.status === 'idle'); if (sc) startEngJob(sc, 'recon', op.target); }
      }
      const scouting = op.scout && here.some(bn => bn.task && bn.task.kind === 'recon') && W.t - op.t < 150;
      if ((ready && !scouting) || W.t - op.t > 150) {
        op.phase = 'attack'; op.t = W.t;
        T.order[side] = { text: `Attack ${tn.name}`, t: W.t };
        const tgt = op.target;
        for (const bn of here) if (bn.nodeId && !bn.move && bn.status !== 'battle') sendOrder(side, 4, `${bn.name}: attack ${tn.name} together with ${here.length - 1} other battalion${here.length === 2 ? '' : 's'}`, () => aiMove(bn, tgt));
      }
    } else if (op.phase === 'attack' && !tn.battleId && !tn.securing) {
      // stalled (e.g. arrived after the fight ended): send whoever is idle at the stage again
      for (const id of op.force) { const bn = W.battalions[id]; if (bn.status === 'idle' && !bn.move && bn.nodeId !== op.target && W.t - op.t > 40) aiMove(bn, op.target); }
    }
  }
  for (let i = ops.length - 1; i >= 0; i--) if (ops[i].dead) ops.splice(i, 1);
  op = null;
  // ---- 3) plan a new operation (three at most — the war is fought in many places at once, with smaller forces):
  //         only against objectives on our own connected front ----
  // (a theater told to hold or defend still counterattacks where the odds are clearly good)
  const canPlan = ops.length < 3 && (T.posture[side] === 'attack' || (T.posture[side] === 'hold' && idle.length >= 1) || (T.posture[side] === 'defend' && idle.length >= 2));
  if (canPlan && idle.length) {
    const cands = [];
    const targets = new Set(T.nodes);
    for (const id of T.nodes) if (W.nodes[id].owner === side) for (const m of neighbors(id)) targets.add(m);
    const sup = W.supplied && W.supplied[side];
    const objs = typeof phaseObjectiveNodes === 'function' ? phaseObjectiveNodes(side) : [];
    const directive = typeof directiveFor === 'function' ? directiveFor(side, T.planetId) : null;
    for (const id of targets) {
      const n = W.nodes[id];
      if (n.owner === side || n.battleId || P.siege[side] === id) continue;
      if ((T.cool[side + id] || 0) > W.t || ops.some(o => o.target === id)) continue;
      const stages = neighbors(id).filter(m => W.nodes[m].owner === side && !W.nodes[m].battleId && (!sup || sup.has(m)));
      if (!stages.length) continue;               // no deep raids: attack from supplied ground we hold
      const est = estAt(id);
      let sc = Math.pow(n.value, typeof cmdMul === 'function' ? cmdMul(side, T.planetId, 'value') : 1) / (est + 40) * (objs.includes(id) ? 1.6 : 1);
      if (directive && directive.node === id) sc *= 2.5;
      // cutting the enemy's supply line is worth a lot
      const cut = cutOffValue(side, id); if (cut) sc *= 1 + 0.45 * Math.min(3, cut);
      cands.push({ id, est, stages, sc, cut });
    }
    cands.sort((a, b) => b.sc - a.sc);
    const need = (T.posture[side] === 'attack' ? 1.3 : T.posture[side] === 'hold' ? 2.0 : 2.4) * (typeof cmdMul === 'function' ? cmdMul(side, T.planetId, 'thr') : 1);
    for (const c of cands.slice(0, 3)) {
      const force = []; let pow = 0;
      for (const bn of idle.slice().sort((a, b) => bnPower(b) - bnPower(a))) {
        if (pow > c.est * (need + 0.15) + 25) break;
        if (isLastGuard(bn)) continue;
        force.push(bn); pow += bnInf(bn) * unitP(side);
        if (force.length >= 3) break;
      }
      if (force.length && pow > c.est * need + 25) {
        // stage on the friendly neighbour closest to the force
        let stage = c.stages[0], bd = Infinity;
        for (const sId of c.stages) { const d = sumOf(force, bn => (findPath(bn.nodeId, sId) || []).length); if (d < bd) { bd = d; stage = sId; } }
        op = { target: c.id, stage, force: force.map(b => b.id), phase: 'stage', t0: W.t, t: W.t, est: Math.round(c.est), pow: Math.round(pow), scout: rand() < 0.8 };
        ops.push(op);
        T.order[side] = { text: `Operation against ${W.nodes[c.id].name}: form up at ${W.nodes[stage].name}`, t: W.t };
        for (const bn of force) { idle.splice(idle.indexOf(bn), 1); if (bn.nodeId !== stage) sendOrder(side, 4, `${bn.name}: form up at ${W.nodes[stage].name} for the attack on ${W.nodes[c.id].name}`, () => aiMove(bn, stage)); }
        break;
      }
    }
  }
  // ---- 4) defence: threatened nodes get a posted battalion, which then stays put for a while ----
  for (const id of T.nodes) {
    const n = W.nodes[id];
    if (n.owner !== side || n.battleId || !idle.length) continue;
    const threat = sumOf(neighbors(id), m => sumOf(B.bns.filter(b => b.side === foe && b.nodeId === m), b => b.inf * unitP(foe)));
    const garrison = sumOf(bnsAt(id, side), bn => bnInf(bn) * unitP(side)) + (n.gar || 0) * unitP(side) * (1 + n.fort);
    const directive = typeof directiveFor === 'function' ? directiveFor(side, T.planetId) : null;
    const hold = directive && directive.node === id && directive.kind === 'hold';
    if (threat > garrison * (hold ? 0.9 : 1.3)) {
      const bn = idle.find(x => x.nodeId !== id && !isLastGuard(x));
      if (bn) { idle.splice(idle.indexOf(bn), 1); bn.post = id; bn.postT = W.t + 30; sendOrder(side, 4, `${bn.name}: reinforce ${n.name} — enemy massing next to it`, () => aiMove(bn, id)); }
    }
  }
  if (!T.order[side]) T.order[side] = { text: T.posture[side] === 'attack' ? 'Attack' : 'Hold the line', t: W.t };
}
function isLastGuard(bn) {
  // don't strip the last unit from a landing zone, the foundry or the spaceport if enemies are adjacent
  const n = W.nodes[bn.nodeId]; if (!n) return false;
  if (!['lz', 'foundry', 'city', 'elevator'].includes(n.type)) return false;
  if (bnsAt(bn.nodeId, bn.side).length > 1) return false;
  return neighbors(bn.nodeId).some(m => bnsAt(m, enemyOf(bn.side)).length > 0);
}

// ---------------------------------------------------------------------------
// L3 — Battle commander when the battle is not being watched (statistical)
// ---------------------------------------------------------------------------
function aiBattleCold(side, b) {
  const foe = enemyOf(side);
  const cos = battleCompanies(b, side).filter(c => !c.armor);
  if (!cos.length) return;
  const load = [0, 0, 0], foeLoad = [0, 0, 0];
  for (const c of cos) if (!isReserve(c)) load[c.lane] += coStrength(c) * (side === REP ? 1 : DROID_EQ);
  for (const c of battleCompanies(b, foe)) if (!c.armor && !isReserve(c)) foeLoad[c.lane] += noisy(coStrength(c), 3) * (foe === REP ? 1 : DROID_EQ);
  // morale: pull broken companies back, return recovered ones
  for (const c of cos) {
    if (side === REP && c.morale < 0.3 && !isReserve(c)) c.order = { type: 'reserve', lane: c.lane, t: W.t, text: 'Fall back and regroup' };
    else if (isReserve(c) && (side === CIS || c.morale > 0.6)) c.order = { type: b.posture[side] === 'attack' ? 'attack' : 'defend', lane: c.lane, t: W.t, text: 'Return to the line' };
    if (isReserve(c)) for (const g of c.groups) g.morale = clamp(g.morale + 0.02, 0, 0.9);
  }
  // rebalance one company per decision:
  //  attack — roll up from lanes already cleared, otherwise feed the main effort from the lane with most slack
  //  defend — shift toward the lane where the enemy outweighs us most
  const ratio = [0, 1, 2].map(l => (load[l] + 1) / (foeLoad[l] + 1));
  const ours = l => b.objectives.filter(o => o.kind === 'cp' && o.lane === l).every(o => o.owner === side);
  const left = l => b.objectives.filter(o => o.kind === 'cp' && o.lane === l && o.owner !== side).length + (l === 1 && side === REP && b.relayAlive ? 2 : 0);
  let from = 0, to = 0, force = false;
  if (b.posture[side] === 'attack') {
    const done = [0, 1, 2].filter(l => ours(l) && left(l) === 0), open = [0, 1, 2].filter(l => left(l) > 0);
    if (done.length && open.length) { from = done.find(l => cos.some(c => c.lane === l && !isReserve(c))); to = open.sort((a, c2) => left(c2) - left(a))[0]; force = from !== undefined; if (from === undefined) from = to; }
    else { to = [0, 1, 2].filter(l => left(l) > 0).sort((a, c2) => ratio[c2] - ratio[a])[0]; if (to === undefined) to = 1; from = ratio.indexOf(Math.max(...ratio)); if (ratio[to] > 1.5) from = to; }
  } else { to = ratio.indexOf(Math.min(...ratio)); from = ratio.indexOf(Math.max(...ratio)); }
  if (from !== to && (force || ratio[from] > ratio[to] * 1.4)) {
    const mover = cos.filter(c => c.lane === from && !isReserve(c)).sort((a, c2) => coStrength(c2) - coStrength(a))[0];
    if (mover && (force || cos.filter(c => c.lane === from && !isReserve(c)).length > 1)) { mover.lane = to; mover.order = { type: b.posture[side] === 'attack' ? 'attack' : 'defend', lane: to, t: W.t, text: `Shift to the ${LANE_NAMES[to]} sector` }; }
  }
  // the armor goes with the main effort, and fights with it (it doesn't sit back on the start line)
  for (const c of battleCompanies(b, side)) if (c.armor) {
    const l = load.indexOf(Math.max(...load)), ty = b.posture[side] === 'attack' ? 'attack' : 'defend';
    if (c.lane !== l || !c.order || (c.order.type !== ty && c.order.type !== 'retreat')) { c.lane = l; c.order = { type: ty, lane: l, t: W.t, text: ty === 'attack' ? 'Armor: support the attack' : 'Armor: hold the line' }; }
  }
  // fire support (statistical): artillery / air on the busiest enemy lane
  const S = b.support[side];
  const hit = (amount) => {
    const l = foeLoad.indexOf(Math.max(...foeLoad));
    const recs = [];
    for (const c of battleCompanies(b, foe)) if (c.lane === l) for (const g of c.groups) if (!GK[g.kind].veh) recs.push({ g });
    applyLosses(b, recs, amount, foe);
  };
  const bns = battleBns(b, side);
  const am = typeof cmdMul === 'function' ? cmdMul(side, b.planetId, 'arty') : 1;
  if (!S.arty && bns.some(x => x.arty > 0)) {
    // the Republic's guns fire ion shells when the droids bring armour and droidekas
    const heavy = side === REP && battleCompanies(b, foe).some(c => c.groups.some(g => (GK[g.kind].veh || g.kind === 'dk_squad') && g.strength > 0.5));
    if (heavy && rand() < 0.3 && !(W.flags && W.flags.noIonArty)) {
      // ion shells on the battalion with the most armour: its droids and tanks are shaken for a short while
      const vehOf = x => sumOf(allGroups(x), g => (GK[g.kind].veh || g.kind === 'dk_squad') ? g.strength : 0);
      const fb = battleBns(b, foe).sort((x, y) => vehOf(y) - vehOf(x))[0];
      if (fb) fb.ionUntil = Math.max(fb.ionUntil || 0, W.t + 18);
      hit(320);
    }
    else hit(side === REP ? 800 : 950);
    S.arty = (side === REP ? 55 : 45) * am;
  }
  if (!S.air && !airCanStrike(b, side)) {
    const A = battleAir(b), k = clamp(A[side].atk / 1.4, 1, 2.5) * (1 + 0.3 * airSup(b, side));
    // (about the same damage per minute for both sides: the Republic's bombers carry more, the droid squadrons fly more often)
    hit((side === REP ? 1900 : (W.flags && W.flags.cisAir) || 1700) * k);
    // and the armour in the open: tanks and walkers caught by the bombs
    const veh = []; for (const c of battleCompanies(b, foe)) for (const g of c.groups) if (GK[g.kind].veh && g.strength > 0) veh.push({ g });
    if (veh.length) applyLosses(b, veh, 1300 * k, foe);
    S.air = STRIKE.airCd[side] * am;
  }
}

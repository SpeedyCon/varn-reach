// ============================================================================
//  CHAIN OF COMMAND — requests up the chain (approved or refused, with the
//  reason), requests from AI subordinates to the player, merit, the records
//  of theater generals, and the player general's expanding command.
// ============================================================================

// ---------------------------------------------------------------------------
// Merit: earned by good play in your role, spent on requests
// ---------------------------------------------------------------------------
function meritInit() { if (PL.merit === undefined) { PL.merit = 20; PL.meritLog = []; } }
function awardMerit(n, why) {
  if (!PL.started || PL.observer) return;
  meritInit();
  PL.merit = Math.max(0, Math.round((PL.merit + n) * 10) / 10);
  n = Math.round(n * 10) / 10;
  PL.meritLog.unshift({ t: W.t, n, why }); if (PL.meritLog.length > 12) PL.meritLog.pop();
  if (Math.abs(n) >= 5 && typeof toast === 'function') toast(`${n > 0 ? '+' : ''}${n} merit: ${why}`, n > 0 ? 'good' : 'bad');
}
// is this battle / node / ship part of what the player commands?
function playerBattleRole(b) {
  if (!PL.started || PL.observer || !b) return 0;
  if (PL.lvl <= 3) return playerBattleId() === b.id || (W.battalions[PL.bnId] && W.battalions[PL.bnId].nodeId === b.nodeId) ? 1 : 0;
  if (PL.lvl === 4) return myTheaters().includes(W.nodes[b.nodeId].theaterId) ? 1 : 0;
  if (lvlHeld(5)) return PL.planetId === b.planetId ? 0.5 : 0;
  return 0;
}
// merit hooks called from the simulation
function meritBattleEnd(b, winner) {
  const r = playerBattleRole(b); if (!r) return;
  const won = winner === PL.side, att = b.attacker === PL.side;
  const base = { 0: 3, 1: 5, 2: 6, 3: 10, 4: 5, 5: 3 }[PL.lvl] || 0;
  awardMerit(won ? base * r : -Math.round(base * 0.4 * r), `${b.name} ${won ? (att ? 'won' : 'held') : 'lost'}`);
}
function meritNode(node, side) {
  if (!PL.started || PL.observer) return;
  const mine = (PL.lvl === 4 && myTheaters().includes(node.theaterId)) || (lvlHeld(5) && node.planetId === PL.planetId);
  if (!mine) return;
  const n = PL.lvl === 4 ? 6 : 3;
  awardMerit(side === PL.side ? n * (node.value >= 2 ? 1.5 : 1) : -n * 0.6, `${node.name} ${side === PL.side ? 'taken' : 'lost'}`);
}
function meritShip(s, f, sysId) {
  if (!PL.started || PL.observer || PL.lvl !== 6) return;
  if (!PL.captain && sysId !== PL.sysId) return;
  const cap = SHIP[s.cls].cls === 'capital';
  if (f.side === PL.side) awardMerit(PL.captain && isCaptainShip(s) ? -10 : -(cap ? 4 : 1), `${shipLabel(s)} lost`);
  else awardMerit((cap ? 8 : 3) * (PL.captain ? 0.6 : 1), `enemy ${SHIP[s.cls].short} destroyed`);
}
function meritOrbit(sysId, w) { if (PL.started && !PL.observer && ((PL.lvl === 6 && sysId === PL.sysId) || PL.lvl === 7)) awardMerit(w === PL.side ? 10 : -6, `orbit over ${W.systems[sysId].name} ${w === PL.side ? 'won' : 'lost'}`); }
function meritPhase(nMet, nAll) { if (PL.started && !PL.observer && topLvl() >= 5) awardMerit(nMet * 4 - (nAll - nMet) * 2, `phase objectives ${nMet}/${nAll}`); }

// ---------------------------------------------------------------------------
// Theater generals: named, with a record that decides who gets troops
// ---------------------------------------------------------------------------
const GEN_NAMES = { REP: ['Gen. Arlo Vance', 'Gen. Mesa Torvin', 'Gen. Ilsa Dray', 'Gen. Corran Holt', 'Gen. Tavi Brenn', 'Gen. Odo Kell', 'Gen. Sera Vonn', 'Gen. Pell Darro'],
  CIS: ['TX-17', 'TA-88', 'TV-31', 'TJ-402', 'TX-6', 'TA-19', 'TV-75', 'TJ-12'] };
function theaterGen(side, th) {
  W.gens = W.gens || { REP: {}, CIS: {}, ix: { REP: 0, CIS: 0 } };
  let g = W.gens[side][th];
  if (!g) { g = W.gens[side][th] = { name: GEN_NAMES[side][W.gens.ix[side]++ % 8], won: 0, lost: 0, taken: 0, lostN: 0, t0: W.t, warned: 0 }; }
  return g;
}
function genScore(g) { return g.won - g.lost + 1.5 * (g.taken - g.lostN); }
function recordBattle(b, winner) {
  const th = W.nodes[b.nodeId].theaterId;
  for (const s of SIDES) { if (!battleBns(b, s).length && b.attacker !== s && b.defender !== s) continue; const g = theaterGen(s, th); if (s === winner) g.won++; else g.lost++; }
}
function recordNode(node, side, prev) {
  if (side) theaterGen(side, node.theaterId).taken++;
  if (prev && prev !== side) theaterGen(prev, node.theaterId).lostN++;
}
// once a minute: winners are noticed, losers relieved (AI generals; the player's own record is handled below)
function generalsTick() {
  for (const side of SIDES) for (const th in W.theaters) {
    if (playerHolds(side, 4, th)) continue;
    const g = theaterGen(side, th), sc = genScore(g);
    if (sc <= -5 && W.t - g.t0 > DAY_LEN * 0.75) {
      const old = g.name;
      W.gens[side][th] = null; const ng = theaterGen(side, th);
      logEvent(side, 5, `${old} is relieved of command in the ${W.theaters[th].name} after repeated defeats. ${ng.name} takes over.`, { ceil: 7, kind: 'bad' });
    }
  }
  if (PL.started && !PL.observer && PL.lvl === 4 && (typeof inMySector !== 'function' || inMySector())) playerGeneralTick();
}

// ---------------------------------------------------------------------------
// The player as general: an expanding command, and a record that matters
// ---------------------------------------------------------------------------
function myTheaters() { return PL.theaters && PL.theaters.length ? PL.theaters : [PL.theaterId]; }
function theaterSecured(th, side) {
  const T = W.theaters[th], foe = enemyOf(side);
  for (const id of T.nodes) { const n = W.nodes[id]; if (n.owner !== side || n.battleId || n.securing) return false; if (bnsAt(id, foe).length) return false; }
  for (const bn of liveBns(foe)) if (bn.move && W.nodes[bn.move.to].theaterId === th) return false;
  return true;
}
function nextTheaterFor(side, have) {
  const pid = W.theaters[have[0]].planetId, P = W.planets[pid];
  let best = null, bs = -1e9;
  for (const th of P.theaters) {
    if (have.includes(th)) continue;
    const T = W.theaters[th];
    const adj = T.nodes.some(id => neighbors(id).some(m => have.includes(W.nodes[m].theaterId)));
    const enemyV = sumOf(T.nodes.filter(id => W.nodes[id].owner !== side), id => W.nodes[id].value);
    const sc = (adj ? 10 : 0) + enemyV + (T.main ? 2 : 0);
    if (sc > bs) { bs = sc; best = th; }
  }
  return best;
}
function playerGeneralTick() {
  const side = PL.side; meritInit();
  PL.theaters = myTheaters().slice();
  const pid = W.theaters[PL.theaters[0]].planetId;
  // a secured theater widens the command: hold it, and push into the next one
  const newest = PL.theaters[PL.theaters.length - 1];
  if (theaterSecured(newest, side)) {
    const nx = nextTheaterFor(side, PL.theaters);
    if (nx && W.theaters[nx].nodes.some(id => W.nodes[id].owner !== side)) {
      PL.theaters.push(nx); PL.theaterId = nx;
      const held = PL.theaters.slice(0, -1).map(id => W.theaters[id].name).join(' and ');
      for (const id of PL.theaters) W.theaters[id].order[side] = { text: id === nx ? 'Attack — probe and take the objectives' : 'Hold — defend what you took', t: W.t };
      W.theaters[nx].posture[side] = 'attack';
      awardMerit(15, `${W.theaters[newest].name} secured`);
      logEvent(side, 5, `${W.theaters[newest].name} is secured. ${generalRunsPlanet(side) ? 'Your command grows' : RANK_AI[side][5] + ': "Hold ' + held + ', and take the ' + W.theaters[nx].name + '." Command expanded'}${generalRunsPlanet(side) ? ': hold ' + held + ' and take the ' + W.theaters[nx].name : ''}.`, { ceil: 6, kind: 'major' });
      if (typeof showCommandCard === 'function') showCommandCard('Command expanded', `${W.theaters[newest].name} is secured. You now command <b>${PL.theaters.map(id => esc(W.theaters[id].name)).join(' and ')}</b>. Hold ${esc(held)}; attack into the ${esc(W.theaters[nx].name)}.`);
    } else if (!nx || P_allMine(pid, side)) {
      if (!PL.planetDone) { PL.planetDone = W.t; logEvent(side, 5, `${W.planets[pid].name}: every theater is in our hands. Hold it until the next campaign needs you.`, { ceil: 6, kind: 'major' }); }
    }
  }
  // the record: winners get troops, losers get moved to a quieter front
  const R = PL.rec || (PL.rec = { won: 0, lost: 0, taken: 0, lostN: 0, t0: W.t, bonusT: 0, warned: 0 });
  const sc = genScore(R);
  if (sc >= 4 && W.t - R.bonusT > 240) {
    const mine = PL.theaters;
    const cand = bnsOnPlanet(pid, side).filter(bn => bn.status === 'idle' && !bn.move && bn.nodeId && !mine.includes(W.nodes[bn.nodeId].theaterId) && !isLastGuard(bn) && bnFrac(bn) > 0.5);
    R.bonusT = W.t;
    if (cand.length) {
      const bn = cand.sort((a, b) => bnInf(b) - bnInf(a))[0];
      bn.theaterAssign = PL.theaterId; bn.assignT = W.t;
      R.won = Math.max(0, R.won - 2); R.taken = Math.max(0, R.taken - 1);
      logEvent(side, 5, `Your successes have been noticed: the ${bn.name} is assigned to your command.`, { ceil: 6, kind: 'good' });
      if (typeof toast === 'function') toast(`Reinforcement: the ${bn.name} joins your command`, 'good');
    }
  }
  if (sc <= -4 && !R.warned) { R.warned = W.t; logEvent(side, 5, `${RANK_AI[side][generalRunsPlanet(side) ? 7 : 5]}: "General, this is not going well. Turn it around or I will give your command to someone else."`, { ceil: 6, kind: 'bad' }); if (typeof toast === 'function') toast(`Warning from ${generalRunsPlanet(side) ? 'Sector Command' : 'the planetary commander'}: your record is poor`, 'bad'); }
  if (sc <= -6 && W.t - R.warned > 200) {
    // relieved: a quieter theater on the same world
    const P = W.planets[pid];
    const quiet = P.theaters.filter(th => !PL.theaters.includes(th)).sort((a, b) => threatOf(a, side) - threatOf(b, side))[0] || PL.theaters[0];
    const old = PL.theaters.map(id => W.theaters[id].name).join(' and ');
    PL.theaters = [quiet]; PL.theaterId = quiet; PL.rec = null;
    awardMerit(-10, 'relieved of command');
    logEvent(side, 5, `You are relieved of the ${old} and given the ${W.theaters[quiet].name}.`, { ceil: 6, kind: 'major' });
    if (typeof showCommandCard === 'function') showCommandCard('Relieved of command', `After repeated setbacks ${generalRunsPlanet(side) ? 'Sector Command' : 'the planetary commander'} has given the ${esc(old)} to another general.${generalRunsPlanet(side) ? ' You still run the campaign for the planet.' : ''} You now hold the quieter <b>${esc(W.theaters[quiet].name)}</b>. Win here and you will get a bigger command again.`);
  }
}
function P_allMine(pid, side) { return W.planets[pid].theaters.every(th => theaterSecured(th, side)); }
function threatOf(th, side) { return sumOf(W.theaters[th].nodes, id => (W.nodes[id].owner !== side ? 3 : 0) + bnsAt(id, enemyOf(side)).length * 2 + (W.nodes[id].battleId ? 4 : 0)); }
function recordPlayerBattle(b, winner) { if (PL.started && !PL.observer && PL.lvl === 4 && myTheaters().includes(W.nodes[b.nodeId].theaterId)) { const R = PL.rec || (PL.rec = { won: 0, lost: 0, taken: 0, lostN: 0, t0: W.t, bonusT: 0, warned: 0 }); if (winner === PL.side) R.won++; else R.lost++; } }
function recordPlayerNode(node, side, prev) { if (PL.started && !PL.observer && PL.lvl === 4 && myTheaters().includes(node.theaterId)) { const R = PL.rec || (PL.rec = { won: 0, lost: 0, taken: 0, lostN: 0, t0: W.t, bonusT: 0, warned: 0 }); if (side === PL.side) R.taken++; else if (prev === PL.side) R.lostN++; } }

// ---------------------------------------------------------------------------
// Requests. Up the chain from the player: the AI above decides (after the
// usual delay) and says why. Down to the player: AI subordinates ask, the
// player approves or refuses from the command panel.
// ---------------------------------------------------------------------------
// kind: from = levels that can send it; to = deciding level; merit = cost when approved; target = 'map' | 'node' | null
const REQ = {
  squad:    { from: [1], to: 2, merit: 3, name: 'Request a supporting squad', short: 'Support squad', tip: 'The captain sends a squad that is not in contact to your position.' },
  fire:     { from: [1, 2], to: 3, merit: 2, target: 'map', name: 'Request a fire mission', short: 'Fire mission', tip: 'Battalion artillery on a spot you pick. Refused if friendlies are close or the guns are busy.' },
  gunship:  { from: [2], to: 3, merit: 3, target: 'map', name: 'Request a gunship strike', short: 'Gunship strike', tip: 'A strafing run by the battalion\'s air support.' },
  company:  { from: [2], to: 3, merit: 4, name: 'Request another company in my sector', short: 'Company to my sector', tip: 'The battalion commander shifts a company from a quieter sector to yours.' },
  battalion:{ from: [3], to: 4, merit: 8, name: 'Request another battalion', short: 'Battalion', tip: 'The theater general sends an idle battalion into this battle (two battalions per side at most).' },
  orbital:  { from: [3, 4], to: 6, merit: 6, target: 'node3', name: 'Request orbital fire', short: 'Orbital fire', tip: 'The fleet fires on the battle (or a node). Needs orbital superiority; refused on cities under the Civilian Protection Act and under planetary shields.' },
  bn4:      { from: [4], to: 5, merit: 12, name: 'Request a battalion for my theater', short: 'Battalion for my theater', tip: 'The planetary commander moves an idle battalion from a quieter theater to yours.' },
  attack4:  { from: [4], to: 5, merit: 4, name: 'Request permission to attack', short: 'Permission to attack', tip: 'Turns the planetary posture for your theater to Attack if the odds allow it.' },
  troops5:  { from: [5], to: 7, merit: 15, name: 'Request more troops for this world', short: 'More troops', tip: 'Sector Command sends troops waiting in orbit or in transit here; if there are none, it asks for new battalions.' },
  fleet5:   { from: [5, 6], to: 7, merit: 12, name: 'Request fleet support', short: 'Fleet support', tip: 'Sector Command sends warships it can spare to this system.' },
  funds7:   { from: [7], to: 8, merit: 10, name: 'Request priority production', short: 'Priority production', tip: 'The head of state puts a warship or battalion at the front of the queue for this sector — or, on one of the other fronts, raises its priority for a day and rushes a convoy.' },
};
function reqList(side) { W.reqs = W.reqs || []; return W.reqs; }
function reqAllowed(kind, lvl) { return REQ[kind] && REQ[kind].from.includes(lvl); }
// what the player can ask for: from any level he holds, to one above all of them (the Republic's general asks
// Sector Command and the fleet, not himself)
function reqMine(kind) { const K = REQ[kind]; if (!K) return false; const top = topLvl(); return K.to > top && K.from.some(l => l >= PL.lvl && l <= top); }
function reqFromLvl(kind) { const top = topLvl(); return REQ[kind].from.filter(l => l >= PL.lvl && l <= top).pop(); }
// the player sends a request up
function playerRequest(kind, arg) {
  meritInit();
  const K = REQ[kind]; if (!K || !reqMine(kind)) return 'Not available at your rank';
  const side = PL.side, L = reqList(side);
  if (L.some(r => r.player && r.status === 'pending' && r.kind === kind)) return 'That request is already on its way up';
  const r = { id: nid(), side, kind, arg: arg || {}, from: reqFromLvl(kind), to: K.to, t: W.t, status: 'pending', player: true, text: K.short, ctx: reqContext(kind, arg) };
  L.push(r); if (L.length > 60) L.splice(0, L.length - 60);
  const delay = (ORDER_DELAY[K.to] || 5) * (K.to >= 5 ? 1 : 2) + 1;
  r.at = W.t + delay;
  logEvent(side, PL.lvl, `Request sent up the chain: ${K.short}${r.ctx ? ' — ' + r.ctx : ''}.`, { ceil: K.to });
  return null;
}
function reqContext(kind, arg) {
  if (arg && arg.nodeId) return W.nodes[arg.nodeId].name;
  if (kind === 'battalion' || kind === 'company' || kind === 'squad') { const b = W.battles[playerBattleId()]; return b ? b.name.replace('Battle of ', '') : ''; }
  if (kind === 'bn4' || kind === 'attack4') return W.theaters[PL.theaterId].name;
  if (kind === 'troops5' || kind === 'fleet5') return W.planets[PL.planetId].name;
  return '';
}
function requestsTick() {
  const L = W.reqs || [];
  for (const r of L) {
    if (r.status !== 'pending' || W.t < r.at) continue;
    if (r.player) {
      // the deciding level might be the player too (only for down-requests); else the AI decides
      let res;
      try { res = decideRequest(r); } catch (e) { console.error(e); res = { ok: false, why: 'lost in the chain of command' }; }
      const K = REQ[r.kind];
      if (res.ok && (PL.merit || 0) < K.merit * 0.5 && !res.free) res = { ok: false, why: `your standing is too low for that (merit ${Math.round(PL.merit)}, needs ${K.merit})` };
      r.status = res.ok ? 'approved' : 'refused'; r.why = res.why; r.dt = W.t;
      if (res.ok) { try { res.apply && res.apply(); } catch (e) { console.error(e); } if (!res.free) PL.merit = Math.max(0, (PL.merit || 0) - K.merit); }
      logEvent(r.side, r.from, `${RANK_AI[r.side][K.to]}: ${K.short} ${res.ok ? 'APPROVED' : 'REFUSED'} — ${res.why}`, { ceil: K.to, kind: res.ok ? 'good' : 'bad' });
      if (typeof toast === 'function') toast(`${K.short}: ${res.ok ? 'approved' : 'refused'} — ${res.why}`, res.ok ? 'good' : 'bad');
    }
  }
  // incoming requests to the player lapse if unanswered
  for (const r of L) if (r.down && r.status === 'pending' && W.t > r.expire) { r.status = 'lapsed'; r.dt = W.t; logEvent(r.side, r.to, `No answer — ${r.text} lapses.`, { ceil: r.to + 1, kind: 'bad' }); }
  if (every('downreq', 15, 1)) subordinateRequests();
}

// ---- how the AI above decides ----------------------------------------------------
function decideRequest(r) {
  const side = r.side, foe = enemyOf(side), a = r.arg || {};
  const bid = playerBattleId(), b = bid && W.battles[bid];
  switch (r.kind) {
    case 'squad': {
      const hb = hotBattle(); if (!hb || !b || hb.id !== b.id) return { ok: false, why: 'the company is not in contact where it can help' };
      const me = hb.tac.groups.get(PL.grpId); if (!me) return { ok: false, why: 'your squad is not on the field' };
      const c = groupCentroid(me); if (!c) return { ok: false, why: 'your squad is not on the field' };
      const free = me.co.groups.filter(g => g !== me && !g.offmap && !GK[g.kind].veh && !GK[g.kind].hero && g.members.filter(u => u.st === ST_ALIVE).length >= g.ag.max * 0.5 && !contactNear(hb.tac, side, (groupCentroid(g) || c).x, (groupCentroid(g) || c).y, 18));
      if (!free.length) return { ok: false, why: 'every squad in the company is in contact or under strength' };
      const g = free[0];
      return { ok: true, why: `${g.ag.name} is on its way to you`, apply: () => { if (hotBattle()) setGroupOrder(hotBattle().tac, g, 'move', c.x + rrange(-5, 5), c.y + (side === REP ? 4 : -4), { src: 'player', text: 'Support ' + me.ag.name }); } };
    }
    case 'fire': {
      const hb = hotBattle(); if (!hb || !b || hb.id !== b.id) return { ok: false, why: 'no battle to fire on' };
      if (b.support[side].arty > 0) return { ok: false, why: `the guns are busy for ${fmtDur(b.support[side].arty)}` };
      if (!battleBns(b, side).some(x => x.arty > 0)) return { ok: false, why: 'no artillery with this battalion' };
      if (unitsNear(hb.tac, side, a.x, a.y, 6, []).length) return { ok: false, why: 'friendly troops too close to the target' };
      if (!unitsNear(hb.tac, foe, a.x, a.y, 8, []).some(u => spottedBy(hb.tac, side, u))) return { ok: false, why: 'no confirmed enemy at that spot' };
      return { ok: true, why: 'shot, over — rounds on the way', apply: () => { if (hotBattle()) callArtillery(hotBattle().tac, side, a.x, a.y); } };
    }
    case 'gunship': {
      const hb = hotBattle(); if (!hb || !b || hb.id !== b.id) return { ok: false, why: 'no battle' };
      if (b.support[side].air > 0) return { ok: false, why: `air support is busy for ${fmtDur(b.support[side].air)}` };
      if (typeof airCanStrike === 'function') { const why = airCanStrike(b, side); if (why) return { ok: false, why }; }
      if (unitsNear(hb.tac, side, a.x, a.y, 5, []).length > 3) return { ok: false, why: 'too many friendlies in the strike zone' };
      return { ok: true, why: 'gunships inbound', apply: () => { if (hotBattle()) callAirStrike(hotBattle().tac, side, a.x, a.y); } };
    }
    case 'company': {
      if (!b) return { ok: false, why: 'you are not in a battle' };
      const co = findCompany(PL.coId); if (!co) return { ok: false, why: 'no company' };
      const cos = battleCompanies(b, side).filter(c => !c.armor && c !== co && !isReserve(c));
      const load = laneLoad(b, side), foeLoad = laneLoad(b, foe);
      const spare = cos.filter(c => c.lane !== co.lane && (load[c.lane] + 1) / (foeLoad[c.lane] * (side === REP ? DROID_EQ : 1 / DROID_EQ) + 1) > 1.4).sort((x, y) => coStrength(y) - coStrength(x))[0];
      const res = battleCompanies(b, side).find(c => !c.armor && isReserve(c) && c.morale > 0.5);
      const pick_ = res || spare;
      if (!pick_) return { ok: false, why: 'every other sector is holding by a thread — nothing to spare' };
      return { ok: true, why: `${pick_.name} shifts to your sector`, apply: () => { pick_.lane = co.lane; pick_.order = { type: b.posture[side] === 'attack' ? 'attack' : 'defend', lane: co.lane, t: W.t, text: `Support ${co.name}` }; } };
    }
    case 'battalion': {
      if (!b) return { ok: false, why: 'you are not in a battle' };
      if (battleBns(b, side).length >= MAX_BN_PER_BATTLE) return { ok: false, why: 'two battalions are already committed — the field can\'t take more' };
      const th = W.nodes[b.nodeId].theaterId;
      const idle = bnsOnPlanet(b.planetId, side).filter(bn => bn.status === 'idle' && !bn.move && bn.nodeId && bnFrac(bn) > 0.35 && !isLastGuard(bn) && W.nodes[bn.nodeId].theaterId === th && !playerUnitLocked(bn));
      if (!idle.length) return { ok: false, why: 'no battalion to spare in the theater' };
      idle.sort((x, y) => (findPath(x.nodeId, b.nodeId) || [1, 1, 1, 1, 1]).length - (findPath(y.nodeId, b.nodeId) || [1, 1, 1, 1, 1]).length);
      const bn = idle[0];
      return { ok: true, why: `the ${bn.name} is marching to you`, apply: () => aiMove(bn, b.nodeId) };
    }
    case 'orbital': {
      const nodeId = a.nodeId || (b && b.nodeId); if (!nodeId) return { ok: false, why: 'no target' };
      const sys = W.planets[W.nodes[nodeId].planetId].systemId;
      if (sideOrbit(sys, side) < 0.6) return { ok: false, why: 'we do not hold the orbit' };
      if (W.systems[sys].orbit.cd[side] > 0) return { ok: false, why: `the fleet's guns recharge for ${fmtDur(W.systems[sys].orbit.cd[side])}` };
      if (shieldCovers(nodeId, side)) return { ok: false, why: 'a planetary shield covers that position' };
      if (side === REP && SPACEPORTS.includes(W.nodes[nodeId].type) && W.sides.REP.pol && W.sides.REP.pol.noCityBombard > W.t) return { ok: false, why: 'the Civilian Protection Act forbids firing on cities' };
      if (side === REP && SPACEPORTS.includes(W.nodes[nodeId].type) && W.sides.REP.approval < 45) return { ok: false, why: 'the Senate would not stand for shelling a city right now' };
      return { ok: true, why: 'the fleet will fire', apply: () => { const hb = hotBattle(); if (hb && hb.nodeId === nodeId && hb.tac) { const t = a.x !== undefined ? a : null; if (t) callOrbital(hb.tac, side, t.x, t.y); else orbitalBombard(side, nodeId); } else orbitalBombard(side, nodeId); } };
    }
    case 'bn4': {
      const T = W.theaters[PL.theaterId], P = W.planets[T.planetId];
      const mine = myTheaters();
      const cand = bnsOnPlanet(P.id, side).filter(bn => bn.status === 'idle' && !bn.move && bn.nodeId && !mine.includes(W.nodes[bn.nodeId].theaterId) && !isLastGuard(bn) && bnFrac(bn) > 0.4);
      const st = theaterStrength(side, PL.theaterId, belief(side, 5) || { bns: [] });
      if (st.mine > st.foe * 2.2 && st.foe > 0) return { ok: false, why: 'you already outnumber the enemy there more than two to one' };
      if (!cand.length) { const orbit = sumOf(fleetsAt(P.systemId, side), f => f.troops.length); return orbit ? { ok: true, why: 'the next battalion to land will come to you', apply: () => { const lz = P.nodes.filter(id => W.nodes[id].owner === side && W.nodes[id].theaterId === PL.theaterId && LANDABLE[side].includes(W.nodes[id].type))[0]; if (lz) P.lz[side] = lz; W.landTo = { side, th: PL.theaterId, t: W.t }; } } : { ok: false, why: 'every battalion on this world is committed' }; }
      const bn = cand.sort((x, y) => bnInf(y) - bnInf(x))[0];
      return { ok: true, why: `the ${bn.name} is reassigned to you`, apply: () => { bn.theaterAssign = PL.theaterId; bn.assignT = W.t; } };
    }
    case 'attack4': {
      const T = W.theaters[PL.theaterId];
      if (T.posture[side] === 'attack') return { ok: true, free: true, why: 'you are already cleared to attack' };
      const st = theaterStrength(side, PL.theaterId, belief(side, 5) || { bns: [] });
      if (st.mine < st.foe * 0.9) return { ok: false, why: 'you would be attacking into a stronger enemy — hold for now' };
      return { ok: true, why: 'cleared to attack', apply: () => { T.posture[side] = 'attack'; T.order[side] = { text: 'Attack — cleared on request', t: W.t }; T.postT = T.postT || {}; T.postT[side] = W.t; } };
    }
    case 'troops5': {
      const pid = PL.planetId, sys = W.planets[pid].systemId;
      const waiting = liveFleets(side).filter(f => f.troops.length && f.loc.sys && f.loc.sys !== sys);
      if (waiting.length) { const f = waiting[0]; return { ok: true, why: `${f.name} brings ${f.troops.length} battalion${f.troops.length > 1 ? 's' : ''}`, apply: () => { if (sideOrbit(sys, side) > -0.3 || fleetPower(f) > 20) sendFleet(f, sys); } }; }
      if (typeof reinforceRequest === 'function') return reinforceRequest(side, pid, 'player');
      const S = W.sides[side], c = PROD[side].find(p => p.id === 'bn').cost;
      if (S.credits < c) return { ok: false, why: 'no troops in reach and no money for new ones' };
      return { ok: true, why: 'a new battalion goes into production for you', apply: () => { queueProduction(side, 'bn'); W.troopsFor = { side, pid, t: W.t }; } };
    }
    case 'fleet5': {
      const sys = PL.lvl === 6 ? PL.sysId : W.planets[PL.planetId].systemId;
      const foeHere = sideOrbitPower(sys, foe), mineHere = sideOrbitPower(sys, side);
      const spare = liveFleets(side).filter(f => f.loc.sys && f.loc.sys !== sys && !f.troops.length && sideOrbitPower(f.loc.sys, foe) < (sideOrbitPower(f.loc.sys, side) - fleetPower(f)) * 0.8);
      if (!spare.length) return { ok: false, why: 'no warships can be spared elsewhere' };
      if (mineHere > foeHere * 2 && foeHere > 0) return { ok: false, why: 'you already have the orbit well in hand' };
      const f = spare.sort((x, y) => fleetPower(y) - fleetPower(x))[0];
      return { ok: true, why: `${f.name} is on its way`, apply: () => { f.order = { player: false, t: W.t }; f.scriptedUntil = W.t + 200; sendFleet(f, sys); } };
    }
    case 'funds7': {
      const S = W.sides[side];
      // a commander on one of the other fronts asks for priority instead
      const fid = PL.lvl === 7 && PL.sector && PL.sector !== 'varn' ? PL.sector : null;
      if (fid) {
        const F = frontById(fid);
        if (S.frontBoost && S.frontBoost[fid] > W.t) return { ok: false, why: 'the war cabinet already gave this front priority' };
        return { ok: true, why: `the war cabinet raises the ${F.name}'s priority and rushes a convoy`, apply: () => { S.frontBoost = S.frontBoost || {}; S.frontBoost[fid] = W.t + DAY_LEN; setFrontWeight(side, fid, ((S.frontW || {})[fid] || 1) + 1.5); F.rp[side] += frontNextPkg(F, side).cost * 0.7; } };
      }
      if (S.queue.length >= 5) return { ok: false, why: 'the shipyards are full already' };
      const fr = sumOf(liveFleets(side), fleetPower) / Math.max(1, sumOf(liveFleets(foe), fleetPower));
      const id = fr < 1 ? (side === REP ? 'venator' : 'lucrehulk') : 'bn';
      const c = PROD[side].find(p => p.id === id).cost;
      if (S.credits < c * 0.6) return { ok: false, why: 'the treasury is empty' };
      return { ok: true, why: `a ${PROD[side].find(p => p.id === id).name} is rushed to the ${sectorName(activeSec())}`, apply: () => { S.credits += Math.max(0, c - S.credits); queueProduction(side, id); const q = S.queue[S.queue.length - 1]; if (q) { S.queue.pop(); S.queue.unshift(q); q.prog = Math.max(q.prog, 0.25); } } };
    }
  }
  return { ok: false, why: 'unknown request' };
}

// ---- AI subordinates ask the player ------------------------------------------------
function downRequest(side, toLvl, text, approve, refuse, key) {
  W.reqs = W.reqs || [];
  if (W.reqs.some(r => r.down && r.status === 'pending' && r.key === key)) return;
  if (W.reqs.filter(r => r.down && r.status === 'pending').length >= 3) return;
  if (W.t - (W.lastDownReq || -999) < 40) return;
  W.reqKeyT = W.reqKeyT || {};
  if (W.t - (W.reqKeyT[key] || -999) < 240) return;
  W.lastDownReq = W.t; W.reqKeyT[key] = W.t;
  const r = { id: nid(), side, down: true, to: toLvl, from: toLvl - 1, text, key, t: W.t, expire: W.t + 75, status: 'pending' };
  r.approveFn = approve; r.refuseFn = refuse;
  W.reqs.push(r);
  logEvent(side, toLvl - 1, `Request to you: ${text}`, { ceil: toLvl, kind: 'major' });
  if (typeof toast === 'function') toast(`Request: ${text}`);
}
function answerDown(id, yes) {
  const r = (W.reqs || []).find(x => x.id === id); if (!r || r.status !== 'pending') return;
  r.status = yes ? 'approved' : 'refused'; r.dt = W.t;
  try { const fn = yes ? r.approveFn : r.refuseFn; if (fn) fn(); } catch (e) { console.error(e); }
  if (!r.approveFn && yes) r.status = 'lapsed';
}
function subordinateRequests() {
  if (!PL.started || PL.observer || PL.delegate) return;
  const side = PL.side, foe = enemyOf(side), L = PL.lvl;
  if (L === 3) {
    const bid = playerBattleId(), b = bid && W.battles[bid], hb = hotBattle();
    if (!b || !hb || hb.id !== b.id) return;
    // a captain asks for a fire mission on a concentration he can see
    if (!b.support[side].arty && battleBns(b, side).some(x => x.arty > 0)) {
      const t = bestCluster(hb.tac, side, 10, 9);
      if (t) downRequest(side, 3, `A captain asks for artillery on ${t.n} enemy troops he has eyes on`, () => { if (hotBattle()) callArtillery(hotBattle().tac, side, t.x, t.y); }, null, 'arty' + b.id);
    }
  } else if (L === 4) {
    for (const b of Object.values(W.battles)) {
      if (b.status !== 'active' || b.abstractOnly || !myTheaters().includes(W.nodes[b.nodeId].theaterId)) continue;
      const ours = battleInf(b, side) * (side === REP ? 1 : DROID_EQ), theirs = battleInf(b, foe) * (side === REP ? DROID_EQ : 1);
      if (ours < theirs * 0.85 && battleBns(b, side).length < MAX_BN_PER_BATTLE) {
        const idle = bnsOnPlanet(b.planetId, side).filter(bn => bn.status === 'idle' && !bn.move && bn.nodeId && myTheaters().includes(W.nodes[bn.nodeId].theaterId) && !isLastGuard(bn));
        if (!idle.length) continue;
        const bn = idle.sort((x, y) => (findPath(x.nodeId, b.nodeId) || [0, 0, 0, 0, 0, 0]).length - (findPath(y.nodeId, b.nodeId) || [0, 0, 0, 0, 0, 0]).length)[0];
        downRequest(side, 4, `The commander at ${b.name.replace('Battle of ', '')} is outnumbered and asks for the ${bn.name}`, () => { orderBattalionMove(bn, b.nodeId); logEvent(side, 4, `${bn.name}: reinforce ${b.name}`, { ceil: 5 }); }, null, 'bn' + b.id);
        break;
      }
    }
  } else if (L === 5) {
    const P = W.planets[PL.planetId];
    for (const th of P.theaters) {
      const B = belief(side, 5); if (!B) break;
      const st = theaterStrength(side, th, B);
      if (st.foe > st.mine * 1.4 && st.foe > 60) {
        const other = P.theaters.filter(x => x !== th).map(x => ({ x, st: theaterStrength(side, x, B) })).filter(o => o.st.mine > o.st.foe * 1.6).sort((p, q) => (q.st.mine - q.st.foe) - (p.st.mine - p.st.foe))[0];
        const bn = other && bnsOnPlanet(P.id, side).find(b => b.status === 'idle' && !b.move && b.nodeId && W.nodes[b.nodeId].theaterId === other.x && !isLastGuard(b));
        if (bn) { downRequest(side, 5, `${theaterGen(side, th).name} (${W.theaters[th].name}) is outnumbered and asks for the ${bn.name} from the ${W.theaters[other.x].name}`, () => { bn.theaterAssign = th; bn.assignT = W.t; }, null, 'th' + th); break; }
      }
    }
    if (sideOrbit(P.systemId, side) >= 0.6 && W.systems[P.systemId].orbit.cd[side] <= 0) {
      const b = Object.values(W.battles).find(b => b.status === 'active' && b.planetId === P.id && b.attacker === side && !shieldCovers(b.nodeId, side) && battleInf(b, side) * (side === REP ? 1 : DROID_EQ) < battleInf(b, foe) * (side === REP ? DROID_EQ : 1) * 0.9);
      if (b) downRequest(side, 5, `The attack on ${W.nodes[b.nodeId].name} is stuck — its general asks for orbital fire`, () => orbitalBombard(side, b.nodeId), null, 'orb' + b.id);
    }
  } else if (L === 6 && !PL.captain) {
    const P = W.planets[W.systems[PL.sysId].planetId];
    const req = P && P.bombardReq && P.bombardReq[side];
    if (req && canBombard(PL.sysId, side)) downRequest(side, 6, `The ${side === REP ? 'senior general' : 'Separatist general'} on ${P.name} asks for a bombardment of ${W.nodes[req].name}`, () => { orbitalBombard(side, req); P.bombardReq[side] = null; }, () => { P.bombardReq[side] = null; }, 'bomb' + req);
  } else if (L === 7) {
    for (const sid in W.systems) {
      const foeP = sideOrbitPower(sid, foe), mine = sideOrbitPower(sid, side);
      if (mine > 0 && foeP > mine * 1.3) {
        const spare = liveFleets(side).filter(f => f.loc.sys && f.loc.sys !== sid && sideOrbitPower(f.loc.sys, foe) < (sideOrbitPower(f.loc.sys, side) - fleetPower(f)) * 0.8).sort((a, b) => fleetPower(b) - fleetPower(a))[0];
        if (spare) { downRequest(side, 7, `The admiral over ${W.systems[sid].name} is outgunned and asks for ${spare.name}`, () => sendFleet(spare, sid), null, 'fl' + sid); break; }
      }
    }
  } else if (L === 8 && typeof reinforceAsk === 'function') reinforceAsk(side);
}

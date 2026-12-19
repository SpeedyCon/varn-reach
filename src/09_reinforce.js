// ============================================================================
//  REINFORCEMENTS — no more troops on a timetable. When a world's ground war
//  needs it, its commander asks; the head of state takes the request to the
//  Senate (or the Separatist Parliament and the Banking Clan) and it comes to a
//  vote. The vote decides how many come and how fast. Both sides play by the
//  same rules, so a blockade, sabotage or a bribed delegation can deny them.
// ============================================================================
const REINF = { cd: { REP: 1.0, CIS: 1.0 }, vote: 130, minDay: 1.6 };
const REINF_STANCE = { REP: { loyal: 0.72, core: 0.38, rim: 0.58, ind: 0.68 }, CIS: { tf: 0.58, tu: 0.74, ibc: 0.46, cg: 0.56 } };

// how badly a side needs troops on a world: ratio of ground strength (1 = even)
function groundRatio(side, pid) {
  if (!W.planets[pid]) {
    // a world of a sector on the sector model: its troop counts (and troops in orbit) from the record
    const rec = secRec(sectorOfPlanet(pid)), p = rec && rec.planets.find(x => x.id === pid);
    if (!p) return 1;
    const foe = enemyOf(side), eq = s => s === REP ? 1 : DROID_EQ;
    const orbit = sumOf(rec.fleets.filter(f => !f.destroyed && f.side === side && f.at === pid && !f.move), f => f.troops || 0);
    return ((p.g[side] + orbit) * eq(side)) / (p.g[foe] * eq(foe) + 1);
  }
  const mine = sumOf(bnsOnPlanet(pid, side), bnInf) * (side === REP ? 1 : DROID_EQ) + sumOf(fleetsAt(W.planets[pid].systemId, side), f => f.troops.length) * 300 * (side === REP ? 1 : DROID_EQ);
  const foe = enemyOf(side), theirs = sumOf(bnsOnPlanet(pid, foe), bnInf) * (foe === REP ? 1 : DROID_EQ) + 1;
  return mine / theirs;
}
// (the Senate and the Parliament vote reinforcements for the sector the war is followed in, in full detail;
//  while Varn Reach is on the sector model its budget stands in for them: varnBudgetRate)
function reinfNeed(side) {
  const SH = W.sector.home || { REP: 'mirrin', CIS: 'kelvarek' };
  const target = campaignTarget(side) || (W.sector.front && W.planets[W.sector.front] ? W.sector.front : Object.keys(W.planets)[0]);
  const home = W.planets[SH[side]] ? SH[side] : target;
  let pid = target, r = groundRatio(side, target);
  const rh = groundRatio(side, home), ownHome = worldCtl(home, side);
  if (rh < 0.8 && ownHome < 0.85) { pid = home; r = rh; }
  let inbound;
  if (W.planets[pid]) inbound = sumOf(liveFleets(side).filter(f => f.troops.length && fleetLandTarget(f) === pid), f => f.troops.length);
  else { const rec = secRec('varn'); inbound = rec ? sumOf(rec.fleets.filter(f => f.side === side && f.troops > 0), f => f.troops) / FRONT_TROOPS[side] : 0; }
  return { pid, r, inbound };
}
// a general (AI or player) asks; the AI head of state decides whether to take it to a vote
function reinforceRequest(side, pid, who) {
  const P = W.sides[side].pol; if (!P) return { ok: false, why: 'no government to ask' };
  if (P.reinf) return { ok: false, why: `a reinforcement vote is already on the floor (${fmtDur(P.reinf.vote - W.t)} left)` };
  if (W.t - (P.reinfLast || -1e9) < ((W.flags && W.flags.reinfCd && W.flags.reinfCd[side]) || REINF.cd[side]) * DAY_LEN && who !== 'player-l8') return { ok: false, why: `the ${side === REP ? 'Senate' : 'Parliament'} voted on reinforcements ${fmtAgo(W.t - P.reinfLast)} — too soon to ask again` };
  const r = groundRatio(side, pid);
  const n = (r < 0.5 ? 3 : r < 0.85 ? 2 : 1) + (side === CIS ? 1 : 0);
  const why = r < 0.9 ? `our ground forces on ${worldName(pid)} are outnumbered (${r.toFixed(2)} : 1)` : `to keep up the offensive on ${worldName(pid)}`;
  return { ok: true, why: `the request goes to the ${side === REP ? 'Senate' : 'Separatist Parliament'} for a vote`, apply: () => startReinfVote(side, pid, n, who, why) };
}
function startReinfVote(side, pid, n, who, why) {
  const P = W.sides[side].pol;
  P.reinf = { id: nid(), pid, n, who: who || 'ai', why, t0: W.t, vote: W.t + REINF.vote, gov: null, lobby: {}, speech: false, deny: P.denyNext || 0 };
  P.denyNext = 0;
  const body = side === REP ? 'Senate' : 'Separatist Parliament';
  logEvent(side, 8, `${body}: a request for ${n} battalion${n > 1 ? 's' : ''} for ${worldName(pid)} comes to a vote in ${fmtDur(REINF.vote)} (${why}).`, { ceil: 8, kind: 'major' });
  logEvent(side, 5, `Reinforcements for ${worldName(pid)} requested — the ${body} will vote.`, { ceil: 7, kind: 'info' });
  if (typeof playerHolds === 'function' && playerHolds(side, 8) && typeof toast === 'function') toast(`Reinforcement vote: ${n} battalion${n > 1 ? 's' : ''} for ${worldName(pid)}`);
}
function reinfProjection(side) {
  const S = W.sides[side], P = S.pol, R = P && P.reinf; if (!R) return null;
  const r = groundRatio(side, R.pid);
  const urgency = r < 0.6 ? 0.12 : r < 0.9 ? 0.05 : r > 1.8 ? -0.12 : r > 1.3 ? -0.05 : 0;
  const ownW = worldCtl(R.pid, side);
  const per = BLOCS[side].map((bd, i) => {
    let p = REINF_STANCE[side][bd.id] + urgency;
    if (side === REP && bd.id === 'core') p -= clamp(((typeof warLosses === 'function' ? warLosses(S) : S.stats.infLost) - 1500) / 12000, 0, 0.18);
    if (side === REP && bd.id === 'rim' && R.pid === 'mirrin') p += 0.18;
    if (side === CIS && bd.id === 'ibc') p += S.credits > 400 ? 0.05 : -0.12;
    if (side === CIS && bd.id === 'tf' && R.pid === 'tessaro') p += 0.1;
    if (ownW > 0.85) p -= 0.08;   // "it's won already — why more troops?"
    const lean = (P.blocs[i].sup - 50) / 220;
    if (R.gov === 'yes') p += lean; else if (R.gov === 'no') p -= lean;
    if (R.speech) p += 0.1;
    p += R.lobby[bd.id] || 0;
    p -= R.deny || 0;
    return { id: bd.id, name: bd.name, w: bd.w, p: clamp(p, 0.02, 0.98) };
  });
  return { per, yes: sumOf(per, x => x.w * x.p) };
}
function reinfAction(side, act, arg) {
  const P = W.sides[side].pol, R = P.reinf; if (!R) return 'No reinforcement vote on the floor';
  const cost = { yes: 8, no: 8, speech: 15, lobby: 6 }[act];
  if (P.cap < cost) return `Needs ${cost} political capital`;
  if (act === 'yes' || act === 'no') { if (R.gov === act) return 'Already your position'; R.gov = act; }
  else if (act === 'speech') { if (R.speech) return 'You have already addressed them on this'; if (R.gov !== 'yes') R.gov = 'yes'; R.speech = true; }
  else if (act === 'lobby') { R.lobby[arg] = clamp((R.lobby[arg] || 0) + (R.gov === 'no' ? -0.12 : 0.12), -0.36, 0.36); }
  P.cap -= cost;
  return null;
}
function resolveReinf(side) {
  const S = W.sides[side], P = S.pol, R = P.reinf, pr = reinfProjection(side);
  const yes = pr.yes + gauss() * 0.04;
  const full = yes >= 0.5, part = !full && yes >= 0.42;
  const pct = Math.round(clamp(pr.yes, 0.03, 0.97) * 100);
  const body = side === REP ? 'Senate' : 'Parliament';
  P.reinf = null; P.reinfLast = W.t;
  P.reinfHist = P.reinfHist || []; P.reinfHist.push({ t: W.t, pid: R.pid, n: R.n, pct, res: full ? 'passed' : part ? 'cut down' : 'failed' });
  if (!full && !part) {
    if (R.gov === 'yes') { S.approval -= 3; P.cap = Math.max(0, P.cap - 5); }
    logEvent(side, 8, `${body} vote: reinforcements for ${worldName(R.pid)} FAIL (${pct}% yes).${R.gov === 'yes' ? ' A defeat for the government (−3 approval).' : ''}`, { ceil: 8, kind: 'bad' });
    logEvent(side, 5, `No reinforcements are coming to ${worldName(R.pid)} — the ${body} voted them down.`, { ceil: 7, kind: 'bad' });
    return;
  }
  const n = full ? R.n : Math.max(1, R.n - 1), extra = full ? 0 : 70;
  if (side === REP) { blocShift(REP, 'loyal', 2); blocShift(REP, 'core', -2); } else { blocShift(CIS, 'tu', 2); blocShift(CIS, 'ibc', -2); }
  if (R.gov === 'yes') S.approval += 1;
  logEvent(side, 8, `${body} vote: reinforcements for ${worldName(R.pid)} ${full ? 'PASS' : 'pass CUT DOWN'} (${pct}% yes): ${n} battalion${n > 1 ? 's' : ''} on the way.`, { ceil: 8, kind: 'good' });
  sendReinforcements(side, R.pid, n, extra);
}
function sendReinforcements(side, pid, n, extraDelay) {
  // a world of a sector that is on the sector model: the convoy goes there on that model
  if (!W.planets[pid]) {
    // a world of a sector fought in detail: the convoy is sent from inside that sector
    const sec = sectorOfPlanet(pid);
    if (sec && typeof secLive === 'function' && secLive(sec)) { withSector(sec, () => { if (W.planets[pid]) sendReinforcements(side, pid, n, extraDelay); }); return; }
    const rec = secRec(sec); if (!rec) return;
    const f = mkFrontFleet(rec, side, side === REP ? `Kamino Reinforcement Group ${W.reinfIx = (W.reinfIx || 0) + 1}` : `Foundry Convoy ${W.reinfIxC = (W.reinfIxC || 0) + 1}`, side === REP ? ['venator', 'acclamator', 'acclamator'] : ['munificent', 'recusant', 'recusant'], rec.entry[side]);
    f.troops = n * FRONT_TROOPS[side];
    logEvent(side, 7, `${f.name} sent to the ${sectorName(rec.id)} with ${n} battalion${n > 1 ? 's' : ''}.`, { ceil: 8, kind: 'good', sec: rec.id });
    W.reinfSent = W.reinfSent || { REP: 0, CIS: 0 }; W.reinfSent[side] += n;
    return;
  }
  const E = W.sector.entry[side];
  const ships = side === REP ? (n >= 3 ? ['venator'] : ['arquitens']).concat(Array(Math.ceil(n / 2)).fill('acclamator')) : (n >= 2 ? ['munificent'] : []).concat(Array(n).fill('recusant'));
  const blockade = sideOrbitPower(E.sys, enemyOf(side));
  if (blockade > 20) { const extra = side === REP ? ['venator', 'arquitens'] : ['lucrehulk', 'munificent', 'munificent']; ships.push(...extra.slice(0, blockade > 80 ? 3 : 2)); }
  const name = side === REP ? `Kamino Reinforcement Group ${W.reinfIx = (W.reinfIx || 0) + 1}` : `Foundry Convoy ${W.reinfIxC = (W.reinfIxC || 0) + 1}`;
  const f = mkFleet(side, name, { from: 'entry', to: E.sys, t0: W.t, t1: W.t + E.dur + (extraDelay || 0) }, ships);
  for (let i = 0; i < n; i++) { const bn = mkBattalion(side, null, null, null, side === REP ? 1 : 0.95); if (side === REP && i === 0 && n >= 2) assignJedi(bn); embark(f, bn); }
  f.role = 'battle'; f.reinfFor = pid; f.landAt = pid; f.landAtT = W.t;
  logEvent(side, 7, `${name} inbound via the ${E.name}: ${n} battalion${n > 1 ? 's' : ''} for ${W.planets[pid].name}, ETA ${fmtDur(E.dur + (extraDelay || 0))}.`, { ceil: 8, kind: 'good' });
  W.reinfSent = W.reinfSent || { REP: 0, CIS: 0 }; W.reinfSent[side] += n;
}
// AI commanders ask when the ground war needs it (the player as Jedi General asks with the "More troops" request)
function reinforceAsk(side) {
  const S = W.sides[side], P = S.pol; if (!P || P.reinf || dayOf(W.t) < REINF.minDay) return;
  if (W.t - (P.reinfLast || -1e9) < ((W.flags && W.flags.reinfCd && W.flags.reinfCd[side]) || REINF.cd[side]) * DAY_LEN) return;
  const need = reinfNeed(side);
  if (need.inbound) return;
  const liveN = liveBns(side).length, cap = side === REP ? 16 : 22;
  if (liveN >= cap) return;
  const wants = need.r < 1.0 || (need.r < 1.4 && rand() < 0.15);
  if (!wants) return;
  // the planetary commander's request: to the player if the player is head of state
  if (playerHolds(side, 8)) {
    const res = reinforceRequest(side, need.pid, 'ai');
    if (!res.ok) return;
    downRequest(side, 8, `The ${side === REP ? 'senior general' : 'Separatist general'} on ${W.planets[need.pid].name} asks for reinforcements (${need.r < 0.9 ? 'outnumbered ' + need.r.toFixed(2) + ' : 1' : 'to keep the offensive going'}). Take it to the ${side === REP ? 'Senate' : 'Parliament'}?`, () => res.apply(), null, 'reinf' + need.pid);
    return;
  }
  if (playerHolds(side, 5, need.pid)) return; // the player as Jedi General asks for himself
  const res = reinforceRequest(side, need.pid, 'ai');
  if (res.ok) res.apply();
}
function reinforceTick() {
  for (const side of SIDES) {
    const P = W.sides[side].pol; if (!P) continue;
    if (P.reinf && W.t >= P.reinf.vote) resolveReinf(side);
    if (P.reinf && !playerHolds(side, 8)) {
      // the AI head of state backs its generals and works the floor
      if (!P.reinf.gov && P.cap >= 8) reinfAction(side, 'yes');
      const pr = reinfProjection(side);
      if (pr && P.cap >= 30 && !P.reinf.speech && pr.yes < 0.52 && pr.yes > 0.38) reinfAction(side, 'speech');
      else if (pr && P.cap >= 22 && Math.abs(pr.yes - 0.5) < 0.1) { const sw = pr.per.slice().sort((a, b) => Math.abs(a.p - 0.5) - Math.abs(b.p - 0.5))[0]; if (sw) reinfAction(side, 'lobby', sw.id); }
    }
  }
  if (every('reinfAsk', 30, 1)) for (const side of SIDES) reinforceAsk(side);
}

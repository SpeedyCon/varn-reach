// ============================================================================
//  HEROES — Jedi go where the fighting is, are wounded rather than silently
//  vanishing with their battalion, and every loss is reported. A Jedi killed
//  in the field is replaced by the Council after a while.
// ============================================================================
const JEDI_RIDE = { base: 25, perLeg: 14, wound: DAY_LEN_H(1.5), deadReplace: DAY_LEN_H(3), moveCd: 90, maxReplace: 2 };
function DAY_LEN_H(d) { return d * 480; } // (DAY_LEN is defined later in the build; days → seconds)

function jediList() {
  const out = [];
  for (const k in W.battalions) { const bn = W.battalions[k]; if (bn.destroyed) continue; for (const c of bn.companies) for (const g of c.groups) if (GK[g.kind].hero && g.strength >= 0.5) out.push({ g, bn, co: c }); }
  return out;
}
const HERO_WORD = { REP: 'Jedi', CIS: 'Sith' };
function jediStatus(name) {
  const j = jediList().find(x => x.g.name === name); if (j) return { where: 'field', g: j.g, bn: j.bn };
  const t = (W.jediTransit || []).find(x => x.g.name === name); if (t) return { where: 'transit', g: t.g, eta: t.at - W.t, to: t.toBattle };
  const w = (W.jediWounded || []).find(x => x.g.name === name); if (w) return { where: 'wounded', g: w.g, back: w.until - W.t };
  return null;
}
function detachGroup(g) {
  const bn = W.battalions[g.bnId]; if (!bn) return;
  for (const c of bn.companies) { const i = c.groups.indexOf(g); if (i >= 0) c.groups.splice(i, 1); }
  const hb = hotBattle();
  if (hb && hb.tac && hb.tac.groups.has(g.id)) { const tg = hb.tac.groups.get(g.id); for (const u of tg.members) if (u.st === ST_ALIVE) u.st = ST_GONE; tg.co.groups = tg.co.groups.filter(x => x !== tg); hb.tac.groups.delete(g.id); hb.tac.units = hb.tac.units.filter(u => u.g !== tg); }
}
function attachGroup(g, bn) {
  const co = bn.companies.find(c => !c.armor) || bn.companies[0];
  g.bnId = bn.id; g.coId = co.id; g.offmap = false; co.groups.push(g);
  if (typeof PL !== 'undefined' && PL.grpId === g.id) { PL.bnId = bn.id; PL.coId = co.id; PL.planetId = bn.planetId || PL.planetId; }
  const b = bn.nodeId && W.nodes[bn.nodeId].battleId && W.battles[W.nodes[bn.nodeId].battleId];
  if (b && b.hot && b.tac && bn.status === 'battle') tacSpawnGroup(b.tac, co, g);
}
// which fight a Jedi on this planet should join: the player's, else the one that needs him most
function jediTargetBattle(pid, side) {
  const act = Object.values(W.battles).filter(b => b.status === 'active' && !b.abstractOnly && b.planetId === pid && battleBns(b, side).length);
  if (!act.length) return null;
  const pb = typeof playerBattleId === 'function' && !PL.observer && PL.side === side ? playerBattleId() : null;
  const mine = act.find(b => b.id === pb); if (mine) return mine;
  let best = null, bs = -1e9;
  for (const b of act) {
    const ours = battleInf(b, side) * (side === REP ? 1 : DROID_EQ), theirs = battleInf(b, enemyOf(side)) * (side === REP ? DROID_EQ : 1);
    const hasJedi = battleBns(b, side).some(bn => allGroups(bn).some(g => GK[g.kind].hero && g.strength >= 0.5)) || (W.jediTransit || []).some(t => t.toBattle === b.id && t.g.side === side);
    const sc = ours + theirs * 0.5 - Math.abs(ours - theirs * 1.1) * 0.6 - (hasJedi ? 500 : 0) + W.nodes[b.nodeId].value * 60;
    if (sc > bs) { bs = sc; best = b; }
  }
  return best;
}
function rideToFront(g, b, why) {
  const bn = W.battalions[g.bnId]; if (!bn || !b) return false;
  const from = bn.nodeId || (bn.move && bn.move.to);
  const path = from ? findPath(from, b.nodeId) : null;
  const t = JEDI_RIDE.base + JEDI_RIDE.perLeg * (path ? path.length : 3);
  detachGroup(g);
  W.jediTransit = W.jediTransit || [];
  W.jediTransit.push({ g, toBattle: b.id, planetId: b.planetId, at: W.t + t, from: bn.name });
  g.lastRide = W.t;
  logEvent(g.side, 4, `${g.name} leaves the ${bn.name} for ${b.name}${why ? ' (' + why + ')' : ''} — arrives in ${fmtDur(t)}.`, { ceil: 6, kind: 'info' });
  return true;
}
function woundJedi(g, where, why, days) {
  detachGroup(g);
  W.jediWounded = W.jediWounded || [];
  const until = W.t + DAY_LEN_H(days || 1);
  g.hurt = 0; W.jediWoundCount = (W.jediWoundCount || 0) + 1;
  W.jediWounded.push({ g, until, planetId: where, why });
  logEvent(g.side, 3, `${g.name} is badly wounded (${why}) and evacuated. Out of action until ${fmtDate(until)}.`, { ceil: 8, kind: 'major' });
  logEvent(enemyOf(g.side), 3, `${g.side === REP ? 'A Jedi' : 'A Sith'} has been wounded and evacuated (${why}).`, { ceil: 6, kind: 'good' });
  if (PL.jedi && PL.grpId === g.id && typeof toast === 'function') toast(`${g.name} is wounded — back on ${fmtDate(until)}`, 'bad');
}
function jediKilled(name, where, side) {
  side = side || REP;
  W.fallen = W.fallen || [];
  W.fallen.push({ name, t: W.t, where, side });
  // a hero's death is a blow felt across the sector: at home, and in every battalion on that world
  const ap = side === REP ? 6 : 5;
  W.sides[side].approval = clamp(W.sides[side].approval - ap, 0, 100);
  W.sides[enemyOf(side)].approval = clamp(W.sides[enemyOf(side)].approval + 2, 0, 100);
  const b = Object.values(W.battles).find(x => x.name === where), pid = b ? b.planetId : null;
  for (const bn of liveBns(side)) if (!pid || bn.planetId === pid) for (const g of allGroups(bn)) if (!GK[g.kind].veh) g.morale = Math.max(0.15, g.morale - 0.15);
  logEvent(side, 1, `${name} has fallen${where ? ' at ' + where.replace('Battle of ', '') : ''}. Morale on ${pid ? W.planets[pid].name : 'the front'} is shaken. (−${ap} ${side === REP ? 'approval' : 'confidence'})`, { ceil: 8, kind: 'major' });
  logEvent(enemyOf(side), 1, `${side === REP ? 'A Jedi' : 'A Sith'} has been killed${where ? ' at ' + where.replace('Battle of ', '') : ''}!`, { ceil: 8, kind: 'good' });
  // a replacement comes, slowly, and only so many times
  W.heroReplaced = W.heroReplaced || { REP: 0, CIS: 0 };
  if (W.heroReplaced[side] < JEDI_RIDE.maxReplace) {
    W.heroReplaced[side]++;
    W.jediDue = W.jediDue || [];
    W.jediDue.push({ at: W.t + JEDI_RIDE.deadReplace, replacing: name, side });
  } else logEvent(side, 7, `${side === REP ? 'The Jedi Council has no one left to send' : 'No more Sith will come'} to replace ${name}.`, { ceil: 8, kind: 'bad' });
}
// a battalion led by a hero fights harder and holds together better
function heroMul(bn) { if (!bn) return 1; for (const c of bn.companies) for (const g of c.groups) if (GK[g.kind].hero && g.strength >= 0.5) return 1.12; return 1; }
function newJediGroup(side) {
  side = side || REP;
  const ix = side === REP ? (W.jediIx = (W.jediIx || 0) + 1) - 1 : (W.acoIx = (W.acoIx || 0) + 1) - 1;
  const names = side === REP ? JEDI_NAMES : ACOLYTE_NAMES;
  return { id: nid(), kind: heroKindOf(side), side, coId: null, bnId: null, name: names[ix % names.length], strength: 1, max: 1, morale: 0.85, hpFrac: 1, offmap: false, order: null };
}
// a battalion is destroyed: its Jedi is wounded, not lost without a word
function rescueJedi(bn, why) {
  for (const c of bn.companies) for (const g of c.groups.slice()) if (GK[g.kind].hero && g.strength >= 0.5) woundJedi(g, bn.planetId, why || 'the ' + bn.name + ' was destroyed', 1);
}
// statistical fights wear a Jedi down instead of dissolving him like a squad
function jediAbstractHit(b, g, dmg) {
  g.hurt = (g.hurt || 0) + dmg / 650 * 0.35;
  if (g.hurt < 1) return;
  const bn = W.battalions[g.bnId];
  if (rand() < 0.45) { detachGroup(g); g.strength = 0; jediKilled(g.name, b.name, g.side); }
  else woundJedi(g, b.planetId, 'cut down at ' + b.name.replace('Battle of ', ''), 1);
}

function heroesTick(dt) {
  if (!W.jediTransit) W.jediTransit = [];
  if (!W.jediWounded) W.jediWounded = [];
  // Jedi cut down in a watched battle and dragged clear
  for (const pw of (W.pendingWound || []).splice(0)) { const g = findGroup(pw.id); if (g) woundJedi(g, pw.where || W.battalions[g.bnId] && W.battalions[g.bnId].planetId, pw.why, 1.5); }
  // arrivals
  for (let i = W.jediTransit.length - 1; i >= 0; i--) {
    const T = W.jediTransit[i]; if (W.t < T.at) continue;
    W.jediTransit.splice(i, 1);
    const hs = T.g.side;
    let b = W.battles[T.toBattle];
    if (!b || b.status !== 'active' || !battleBns(b, hs).length) b = jediTargetBattle(T.planetId, hs);
    let bn = b ? battleBns(b, hs).sort((x, y) => bnInf(y) - bnInf(x))[0] : null;
    if (!bn) bn = bnsOnPlanet(T.planetId, hs).filter(x => x.nodeId).sort((x, y) => bnInf(y) - bnInf(x))[0];
    if (!bn) bn = liveBns(hs).filter(x => x.nodeId).sort((x, y) => bnInf(y) - bnInf(x))[0];
    if (!bn) { W.jediWounded.push({ g: T.g, until: W.t + 60, planetId: T.planetId, why: 'waiting for a unit to join' }); continue; }
    attachGroup(T.g, bn);
    logEvent(hs, 3, `${T.g.name} arrives ${b && bn.status === 'battle' ? 'at ' + b.name : 'with the ' + bn.name}.`, { ceil: 6, kind: 'good' });
  }
  // recoveries and replacements
  for (let i = W.jediWounded.length - 1; i >= 0; i--) {
    const w = W.jediWounded[i]; if (W.t < w.until) continue;
    const hs = w.g.side || REP;
    let bn = bnsOnPlanet(w.planetId, hs).filter(x => x.nodeId).sort((x, y) => bnInf(y) - bnInf(x))[0] || liveBns(hs).filter(x => x.nodeId).sort((x, y) => bnInf(y) - bnInf(x))[0];
    if (!bn) { w.until = W.t + 60; continue; }
    W.jediWounded.splice(i, 1);
    w.g.strength = 1; w.g.hurt = 0;
    attachGroup(w.g, bn);
    logEvent(hs, 3, `${w.g.name} is back on duty with the ${bn.name}.`, { ceil: 8, kind: 'good' });
  }
  W.jediDue = W.jediDue || [];
  for (let i = W.jediDue.length - 1; i >= 0; i--) {
    const d = W.jediDue[i]; if (W.t < d.at) continue;
    const hs = d.side || REP;
    const bn = liveBns(hs).filter(x => x.nodeId && !allGroups(x).some(g => GK[g.kind].hero)).sort((x, y) => bnInf(y) - bnInf(x))[0];
    if (!bn) { d.at = W.t + 120; continue; }
    W.jediDue.splice(i, 1);
    const g = newJediGroup(hs); attachGroup(g, bn);
    logEvent(hs, 8, `${hs === REP ? 'The Jedi Council' : 'The Separatist Council'} sends ${g.name} to Varn Reach to replace ${d.replacing}. Joins the ${bn.name} on ${W.planets[bn.planetId].name}.`, { ceil: 8, kind: 'good' });
  }
  // Jedi idling behind the lines ride to the fight on their world
  if (!(W.flags && W.flags.noRide)) for (const { g, bn } of jediList()) {
    if (g.hurt > 0 && bn.status !== 'battle') g.hurt = Math.max(0, g.hurt - dt / DAY_LEN_H(0.5));
    if (bn.status === 'battle' || bn.status === 'embarked' || !bn.planetId) continue;
    if (W.t - (g.lastRide || -1e9) < JEDI_RIDE.moveCd) continue;
    const isPlayer = PL.started && !PL.observer && PL.jedi && PL.grpId === g.id && !PL.delegate;
    if (isPlayer && !PL.jediAutoRide) continue; // the player decides when to ride
    const b = jediTargetBattle(bn.planetId, g.side);
    if (b) rideToFront(g, b, 'the fighting is there');
  }
}
// a single group joins a hot battle from its side's edge (Jedi arriving, a returning squad)
function tacSpawnGroup(tac, co, g) {
  let tco = tac.cos.get(co.id);
  const bn = W.battalions[co.bnId];
  if (!tco) { tco = { id: co.id, ac: co, side: bn.side, bn, groups: [], plan: null, aiT: rand() * 3 }; tac.cos.set(co.id, tco); }
  const tg = { id: g.id, ag: g, kind: g.kind, side: bn.side, co: tco, members: [], ftOrd: [], order: null, aiT: rand(), bound: null, offmap: false, leaving: false, rally: null, scale: 1 };
  tco.groups.push(tg); tac.groups.set(g.id, tg);
  const lane = co.lane || 1, p = tac.b.lanes[lane].p;
  const u = clamp(bn.side === REP ? p - 0.1 : p + 0.1, 0.03, 0.97);
  spawnGroupUnits(tac, tg, { x: laneCX(lane) + rrange(-6, 6), y: uToY(u) }, null);
  tco.plan = null;
  return tg;
}

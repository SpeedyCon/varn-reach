// ============================================================================
//  04_infil.js — infiltrators and turncoats.
//   · Infiltrators: commando droids in clone armour slip in behind the Republic's line and walk toward something
//     worth wrecking (the command post, a mortar pit, an officer). Clones take them for their own until one gets
//     too close a look, a scout spots something off, or the droids open fire. Then it's a knife fight.
//   · Turncoats: where the Republic holds a droid foundry, its engineers reprogram captured B1s, and a squad of
//     them, painted blue, fights for the Republic in every battle on that world.
// ============================================================================
const INFIL = { chance: 0.3 };
// a group that lives only in this battle (no counterpart in the war outside it)
function tacOnlyGroup(tac, id, kind, side, co, name, bnId) {
  const K = GK[kind];
  const ag = { id, kind, name, strength: K.size, max: K.size, morale: 0.8, hpFrac: 0.95, bnId, offmap: false, tacOnly: true };
  const tg = { id, ag, kind, side, co, members: [], ftOrd: [], order: null, aiT: rand(), bound: null, offmap: false, leaving: false, rally: null, scale: 1 };
  tac.groups.set(id, tg);
  return tg;
}
function tacSpawnInfiltrators(tac) {
  const b = tac.b; if (b.infilDone) return;
  const cisBn = battleBns(b, CIS)[0], repN = battleBns(b, REP).length;
  if (!cisBn || !repN) return;
  if (b.infil === undefined) b.infil = rand() < INFIL.chance;
  if (!b.infil) return;
  b.infilDone = true;
  const co = [...tac.cos.values()].find(c => c.side === CIS); if (!co) return;
  const left = rand() < 0.5, lane = left ? 0 : 2, p = b.lanes[lane].p;
  const tg = tacOnlyGroup(tac, 'infil' + b.id, 'infil_team', CIS, co, 'Infiltrator Team', cisBn.id);
  tg.infil = { disg: true, tgt: null, charge: null, revealT: -1, armed: 1 };
  const x = left ? 3 : MW - 4, y = uToY(clamp(p - 0.22, 0.03, 0.6));
  spawnGroupUnits(tac, tg, { x, y }, null);
  for (const u of tg.members) { u.disg = true; u.nm = 'CT-' + (1000 + ((rand() * 8999) | 0)); u.hp = u.maxHp; }
  tg.order = { type: 'infil', x, y, t: tac.t, src: 'ai' };
}
// which of the Republic's things is worth the trip: the command post, then a mortar pit, then an officer
function infilPick(tac) {
  const cp = tac.cps.find(c => c.st === ST_ALIVE); if (cp) return cp;
  const m = mortarsOf(tac, REP)[0]; if (m) return m;
  return tac.units.find(u => u.side === REP && u.st === ST_ALIVE && (u.k === 'cloneCmdr' || u.k === 'jedi')) || null;
}
function infilAI(tac, tg) {
  const I = tg.infil, alive = tg.members.filter(u => u.st === ST_ALIVE); if (!alive.length) return;
  if (!I.tgt || I.tgt.st !== ST_ALIVE) I.tgt = infilPick(tac);
  const T = I.tgt;
  const cx = sumOf(alive, u => u.x) / alive.length, cy = sumOf(alive, u => u.y) / alive.length;
  if (!T) { for (let f = 0; f < GK[tg.kind].fts; f++) setFTOrder(tac, tg, f, 'assault', cx, cy + (tg.side === REP ? -10 : 10)); return; }
  const d = Math.hypot(T.x - cx, T.y - cy);
  if (I.disg) {
    // walk in like any squad of clones
    for (let f = 0; f < GK[tg.kind].fts; f++) setFTOrder(tac, tg, f, 'move', T.x + (T.x < cx ? 2 : -2), T.y + (tg.side === REP ? -1 : 1) * 2);
    if (d < 5.5) infilReveal(tac, tg, 'strike');
  } else {
    for (let f = 0; f < GK[tg.kind].fts; f++) setFTOrder(tac, tg, f, 'assault', T.x, T.y);
    // a charge on a command post or a mortar pit: six seconds, then it goes up
    if (T.T.struct && !I.charge && I.armed && alive.some(u => Math.hypot(u.x - T.x, u.y - T.y) < 2.6)) { I.armed = 0; I.charge = { x: T.x, y: T.y, at: tac.t + 6, tgt: T }; }
  }
  if (I.charge && tac.t >= I.charge.at) {
    const C = I.charge; I.charge = null;
    explode(tac, C.x, C.y, 3.2, 260, 1, null, null, null, { side: CIS, atDmg: 2600 });
    if (C.tgt.st === ST_ALIVE && Math.hypot(C.tgt.x - C.x, C.tgt.y - C.y) < 1.5) damageUnit(tac, C.tgt, 2600, true, null);
    for (const s of SIDES) logEvent(s, 2, `${tac.b.name}: infiltrators blew up ${s === REP ? 'our' : 'the enemy\'s'} ${C.tgt.T.name.toLowerCase()}!`, { ceil: 6, kind: s === REP ? 'bad' : 'good' });
    I.tgt = null;
  }
}
// once a second: does anyone see through the disguise?
function infilTick(tac) {
  for (const tg of tac.groups.values()) {
    const I = tg.infil; if (!I || !I.disg) continue;
    for (const u of tg.members) {
      if (u.st !== ST_ALIVE) continue;
      if (tac.t - u.hitT < 1.5) { infilReveal(tac, tg, 'hit'); break; }
      let p = 0;
      for (const v of unitsNear(tac, REP, u.x, u.y, 9, [])) {
        const d = Math.hypot(v.x - u.x, v.y - u.y);
        if (v.T.spotter && d < 9) p += 0.22;
        else if (v.pc && pcControlled() && d < 3.5) p += 0.35;
        else if (d < 2.5) p += 0.05;
      }
      if (rand() < Math.min(0.6, p)) { infilReveal(tac, tg, 'spotted'); break; }
    }
  }
}
function infilReveal(tac, tg, why) {
  const I = tg.infil; if (!I.disg) return;
  I.disg = false; I.revealT = tac.t;
  { const a0 = tg.members.find(u => u.st === ST_ALIVE); if (a0) highlight(tac, a0.x, a0.y, 5, 'Infiltrators unmasked'); }
  for (const u of tg.members) u.disg = false;
  const a = tg.members.find(u => u.st === ST_ALIVE);
  if (a) for (const v of unitsNear(tac, REP, a.x, a.y, 10, [])) if (v.T.inf) { supUnit(v, 0.4, null, true); v.mor -= 6; }
  const what = why === 'strike' ? 'droids in clone armour have opened fire behind our line' : why === 'hit' ? 'a "clone" took a hit and sparked — infiltrators in our armour, behind our line' : 'our troops have spotted droids in clone armour behind our line';
  logEvent(REP, 2, `${tac.b.name}: infiltrators! ${what}.`, { ceil: 6, kind: 'bad' });
  logEvent(CIS, 2, `${tac.b.name}: the infiltrator team has been ${why === 'strike' ? 'unleashed' : 'discovered'}.`, { ceil: 5, kind: why === 'strike' ? 'good' : 'bad' });
  if (a && typeof chatter === 'function' && typeof V !== 'undefined') { const near = unitsNear(tac, REP, a.x, a.y, 12, [])[0]; if (near) chatter(REP, 'infil', near, tac, true); }
  if (typeof toast === 'function' && typeof hotBattle === 'function' && hotBattle() === tac.b && !PL.observer && PL.side === REP) toast('⚠ Infiltrators! Droids in clone armour behind our line');
}

// ---- turncoats: reprogrammed droids from a captured foundry -----------------------------------------
function foundryHeld(pid) { return Object.values(W.nodes).find(n => n.type === 'foundry' && n.owner === REP && n.planetId === pid) || null; }
function tacSpawnTurncoats(tac) {
  const b = tac.b, F = foundryHeld(b.planetId); if (!F) return;
  const bn = battleBns(b, REP)[0]; if (!bn) return;
  const co = [...tac.cos.values()].find(c => c.side === REP && c.bn === bn); if (!co) return;
  const tg = tacOnlyGroup(tac, 'turn' + b.id, 'turn_squad', REP, co, 'Reprogrammed B1s', bn.id);
  tg.turn = true; co.groups.push(tg);
  const lane = co.ac.lane, p = b.lanes[lane].p;
  spawnGroupUnits(tac, tg, { x: laneCX(lane) + rrange(-10, 10), y: uToY(clamp(p - 0.12, 0.03, 0.9)) }, null);
  // (refitted at the foundry: patched plating and a better targeting routine than they came with)
  for (const u of tg.members) { u.nm = 'B1 unit ' + (100 + ((rand() * 899) | 0)) + ' (reprogrammed)'; u.sig = 1; u.mor = 90; u.maxHp = Math.round(u.maxHp * 1.4); u.hp = u.maxHp; u.specMul = 1.25; }
  if (!b.turnSaid) { b.turnSaid = true; logEvent(REP, 2, `${b.name}: reprogrammed B1s from the captured ${F.name} fight for the Republic here.`, { ceil: 5, kind: 'good' }); logEvent(CIS, 2, `${b.name}: our own B1s, reprogrammed at ${F.name}, are fighting against us.`, { ceil: 5, kind: 'bad' }); }
}

// ============================================================================
//  FLOW — skip to the next action, briefings before a fight and debriefs after,
//  difficulty, tips for every rank, save / load, and the end-of-campaign summary.
// ============================================================================
const FLOW = { track: null, skip: null, history: [], tipIx: 0, cardT: 0, summaryShown: false };

// ---- tips for every rank ----
const TIPS = {
  0: ['Stay in cover: a clone in cover takes far fewer hits, and suppression wears off faster there.', 'Your class has an ability on E — snipers steady their aim, scouts mark targets for everyone, medics get downed men up, jet troopers jump over walls.', 'A sniper is deadly standing still and nearly useless on the move. F finds a firing position that sees the enemy; get there, then stay put.', 'Right-click to sprint to a spot; F finds the best cover nearby.', 'Droids without a signal stand around and miss. Kill the commander droid (yellow mark) first.', 'Thermal detonators (G) clear a droideka shield and anything bunched up behind cover.'],
  acolyte: ['You can block bolts from one direction at a time — crossfire, rockets, gunship fire and artillery get through. Stay away from AT-TEs.', 'Your wounds heal slowly. Fall back behind the droid line before you are cut down: only so many Sith will be sent.', 'Leap (click a clone up to 8 tiles away) to close in, then cut them down.', 'Force lightning (F) arcs into every clone in front of you and pins them down.', 'Deflection stance (G) sends nearly every bolt back — but you move at half speed.'],
  jedi: ['You can block bolts from one direction at a time. Two squads firing from different sides will cut you down — keep the clones around you.', 'Wounds heal slowly and never fully during a battle. Fall back behind the clone line before your health gets low.', 'If a Jedi dies, the army on that world loses heart and the Senate loses faith — and the Council can only send so many replacements.', 'Leap (click an enemy up to 8 tiles away) to close in, then cut them down.', 'Force push (F) when you are surrounded: it throws droids back and drops droideka shields.', 'Deflection stance (G) turns nearly every bolt back at the shooter — but you move at half speed.'],
  1: ['Fireteams in the open take +30% hits. Move from cover to cover.', 'Your grenadier lobs rounds over walls and into trenches — he is how you dig droids out of cover.', 'Hold ground near your downed men: the medic can get some of them back up within half a minute.', 'Stealth troops (ARF scouts, BX droids) are only seen up close. Brush, trenches and smoke hide them better; a shot gives them away.', 'Two fireteams firing from different directions catch the enemy in a crossfire: +30% hits and heavier suppression.', 'High ground adds up to +50% to hit. Take the ridge before you take the bunker.', 'Pinned troopers stop moving. Suppress the enemy that is pinning them before you advance.'],
  2: ['Attack from the flank: fire into the side of a dug-in enemy is 20% more accurate.', 'Keep your AT teams close to the walkers — unescorted armour is easy prey for enemy rockets.', 'LAAT/i gunships can insert a squad behind the enemy line, or pull a shattered one out.', 'A company that loses its sergeants breaks: watch the morale bars.'],
  3: ['Mass on one sector instead of attacking everywhere. A broken-through sector lets you hit its neighbours from the side (+25%).', 'Kill the droid control relay and the droids fight at half strength.', 'Air and orbital strikes are stratagems: a well-timed one wipes out a whole crowd and its tanks, but you wait minutes for the next. Strike troops that are bunched up and standing still — a moving column will be gone when the bombs land.', 'A defender who is clearly stronger in a sector will counterattack — keep a reserve.'],
  4: ['Attacks launch from ground you already hold and supply. Take the stepping stones first.', 'A freshly captured objective has a garrison of 20%: hold it until the battalion has secured it.', 'Battalions resting behind the line get replacements. Rotate worn-out units back.', 'Don\'t feed exhausted battalions into an attack — wait for the operation to gather.'],
  5: ['The main effort gets the reserves. Choose one theater, not all of them.', 'Landing zones near the main effort save days of marching.', 'Ion cannons and shield generators on the ground decide what the fleet can do in orbit.', 'Request orbital bombardment on the fight you most need to win — the fleet can only do it every few minutes.'],
  6: ['Republic ships hit harder at long range; droid brawlers and the control ship want broadsides. Pick your range with the stance.', 'Focus fire (right-click an enemy) on one ship at a time. Kill the control ship and half the vulture droids go dark.', 'Launch bomber strikes when your fighters own the sky — without cover the bombers die.', 'A fleet holding range stays out of reach of enemy ion cannons; one that closes in does not.'],
  cap: ['Power: 4 pips to weapons at long range, 4 to shields when you are the target, 4 to engines to get away.', 'Send damage-control teams to fires first — a fire left burning wrecks the system and eats the hull.', 'Evasive maneuvers need engines and engine power; with the engines shot out you are a sitting duck.', 'Recall your squadrons to rearm when they are worn down, then launch them for the bomber run.'],
  7: ['Gather before you jump: fleets that arrive one by one get destroyed one by one.', 'Transports wait until orbit is safe — escort them in, or keep them back.', 'A fleet that leaves a world exposes it. Watch what the enemy can reach.', 'Orbital superiority (60%+) blocks enemy landings and lets you bombard.'],
  8: ['Approval is the weighted support of the blocs. Keep the big blocs happy, and spend political capital where a vote is close.', 'Back bills you can win: a defeat costs you approval. Amend a bill to make it pass.', 'The budget is a real choice: fleet, army, industry, intelligence and the home front all pay off differently.', 'A strategic directive overrides the AI generals: use it to save a key objective — or to stop a bloodbath.'],
};
TIPS['4g'] = TIPS[4].concat(TIPS[5]);   // (the Republic's general: his theaters and his world)
function tipKey() { if (PL.observer) return null; if (PL.lvl === 0 && PL.jedi) return PL.side === REP ? 'jedi' : 'acolyte'; if (PL.lvl === 6 && PL.captain) return 'cap'; if (topLvl() !== PL.lvl) return '4g'; return PL.lvl; }
function currentTip() { const k = tipKey(); const L = k === null ? null : TIPS[k]; return L ? L[FLOW.tipIx % L.length] : null; }

// ---- difficulty ----
const DIFF = {
  recruit: { name: 'Recruit', me: 1.12, foe: 0.88, prod: 0.85, desc: 'The enemy shoots worse and builds slower.' },
  veteran: { name: 'Veteran', me: 1, foe: 1, prod: 1, desc: 'Even odds — the war as simulated.' },
  legend: { name: 'Legend', me: 0.92, foe: 1.12, prod: 1.15, desc: 'The enemy is sharper and better supplied. Mistakes are punished hard.' },
};
function setDifficulty(key, side) {
  const D = DIFF[key] || DIFF.veteran;
  W.diffKey = key;
  if (!side) { W.diff = null; W.diffProd = null; return; }
  W.diff = { [side]: D.me, [enemyOf(side)]: D.foe };
  W.diffProd = { [side]: 1, [enemyOf(side)]: D.prod };
}

// ---- which fight is "mine" right now ----
function myFightKey() {
  if (PL.observer || !PL.started || PL.delegate) return null;
  if (PL.lvl <= 3) { const id = playerBattleId(); return id ? 'b' + id : null; }
  if (PL.lvl === 6) {
    const sys = PL.captain ? shipSys(PL.shipId) : PL.sysId;
    const E = sys && W.systems[sys].orbit.eng;
    return E ? 's' + sys + ':' + Math.round(E.t0) : null;
  }
  return null;
}
function startTrack(key) {
  const tr = { key, t0: W.t, lvl: PL.lvl, side: PL.side };
  if (key[0] === 'b') {
    const b = W.battles[+key.slice(1)];
    tr.battleId = b.id; tr.name = b.name; tr.l0 = { REP: b.losses.REP, CIS: b.losses.CIS };
    tr.why0 = b.why ? JSON.parse(JSON.stringify(b.why)) : null;
    tr.credit0 = JSON.parse(JSON.stringify(mergeCredit(b)));
    const A = battleAir(b); tr.air0 = JSON.parse(JSON.stringify({ lost: A.lost, aaKilled: A.aaKilled })); tr.supSum = 0; tr.supN = 0;
    tr.pcKills0 = 0;
  } else {
    const sys = key.slice(1).split(':')[0];
    tr.sys = sys; tr.name = `Engagement over ${W.systems[sys].name}`;
    const c = PL.captain && captainShip(); if (c) { tr.ship = c.s.id; tr.shipName = shipLabel(c.s); tr.kills0 = c.s.kills || 0; tr.hull0 = c.s.hull / c.s.maxHull; }
  }
  return tr;
}
function flowTick() {
  if (!UI.started) return;
  const key = myFightKey();
  if (key && (!FLOW.track || FLOW.track.key !== key)) {
    if (FLOW.track) finishTrack(FLOW.track);
    FLOW.track = startTrack(key);
    const fromSkip = !!FLOW.skip;
    if (FLOW.skip) stopSkip(true);
    showBriefing(FLOW.track, fromSkip);
  } else if (!key && FLOW.track) { finishTrack(FLOW.track); FLOW.track = null; }
  if (FLOW.track && FLOW.track.battleId) { const b = W.battles[FLOW.track.battleId]; if (b && b.air && performance.now() - (FLOW.supT || 0) > 1000) { FLOW.supT = performance.now(); FLOW.track.supSum += airSup(b, FLOW.track.side); FLOW.track.supN++; } }
  if (FLOW.skip) skipTick();
  if (!FLOW.summaryShown && W.campaign && (W.campaign.verdict || W.over)) { FLOW.summaryShown = true; setTimeout(() => showSummary(), 600); }
  if (FLOW.cardT && performance.now() > FLOW.cardT) { FLOW.cardT = 0; hideCard(); }
}

// ---- briefings ----
function showBriefing(tr, fromSkip) {
  const side = PL.side, foe = enemyOf(side);
  let h = '';
  if (tr.battleId) {
    const b = W.battles[tr.battleId], node = W.nodes[b.nodeId], P = W.planets[b.planetId];
    const mine = battleInf(b, side), theirs = battleInf(b, foe);
    const est = roundEst(theirs * (1 + gauss() * 0.15));
    const attacking = b.attacker === side;
    const w = W.weather && W.weather[b.planetId] && W.weather[b.planetId].until > W.t ? W.weather[b.planetId] : null;
    const cmd = planetCmd(side, b.planetId);
    h += `<div class="cardh">Briefing — ${esc(b.name)}</div>`;
    h += `<div class="cardb"><b>${attacking ? 'Attack' : 'Defend'} ${esc(node.name)}</b> (${esc(NODE_TYPE_INFO[node.type] || node.type)}). ${attacking ? `The enemy is dug in: fortification ${pct(b.fort)}.` : `Our positions: fortification ${pct(b.fort)}.`}</div>`;
    h += `<div class="cardb">Our strength ~${Math.round(mine)} · enemy estimate ~${est}${side === REP ? ' droids' : ' clones'}. ${est > mine * (side === REP ? 2.6 : 0.5) ? '<b class="bad">Outnumbered — use the terrain.</b>' : ''}</div>`;
    const sup = []; if (canBombard(P.systemId, side)) sup.push('orbital fire available'); if (sideOrbit(P.systemId, side) <= -0.6) sup.push('<b class="bad">the enemy holds orbit</b>');
    if (side === CIS) sup.push(`command signal ${b.sig >= 0.5 ? 'strong' : b.sig >= 0.25 ? 'weak' : 'LOST'}`);
    if (w) sup.push(`<b>${esc(w.kind)}</b>: all fire −${Math.round((1 - w.mul) * 100)}%`);
    if (cmd) sup.push(`${esc(cmd.name)} commands (${cmd.traits.map(t => TRAITS[t].name.toLowerCase()).join(', ')})`);
    { const fc = forecastFor(b.planetId, DAY_LEN / 3)[0], wn = weatherNow(b.planetId); if (!w && fc) sup.push(`forecast: <b>${esc(fc.kind.toLowerCase())}</b> likely (${Math.round(fc.p * 100)}%) in ${fmtDur(fc.start - W.t)}`); }
    { const A = battleAir(b), s = airSup(b, side), aa = battleAA(b, foe); sup.push(`sky: ${s > 0.3 ? '<b class="up">ours</b>' : s < -0.3 ? '<b class="bad">theirs</b>' : 'contested'} (fighters ${A[side].ftr.toFixed(0)} vs ${A[foe].ftr.toFixed(0)})${aa ? ` · <b>${aa} enemy anti-air emplacement${aa > 1 ? 's' : ''}</b>` : ''}`); }
    if (sup.length) h += `<div class="cardb small">${sup.join(' · ')}</div>`;
  } else {
    const S = W.systems[tr.sys], E = S.orbit.eng, T = SPACE_TERRAIN[tr.sys];
    const mine = sumOf(fleetsAt(tr.sys, side), fleetPower), theirs = sumOf(fleetsAt(tr.sys, foe), fleetPower);
    h += `<div class="cardh">Briefing — ${esc(tr.name)}</div>`;
    h += `<div class="cardb">Fleet strength: ours ${Math.round(mine)} vs theirs ~${Math.round(theirs * (1 + gauss() * 0.1))}. The fight opens at <b>${PHASE_NAME[E.phase].toLowerCase()}</b>.${E.ambush ? ` <b class="${E.ambush === side ? 'up' : 'bad'}">${E.ambush === side ? 'We are springing an ambush!' : 'It is an ambush!'}</b>` : ''}</div>`;
    const defs = (W.planets[S.planetId].nodes || []).filter(id => ORBITAL_DEF[id] && W.nodes[id].owner).map(id => `${W.nodes[id].name}: ${DEF_NAME[ORBITAL_DEF[id]].toLowerCase()} (${W.nodes[id].owner === side ? 'ours' : '<b class="bad">theirs</b>'})`);
    if (T || defs.length) h += `<div class="cardb small">${T ? esc(T.tip) : ''}${defs.length ? '<br>' + defs.join(' · ') : ''}</div>`;
    if (tr.ship) h += `<div class="cardb">Your ship: <b>${esc(tr.shipName)}</b>. ${esc(admiralOrderFor(captainShip().f) || '')}</div>`;
  }
  const tip = currentTip(); if (tip) h += `<div class="cardb tipline">Tip: ${esc(tip)}</div>`;
  h += `<div class="cardbtns"><button class="act" data-act="card-close">${fromSkip ? 'Begin' : 'Got it'}</button></div>`;
  showCard(h, 'brief', fromSkip ? 0 : 16000);
  if (fromSkip) setSpeed(0);
}

// ---- debriefs ----
function finishTrack(tr) {
  // (a fight in a sector that is no longer followed in detail: nothing to debrief from here)
  if (tr.battleId && !W.battles[tr.battleId]) return;
  const side = tr.side, foe = enemyOf(side);
  const rec = { t: W.t, name: tr.name, kind: tr.battleId ? 'ground' : 'space', lvl: tr.lvl, notes: [], good: [], bad: [] };
  if (tr.battleId) {
    const b = W.battles[tr.battleId];
    const hb = b.tac ? b.tac : null;
    rec.result = b.status === 'over' ? (b.winner === side ? 'Victory' : 'Defeat') : 'You left the fight';
    rec.reason = b.reason || '';
    rec.myLoss = Math.round(b.losses[side] - tr.l0[side]); rec.foeLoss = Math.round(b.losses[foe] - tr.l0[foe]);
    rec.dur = W.t - tr.t0;
    // why hits landed: what we did to them, and what they did to us
    const why = { REP: whyZero(), CIS: whyZero() };
    const add = src => { if (!src) return; for (const s of SIDES) for (const k in src[s]) why[s][k] += src[s][k]; };
    add(b.why); if (hb) add(hb.why);
    if (tr.why0) for (const s of SIDES) for (const k in tr.why0[s]) why[s][k] -= tr.why0[s][k];
    const us = why[foe], them = why[side];   // hits we landed on them / hits they landed on us
    const share = (w, k) => w.n > 10 ? w[k] / w.n : 0;
    if (share(us, 'flank') > 0.12) rec.good.push(`Flanking fire: ${Math.round(share(us, 'flank') * 100)}% of our hits came from the side (+20% to hit).`);
    if (share(us, 'cross') > 0.15) rec.good.push(`Crossfire: ${Math.round(share(us, 'cross') * 100)}% of our hits came from two directions at once (+30%).`);
    if (share(us, 'high') > 0.2) rec.good.push(`High ground: ${Math.round(share(us, 'high') * 100)}% of our hits were fired from above.`);
    if (share(us, 'open') > 0.25) rec.good.push(`We caught them in the open: ${Math.round(share(us, 'open') * 100)}% of our hits.`);
    if (share(us, 'armor') > 0.1) rec.good.push('Our AT teams punished their unescorted armour.');
    if (share(them, 'open') > 0.25) rec.bad.push(`Our troops were caught in the open: ${Math.round(share(them, 'open') * 100)}% of the hits we took (+30% for them).`);
    if (share(them, 'flank') > 0.15) rec.bad.push(`We were flanked: ${Math.round(share(them, 'flank') * 100)}% of the hits we took came from the side.`);
    if (share(them, 'cross') > 0.15) rec.bad.push('They caught us in a crossfire.');
    if (share(them, 'high') > 0.25) rec.bad.push('They held the high ground.');
    if (share(them, 'armor') > 0.1) rec.bad.push('Our armour advanced without infantry cover and paid for it.');
    if (share(them, 'cover') > 0.5 && rec.result !== 'Victory') rec.bad.push('Most of their fire hit us in cover — we were simply outgunned. Bring more, or bring artillery.');
    const ratio = rec.foeLoss / Math.max(1, rec.myLoss), par = side === REP ? 2 : 0.5;
    if (rec.result === 'Victory' && ratio >= par * 1.3) rec.good.push('Decisive: the exchange went heavily in our favour.');
    if (rec.result === 'Defeat' && ratio < par * 0.7) rec.bad.push('A costly defeat: the exchange went badly against us.');
    if (b.deflected) rec.notes.push(`Bolts deflected by Jedi: ${b.deflected + (hb ? hb.stats.deflected || 0 : 0)}.`);
    // fire support and the air war
    const C = mergeCredit(b), C0 = tr.credit0 || { REP: {}, CIS: {} };
    const sup = s => { const o = {}; for (const k in C[s]) o[k] = (C[s][k] || 0) - ((C0[s] && C0[s][k]) || 0); return o; };
    const mine = sup(side), theirs = sup(foe), nm = { arty: 'artillery', air: 'air strikes', orbital: 'orbital fire', ion: 'ion fire' };
    const ours = Object.entries(mine).filter(([, v]) => v > 0), tot = sumOf(ours, x => x[1]);
    if (tot) (tot >= Math.max(12, rec.foeLoss * 0.12) ? rec.good : rec.notes).push(`Fire support: ${ours.map(([k, v]) => `${nm[k] || k} ${v}`).join(', ')} kills.`);
    const theirsT = sumOf(Object.values(theirs)); if (theirsT >= Math.max(12, rec.myLoss * 0.15)) rec.bad.push(`Enemy fire support hurt us: ${Object.entries(theirs).filter(([, v]) => v > 0).map(([k, v]) => `${nm[k] || k} ${v}`).join(', ')} of our troops.`);
    const A = battleAir(b), A0 = tr.air0 || { lost: { REP: { ftr: 0, atk: 0 }, CIS: { ftr: 0, atk: 0 } }, aaKilled: { REP: 0, CIS: 0 } };
    const aaK = A.aaKilled[side] - A0.aaKilled[side], lostAtk = A.lost[side].atk - A0.lost[side].atk, lostF = A.lost[side].ftr - A0.lost[side].ftr, theirF = A.lost[foe].ftr + A.lost[foe].atk - A0.lost[foe].ftr - A0.lost[foe].atk;
    if (aaK > 0) rec.good.push(`We knocked out ${aaK} anti-air emplacement${aaK > 1 ? 's' : ''} and opened the sky.`);
    const avgSup = tr.supN ? tr.supSum / tr.supN : airSup(b, side);
    if (avgSup > 0.35) rec.good.push('We owned the sky: our aircraft flew freely over the battle.');
    else if (avgSup < -0.35) rec.bad.push(`The enemy owned the sky${side === REP ? ' — more fighters come down from the carriers when we hold orbit' : ''}.`);
    if (lostAtk + lostF >= 0.8 || theirF >= 0.8) rec.notes.push(`Air war: we lost ${(lostAtk + lostF).toFixed(1)} aircraft, they lost ${theirF.toFixed(1)}.`);
    if (tr.lvl === 0 && PLC.ref) {
      const bk = b.pcKills !== undefined ? b.pcKills : PLC.bkB === b.id ? PLC.bk || 0 : 0, C = pcCareer();
      (bk >= 4 ? rec.good : rec.notes).push(`You: ${bk} kill${bk === 1 ? '' : 's'} this battle (${C.kills} in the war, best ${C.best} in one battle), ${PLC.hits} hits from ${PLC.shots} shots.`);
      if (b.pcVet) rec.good.push(b.pcVet);
      if (b.pcMedals && b.pcMedals.length) rec.good.push(`Your medal${b.pcMedals.length > 1 ? 's' : ''}: ${b.pcMedals.join(', ')}.`);
    }
    // ambushes, mines, the wounded and the medals
    if (b.ambush) (b.ambush.side === side ? rec.good : rec.bad).push(b.ambush.side === side ? 'They walked into our ambush without scouting — we hit first and hardest.' : 'We attacked blind and ran into an ambush. Scout first (Engineers & scouts at the theater level), or let a battalion watch the position for a minute.');
    if (b.status === 'over' && b.winner === side && b.woundedBack) rec.good.push(`We hold the field: about ${Math.round(b.woundedBack)} ${side === REP ? 'wounded troopers will return to duty' : 'damaged droids will be repaired'}.`);
    else if (b.status === 'over' && b.winner !== side && b.losses[side] > 20) rec.bad.push(`We lost the field — our ${side === REP ? 'wounded were left behind' : 'damaged droids were left behind'}.`);
    if (b.medals && b.medals.length && side === REP) rec.notes.push('Medals: ' + b.medals.slice(0, 6).join('; ') + (b.medals.length > 6 ? ` and ${b.medals.length - 6} more` : '') + '.');
    const cutBns = battleBns(b, side).filter(x => !x.supplied); if (cutBns.length) rec.bad.push(`${cutBns.map(x => x.name).join(', ')} fought cut off from supply: slower fire${side === REP ? ', shaky morale' : ''}.`);
    rec.medal = rec.result === 'Victory' && rec.good.length >= 2 ? (side === REP ? 'Commendation: Republic Star' : 'Commendation: Council Merit') : rec.result === 'Victory' && rec.bad.length === 0 ? 'Commendation: mentioned in dispatches' : null;
    // veterans: battalions that win (and that fought hard) get better
    if (b.status === 'over' && b.winner === side) for (const bn of battleBns(b, side).concat(bnsAt(b.nodeId, side))) if (bn && !bn.destroyed && (bn.vet || 0) < 3 && rand() < 0.5) { bn.vet = (bn.vet || 0) + 1; rec.notes.push(`${bn.name} gains experience (veteran ${bn.vet}).`); break; }
  } else {
    const L = (W.spaceLog || []).slice().reverse().find(r => r.sys === tr.sys && r.t1 >= tr.t0 - 1);
    rec.dur = W.t - tr.t0;
    if (L) {
      rec.result = L.winner === side ? 'Victory' : L.winner === foe ? 'Defeat' : 'Disengaged';
      rec.myLoss = L.lost[side].length; rec.foeLoss = L.lost[foe].length;
      if (L.lost[foe].length) rec.notes.push(`Enemy ships destroyed: ${L.lost[foe].join(', ')}.`);
      if (L.lost[side].length) rec.notes.push(`Our losses: ${L.lost[side].join(', ')}.`);
      rec.notes.push(`Squadrons lost: ours ${L.ftrLost[side].toFixed(1)}, theirs ${L.ftrLost[foe].toFixed(1)}. Ion cannon hits: ours ${L.ion[side]}, theirs ${L.ion[foe]}.`);
      for (const n of L.notes) (n.side === side ? (n.good ? rec.good : rec.bad) : (n.good ? rec.bad : rec.good)).push(n.text + '.');
      if (L.strikes[side]) rec.notes.push(`Bomber strikes launched: ${L.strikes[side]}.`);
    } else rec.result = 'You left the fight';
    if (tr.ship) {
      const c = findShip(tr.ship);
      const kills = c ? (c.s.kills || 0) - tr.kills0 : 0;
      if (c) rec.notes.push(`${tr.shipName}: hull ${pct(c.s.hull / c.s.maxHull)} (was ${pct(tr.hull0)}), ${kills} kill${kills === 1 ? '' : 's'}.`);
      else rec.bad.push(`${tr.shipName} was lost.`);
      if (kills >= 2) rec.medal = 'Commendation: ship of the line';
    }
  }
  FLOW.history.push(rec);
  if (FLOW.history.length > 80) FLOW.history.shift();
  showDebrief(rec);
}
function showDebrief(rec) {
  let h = `<div class="cardh">Debrief — ${esc(rec.name)}</div>`;
  h += `<div class="cardb"><b class="${rec.result === 'Victory' ? 'up' : rec.result === 'Defeat' ? 'bad' : ''}">${esc(rec.result)}</b>${rec.reason ? ' — ' + esc(rec.reason) : ''} · ${fmtDur(rec.dur || 0)}${rec.myLoss !== undefined ? ` · losses: ours ${rec.myLoss}, theirs ${rec.foeLoss}${rec.kind === 'space' ? ' ships' : ''}` : ''}</div>`;
  if (rec.medal) h += `<div class="cardb medal">★ ${esc(rec.medal)}</div>`;
  if (rec.good.length) h += `<div class="cardb"><b class="up">What worked</b><ul>${rec.good.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
  if (rec.bad.length) h += `<div class="cardb"><b class="bad">What cost us</b><ul>${rec.bad.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
  if (rec.notes.length) h += `<div class="cardb small">${rec.notes.map(esc).join('<br>')}</div>`;
  const reel = typeof REEL !== 'undefined' && REEL.clips.length && REEL.name === rec.name;
  h += `<div class="cardbtns">${btn('card-close', 'Continue')}${reel ? btn('reel-open', `Watch the highlights (${REEL.clips.length})`) : ''}${typeof startSkip === 'function' && myFightKey() === null ? btn('skip-action', 'Skip to next action') : ''}</div>`;
  showCard(h, 'debrief', 30000);
}
function mergeCredit(b) { const C = { REP: {}, CIS: {} }; for (const src of [b.credit, b.tac && b.tac.credit]) if (src) for (const s of SIDES) for (const k in src[s]) C[s][k] = (C[s][k] || 0) + src[s][k]; return C; }
function showCard(h, kind, ms) { if ((kind === 'brief' || kind === 'debrief') && typeof TUT !== 'undefined' && TUT.on) return; const el = $('card'); el.innerHTML = h; el.className = 'show ' + kind; FLOW.cardT = ms ? performance.now() + ms : 0; }
function hideCard() { const el = $('card'); el.className = ''; }

// ---- skip to the next action ----
function canSkip() { return UI.started && !PL.observer && !FLOW.skip && myFightKey() === null; }
function startSkip() {
  if (!canSkip()) { toast(myFightKey() ? 'You are in a fight right now' : 'Nothing to skip'); return; }
  FLOW.skip = { t0: W.t, view: V.level, evN: W.events.length };
  // fast-forward from the planetary view (no battle is simulated in detail there)
  if (V.scene === 'iso') gotoLevel(PL.lvl >= 6 ? PL.lvl : 5);
  UI.speed = 30; uiDirty();
  toast('Skipping to the next action…');
}
function skipEventHit() {
  // at the strategic ranks "the next action" is the next big report at your level
  if (PL.lvl <= 3 || PL.lvl === 6) return false;
  for (let i = FLOW.skip.evN; i < W.events.length; i++) {
    const ev = W.events[i];
    if ((ev.side === PL.side || ev.side === null) && ev.lvl <= topLvl() && ev.ceil >= PL.lvl && (ev.kind === 'major' || ev.kind === 'bad')) { FLOW.skip.hit = ev.text; return true; }
  }
  FLOW.skip.evN = W.events.length;
  return false;
}
function skipTick() {
  const S = FLOW.skip;
  if (UI.speed !== 30 && UI.speed !== 0) UI.speed = 30;
  if (skipEventHit()) { const t = S.hit; stopSkip(true); showBanner('Next action', t, 6000); return; }
  if (W.t - S.t0 > DAY_LEN * 2) { stopSkip(true); toast('Two days passed without a fight for you.'); }
}
function stopSkip(pause) {
  const S = FLOW.skip; FLOW.skip = null;
  if (pause) setSpeed(0);
  if (!S) return;
  // back to your own command
  const L = PL.lvl;
  if (L <= 3) { const bid = playerBattleId(); if (bid) { V.battleId = bid; gotoLevel(L, { battleId: bid }); } }
  else if (L === 6) { const sid = PL.captain ? shipSys(PL.shipId) : PL.sysId; if (sid) { V.sys = sid; V.planetId = W.systems[sid].planetId; } gotoLevel(6); }
  else gotoLevel(L, L === 4 ? { theater: PL.theaterId } : {});
}

// ---- save / load ----
const SAVE_KEY = 'varnreach.save.';
function saveReplacer(k, v) {
  if (k === 'mapCache') return undefined;   // battlefields are rebuilt from their seed when next watched (they are big)
  if (v instanceof Set) return { __set: [...v] };
  if (v instanceof Map) return { __map: [...v.entries()] };
  if (ArrayBuffer.isView(v)) return { __ta: v.constructor.name, d: Array.from(v) };
  return v;
}
function saveReviver(k, v) {
  if (v && typeof v === 'object') {
    if (v.__set) return new Set(v.__set);
    if (v.__map) return new Map(v.__map);
    if (v.__ta) return new (globalThis[v.__ta] || Float32Array)(v.d);
  }
  return v;
}
function snapshotGame() {
  const hb = hotBattle();
  if (hb) coolBattle(hb, false);        // the battle being watched is folded back into its statistical state
  const data = { v: 2, savedAt: Date.now(), W, PL: { ...PL }, PLC: { grenades: PLC.grenades, auto: PLC.auto }, FLOW: { history: FLOW.history, summaryShown: FLOW.summaryShown, tipIx: FLOW.tipIx },
    view: { level: V.level, planetId: V.planetId, sys: V.sys, theater: V.theater, battleId: V.battleId } };
  const json = JSON.stringify(data, saveReplacer);
  if (hb && V.battleId === hb.id && V.scene === 'iso') gotoLevel(V.level, { battleId: hb.id });  // heat it again
  return json;
}
function restoreGame(json) {
  if (typeof TUT !== 'undefined' && TUT.on) tutEnd(false);   // (a saved game loaded mid-way)
  json = json.replace(/Dark Acolyte (?:[A-Z][a-z]+ )?([A-Z][a-z]+)/g, 'Darth $1');   // (the Dark Acolytes of older saves are the Sith now)
  const data = JSON.parse(json, saveReviver);
  // (a player saved as the planetary commander, a role there is no more: he is the General of that world now)
  if (data.PL && data.PL.lvl === 5 && !data.PL.observer) { data.PL.lvl = 4; data.PL.theaters = data.PL.theaterId ? [data.PL.theaterId] : null; data.PL.rec = null; }
  if (!data || !data.W) throw new Error('not a Varn Reach save');
  W = data.W;
  W.msgQ = (W.msgQ || []).filter(m => typeof m.apply === 'function');   // orders in transit are lost with the save
  // shared references that JSON cannot keep: the generals in post are the ones in the pool
  for (const s of SIDES) { const P = W.sides[s].pol; if (P && P.cmds) for (const pid in P.cmds) { const c = P.cmds[pid]; if (c) P.cmds[pid] = P.pool.find(x => x.id === c.id) || c; } W.stats[s] = W.sides[s].stats; }
  for (const k in W.battles) { const b = W.battles[k]; b.hot = false; b.tac = null; }
  // (and the battles of the sectors frozen while another one is followed in detail)
  for (const R of [W.galaxy.varn].concat(W.galaxy.fronts || [])) if (R && R.detail && R.detail.battles) for (const k in R.detail.battles) { const b = R.detail.battles[k]; b.hot = false; b.tac = null; }
  if (!W.activeSec) W.activeSec = 'varn';
  W.hotBattleId = null;
  // (a save from before every sector was fought in detail: the ones it kept on the sector model are built now)
  if (typeof materializeAllFronts === 'function') materializeAllFronts();
  Object.assign(PL, data.PL); Object.assign(PLC, data.PLC, { ref: null, keys: new Set(), firing: false, kia: null, vis: null });
  Object.assign(FLOW, data.FLOW || {}, { track: null, skip: null });
  seedRNG((Date.now() & 0xffff) + 1);
  SIM.acc = 0; SIM.stratAcc = 0;
  UI.started = true; PL.started = true;
  V.battleId = null; V.sel = null; V.multi = [];
  const vw = data.view || {};
  V.planetId = vw.planetId || PL.planetId; V.sys = vw.sys || PL.sysId; V.theater = vw.theater || PL.theaterId;
  const L = PL.observer ? 5 : PL.lvl;
  if (L <= 3) { const bid = playerBattleId(); if (bid) { V.battleId = bid; gotoLevel(L, { battleId: bid }); } else gotoLevel(5); }
  else gotoLevel(L, L === 4 ? { theater: PL.theaterId } : L === 7 ? { sector: PL.sector || activeSec() } : {});
  setSpeed(0); uiDirty();
}
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
// saves are gzipped before they go into the browser's storage (a campaign is ~1 MB of JSON, ~160 KB packed)
async function packSave(json) {
  if (typeof CompressionStream === 'undefined') return json;
  try {
    const buf = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return 'gz1:' + btoa(bin);
  } catch (e) { return json; }
}
async function unpackSave(str) {
  if (!str || !str.startsWith('gz1:')) return str;
  const bin = atob(str.slice(4)), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
function saveMeta(json, auto) { return { at: Date.now(), day: fmtDate(W.t), role: PL.observer ? 'Observer' : `${roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title} · ${FAC[PL.side].short}`, sector: activeSec(), size: json.length, auto: !!auto }; }
async function saveSlot(i) {
  if (W.mode === 'last') { toast('A Last Stand can\'t be saved — it\'s one sitting'); return; }
  const json = snapshotGame(), meta = saveMeta(json), packed = await packSave(json);
  const ok = lsSet(SAVE_KEY + i, packed) && lsSet(SAVE_KEY + i + '.meta', JSON.stringify(meta));
  toast(ok ? `Saved to slot ${i}` : 'This browser would not store the save — use "Download save" instead.', ok ? '' : 'bad');
  renderSaves();
}
async function loadSlot(i) {
  const raw = lsGet(SAVE_KEY + i);
  if (!raw) { toast('That slot is empty'); return; }
  try { restoreGame(await unpackSave(raw)); $('saves').classList.add('hidden'); $('roles').classList.add('hidden'); toast(i === 'auto' ? 'Autosave loaded' : `Loaded slot ${i}`); AUTO.last = performance.now() / 1000; }
  catch (e) { console.error(e); toast('Could not load that save', 'bad'); }
}
// ---- autosave: every four minutes of play, and when you switch sectors ----
// A battle being watched has to be folded back into the campaign to be saved, which is a small hitch, so in a battle
// it waits for the battle to end, for a pause, or ten minutes.
const AUTO = { last: 0, every: 240, busy: false };
function autosaveTick() {
  if (!UI.started || !PL.started || AUTO.busy || (W.campaign && W.campaign.verdict) || W.mode === 'last') return;   // (a Last Stand never overwrites the campaign's save)
  const nowR = performance.now() / 1000;
  if (!AUTO.last) { AUTO.last = nowR; return; }
  if (nowR - AUTO.last < AUTO.every) return;
  if (hotBattle() && UI.speed > 0 && nowR - AUTO.last < 600) return;
  doAutosave();
}
async function doAutosave() {
  if (AUTO.busy || !UI.started) return;
  AUTO.busy = true; AUTO.last = performance.now() / 1000;
  try {
    const json = snapshotGame(), meta = saveMeta(json, true), packed = await packSave(json);
    if (lsSet(SAVE_KEY + 'auto', packed) && lsSet(SAVE_KEY + 'auto.meta', JSON.stringify(meta))) { const b = $('savebtn'); if (b) { b.textContent = 'Saved ✓'; setTimeout(() => { b.textContent = 'Save'; }, 2500); } }
  } catch (e) { console.warn('autosave failed', e); }
  finally { AUTO.busy = false; }
}
if (typeof activateSector === 'function') {
  const _activateSector = activateSector;
  activateSector = function () { const r = _activateSector.apply(this, arguments); if (UI.started && PL.started) setTimeout(() => doAutosave(), 800); return r; };
}
function autosaveMeta() { try { return JSON.parse(lsGet(SAVE_KEY + 'auto.meta') || 'null'); } catch (e) { return null; } }
// inside the Claude artifact viewer, files go out through the platform's downloads capability
let SAVE_DL = null;
try { if (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then(d => { SAVE_DL = d; }).catch(() => {}); } catch (e) { }
async function downloadSave() {
  const json = snapshotGame();
  const filename = `varn-reach-${fmtDate(W.t).replace(/[^0-9A-Za-z]+/g, '-')}.json`;
  if (SAVE_DL) {
    try { await SAVE_DL.save({ filename, data: json }); toast('Save file downloaded'); }
    catch (e) { const c = e && e.code; toast(c === 'declined' ? 'Download cancelled' : c === 'rate_limited' ? 'A download prompt is already open' : 'Downloads are not available here — use the save slots', c === 'declined' ? '' : 'bad'); }
    return;
  }
  // opened as a standalone page: an ordinary download link works
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = filename;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function loadFromFile(file) {
  const r = new FileReader();
  r.onload = () => { try { restoreGame(r.result); $('saves').classList.add('hidden'); toast('Save loaded'); } catch (e) { console.error(e); toast('That file is not a Varn Reach save', 'bad'); } };
  r.readAsText(file);
}
function renderSaves() {
  let h = `<div class="hbox sbox"><button class="x" data-act="close-saves">✕</button><h2>Save / load</h2><div class="small">Saves stay in this browser. Download a save to keep it anywhere, and load it back from the file.</div><div class="slots">`;
  { const am = autosaveMeta(); h += `<div class="slot"><b>Autosave</b><span class="small">${am ? `${esc(am.day)} · ${esc(am.role)} · saved ${new Date(am.at).toLocaleString()}` : 'none yet: the game saves itself every few minutes and when you switch sectors'}</span><div class="acts">${btn('load-slot', 'Load', { data: { i: 'auto' }, dis: !am })}</div></div>`; }
  for (let i = 1; i <= 3; i++) {
    let meta = null; try { meta = JSON.parse(lsGet(SAVE_KEY + i + '.meta') || 'null'); } catch (e) { }
    h += `<div class="slot"><b>Slot ${i}</b><span class="small">${meta ? `${esc(meta.day)} · ${esc(meta.role)} · saved ${new Date(meta.at).toLocaleString()}` : 'empty'}</span><div class="acts">${btn('save-slot', 'Save here', { data: { i } })}${btn('load-slot', 'Load', { data: { i }, dis: !meta })}</div></div>`;
  }
  h += `</div><div class="acts">${btn('save-dl', 'Download save')}<label class="act filebtn">Load from file<input type="file" accept=".json,application/json" id="loadfile" hidden></label>${btn('new-campaign', 'New campaign', { cls: 'warn' })}</div></div>`;
  $('saves').innerHTML = h;
  const inp = document.getElementById('loadfile'); if (inp) inp.onchange = e => { const f = e.target.files && e.target.files[0]; if (f) loadFromFile(f); };
}
function newCampaign() {
  createWorld(Math.floor(Math.random() * 1e6) + 1);
  FLOW.history = []; FLOW.track = null; FLOW.skip = null; FLOW.summaryShown = false; PL.career = null;
  for (let i = 0; i < 4; i++) simAdvance(STRAT_DT);
  UI.started = false; PL.started = false;
  $('saves').classList.add('hidden'); $('summary').classList.add('hidden');
  UI.rfull = false; UI.pick = null; renderRoles(); $('roles').classList.remove('hidden');   // (the start screen)
}

// ---- the end of the campaign ----
function showSummary() {
  const C = W.campaign, v = C.verdict, side = PL.observer ? REP : PL.side;
  const title = W.over ? `${W.over.winner === REP ? 'Republic' : 'Separatist'} victory in Varn Reach` : v ? v.title : 'Campaign review';
  let h = `<div class="hbox sumbox"><button class="x" data-act="close-summary">✕</button><h2>${esc(title)}</h2>`;
  h += `<div class="small">${esc(W.over ? W.over.why : v ? v.text : '')}</div>`;
  // phases
  h += `<div class="ph">The four phases</div><table class="tbl"><thead><tr><th>Phase</th><th>Republic objectives</th><th>Separatist objectives</th></tr></thead><tbody>`;
  PHASES.forEach((P, i) => { const r = C.results[i]; h += `<tr><td><b>${['I', 'II', 'III', 'IV'][i]}. ${esc(P.name)}</b></td>${SIDES.map(s => `<td>${P.obj[s].map((o, j) => `<span class="${r ? (r.met[s][j] ? 'up' : 'dn') : ''}">${r ? (r.met[s][j] ? '✓' : '✗') : '·'} ${esc(o.text)}</span>`).join('<br>')}</td>`).join('')}</tr>`; });
  h += `</tbody></table>`;
  // the war in numbers
  h += `<div class="ph">The war in numbers</div><table class="tbl"><thead><tr><th></th><th>Republic</th><th>Confederacy</th></tr></thead><tbody>`;
  const st = s => W.sides[s].stats;
  for (const [l, f] of [['Infantry lost', s => Math.round(st(s).infLost)], ['Vehicles lost', s => Math.round(st(s).vehLost)], ['Ships lost', s => st(s).shipsLost], ['Battles won', s => st(s).battlesWon], ['Final approval', s => Math.round(W.sides[s].approval) + '%'], ['Worlds held', s => ['tessaro', 'mirrin', 'kelvarek'].filter(p => varnCtl(p, s) > 0.5).map(p => worldName(p)).join(', ') || '—']])
    h += `<tr><td>${l}</td><td>${esc(String(f(REP)))}</td><td>${esc(String(f(CIS)))}</td></tr>`;
  h += `</tbody></table>`;
  if (W.fallen && W.fallen.length) h += `<div class="small">Fallen heroes: ${W.fallen.map(f => esc(f.name)).join(', ')}.</div>`;
  if (W.fallenVets && W.fallenVets.length) h += `<div class="small">Named veterans killed: ${W.fallenVets.slice(-8).map(v => esc(v.nm)).join(', ')}${W.fallenVets.length > 8 ? ` and ${W.fallenVets.length - 8} more` : ''}.</div>`;
  // the wider war
  if (W.galaxy.fronts && W.galaxy.fronts[0] && W.galaxy.fronts[0].planets) {
    h += `<div class="ph">The wider war</div><table class="tbl"><thead><tr><th>Front</th><th>Republic worlds</th><th>Separatist worlds</th><th>Troops lost R / S</th></tr></thead><tbody>`;
    for (const F of W.galaxy.fronts) h += `<tr><td><b>${esc(F.name)}</b></td>${SIDES.map(sd => `<td>${esc(F.planets.filter(p => p.owner === sd).map(p => p.name).join(', ') || '—')}</td>`).join('')}<td>${Math.round(F.lost.REP.troops)} / ${Math.round(F.lost.CIS.troops)}</td></tr>`;
    h += `</tbody></table>`;
  }
  // your war
  if (!PL.observer) {
    const H = FLOW.history, won = H.filter(r => r.result === 'Victory').length, lost = H.filter(r => r.result === 'Defeat').length, medals = H.filter(r => r.medal);
    h += `<div class="ph">Your war — ${esc(roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title)}</div>`;
    h += `<div class="small">Fights: ${H.length} · won ${won} · lost ${lost}${medals.length ? ` · commendations: ${medals.length}` : ''}${W.capStats ? ` · ships lost under your command: ${W.capStats.lost}` : ''}</div>`;
    if (medals.length) h += `<div class="small">${medals.slice(-6).map(r => `★ ${esc(r.medal)} — ${esc(r.name)}`).join('<br>')}</div>`;
  }
  // key moments
  const moments = (C.log || []).filter(l => l.kind === 'phase' || l.kind === 'event').slice(-10);
  if (moments.length) h += `<div class="ph">Key moments</div><div class="small">${moments.map(l => `${esc(fmtDate(l.t))} — ${esc(l.text)}`).join('<br>')}</div>`;
  h += `<div class="acts">${btn('close-summary', 'Keep playing')}${btn('timeline', 'Open the timeline')}${btn('new-campaign', 'New campaign', { cls: 'warn' })}</div></div>`;
  $('summary').innerHTML = h; $('summary').classList.remove('hidden'); hideCard(); FLOW.cardT = 0;
  setSpeed(0);
}

// ---- actions ----
function handleFlowAct(act, d, el) {
  switch (act) {
    case 'card-close': hideCard(); FLOW.cardT = 0; return true;
    case 'skip-action': hideCard(); startSkip(); return true;
    case 'tip-next': FLOW.tipIx++; return true;
    case 'saves': renderSaves(); $('saves').classList.remove('hidden'); hideCard(); setSpeed(0); return true;
    case 'close-saves': $('saves').classList.add('hidden'); return true;
    case 'save-slot': saveSlot(+d.i); return true;
    case 'load-slot': loadSlot(d.i === 'auto' ? 'auto' : +d.i); return true;
    case 'save-dl': downloadSave(); return true;
    case 'new-campaign': if (confirm('Start a new campaign? Unsaved progress is lost.')) newCampaign(); return true;
    case 'close-summary': $('summary').classList.add('hidden'); return true;
    case 'diff': UI.pick = UI.pick || {}; UI.diff = d.v; renderRoles(); return true;
  }
  return false;
}

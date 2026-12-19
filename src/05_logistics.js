// ============================================================================
//  LOGISTICS & EXPERIENCE — supply that matters, wounded who come back,
//  scouting (and the ambush that waits for those who don't), engineers who
//  dig in, lay mines and build anti-air, battalions that specialise, and
//  named clone veterans who earn medals.
// ============================================================================
const ENG = {
  dig: { name: 'Dig in', dur: 45, cost: 0, tip: 'Trenches and bunkers: +10% fortification per job (up to +20%), and repairs shell damage.' },
  aa: { name: 'Build anti-air', dur: 60, cost: 40, tip: 'One more anti-air emplacement (up to 4): shoots down gunships and fighters over a battle here.' },
  mines: { name: 'Lay mines', dur: 40, cost: 20, tip: 'A minefield in front of the position: attackers lose troops walking in (up to 2 fields). Scouted minefields are mostly cleared; shelling and bombardment destroy them.' },
  barricades: { name: 'Barricades', dur: 35, cost: 0, tip: 'Barricades on the battle map and +5% cover for defenders (up to 3).' },
  recon: { name: 'Scout', dur: 20, cost: 0, tip: 'Scouts (or probe droids) look at a neighbouring enemy position: exact strength, forts, anti-air. Attacking without scouting risks an ambush.' },
};
// ---- engineer and scout jobs -------------------------------------------------------------
function engCan(bn, kind, nodeId) {
  if (!bn || bn.destroyed || bn.move || bn.status === 'battle' || bn.status === 'embarked') return 'The battalion must be standing on a node, out of battle';
  const here = W.nodes[bn.nodeId]; if (!here) return 'No position';
  if (kind === 'recon') { if (!nodeId || !neighbors(bn.nodeId).includes(nodeId)) return 'Pick a neighbouring node'; if (W.nodes[nodeId].owner === bn.side) return 'That position is ours already'; return null; }
  if (here.owner !== bn.side) return 'Only on ground we hold';
  if (kind === 'dig' && (here.fortBonus || 0) >= 0.2 && !(here.fortDmg > 0.01)) return 'Dug in as deep as it gets';
  if (kind === 'aa' && (here.aa || 0) >= 4) return 'Four emplacements already';
  if (kind === 'mines' && (here.mines || 0) >= 2) return 'Fully mined';
  if (kind === 'barricades' && (here.barricades || 0) >= 3) return 'Barricaded already';
  if (W.sides[bn.side].credits < ENG[kind].cost) return `Needs ${ENG[kind].cost} credits`;
  return null;
}
function startEngJob(bn, kind, nodeId) {
  const err = engCan(bn, kind, nodeId); if (err) return err;
  W.sides[bn.side].credits -= ENG[kind].cost;
  bn.task = { kind, node: kind === 'recon' ? nodeId : bn.nodeId, from: bn.nodeId, t0: W.t, dur: ENG[kind].dur };
  return null;
}
function logisticsTick(dt) {
  W.recon = W.recon || { REP: {}, CIS: {} };
  for (const bn of liveBns()) {
    const T = bn.task; if (!T) continue;
    if (bn.move || bn.status === 'battle' || bn.nodeId !== T.from) { bn.task = null; continue; }
    if (W.t - T.t0 < T.dur) continue;
    bn.task = null;
    const n = W.nodes[T.node];
    if (T.kind === 'recon') {
      W.recon[bn.side][T.node] = W.t;
      if (rand() < 0.12) bnTakeLosses(bn, 4);
      const foe = enemyOf(bn.side), est = sumOf(bnsAt(T.node, foe), bnInf);
      n.scouted = n.scouted || {}; n.scouted[bn.side] = { t: W.t, inf: Math.round(est), gar: Math.round(n.gar || 0), fort: n.fort * (1 - (n.fortDmg || 0)) + (n.fortBonus || 0), aa: n.aa || 0, mines: n.mines || 0 };
      logEvent(bn.side, 4, `Scouts report from ${n.name}: ~${Math.round(est)} enemy troops, garrison ${Math.round(n.gar || 0)}, fortification ${pct(n.scouted[bn.side].fort)}, anti-air ${n.aa || 0}${n.mines ? ', MINEFIELD' : ''}.`, { ceil: 6, kind: 'info' });
    } else if (T.kind === 'dig') { if (n.fortDmg > 0.01) n.fortDmg = Math.max(0, n.fortDmg - 0.2); else n.fortBonus = Math.min(0.2, (n.fortBonus || 0) + 0.1); logEvent(bn.side, 4, `${bn.name} digs in at ${n.name}.`, { ceil: 5 }); }
    else if (T.kind === 'aa') { n.aa = Math.min(4, (n.aa || 0) + 1); logEvent(bn.side, 4, `${bn.name}'s engineers finish an anti-air emplacement at ${n.name} (${n.aa}).`, { ceil: 5 }); }
    else if (T.kind === 'mines') { n.mines = Math.min(2, (n.mines || 0) + 1); n.minesBy = bn.side; logEvent(bn.side, 4, `${bn.name} lays a minefield in front of ${n.name}.`, { ceil: 5 }); }
    else if (T.kind === 'barricades') { n.barricades = Math.min(3, (n.barricades || 0) + 1); logEvent(bn.side, 4, `${bn.name} barricades ${n.name}.`, { ceil: 5 }); }
  }
  // works fall into disrepair if nobody holds them; captured positions lose them
  for (const id in W.nodes) {
    const n = W.nodes[id];
    if (n.minesBy && n.minesBy !== n.owner) { n.mines = 0; n.minesBy = null; }
    if (n.fortBonus && !bnsAt(id, n.owner).length) n.fortBonus = Math.max(0, n.fortBonus - dt * 0.0002);
  }
  // wounded return to duty while their battalion rests in supply
  for (const bn of liveBns()) {
    if (!bn.wounded || bn.status === 'battle' || bn.status === 'embarked' || !bn.supplied) continue;
    const back = Math.min(bn.wounded, Math.max(1, bnInfMax(bn) * 0.015) * dt / 5);
    let room = 0; const gs = allGroups(bn).filter(g => !GK[g.kind].veh && !GK[g.kind].hero && g.strength > 0); for (const g of gs) room += g.max - g.strength;
    if (room < 0.5) { bn.wounded = 0; continue; }
    const k = Math.min(1, back / room);
    for (const g of gs) g.strength = Math.min(g.max, g.strength + (g.max - g.strength) * k);
    bn.wounded = Math.max(0, bn.wounded - back);
    bn.woundBack = (bn.woundBack || 0) + back;
  }
  // AI engineers: dig in and mine threatened positions; build anti-air where the enemy owns the sky
  if (every('aiEng', 20, dt) && !(W.flags && W.flags.noEng)) for (const bn of liveBns()) {
    if (bn.task || bn.move || bn.status !== 'idle' || !bn.nodeId || playerOwnsBn(bn) || W.t - (bn.engT || -999) < 90) continue;
    const n = W.nodes[bn.nodeId]; if (n.owner !== bn.side) continue;
    const foe = enemyOf(bn.side), threat = neighbors(n.id).some(m => bnsAt(m, foe).length);
    if (!threat || rand() < 0.4) continue;
    const order = ['dig', 'barricades', 'mines', 'dig', 'aa'];
    for (const k of order) { if (k === 'aa' && planetAirPool(n.planetId, foe).atk < 2) continue; if (!engCan(bn, k)) { startEngJob(bn, k); bn.engT = W.t; break; } }
  }
  // eyes on: a battalion that has watched a neighbouring enemy position for a minute knows if it's walking into a trap
  if (every('eyes', 15, dt)) for (const bn of liveBns()) {
    if (bn.move || !bn.nodeId || bn.status === 'embarked') { bn.eyesAt = null; continue; }
    if (bn.eyesAt !== bn.nodeId) { bn.eyesAt = bn.nodeId; bn.eyesT = W.t; continue; }
    if (W.t - bn.eyesT < 60) continue;
    for (const m of neighbors(bn.nodeId)) if (W.nodes[m].owner !== bn.side) W.recon[bn.side][m] = Math.max(W.recon[bn.side][m] || 0, W.t - DAY_LEN * 0.3);
  }
}
function playerOwnsBn(bn) { return PL.started && !PL.observer && !PL.delegate && PL.side === bn.side && ((PL.lvl === 4 && bn.nodeId && myTheaters().includes(W.nodes[bn.nodeId].theaterId)) || (PL.lvl === 3 && PL.bnId === bn.id)); }
// effective fortification of a node in a battle there
function nodeFort(n) { return clamp(n.fort * (1 - (n.fortDmg || 0)) + (n.fortBonus || 0), 0, 1.2); }
// ---- scouting and ambushes ----------------------------------------------------------------
function scoutedRecently(side, nodeId) { return W.recon && W.recon[side] && W.recon[side][nodeId] > W.t - DAY_LEN * 0.6; }
function checkAmbush(b) {
  if (W.flags && W.flags.noAmb) return;
  const att = b.attacker, def = b.defender, n = W.nodes[b.nodeId];
  if (scoutedRecently(att, b.nodeId)) return;
  if (!bnsAt(b.nodeId, def).length || rand() < 0.45) return;
  b.ambush = { side: def, until: W.t + 60 };
  logEvent(att, 4, `${b.name}: we attacked without scouting — it's an ambush!`, { ceil: 6, kind: 'bad' });
  logEvent(def, 4, `${b.name}: the enemy walked straight into our ambush.`, { ceil: 6, kind: 'good' });
}
function ambushMul(b, side) { const A = b && b.ambush; if (!A || A.until < W.t) return 1; return side === A.side ? 1.2 : 0.85; }
// mines bite the attackers when a battle starts at a mined position
function minesAtStart(b) {
  const n = W.nodes[b.nodeId]; if (!n.mines || n.minesBy !== b.defender || (W.flags && W.flags.noMines)) return;
  const k = scoutedRecently(b.attacker, b.nodeId) ? 0.4 : 1;
  for (const bn of battleBns(b, b.attacker)) { const lost = bnInf(bn) * 0.012 * n.mines * k; bnTakeLosses(bn, lost); b.losses[b.attacker] += lost; }
  logEvent(b.attacker, 4, `${b.name}: our troops run into a minefield${k < 1 ? ' — our scouts marked most of it' : ''}.`, { ceil: 5, kind: 'bad' });
  n.mines = Math.max(0, n.mines - 1);
}
// ---- the wounded: the side that holds the field gets many of its casualties back ----------------
function woundedAfterBattle(b, winner) {
  if (W.flags && W.flags.noWnd) return;
  const L = b.losses[winner] || 0, bns = bnsAt(b.nodeId, winner).filter(x => !x.destroyed);
  if (L < 5 || !bns.length) return;
  const back = L * 0.3, tot = sumOf(bns, bnInf) || 1;
  for (const bn of bns) bn.wounded = (bn.wounded || 0) + back * bnInf(bn) / tot;
  b.woundedBack = back;
  logEvent(winner, 4, `${b.name}: we hold the field — about ${Math.round(back)} ${winner === REP ? 'wounded troopers will return to duty' : 'damaged droids will be repaired'}.`, { ceil: 5, kind: 'good' });
}
// ---- specialisation: battalions get good at what they keep doing ----------------------------------
const SPEC = { desert: 'Desert-hardened', jungle: 'Jungle fighters', industrial: 'Foundry rats', assault: 'Assault troops', defense: 'Stubborn defenders' };
function bnSpecs(bn) { const s = bn.spec || {}; return Object.keys(SPEC).filter(k => (s[k] || 0) >= 3).sort((a, b) => s[b] - s[a]).slice(0, 2); }
function specAfterBattle(b) {
  const biome = W.planets[b.planetId].biome;
  for (const side of SIDES) for (const bn of new Set(bnsAt(b.nodeId, side).concat(battleBns(b, side)))) {
    if (!bn || bn.destroyed) continue;
    bn.spec = bn.spec || {};
    const had = bnSpecs(bn);
    bn.spec[biome] = (bn.spec[biome] || 0) + 1;
    const p = b.attacker === side ? 'assault' : 'defense'; bn.spec[p] = (bn.spec[p] || 0) + 1;
    const now = bnSpecs(bn).filter(k => !had.includes(k));
    for (const k of now) logEvent(side, 3, `The ${bn.name} has earned a name: "${SPEC[k]}".`, { ceil: 6, kind: 'good' });
  }
}
function specMul(bn, b) {
  if (!bn || !b || (W.flags && W.flags.noSpec)) return 1;
  const sp = bnSpecs(bn); let m = 1;
  if (sp.includes(W.planets[b.planetId].biome)) m *= 1.08;
  if (sp.includes('assault') && b.attacker === bn.side) m *= 1.08;
  if (sp.includes('defense') && b.defender === bn.side) m *= 1.08;
  return m;
}
// ---- named veterans and their medals (clones) ----------------------------------------------------
const MEDALS = { valor: 'Clone Valor Medal', star: 'Republic Star', ribbon: 'Campaign Ribbon', armor: 'Armor Buster Badge', hunter: 'Saber Hunter Cross', life: 'Lifesaver Cross', last: 'Last Man Clasp' };
const MEDAL_GLYPH = { valor: '◆', star: '★', ribbon: '▬', armor: '⬢', hunter: '✦', life: '✚', last: '▲' };
const MEDAL_WHY = { valor: '10 kills in one battle', star: '25 kills in all', ribbon: 'four battles', armor: 'destroyed an enemy vehicle', hunter: 'brought down a Sith', life: 'got three downed mates back on their feet in one battle', last: 'the last of his squad still fighting when the battle ended' };
// what a veteran is known for: one trait each, and it shows on the battlefield
const VET_TRAITS = {
  sharp:   { name: 'Sharpshooter', tip: 'hits a quarter more often' },
  hothead: { name: 'Hothead', tip: 'fires a fifth faster and shrugs off fire, but aims a little worse' },
  steady:  { name: 'Steady', tip: 'barely flinches under fire (40% less suppression)' },
  lucky:   { name: 'Lucky', tip: 'what hits him does a fifth less' },
  tough:   { name: 'Tough', tip: 'a third more health' },
  leader:  { name: 'Born leader', tip: 'troopers around him get over being pinned faster' },
};
function vetRoster(bn) { return bn.vets || (bn.vets = []); }
function vetTrait(v) { if (!v.trait || !VET_TRAITS[v.trait]) { const ks = Object.keys(VET_TRAITS); let h = 0; for (const c of v.nm) h = (h * 31 + c.charCodeAt(0)) | 0; v.trait = ks[Math.abs(h) % ks.length]; } return v.trait; }
function newVetTrait(u) {
  const k = u && u.k;
  if (k === 'cloneSniper') return rand() < 0.6 ? 'sharp' : pick(['steady', 'lucky']);
  if (k === 'cloneH') return rand() < 0.5 ? 'steady' : pick(['tough', 'hothead']);
  if (k === 'cloneMedic') return rand() < 0.4 ? 'leader' : pick(['lucky', 'steady', 'tough']);
  if (k === 'cloneFlame' || k === 'cloneJet') return rand() < 0.5 ? 'hothead' : pick(['tough', 'lucky']);
  return pick(Object.keys(VET_TRAITS));
}
function vetNick(v) { const m = /“(.+)”/.exec(v.nm); return m ? m[1] : v.nm; }
function medalGlyphs(v) { return (v.medals || []).map(k => MEDAL_GLYPH[k] || '').join(''); }
// a veteran in the field: his name, and his trait at work (health now; the rest where it applies)
function vetEquip(u, v) {
  u.nm = v.nm; u.vetRec = v; u.trait = vetTrait(v);
  if (u.trait === 'tough' && u.maxHp === u.T.hp) { const f = u.hp / u.maxHp; u.maxHp = Math.round(u.T.hp * 1.3); u.hp = u.maxHp * f; }
}
// a clone who has made a name for himself goes back into battle under that name
function placeVeterans(tac, tg) {
  const bn = tg.co && tg.co.bn; if (!bn || !bn.vets || !bn.vets.length) return;
  const clones = tg.side === REP && tg.kind === 'clone_squad';
  tac.vetPlaced = tac.vetPlaced || new Set();
  for (const v of bn.vets) {
    if ((!clones && !v.pc) || tac.vetPlaced.has(v.nm) || v.g !== tg.ag.id) continue;   // (in a droid platoon, only the player's own named droid)
    const free = m => m.st === ST_ALIVE && m.k !== 'cloneSgt' && !m.T.leader && !m.vetRec && (m.nm === v.nm || !tg.members.some(x => x.nm === v.nm));
    const u = tg.members.find(m => free(m) && m.nm === v.nm) || tg.members.find(m => free(m) && m.k === v.k) || tg.members.find(free);
    if (!u) continue;
    if (v.pc && v.k && u.k !== v.k && UT[v.k] && UT[v.k].side === u.side) setUnitKind(u, v.k);   // (you come back as what you were)
    vetEquip(u, v); tac.vetPlaced.add(v.nm);
  }
}
// after a fight: who made a name, who earned a medal
function veteransAfterFight(tac) {
  const awards = [], named = [];
  const pcU = !PL.observer && PL.lvl === 0 ? tac.units.find(u => u.pc) : null;
  if (pcU) { const C = pcCareer(); C.battles++; tac.b.pcKills = pcBattleKills(tac); }
  for (const u of tac.units) {
    const me = u === pcU;   // (you: a clone, or a droid — droids only get a name when it's you)
    if ((u.side !== REP && !me) || !u.T.inf || u.T.hero || (u.st !== ST_ALIVE && u.st !== ST_GONE) || !u.g || !u.g.co) continue;
    const bn = u.g.co.bn; if (!bn) continue;
    // (what you did this battle counts for the trooper you are at the end of it, whoever you were when you did it)
    const kills = Math.max(u.kills - (u.vetK0 || 0), me ? pcBattleKills(tac) : 0);
    // the last of his squad still on his feet (in a squad that was in the thick of it)
    const last = u.st === ST_ALIVE && u.g.members.length >= 4 && u.g.members.filter(m => m.st === ST_ALIVE).length === 1;
    const mine = me && PLC.bkB === tac.b.id, vehK = Math.max(u.vehK, mine ? PLC.bvk || 0 : 0), heroK = Math.max(u.heroK, mine ? PLC.bhk || 0 : 0);
    const special = vehK > 0 || heroK > 0 || u.revK >= 3 || last;
    let v = u.vetRec;
    if (!v && (kills >= 4 || special)) {
      const droid = u.side === CIS, NICK = droid ? DROID_NICK : CLONE_NICK;
      v = { nm: u.nm || ((droid ? 'B1-' : 'CT-') + (1000 + u.id % 8999)), kills: 0, battles: 0, medals: [], g: u.g.ag.id, trait: newVetTrait(u), k: u.k, since: W.t };
      if (me) v.pc = 1;
      // (a nickname nobody else in the battalion goes by: two "Dunes" in one roster would be one too many)
      const taken = new Set(vetRoster(bn).map(x => vetNick(x)));
      if (/“/.test(v.nm) && taken.has(vetNick(v))) v.nm = v.nm.replace(/\s*“.*”/, '');
      if (!/“/.test(v.nm)) { const free = NICK.filter(n => !taken.has(n)); v.nm += ' “' + pick(free.length ? free : NICK) + '”'; }
      u.nm = v.nm; vetRoster(bn).push(v);
      if (bn.vets.length > 14) { const keep = bn.vets.filter(x => x.pc); bn.vets = keep.concat(bn.vets.filter(x => !x.pc).sort((a, b) => b.kills - a.kills).slice(0, 14 - keep.length)); }   // (your own name is never crowded out)
      u.vetRec = v;
      if (bn.vets.includes(v) && !droid) named.push(`${v.nm} (${bn.name}), ${VET_TRAITS[v.trait].name.toLowerCase()}`);
      if (me) { const T = VET_TRAITS[v.trait]; tac.b.pcVet = `You made a name for yourself: ${v.nm} — ${T.name} (${T.tip}). You go into your next battle under that name.`; }
    }
    if (!v) continue;
    v.kills += kills; v.battles++; u.vetK0 = u.kills; v.g = u.g.ag.id; v.k = v.k || u.k;
    v.vehK = (v.vehK || 0) + vehK; v.saves = (v.saves || 0) + u.revK;
    if (me) { PL.soldier = { grpId: u.g.id, nm: v.nm }; v.pc = 1; }   // (next battle, you're him again)
    const give = (k) => { if (!v.medals.includes(k)) { v.medals.push(k); awards.push(`${v.nm} (${bn.name}): ${MEDALS[k]}`); if (me) tac.b.pcMedals = (tac.b.pcMedals || []).concat(MEDALS[k]); } };
    if (kills >= 10) give('valor');
    if (v.kills >= 25) give('star');
    if (v.battles >= 4) give('ribbon');
    if (vehK > 0) give('armor');
    if (heroK > 0) give('hunter');
    if (u.revK >= 3) give('life');
    if (last) give('last');
  }
  for (const a of awards) logEvent(pcU && pcU.side === CIS && a.startsWith(pcU.nm) ? CIS : REP, 2, `Medal: ${a}.`, { ceil: 8, kind: 'good' });
  if (named.length) logEvent(REP, 2, `${tac.b.name}: new veteran${named.length > 1 ? 's' : ''} — ${named.join('; ')}.`, { ceil: 8, kind: 'good' });
  tac.b.medals = (tac.b.medals || []).concat(awards);
  return awards;
}
// your own name, if you've made one and he's still alive (a clone, or playing the droids, a droid)
function myVet(side) { for (const bn of Object.values(W.battalions || {})) if (!bn.destroyed && bn.vets && (!side || bn.side === side)) { const v = bn.vets.find(x => x.pc); if (v) return { v, bn }; } return null; }
function veteranFell(tac, u) {
  const v = u.vetRec; if (!v || !u.g || !u.g.co) return;
  const bn = u.g.co.bn; if (bn && bn.vets) bn.vets = bn.vets.filter(x => x !== v);
  const rec = { nm: v.nm, kills: v.kills + u.kills - (u.vetK0 || 0), medals: v.medals.slice(), t: W.t, where: tac.b.name, trait: vetTrait(v), battles: v.battles + 1, bn: bn ? bn.name : '', k: v.k || u.k, pc: v.pc ? 1 : 0 };
  if (v.pc) { const C = pcCareer(); C.fallen = (C.fallen || []).concat(rec).slice(-20); }   // (your own names, remembered)
  if (u.side === REP) { W.fallenVets = W.fallenVets || []; W.fallenVets.push(rec); if (W.fallenVets.length > 300) W.fallenVets.splice(0, W.fallenVets.length - 300); }
  logEvent(u.side, 2, `${v.nm}${v.medals.length ? ' (' + v.medals.map(k => MEDALS[k]).join(', ') + ')' : ''} was ${u.side === CIS ? 'destroyed' : 'killed'} at ${tac.b.name.replace('Battle of ', '')}.`, { ceil: 6, kind: 'bad' });
}
// ---- supply: what being cut off does -------------------------------------------------------------
function ammoMul(bn) { return bn && bn.supply < 0.5 ? 1 + (0.5 - bn.supply) * 2.2 : 1; }
// AI: how many enemy battalions would be cut off if we took this node
function cutOffValue(side, nodeId) {
  const foe = enemyOf(side), n = W.nodes[nodeId], keep = n.owner;
  n.owner = side;
  const ok = suppliedNodes(foe);
  n.owner = keep;
  let cut = 0;
  for (const bn of liveBns(foe)) { const at = bn.nodeId; if (at && at !== nodeId && W.supplied && W.supplied[foe].has(at) && !ok.has(at)) cut++; }
  return cut;
}
// unwatched battles also make (and lose) veterans, statistically
function veteransAbstract(b) {
  for (const bn of battleBns(b, REP).concat(bnsAt(b.nodeId, REP))) {
    if (!bn || bn.destroyed || bn._vetB === b.id) continue;
    bn._vetB = b.id;
    const fought = (b.losses.CIS || 0) / Math.max(1, battleBns(b, REP).length);
    for (const v of vetRoster(bn).slice()) {
      if (rand() < 0.05 + (b.winner === REP ? 0 : 0.06)) { bn.vets.splice(bn.vets.indexOf(v), 1); W.fallenVets = W.fallenVets || []; W.fallenVets.push({ nm: v.nm, kills: v.kills, medals: v.medals.slice(), t: W.t, where: b.name, trait: vetTrait(v), battles: v.battles + 1, bn: bn.name, k: v.k }); continue; }
      v.battles++; v.kills += Math.round(rand() * 4);
      if (v.kills >= 25 && !v.medals.includes('star')) { v.medals.push('star'); logEvent(REP, 2, `Medal: ${v.nm} (${bn.name}): ${MEDALS.star}.`, { ceil: 8, kind: 'good' }); }
      if (v.battles >= 4 && !v.medals.includes('ribbon')) v.medals.push('ribbon');
    }
    if (fought > 15 && rand() < 0.35 && vetRoster(bn).length < 14) {
      const sq = allGroups(bn).find(g => g.kind === 'clone_squad' && g.strength > 3);
      if (sq) { const nm = 'CT-' + (1000 + ((rand() * 8999) | 0)) + ' “' + pick(CLONE_NICK) + '”'; bn.vets.push({ nm, kills: 4 + ((rand() * 4) | 0), battles: 1, medals: [], g: sq.id, trait: newVetTrait(null), since: W.t }); }
    }
  }
}

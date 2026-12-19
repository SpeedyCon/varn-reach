// ============================================================================
//  CAMPAIGN — phases with objectives, events that happen when the war makes
//  them likely (not on a calendar), weather with forecasts, and a review on
//  Day 15. A phase ends when its objectives are taken (or the offensive
//  stalls, or time runs out); the simulation keeps going afterwards.
// ============================================================================
const DAY_LEN = 480;          // seconds of world time per campaign day
const DAY0_HOUR = 6;          // the war clock starts on Day 1 at 06:00
const CAMPAIGN_END = 15.25;   // Day 15, 06:00

// "day value": 1.25 = Day 1 06:00, 2.5 = Day 2 12:00
function dayOf(t) { return 1 + (t / DAY_LEN * 24 + DAY0_HOUR) / 24; }
function tOfDay(d) { return ((d - 1) * 24 - DAY0_HOUR) / 24 * DAY_LEN; }
function fmtDate(t) {
  const hrs = t / DAY_LEN * 24 + DAY0_HOUR, day = Math.floor(hrs / 24) + 1, hh = Math.floor(hrs % 24), mm = Math.floor((hrs * 60) % 60);
  return `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function fmtDay(d) { return fmtDate(tOfDay(d)); }

// ---- objectives ------------------------------------------------------------------
// kind: node (side owns node), orbit (side holds superiority), contest (enemy does NOT hold superiority),
//       control (side's share of a planet >= min), foothold (side owns at least one node on the planet)
// (they are always about Varn Reach: while another sector is fought in detail they read its frozen state and sector-model record)
function objMet(o) {
  const V_ = varnW();
  // (on the sector model there are no battle sites: a site counts as held by whoever holds most of its world)
  if (o.kind === 'node') { if (inVarn()) return varnNode(o.node).owner === o.side; const n = V_.nodes && V_.nodes[o.node]; return !!n && varnCtl(n.planetId, o.side) >= 0.6; }
  if (o.kind === 'orbit') return varnOrbit(o.sys, o.side) >= 0.6;
  if (o.kind === 'contest') return varnOrbit(o.sys, enemyOf(o.side)) < 0.6;
  if (o.kind === 'control') return varnCtl(o.planet, o.side) >= o.min - 1e-6;
  if (o.kind === 'foothold') { const P = V_.planets[o.planet]; return inVarn() ? !!P && P.nodes.some(id => V_.nodes[id].owner === o.side) : varnCtl(o.planet, o.side) > 0.02; }
  return false;
}
function objWhere(o) {
  const V_ = varnW();
  const w = o.node ? (V_.nodes[o.node] ? V_.planets[V_.nodes[o.node].planetId].name : '') : o.sys ? (V_.systems[o.sys] || {}).name || '' : o.planet ? (V_.planets[o.planet] || {}).name || '' : '';
  return w && !o.text.includes(w) ? w : '';
}

// from/to are the plan; a phase actually ends when the Republic holds two of its three objectives
// for a quarter day (after minDays), when the Separatists hold all of theirs for half a day, or at maxDays
const PHASES = [
  { id: 1, name: 'Operation Anvil', from: 1.25, to: 3.25, minDays: 1.25, maxDays: 3.0, target: { REP: 'tessaro', CIS: 'tessaro' },
    brief: { REP: 'Break out of the Tessaro landing zones: take Khar Ridge, then the spaceport at Khar City. Hold the Mirrin delta.', CIS: 'Throw the landings back, hold Khar City and keep Tessaro\'s orbit contested. Raiders take the Mirrin delta.' },
    obj: { REP: [{ kind: 'node', node: 'ridge', text: 'Take Khar Ridge' }, { kind: 'node', node: 'khar', text: 'Take Khar City' }, { kind: 'node', node: 'mi_bridge', text: 'Hold Delta Bridge' }],
      CIS: [{ kind: 'node', node: 'khar', text: 'Hold Khar City' }, { kind: 'node', node: 'mi_bridge', text: 'Take Delta Bridge' }, { kind: 'contest', sys: 'tessaro', text: 'Deny the Republic orbital superiority' }] } },
  { id: 2, name: 'The Breakout', from: 3.25, to: 6.25, minDays: 2.0, maxDays: 4.0, target: { REP: 'tessaro', CIS: 'tessaro' },
    brief: { REP: 'Push through the Dune Sea to the droids\' comm array and win the orbit for good.', CIS: 'Hold the Dune Sea and the comm array. Keep the Kesh Landing foothold on Mirrin.' },
    obj: { REP: [{ kind: 'node', node: 'meret', text: 'Take Oasis Meret' }, { kind: 'node', node: 'array', text: 'Take Comm Array Tal' }, { kind: 'orbit', sys: 'tessaro', text: 'Win orbital superiority' }],
      CIS: [{ kind: 'node', node: 'dune', text: 'Hold Dune Station' }, { kind: 'node', node: 'array', text: 'Hold Comm Array Tal' }, { kind: 'node', node: 'mi_kesh', text: 'Hold Kesh Landing' }] } },
  { id: 3, name: 'The Foundry', from: 6.25, to: 10.25, minDays: 2.5, maxDays: 5.0, target: { REP: 'tessaro', CIS: 'tessaro' },
    brief: { REP: 'Storm Fort Ruun and the Foundry Complex. Finish the droids on Mirrin.', CIS: 'The foundry must not fall. Hold Fort Ruun and keep the orbit contested.' },
    obj: { REP: [{ kind: 'node', node: 'foundry', text: 'Take the Foundry Complex' }, { kind: 'node', node: 'ruun', text: 'Take Fort Ruun' }, { kind: 'control', planet: 'mirrin', min: 1, text: 'Clear every droid position on Mirrin' }],
      CIS: [{ kind: 'node', node: 'foundry', text: 'Hold the Foundry Complex' }, { kind: 'node', node: 'ruun', text: 'Hold Fort Ruun' }, { kind: 'contest', sys: 'tessaro', text: 'Deny the Republic orbital superiority' }] } },
  { id: 4, name: 'Kelvarek', from: 10.25, to: 15.25, minDays: 2.5, maxDays: 99, target: { REP: 'kelvarek', CIS: 'kelvarek' },
    brief: { REP: 'Carry the war to the foundry world: land on Kelvarek, take the orbital elevator, win its orbit.', CIS: 'Defend the foundry world. Foundry Prime and the orbital elevator must hold.' },
    obj: { REP: [{ kind: 'foothold', planet: 'kelvarek', text: 'Establish a beachhead on Kelvarek' }, { kind: 'node', node: 'ke_elev', text: 'Take the Orbital Elevator' }, { kind: 'orbit', sys: 'kelvarek', text: 'Win orbit over Kelvarek' }],
      CIS: [{ kind: 'node', node: 'ke_foundry', text: 'Hold Foundry Prime' }, { kind: 'node', node: 'ke_elev', text: 'Hold the Orbital Elevator' }, { kind: 'control', planet: 'tessaro', min: 0.2, text: 'Keep a fifth of Tessaro' }] } },
];

// ---- events: each has a condition and a daily chance once the condition holds ----------
// (reinforcements are not on this list: generals ask for them and the Senate / Council votes, see 09_reinforce.js)
const CAMPAIGN_EVENTS = [
  { id: 'approp', side: 'REP', name: 'Senate appropriations vote', desc: 'The war budget comes up for a vote. Approval of 50% or more passes it in full.', odds: 0.5, cd: 3, cond: () => dayOf(W.t) > 2, run: () => {
    const S = W.sides.REP;
    if (S.approval >= 50) { S.credits += 400; S.approval += 2; return 'The Senate passes the war appropriation: +400 credits.'; }
    S.credits += 150; S.approval -= 2; return 'The appropriation passes narrowly with conditions: +150 credits, −2 approval.';
  } },
  { id: 'techno', side: 'CIS', name: 'Techno Union shipment', desc: 'Credits and machine tools for the foundries — while the Confederacy holds a foundry.', odds: 0.4, cd: 3, cond: () => dayOf(W.t) > 2 && (W.nodes.foundry.owner === CIS || W.nodes.ke_foundry.owner === CIS), run: () => {
    const S = W.sides.CIS; S.credits += 400; S.buffs.push({ prod: 1.3, until: W.t + 360, name: 'Techno Union tooling' });
    return 'Techno Union shipment delivered: +400 credits, production +30% for six hours.';
  } },
  { id: 'jedi', side: 'REP', name: 'Jedi Council inspection', desc: 'A Jedi Master reviews the campaign. On schedule: approval rises. Behind: the Senate hears about it.', odds: 0.35, once: true, cond: () => dayOf(W.t) > 5, run: () => {
    const S = W.sides.REP, met = W.campaign.score.REP, due = W.campaign.due.REP;
    if (met >= due * 0.5) { S.approval += 5; return 'The Jedi Council is satisfied with the campaign: +5 approval.'; }
    S.approval -= 3; return 'The Jedi Council reports the campaign behind schedule: −3 approval.';
  } },
  { id: 'council', side: 'CIS', name: 'Council emergency session', desc: 'When Tessaro is slipping away, the Separatist Council reviews the war.', odds: 0.5, cd: 3, cond: () => W.planets.tessaro.control >= 0.5 || W.nodes.khar.owner === REP, run: () => {
    const S = W.sides.CIS;
    if (W.planets.tessaro.control >= 0.5) { S.approval -= 5; return 'The Council rages over the loss of Tessaro: −5 confidence.'; }
    S.approval += 4; return 'The Council is reassured — Tessaro holds: +4 confidence.';
  } },
  { id: 'hearing', side: 'REP', name: 'Senate oversight hearing', desc: 'Once casualties mount, the Senate weighs them against results.', odds: 0.4, cd: 4, cond: () => W.sides.REP.stats.infLost - (W.sides.REP.stats.frontInf || 0) > 1500 && dayOf(W.t) > 5, run: () => {
    const S = W.sides.REP, lost = S.stats.infLost - (S.stats.frontInf || 0), gains = W.campaign.score.REP;   // (the Varn Reach campaign's own casualties)
    const d = clamp(Math.round(gains * 1.2 - lost / 900), -8, 6);
    S.approval += d; return `Oversight hearing: ${Math.round(lost)} clone casualties so far. Approval ${d >= 0 ? '+' : ''}${d}.`;
  } },
  { id: 'surge', side: 'CIS', name: 'Foundry surge', desc: 'If the war turns against it, the Techno Union runs every foundry double shifts for a day.', odds: 0.5, once: true, cond: () => dayOf(W.t) > 5 && W.nodes.ke_foundry.owner === CIS && (W.sides.CIS.approval < 45 || W.planets.tessaro.control > 0.6), run: () => {
    const S = W.sides.CIS; S.buffs.push({ foundry: 2, prod: 1.25, until: W.t + DAY_LEN, name: 'Foundry surge' });
    const n = W.nodes.ke_foundry;
    if (n.owner === CIS && !n.battleId) { const bn = mkBattalion(CIS, null, 'kelvarek', null, 0.8); bn.status = 'idle'; arriveNode(bn, 'ke_foundry'); }
    return 'Foundry surge: foundry output doubled for a day, and a battalion ships at once.';
  } },
  { id: 'virus', side: 'CIS', name: 'Reprogramming virus', desc: 'Republic slicers get a virus into the Kelvarek droid net — likelier once the Republic has troops there.', odds: 0.3, cd: 3, cond: () => dayOf(W.t) > 4 && (W.planets.kelvarek.nodes.some(id => W.nodes[id].owner === REP) || W.sides.REP.pol && W.sides.REP.pol.intel > 40), run: () => {
    W.planets.kelvarek.sliced = W.t + DAY_LEN / 8;
    return 'A virus in the Kelvarek droid network: command signal −0.2 for three hours.';
  } },
  { id: 'mercs', side: 'CIS', name: 'Mercenaries hired', desc: 'The Commerce Guild pays a mercenary company to hold the Mirrin raid when it is about to collapse.', odds: 0.6, cd: 3, cond: () => dayOf(W.t) > 3 && W.planets.mirrin.control > 0.85 && W.planets.mirrin.nodes.some(id => W.nodes[id].owner === CIS && !W.nodes[id].battleId) && W.sides.CIS.credits > 250, run: () => {
    const lz = W.planets.mirrin.nodes.find(id => W.nodes[id].owner === CIS && !W.nodes[id].battleId);
    if (!lz) return 'The mercenaries could not land.';
    W.sides.CIS.credits -= 200;
    const bn = mkBattalion(CIS, null, 'mirrin', null, 0.6); bn.status = 'idle'; arriveNode(bn, lz);
    return `A mercenary-backed droid battalion lands at ${W.nodes[lz].name} (−200 credits).`;
  } },
  { id: 'convoy', side: 'REP', name: 'Supply convoy ambushed', desc: 'While Separatist ships contest Mirrin\'s orbit, raiders hit Republic supply convoys.', odds: 0.8, cd: 1.5, cond: () => dayOf(W.t) > 2 && sideOrbit('mirrin', CIS) > 0.2, run: () => {
    W.sides.REP.credits = Math.max(0, W.sides.REP.credits - 180); W.sides.REP.approval -= 2;
    return 'A supply convoy is lost off Mirrin: −180 credits, −2 approval.';
  } },
  { id: 'sabotage', side: 'REP', name: 'Saboteurs at a depot', desc: 'Separatist commandos hit a Republic-held position next to the front.', odds: 0.3, cd: 3, cond: () => dayOf(W.t) > 2 && Object.values(W.nodes).some(n => n.owner === REP && !n.battleId && neighbors(n.id).some(m => W.nodes[m].owner === CIS)), run: () => {
    const cands = Object.values(W.nodes).filter(n => n.owner === REP && !n.battleId && neighbors(n.id).some(m => W.nodes[m].owner === CIS));
    const n = pick(cands); n.gar = (n.gar || 0) * 0.5; n.sabotaged = W.t + DAY_LEN / 6; n.aa = Math.max(0, (n.aa || 0) - 1);
    return `Saboteurs strike ${n.name}: garrison halved, anti-air and supply out for four hours.`;
  } },
  { id: 'raidrim', side: 'CIS', name: 'Republic raid on the trade lanes', desc: 'Republic corvettes raid Separatist shipping while the Republic holds the Tessaro orbit.', odds: 0.5, cd: 2, cond: () => dayOf(W.t) > 3 && sideOrbit('tessaro', REP) >= 0.6, run: () => {
    W.sides.CIS.credits = Math.max(0, W.sides.CIS.credits - 160); if (typeof blocShift === 'function') blocShift(CIS, 'tf', -3);
    return 'Republic raiders hit Separatist convoys: −160 credits, the Trade Federation complains.';
  } },
];

// ---- weather: forecast a day ahead, real with the forecast's probability ----------------
const WEATHER = {
  tessaro: [{ kind: 'Sandstorm', odds: 0.45, hrs: [3, 6], mul: 0.65, slow: 0.85, air: 0, sight: 0.55, desc: 'all fire −35%, aircraft grounded, sight halved' },
    { kind: 'Heat haze', odds: 0.3, hrs: [4, 8], mul: 0.9, air: 0.8, sight: 0.8, desc: 'fire −10%, long sight lines shimmer' }],
  mirrin: [{ kind: 'Monsoon', odds: 0.5, hrs: [3, 6], mul: 0.75, slow: 0.6, air: 0.35, sight: 0.75, desc: 'fire −25%, movement −40%, most aircraft grounded' },
    { kind: 'Fog', odds: 0.35, hrs: [2, 5], mul: 0.85, air: 0.6, sight: 0.55, desc: 'sight nearly halved, fire −15%' }],
  kelvarek: [{ kind: 'Ash storm', odds: 0.4, hrs: [3, 6], mul: 0.75, slow: 0.9, air: 0, sight: 0.6, desc: 'fire −25%, aircraft grounded' },
    { kind: 'Acid rain', odds: 0.25, hrs: [2, 4], mul: 0.9, slow: 0.85, air: 0.7, desc: 'fire −10%, movement −15%' }],
};
function forecastTick() {
  W.forecast = W.forecast || {};
  W.fcWindow = W.fcWindow || {};
  for (const pid in W.planets) {
    if (!WEATHER[pid]) WEATHER[pid] = WEATHER[{ desert: 'tessaro', jungle: 'mirrin', industrial: 'kelvarek' }[W.planets[pid].biome] || 'tessaro'];
    const F = (W.forecast[pid] || []).filter(f => f.end > W.t);
    // look a day ahead, a quarter day at a time
    let w0 = Math.max(W.fcWindow[pid] || 0, W.t + DAY_LEN * 0.5);
    for (; w0 < W.t + DAY_LEN; w0 += DAY_LEN / 4) {
      for (const T of WEATHER[pid]) {
        if (rand() > T.odds / 4) continue;
        const start = w0 + rand() * DAY_LEN / 4, dur = (T.hrs[0] + rand() * (T.hrs[1] - T.hrs[0])) / 24 * DAY_LEN;
        const p = 0.55 + rand() * 0.4;
        F.push({ kind: T.kind, start, end: start + dur, p, real: rand() < p, started: false });
      }
    }
    W.fcWindow[pid] = w0;
    // the weather arrives (or the front blows past)
    for (const f of F) {
      if (f.started || W.t < f.start) continue;
      f.started = true;
      const T = WEATHER[pid].find(x => x.kind === f.kind);
      if (f.real) {
        W.weather = W.weather || {};
        W.weather[pid] = { kind: f.kind, until: f.end, mul: T.mul, slow: T.slow || 1, air: T.air === undefined ? 1 : T.air, sight: T.sight || 1 };
        logEvent(null, 5, `${f.kind} over ${W.planets[pid].name} until ${fmtDate(f.end)}: ${T.desc}.`, { ceil: 8, kind: 'major' });
        campLog(null, `${f.kind} on ${W.planets[pid].name}.`, 'event');
      } else logEvent(null, 5, `The ${f.kind.toLowerCase()} forecast for ${W.planets[pid].name} blows past.`, { ceil: 6 });
    }
    W.forecast[pid] = F;
  }
}
function forecastFor(pid, within) { return ((W.forecast && W.forecast[pid]) || []).filter(f => !f.started && f.start - W.t < (within || DAY_LEN)).sort((a, b) => a.start - b.start); }
function weatherNow(pid) { const w = W.weather && W.weather[pid]; return w && w.until > W.t ? w : null; }
function hourOf(t) { return ((t / DAY_LEN * 24 + DAY0_HOUR) % 24 + 24) % 24; }
function nightAmt(t) { const h = hourOf(t); return h >= 21 || h < 4 ? 1 : h >= 19 ? (h - 19) / 2 : h < 6 ? (6 - h) / 2 : 0; }   // 0 day … 1 deep night
function sightMul(t, pid) { const w = pid && weatherNow(pid); return (1 - 0.3 * nightAmt(t)) * (w ? w.sight : 1); }
function weatherMul(pid) { const w = weatherNow(pid); return w ? w.mul : 1; }
function weatherSlow(pid) { const w = weatherNow(pid); return w && w.slow ? w.slow : 1; }
function weatherAir(pid) { const w = weatherNow(pid); return w && w.air !== undefined ? w.air : 1; }

function initCampaign() {
  W.campaign = { phase: 0, results: [], fired: {}, firedN: {}, log: [], score: { REP: 0, CIS: 0 }, due: { REP: 0, CIS: 0 }, reviewed: false, verdict: null, lastSample: -999, span: [], hold: { REP: null, CIS: null } };
  for (const P of PHASES) for (const s of SIDES) for (const o of P.obj[s]) o.side = s;
  startPhase(0, true);
  sampleCampaign(true);
  forecastTick();
}
function curPhase() { return W.campaign && PHASES[W.campaign.phase]; }
function campaignTarget(side) { const P = curPhase(); return P && inVarn() ? P.target[side] : null; }
function phaseObjectiveNodes(side) { const P = curPhase(); return P && inVarn() ? P.obj[side].filter(o => o.kind === 'node').map(o => o.node) : []; }
function campLog(side, text, kind) { W.campaign.log.push({ t: W.t, side, text, kind: kind || 'info' }); if (W.campaign.log.length > 200) W.campaign.log.shift(); }
// when a phase ran (or is expected to run), in day values
function phaseSpan(i) {
  const C = W.campaign, sp = C.span[i];
  if (sp && sp.to) return { from: dayOf(sp.from), to: dayOf(sp.to), done: true };
  if (sp) return { from: dayOf(sp.from), to: Math.max(dayOf(W.t), dayOf(sp.from) + PHASES[i].to - PHASES[i].from), now: true };
  // later phases: shifted by however early or late the current one started
  const cur = C.span[C.phase], shift = cur ? dayOf(cur.from) - PHASES[C.phase].from : 0;
  return { from: PHASES[i].from + shift, to: Math.min(16.25, PHASES[i].to + shift) };
}
function phaseDeadline(i) { const sp = W.campaign.span[i]; return sp ? sp.from + PHASES[i].maxDays * DAY_LEN : tOfDay(PHASES[i].to); }

function startPhase(i, quiet) {
  const P = PHASES[i];
  W.campaign.phase = i;
  W.campaign.span[i] = { from: W.t, to: null };
  W.campaign.hold = { REP: null, CIS: null };
  for (const s of SIDES) {
    W.sides[s].goal = { text: `${P.name}: ${P.brief[s]}`, target: P.target[s], t: W.t };
    if (!quiet) logEvent(s, 8, `Phase ${['I', 'II', 'III', 'IV'][i]} — ${P.name} begins. ${P.obj[s].map(o => o.text).join(' · ')}.`, { ceil: 8, kind: 'major' });
  }
  campLog(null, `Phase ${['I', 'II', 'III', 'IV'][i]}: ${P.name} begins.`, 'phase');
}
function endPhase(i, why) {
  const P = PHASES[i], res = { id: P.id, name: P.name, t: W.t, met: {}, why };
  if (W.campaign.span[i]) W.campaign.span[i].to = W.t;
  for (const s of SIDES) {
    const S = W.sides[s];
    const met = P.obj[s].map(objMet), n = met.filter(Boolean).length;
    res.met[s] = met;
    const dAp = n * 3 - (met.length - n) * 2 + (n === met.length ? 2 : 0);
    S.approval = clamp(S.approval + dAp, 0, 100);
    if (n === met.length) S.credits += 250;
    W.campaign.score[s] += n; W.campaign.due[s] += met.length;
    if (s === PL.side) meritPhase(n, met.length);
    const word = n === met.length ? 'all objectives met' : n === 0 ? 'every objective missed' : `${n} of ${met.length} objectives met`;
    logEvent(s, 8, `Phase ${['I', 'II', 'III', 'IV'][i]} (${P.name}) ends — ${why}: ${word}. ${s === REP ? 'Senate approval' : 'Council confidence'} ${dAp >= 0 ? '+' : ''}${dAp}${n === met.length ? ', +250 credits' : ''}.`, { ceil: 8, kind: n >= met.length / 2 ? 'good' : 'bad' });
  }
  W.campaign.results[i] = res;
  campLog(null, `Phase ${['I', 'II', 'III', 'IV'][i]} ends (${why}) — Republic ${res.met.REP.filter(Boolean).length}/3, Separatists ${res.met.CIS.filter(Boolean).length}/3.`, 'phase');
}

function campaignTick() {
  const C = W.campaign; if (!C) return;
  const d = dayOf(W.t);
  // phases advance on objectives, not dates
  const P = PHASES[C.phase];
  if (P && !C.results[C.phase] && !C.reviewed) {
    const sp = C.span[C.phase], age = (W.t - sp.from) / DAY_LEN;
    const rep = P.obj.REP.filter(objMet).length, cis = P.obj.CIS.filter(objMet).length;
    C.hold.REP = rep >= 2 ? (C.hold.REP === null ? W.t : C.hold.REP) : null;
    C.hold.CIS = cis === 3 ? (C.hold.CIS === null ? W.t : C.hold.CIS) : null;
    const last = C.phase + 1 >= PHASES.length;
    let why = null;
    C.hold.REP3 = rep === 3 ? (C.hold.REP3 == null ? W.t : C.hold.REP3) : null;
    if (age >= P.minDays && C.hold.REP3 != null && W.t - C.hold.REP3 >= DAY_LEN * 0.25) why = 'objectives taken';
    else if (!last && age >= P.minDays + 0.5 && C.hold.REP !== null && W.t - C.hold.REP >= DAY_LEN * 0.75) why = 'objectives taken';
    else if (age >= P.minDays && C.hold.CIS !== null && W.t - C.hold.CIS >= DAY_LEN * 0.5 && !last) why = 'the offensive has stalled';
    else if (age >= P.maxDays) why = 'time ran out';
    if (why) {
      endPhase(C.phase, why);
      if (!last) startPhase(C.phase + 1);
      else if (why === 'objectives taken' && !C.reviewed) { C.reviewed = true; C.verdict = campaignVerdict(); logEvent(null, 8, `CAMPAIGN REVIEW — ${C.verdict.title}. ${C.verdict.text}`, { ceil: 8, kind: 'major' }); campLog(null, `Campaign review (early — Kelvarek falls): ${C.verdict.title}.`, 'phase'); }
    }
  }
  // events: possible once their condition holds, with a daily chance (they are Varn Reach's: only while it is fought in detail)
  if (inVarn()) for (const E of CAMPAIGN_EVENTS) {
    if (!eventPossible(E) || rand() >= E.odds / DAY_LEN) continue;
    let txt = '';
    try { txt = E.run() || ''; } catch (e) { console.error(e); }
    for (const s of SIDES) W.sides[s].approval = clamp(W.sides[s].approval, 0, 100);
    C.fired[E.id] = { t: W.t, text: txt }; C.firedN[E.id] = (C.firedN[E.id] || 0) + 1;
    logEvent(E.side, 8, `${E.name}: ${txt}`, { ceil: 8, kind: 'major' });
    campLog(E.side, `${E.name} — ${txt}`, 'event');
  }
  if (every('forecast', 30, 1)) forecastTick();
  // the review on Day 15
  if (!C.reviewed && d >= CAMPAIGN_END) { C.reviewed = true; if (!C.results[C.phase]) endPhase(C.phase, 'campaign review'); C.verdict = campaignVerdict(); logEvent(null, 8, `CAMPAIGN REVIEW — ${C.verdict.title}. ${C.verdict.text}`, { ceil: 8, kind: 'major' }); campLog(null, `Campaign review: ${C.verdict.title}.`, 'phase'); }
  sampleCampaign(false);
}
function sampleCampaign(force) {
  const C = W.campaign;
  if (!force && W.t - C.lastSample < 20) return;
  C.lastSample = W.t;
  const r = { t: W.t, c: {}, o: {}, ap: { REP: W.sides.REP.approval, CIS: W.sides.CIS.approval } };
  for (const pid of ['tessaro', 'mirrin', 'kelvarek']) { r.c[pid] = varnCtl(pid, REP); r.o[pid] = varnOrbit(pid, REP); }
  W.ctlHistory.push(r);
  if (W.ctlHistory.length > 1200) W.ctlHistory.splice(0, W.ctlHistory.length - 1200);
}
function campaignVerdict() {
  const C = W.campaign;
  let rep = C.score.REP - C.score.CIS;
  const own = pid => varnCtl(pid, REP);
  rep += (own('tessaro') - 0.5) * 6 + (own('mirrin') - 0.5) * 4 + (own('kelvarek') - 0.5) * 8;
  rep += (W.sides.REP.approval - W.sides.CIS.approval) / 20;
  const title = rep >= 6 ? 'Decisive Republic victory' : rep >= 2 ? 'Republic victory' : rep > -2 ? 'Stalemate in Varn Reach' : rep > -6 ? 'Separatist victory' : 'Decisive Separatist victory';
  const text = `Objectives: Republic ${C.score.REP}/${C.due.REP}, Separatists ${C.score.CIS}/${C.due.CIS}. Republic holds ${Math.round(own('tessaro') * 100)}% of Tessaro, ${Math.round(own('mirrin') * 100)}% of Mirrin, ${Math.round(own('kelvarek') * 100)}% of Kelvarek. The war goes on.`;
  return { title, text, score: rep };
}
// events a side can see coming: its own, and anything that has happened
function knownEvents(side) { return CAMPAIGN_EVENTS.filter(E => !side || E.side === side || W.campaign.fired[E.id]); }
function eventPossible(E) { const C = W.campaign; if (E.once && C.fired[E.id]) return false; if (C.fired[E.id] && W.t - C.fired[E.id].t < (E.cd || 2) * DAY_LEN) return false; try { return !!E.cond(); } catch (e) { return false; } }

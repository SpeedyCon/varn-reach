// ============================================================================
//  POLITICS — the Senate and the Separatist Parliament.
//  Approval is the weighted support of four political blocs. Political capital
//  pays for lobbying, policies, directives and firing generals. Bills come to
//  a vote, crises force a choice with consequences that land later, the war
//  budget is split five ways, intelligence buys operations against the enemy,
//  and the generals you appoint change how the AI below you fights.
// ============================================================================

const BLOCS = {
  REP: [
    { id: 'loyal', name: 'Loyalist Committee', w: 0.3, sens: 0.8, start: 72, wants: 'Victories and a strong Chancellor. They back emergency powers and spending on the war.' },
    { id: 'core', name: 'Core Worlds', w: 0.3, sens: 1.3, start: 56, wants: 'Low casualties, no bombardment of cities, money spent at home.' },
    { id: 'rim', name: 'Outer Rim Delegation', w: 0.2, sens: 1.0, start: 52, wants: 'Protection: keep Mirrin safe and take the fight to the droids.' },
    { id: 'ind', name: 'War Industry', w: 0.2, sens: 0.8, start: 64, wants: 'Contracts: fleet and industry spending.' },
  ],
  CIS: [
    { id: 'tf', name: 'Trade Federation', w: 0.3, sens: 1.0, start: 60, wants: 'Spaceports and trade lanes: hold Khar City and Tessaro\'s orbit.' },
    { id: 'tu', name: 'Techno Union', w: 0.25, sens: 0.8, start: 62, wants: 'The foundries: keep the Foundry Complex and Foundry Prime.' },
    { id: 'ibc', name: 'InterGalactic Banking Clan', w: 0.25, sens: 1.2, start: 54, wants: 'A return on investment: low spending, no defaults, no reckless losses.' },
    { id: 'cg', name: 'Commerce Guild', w: 0.2, sens: 1.1, start: 56, wants: 'Plunder: the Mirrin raid has to pay.' },
  ],
};
const BUDGET_KEYS = ['fleet', 'army', 'ind', 'intel', 'home'];
const BUDGET_DEF = { fleet: 0.25, army: 0.25, ind: 0.30, intel: 0.10, home: 0.10 };
const BUDGET_NAME = { fleet: 'Fleet', army: 'Army', ind: 'Industry', intel: 'Intelligence', home: 'Home front' };
const BUDGET_TIP = {
  fleet: 'Warship construction speed and fleet repairs.',
  army: 'Battalion and armor construction speed, and replacements for battalions resting behind the lines.',
  ind: 'The industrial base: credits income.',
  intel: 'Intelligence points for operations, and better estimates of the enemy at the strategic levels.',
  home: 'Propaganda and the home front: approval drifts up (the Core Worlds and the Banking Clan like it).',
};
function budgetMul(side, key) { const S = W.sides[side]; const b = S.pol && S.pol.budget; return b ? 0.5 + 0.5 * b[key] / BUDGET_DEF[key] : 1; }

// ---- generals: traits change how the AI below the player fights on that world ----
const TRAITS = {
  aggressive: { name: 'Aggressive', desc: 'Attacks at lower odds (−15% to the ratio needed).' },
  cautious: { name: 'Cautious', desc: 'Waits for better odds (+20%); defenders dig in harder (+12% cover).' },
  logistician: { name: 'Logistician', desc: 'Replacements 60% faster on this world.' },
  artillery: { name: 'Artillery officer', desc: 'Artillery and air support recharge 30% faster.' },
  beloved: { name: 'Beloved by the troops', desc: 'Clone morale recovers 60% faster.' },
  networked: { name: 'Network specialist', desc: 'Droid command signal +0.1 on this world.' },
  butcher: { name: 'Butcher', desc: 'Fights 10% harder, and loses 10% more troops doing it.' },
  glory: { name: 'Glory hound', desc: 'Chases high-value objectives; every capture is good press (+1.5 approval).' },
};
const CMD_POOL = {
  REP: [
    { name: 'Jedi General Taal Vey', traits: ['aggressive', 'glory'] }, { name: 'Jedi General Orra Sendt', traits: ['cautious', 'logistician'] },
    { name: 'Jedi Master Kesh Doranne', traits: ['beloved'] }, { name: 'Jedi General Ysa Kell', traits: ['artillery', 'cautious'] },
    { name: 'Jedi General Bram Okonde', traits: ['aggressive', 'butcher'] }, { name: 'Jedi Knight Petra Lonn', traits: ['logistician', 'beloved'] },
    { name: 'Jedi General Ilo Marrek', traits: ['artillery'] }, { name: 'Jedi Master Senna Vaul', traits: ['beloved', 'cautious'] },
  ],
  CIS: [
    { name: 'Tactical Droid TX-41', traits: ['aggressive'] }, { name: 'General Vorrak Thane', traits: ['aggressive', 'butcher'] },
    { name: 'Tactical Droid TA-205', traits: ['cautious', 'networked'] }, { name: 'Commander Ossa Brell', traits: ['glory', 'aggressive'] },
    { name: 'Tactical Droid TV-9', traits: ['artillery', 'networked'] }, { name: 'Overseer Grath Molle', traits: ['logistician'] },
    { name: 'Tactical Droid TJ-77', traits: ['cautious', 'artillery'] }, { name: 'General Khaine Ruul', traits: ['butcher', 'glory'] },
  ],
};
function planetCmd(side, pid) { const S = W.sides[side]; return S.pol && S.pol.cmds && pid ? S.pol.cmds[pid] : null; }
function cmdHas(side, pid, trait) { const c = planetCmd(side, pid); return !!(c && c.traits.includes(trait)); }
function cmdMul(side, pid, key) {
  const c = planetCmd(side, pid); if (!c) return 1;
  let m = 1;
  for (const t of c.traits) {
    if (key === 'thr') m *= t === 'aggressive' ? 0.85 : t === 'cautious' ? 1.2 : 1;
    else if (key === 'def') m *= t === 'cautious' ? 1.12 : 1;
    else if (key === 'repl') m *= t === 'logistician' ? 1.6 : 1;
    else if (key === 'arty') m *= t === 'artillery' ? 0.7 : 1;
    else if (key === 'morale') m *= t === 'beloved' ? 1.6 : 1;
    else if (key === 'dmg') m *= t === 'butcher' ? 1.1 : 1;
    else if (key === 'loss') m *= t === 'butcher' ? 1.1 : 1;
    else if (key === 'value') m *= t === 'glory' ? 1.5 : 1;
  }
  return m;
}
function cmdSig(pid) { return cmdHas(CIS, pid, 'networked') ? 0.1 : 0; }

// ---- bills ----
const BILLS = {
  REP: [
    { id: 'mca', name: 'Military Creation Act II', desc: 'Funds another wave of clones from Kamino.', yes: 'Battalion and armor production +25% for 2 days, +200 credits.', stance: { loyal: 0.78, core: 0.36, rim: 0.66, ind: 0.8 },
      pass: (S, am) => { S.buffs.push({ prodArmy: am ? 1.12 : 1.25, until: W.t + 2 * DAY_LEN, name: 'Military Creation Act' }); S.credits += am ? 100 : 200; } },
    { id: 'powers', name: 'Emergency Powers Extension', desc: 'Extends the Chancellor\'s emergency powers.', yes: '+25 political capital; policy cooldowns halved for 2 days.', stance: { loyal: 0.9, core: 0.22, rim: 0.56, ind: 0.62 },
      pass: (S, am) => { S.pol.cap = Math.min(100, S.pol.cap + (am ? 12 : 25)); S.buffs.push({ cdMul: am ? 0.75 : 0.5, until: W.t + 2 * DAY_LEN, name: 'Emergency powers' }); } },
    { id: 'rimdef', name: 'Outer Rim Defense Appropriation', desc: 'Earmarks money for the Mirrin front.', yes: '+350 credits; Outer Rim Delegation +8.', stance: { loyal: 0.62, core: 0.38, rim: 0.95, ind: 0.7 },
      pass: (S, am) => { S.credits += am ? 200 : 350; blocShift(REP, 'rim', am ? 4 : 8); } },
    { id: 'civil', name: 'Civilian Protection Act', opp: true, desc: 'Opposition bill: bans orbital bombardment of cities and spaceports.', yes: 'No Republic bombardment of cities or spaceports for 3 days. Core Worlds +8.', stance: { loyal: 0.22, core: 0.86, rim: 0.42, ind: 0.3 },
      pass: (S, am) => { S.pol.noCityBombard = W.t + (am ? 1.5 : 3) * DAY_LEN; blocShift(REP, 'core', am ? 4 : 8); } },
    { id: 'bonds', name: 'War Bonds Issue', desc: 'Borrow against future revenue.', yes: '+600 credits now; income −10% for 3 days.', stance: { loyal: 0.6, core: 0.46, rim: 0.5, ind: 0.86 },
      pass: (S, am) => { S.credits += am ? 350 : 600; S.buffs.push({ income: am ? 0.95 : 0.9, until: W.t + 3 * DAY_LEN, name: 'War bond repayments' }); } },
    { id: 'oversight', name: 'War Oversight Committee', opp: true, desc: 'Opposition bill: a Senate committee will audit the conduct of the war.', yes: 'Policy cooldowns +50% for 2 days; −10 political capital; Core Worlds +8.', stance: { loyal: 0.16, core: 0.8, rim: 0.46, ind: 0.3 },
      pass: (S, am) => { S.buffs.push({ cdMul: am ? 1.25 : 1.5, until: W.t + 2 * DAY_LEN, name: 'Oversight committee' }); S.pol.cap = Math.max(0, S.pol.cap - (am ? 5 : 10)); blocShift(REP, 'core', am ? 4 : 8); } },
  ],
  CIS: [
    { id: 'expand', name: 'Droid Army Expansion', desc: 'The Techno Union\'s plan for new foundry lines.', yes: 'Battalion and armor production +30% for 2 days. Techno Union +6.', stance: { tf: 0.6, tu: 0.92, ibc: 0.3, cg: 0.55 },
      pass: (S, am) => { S.buffs.push({ prodArmy: am ? 1.15 : 1.3, until: W.t + 2 * DAY_LEN, name: 'Droid army expansion' }); blocShift(CIS, 'tu', am ? 3 : 6); } },
    { id: 'loan', name: 'Banking Clan War Loan', desc: 'A loan against the Confederacy\'s future.', yes: '+700 credits now; income −12% for 3 days.', stance: { tf: 0.66, tu: 0.62, ibc: 0.84, cg: 0.5 },
      pass: (S, am) => { S.credits += am ? 400 : 700; S.buffs.push({ income: am ? 0.94 : 0.88, until: W.t + 3 * DAY_LEN, name: 'Loan interest' }); } },
    { id: 'embargo', name: 'Mirrin Trade Embargo', desc: 'The Commerce Guild wants Mirrin\'s exports cut off.', yes: 'Republic income −10% for 2 days; Commerce Guild +8.', stance: { tf: 0.5, tu: 0.45, ibc: 0.4, cg: 0.92 },
      pass: (S, am) => { W.sides.REP.buffs.push({ income: am ? 0.95 : 0.9, until: W.t + 2 * DAY_LEN, name: 'Separatist embargo' }); blocShift(CIS, 'cg', am ? 4 : 8); } },
    { id: 'audit', name: 'Council War Audit', opp: true, desc: 'Banking Clan motion: the Council must account for its losses.', yes: 'Production −15% for 1 day; −10 political capital; Banking Clan +8.', stance: { tf: 0.4, tu: 0.2, ibc: 0.88, cg: 0.45 },
      pass: (S, am) => { S.buffs.push({ prod: am ? 0.93 : 0.85, until: W.t + DAY_LEN, name: 'War audit' }); S.pol.cap = Math.max(0, S.pol.cap - (am ? 5 : 10)); blocShift(CIS, 'ibc', am ? 4 : 8); } },
    { id: 'priority', name: 'Foundry Priority Act', desc: 'All foundry output to the Varn Reach front.', yes: 'Production +20% for 2 days; Trade Federation −4.', stance: { tf: 0.4, tu: 0.85, ibc: 0.5, cg: 0.5 },
      pass: (S, am) => { S.buffs.push({ prod: am ? 1.1 : 1.2, until: W.t + 2 * DAY_LEN, name: 'Foundry priority' }); blocShift(CIS, 'tf', am ? -2 : -4); } },
  ],
};
// ---- crises: a choice now, consequences later ----
const CRISES = {
  REP: [
    { id: 'refugees', name: 'Refugees from Mirrin', text: 'Thousands of refugees from the Mirrin delta reach the Core. The Outer Rim delegation demands relief; the Core Worlds want them sent elsewhere.', opts: [
      { l: 'Fund a relief fleet', d: '−220 credits. Outer Rim +10, Core Worlds +3.', run: S => { S.credits -= 220; blocShift(REP, 'rim', 10); blocShift(REP, 'core', 3); } },
      { l: 'Send them to the Mid Rim', d: 'Core Worlds +6, Outer Rim −10. The press may find out within a day (40%: −4 approval).', run: S => { blocShift(REP, 'core', 6); blocShift(REP, 'rim', -10); later(REP, DAY_LEN, 'news', { p: 0.4, d: -4, text: 'The refugee scandal breaks: the Mid Rim camps are on every holonet.' }); } },
      { l: 'Make them a cause', d: '−10 political capital. Loyalists +6, everyone +2 now; Core Worlds −4 in a day when the cost comes due.', run: S => { S.pol.cap -= 10; blocShift(REP, 'loyal', 6); for (const b of S.pol.blocs) b.sup += 2; later(REP, DAY_LEN, 'bloc', { id: 'core', d: -4 }); } } ] },
    { id: 'truce', name: 'A Jedi asks for a truce at Khar City', text: 'A Jedi General asks for six hours to evacuate civilians from Khar City before the assault goes on.', need: () => varnNode('khar').owner === CIS, opts: [
      { l: 'Grant the truce', d: 'Republic forces on Tessaro hold back for 6 hours. Core Worlds +8, Loyalists −4.', run: S => { S.pol.directives.push({ kind: 'caution', world: 'tessaro', until: W.t + DAY_LEN / 4, text: 'Truce at Khar City' }); blocShift(REP, 'core', 8); blocShift(REP, 'loyal', -4); } },
      { l: 'Deny it', d: 'The assault goes on. Loyalists +3. If Khar City is fought over in the next half day: −4 approval.', run: S => { blocShift(REP, 'loyal', 3); later(REP, DAY_LEN / 2, 'khar', { d: -4, text: 'Civilian casualties at Khar City make the holonews.' }); } } ] },
    { id: 'defect', name: 'Defect in a clone batch', text: 'Kamino reports a growth defect in a batch of clones bound for Varn Reach.', opts: [
      { l: 'Recall the batch', d: 'Army production −50% for a day. Core Worlds +3.', run: S => { S.buffs.push({ prodArmy: 0.5, until: W.t + DAY_LEN, name: 'Batch recall' }); blocShift(REP, 'core', 3); } },
      { l: 'Ship them anyway', d: 'Loyalists +2. New battalions arrive green for 2 days; 30% chance the story leaks (−5 approval).', run: S => { blocShift(REP, 'loyal', 2); S.pol.greenUntil = W.t + 2 * DAY_LEN; if (rand() < 0.3) later(REP, DAY_LEN * 0.7, 'news', { p: 1, d: -5, text: 'Leak: defective clones were sent to the front.' }); } },
      { l: 'Pay Kamino to fix it', d: '−180 credits, army production −20% for a day.', run: S => { S.credits -= 180; S.buffs.push({ prodArmy: 0.8, until: W.t + DAY_LEN, name: 'Kamino rework' }); } } ] },
    { id: 'leak', name: 'Casualty figures leaked', text: 'A senator has leaked the true casualty figures from Varn Reach.', opts: [
      { l: 'Hold a press briefing', d: '−15 political capital, +2 approval.', run: S => { S.pol.cap -= 15; S.approval += 2; } },
      { l: 'Classify everything', d: '−1 approval now; 50% chance of a scandal within a day (−7).', run: S => { S.approval -= 1; later(REP, DAY_LEN * 0.6, 'news', { p: 0.5, d: -7, text: 'Cover-up scandal: the classified casualty reports surface.' }); } },
      { l: 'Blame a general', d: 'A planetary commander is replaced. Loyalists +3, Core Worlds +2.', run: S => { const pid = pick(['tessaro', 'mirrin', 'kelvarek']); replaceCmd(REP, pid); blocShift(REP, 'loyal', 3); blocShift(REP, 'core', 2); } } ] },
    { id: 'strike', name: 'Shipyard strike at Kuat', text: 'Shipwrights at the Kuat yards walk out over hazard pay.', opts: [
      { l: 'Meet their demands', d: '−250 credits.', run: S => { S.credits -= 250; } },
      { l: 'Break the strike', d: 'War Industry +4, Core Worlds −6.', run: S => { blocShift(REP, 'ind', 4); blocShift(REP, 'core', -6); } },
      { l: 'Wait it out', d: 'Warship production −40% for a day.', run: S => { S.buffs.push({ prodFleet: 0.6, until: W.t + DAY_LEN, name: 'Kuat strike' }); } } ] },
  ],
  CIS: [
    { id: 'tudemand', name: 'The Techno Union\'s demands', text: 'The Techno Union threatens to slow deliveries unless Foundry Prime is guarded above all else.', opts: [
      { l: 'Agree', d: 'A standing order to hold Foundry Prime for 2 days. Techno Union +12.', run: S => { S.pol.directives.push({ kind: 'hold', world: 'kelvarek', node: 'ke_foundry', until: W.t + 2 * DAY_LEN, text: 'Hold Foundry Prime (Techno Union)' }); blocShift(CIS, 'tu', 12); } },
      { l: 'Refuse', d: 'Techno Union −12; production −15% for a day.', run: S => { blocShift(CIS, 'tu', -12); S.buffs.push({ prod: 0.85, until: W.t + DAY_LEN, name: 'Techno Union slowdown' }); } },
      { l: 'Buy them off', d: '−160 credits, Techno Union +4.', run: S => { S.credits -= 160; blocShift(CIS, 'tu', 4); } } ] },
    { id: 'callin', name: 'The Banking Clan calls in a loan', text: 'The InterGalactic Banking Clan wants repayment on an old war loan — now.', opts: [
      { l: 'Pay', d: '−400 credits. Banking Clan +8.', run: S => { S.credits -= 400; blocShift(CIS, 'ibc', 8); } },
      { l: 'Default', d: 'Banking Clan −20; income −20% for a day.', run: S => { blocShift(CIS, 'ibc', -20); S.buffs.push({ income: 0.8, until: W.t + DAY_LEN, name: 'Default' }); } },
      { l: 'Refinance', d: '−12 political capital now, −200 credits in a day.', run: S => { S.pol.cap -= 12; later(CIS, DAY_LEN, 'credits', { d: -200 }); } } ] },
    { id: 'atrocity', name: 'Atrocity on Mirrin', text: 'A droid unit on Mirrin fired on civilians. The Republic holonets are full of it.', opts: [
      { l: 'Disavow it', d: 'Commerce Guild −6.', run: S => { blocShift(CIS, 'cg', -6); } },
      { l: 'Call it necessary', d: 'Commerce Guild +6 — and the Republic Senate rallies (+4 Republic approval).', run: S => { blocShift(CIS, 'cg', 6); W.sides.REP.approval += 4; } },
      { l: 'Bury the story', d: '−20 political capital; 30% it surfaces anyway in a day (all blocs −5).', run: S => { S.pol.cap -= 20; later(CIS, DAY_LEN, 'allblocs', { p: 0.3, d: -5, text: 'The Mirrin cover-up surfaces. Every faction is furious.' }); } } ] },
    { id: 'peace', name: 'Secret peace feelers', text: 'A Neimoidian delegate proposes opening secret talks with the Republic.', opts: [
      { l: 'Reject them', d: 'Techno Union +3, Trade Federation −2.', run: S => { blocShift(CIS, 'tu', 3); blocShift(CIS, 'tf', -2); } },
      { l: 'Explore quietly', d: '−20 political capital. Banking Clan +6, Trade Federation −6; the Republic Senate splits (−3 Republic approval).', run: S => { S.pol.cap -= 20; blocShift(CIS, 'ibc', 6); blocShift(CIS, 'tf', -6); W.sides.REP.approval -= 3; } },
      { l: 'Leak it to the Republic press', d: 'Republic approval −5; every Separatist bloc −2.', run: S => { W.sides.REP.approval -= 5; for (const b of S.pol.blocs) b.sup -= 2; } } ] },
    { id: 'fire', name: 'Fire at a foundry', text: 'A fire tears through a foundry line on Kelvarek.', opts: [
      { l: 'Shut down and repair', d: '−200 credits.', run: S => { S.credits -= 200; } },
      { l: 'Keep the line running', d: 'Production +10% for a day, but 35% chance the foundry goes down (−40% for a day).', run: S => { if (rand() < 0.35) S.buffs.push({ prod: 0.6, until: W.t + DAY_LEN, name: 'Foundry fire' }); else S.buffs.push({ prod: 1.1, until: W.t + DAY_LEN, name: 'Overdriven line' }); } } ] },
  ],
};
// ---- intelligence operations ----
const INTEL_OPS = {
  REP: [
    { id: 'reveal', name: 'Read their plans', cost: 30, desc: 'For a day: the enemy\'s phase objectives, scheduled events and the targets of their operations are shown to you.' },
    { id: 'sabotage', name: 'Sabotage the foundries', cost: 45, desc: '60%: enemy production loses 30% of its progress and runs 20% slower for half a day.' },
    { id: 'propaganda', name: 'Propaganda broadcast', cost: 25, desc: 'Enemy approval −3; ours +1.' },
    { id: 'informant', name: 'Turn an informant', cost: 40, desc: 'For a day: estimates of the enemy at the strategic levels are twice as accurate.' },
    { id: 'slice', name: 'Slice the droid network', cost: 50, desc: '70%: droid command signal −0.2 on one world for 6 hours.' },
    { id: 'deny', name: 'Bribe Separatist delegates', cost: 35, desc: 'Their next (or current) reinforcement vote loses 15 points of support.' },
  ],
  CIS: [
    { id: 'reveal', name: 'Spy in the Senate', cost: 30, desc: 'For a day: the Republic\'s phase objectives, scheduled events and the targets of their operations are shown to you.' },
    { id: 'sabotage', name: 'Sabotage Kamino shipments', cost: 45, desc: '60%: Republic production loses 30% of its progress and runs 20% slower for half a day.' },
    { id: 'propaganda', name: 'Holonet propaganda', cost: 25, desc: 'Republic approval −3; ours +1.' },
    { id: 'informant', name: 'Bribe a clerk', cost: 40, desc: 'For a day: estimates of the enemy at the strategic levels are twice as accurate.' },
    { id: 'assassin', name: 'Hire an assassin', cost: 60, desc: '40%: a Republic planetary commander is killed and replaced by an unknown officer; Republic approval −3.' },
    { id: 'deny', name: 'Fund the Senate opposition', cost: 35, desc: 'The Republic\'s next (or current) reinforcement vote loses 15 points of support.' },
  ],
};

// ---------------------------------------------------------------------------
function initPolitics() {
  for (const side of SIDES) {
    const S = W.sides[side];
    const pool = CMD_POOL[side].map((c, i) => ({ ...c, id: side + i }));
    S.pol = {
      cap: 30, blocs: BLOCS[side].map(b => ({ id: b.id, sup: b.start, mood: 0 })), lastApproval: null,
      budget: { ...BUDGET_DEF }, intel: 10, bill: null, nextBill: tOfDay(1.6) + rand() * 120, crisis: null, nextCrisis: tOfDay(2.0) + rand() * 200,
      later: [], directives: [], cmds: {}, pool, used: {}, ops: [], reveal: 0, informant: 0, lastOwner: {}, history: [],
    };
    // opening appointments
    const opening = side === REP ? { tessaro: 0, mirrin: 2, kelvarek: 3 } : { tessaro: 0, mirrin: 3, kelvarek: 2 };
    for (const pid in opening) { const c = pool[opening[pid]]; S.pol.cmds[pid] = c; c.at = pid; }
    for (const id in W.nodes) S.pol.lastOwner[id] = W.nodes[id].owner;
    S.approval = polApprovalOf(side);
    S.pol.lastApproval = S.approval;
  }
}
function polApprovalOf(side) { const S = W.sides[side]; let a = 0; BLOCS[side].forEach((b, i) => { a += b.w * S.pol.blocs[i].sup; }); return a; }
function blocShift(side, id, d) { const S = W.sides[side]; if (!S.pol) return; const b = S.pol.blocs.find(x => x.id === id); if (b) b.sup = clamp(b.sup + d, 2, 98); }
function polNews(side, d, text) { W.sides[side].approval += d; logEvent(side, 8, text + ` (${d >= 0 ? '+' : ''}${d} approval)`, { ceil: 8, kind: d >= 0 ? 'good' : 'bad' }); }
// delayed consequences are stored as data (so a saved game can hold them)
function later(side, dt, kind, arg) { W.sides[side].pol.later.push({ t: W.t + dt, kind, arg }); }
function runLater(side, L) {
  const S = W.sides[side], a = L.arg || {};
  if (L.kind === 'news') { if (rand() < (a.p === undefined ? 1 : a.p)) polNews(side, a.d, a.text); }
  else if (L.kind === 'bloc') blocShift(side, a.id, a.d);
  else if (L.kind === 'credits') S.credits += a.d;
  else if (L.kind === 'khar') { const k = varnNode('khar'); if (k.battleId || k.owner === REP) polNews(side, a.d, a.text); }
  else if (L.kind === 'allblocs') { if (rand() < a.p) { for (const b of S.pol.blocs) b.sup = clamp(b.sup + a.d, 2, 98); logEvent(side, 8, a.text, { ceil: 8, kind: 'bad' }); } }
}
function buffMul(S, key) { let m = 1; for (const b of S.buffs) if (b.until > W.t && b[key]) m *= b[key]; return m; }
function polCooldownMul(side) { return buffMul(W.sides[side], 'cdMul'); }
function intelNoiseMul(side) { const S = W.sides[side]; if (!S.pol) return 1; return (S.pol.informant > W.t ? 0.5 : 1) * (1.3 - 0.3 * S.pol.budget.intel / BUDGET_DEF.intel); }

function politicsTick(dt) {
  for (const side of SIDES) {
    const S = W.sides[side], P = S.pol; if (!P) continue;
    // 1) whatever the rest of the war did to approval lands on the blocs (each by its sensitivity)
    if (P.lastApproval !== null) {
      const ext = S.approval - P.lastApproval;
      if (Math.abs(ext) > 1e-9) BLOCS[side].forEach((b, i) => { P.blocs[i].sup = clamp(P.blocs[i].sup + ext * b.sens, 2, 98); });
    }
    // 2) each bloc drifts with what it cares about
    if (every('polmood' + side, 5, dt)) blocMoods(side);
    for (const b of P.blocs) b.sup = clamp(b.sup + b.mood * 0.003 * dt, 2, 98);
    // 3) the home-front budget props approval up (or not)
    const home = P.budget.home / BUDGET_DEF.home;
    for (const b of P.blocs) b.sup = clamp(b.sup + (home - 1) * 0.004 * dt, 2, 98);
    S.approval = polApprovalOf(side);
    P.lastApproval = S.approval;
    // 4) political capital and intelligence points
    P.cap = clamp(P.cap + (0.06 + (S.approval - 50) * 0.0015) * dt, 0, 100);
    P.intel = clamp(P.intel + 0.05 * (P.budget.intel / BUDGET_DEF.intel) * dt, 0, 150);
    // 5) delayed consequences
    for (let i = P.later.length - 1; i >= 0; i--) if (P.later[i].t <= W.t) { const L = P.later[i]; P.later.splice(i, 1); try { runLater(side, L); } catch (e) { console.error(e); } }
    P.directives = P.directives.filter(d => !d.until || d.until > W.t);
    // 6) bills and crises
    billTick(side);
    crisisTick(side);
    if (every('polhist' + side, 30, dt)) { P.history.push({ t: W.t, a: S.approval, b: P.blocs.map(b => Math.round(b.sup)) }); if (P.history.length > 400) P.history.shift(); }
  }
  // ground events the blocs care about
  if (every('polnodes', 2, dt)) {
    for (const side of SIDES) {
      const P = W.sides[side].pol; if (!P) continue;
      for (const id in W.nodes) {
        const n = W.nodes[id], was = P.lastOwner[id];
        if (n.owner === was) continue;
        P.lastOwner[id] = n.owner;
        if (side === CIS && was === CIS) {
          if (n.type === 'foundry') { blocShift(CIS, 'tu', -8); logEvent(CIS, 8, `The Techno Union is furious at the loss of ${n.name}.`, { ceil: 8, kind: 'bad' }); }
          if (id === 'khar') { blocShift(CIS, 'tf', -6); logEvent(CIS, 8, 'The Trade Federation protests the fall of Khar City.', { ceil: 8, kind: 'bad' }); }
          if (n.planetId === 'mirrin') blocShift(CIS, 'cg', -2);
        }
        if (side === REP && was === REP && n.planetId === 'mirrin') blocShift(REP, 'rim', -3);
        if (side === REP && n.owner === REP && n.planetId === 'mirrin') blocShift(REP, 'rim', 2);
        if (n.owner === side && cmdHas(side, n.planetId, 'glory')) W.sides[side].approval += 1.5;
      }
    }
  }
}
function blocMoods(side) {
  const S = W.sides[side], P = S.pol, B = P.budget;
  const ctl = pid => varnCtl(pid, side);
  const lostNow = typeof warLosses === 'function' ? warLosses(S) : S.stats.infLost;
  const recentLoss = lostNow - (P.lossMark || 0); P.lossMark = lostNow;
  for (const b of P.blocs) {
    let m = 0;
    if (side === REP) {
      if (b.id === 'loyal') m = (ctl('tessaro') + ctl('mirrin') + ctl('kelvarek') - 1.4) * 4 + (B.fleet + B.army - 0.5) * 8;
      if (b.id === 'core') m = -recentLoss / 25 + (B.home - 0.1) * 30 - (B.fleet + B.army - 0.5) * 6 + 0.6;
      if (b.id === 'rim') m = (ctl('mirrin') - 0.75) * 14;
      if (b.id === 'ind') m = (B.fleet + B.ind - 0.55) * 30;
    } else {
      if (b.id === 'tf') m = (varnNode('khar').owner === CIS ? 1.5 : -2) + varnOrbit('tessaro', CIS) * 1.5;
      if (b.id === 'tu') m = (varnNode('foundry').owner === CIS ? 1.2 : -2.5) + (varnNode('ke_foundry').owner === CIS ? 1 : -3) + (B.army + B.ind - 0.55) * 10;
      if (b.id === 'ibc') m = (S.credits > 250 ? 0.8 : -1.2) - recentLoss / 300 - (B.fleet + B.army - 0.5) * 8 + (B.home - 0.1) * 15;
      if (b.id === 'cg') m = (ctl('mirrin') - 0.12) * 10;
    }
    m += clamp((35 - S.approval) * 0.08, 0, 1.5);     // rally around the flag when things look bad
    b.mood = clamp(m, -3, 3);
  }
}

// ---- bills: introduce, project the vote, vote ----
function billTick(side) {
  const S = W.sides[side], P = S.pol;
  if (!P.bill && W.t >= P.nextBill && dayOf(W.t) < CAMPAIGN_END + 3) {
    const pool = BILLS[side].filter(b => !P.used[b.id]);
    const tpl = pick(pool.length ? pool : BILLS[side]);
    P.used[tpl.id] = true;
    P.bill = { id: tpl.id, t0: W.t, vote: W.t + 170, gov: null, amended: false, lobby: {} };
    logEvent(side, 8, `${side === REP ? 'Senate' : 'Parliament'}: the ${tpl.name} comes to a vote in ${fmtDur(170)}. ${tpl.yes}`, { ceil: 8, kind: 'major' });
    if (playerHolds(side, 8) && typeof toast === 'function') toast(`New bill: ${tpl.name} — vote in ${fmtDur(170)}`);
  }
  if (P.bill && W.t >= P.bill.vote) resolveBill(side);
}
function billTpl(side, id) { return BILLS[side].find(b => b.id === id); }
function billProjection(side) {
  const S = W.sides[side], P = S.pol, bill = P.bill; if (!bill) return null;
  const tpl = billTpl(side, bill.id);
  const per = BLOCS[side].map((bd, i) => {
    let p = tpl.stance[bd.id];
    const lean = (P.blocs[i].sup - 50) / 220;    // blocs that like the government follow its lead
    if (bill.gov === 'yes') p += lean; else if (bill.gov === 'no') p -= lean;
    if (bill.amended) p += p < 0.5 ? 0.14 : 0.03;
    p += bill.lobby[bd.id] || 0;
    return { id: bd.id, name: bd.name, w: bd.w, p: clamp(p, 0.02, 0.98) };
  });
  return { per, yes: sumOf(per, x => x.w * x.p) };
}
function resolveBill(side) {
  const S = W.sides[side], P = S.pol, bill = P.bill, tpl = billTpl(side, bill.id);
  const pr = billProjection(side);
  const passed = pr.yes + gauss() * 0.04 >= 0.5;
  const pctYes = Math.round(clamp(pr.yes + gauss() * 0.02, 0.03, 0.97) * 100);
  if (passed) tpl.pass(S, bill.amended);
  let txt = `${tpl.name} ${passed ? 'PASSES' : 'FAILS'} (${pctYes}% yes)${passed ? ' — ' + (bill.amended ? 'as amended: smaller effect.' : tpl.yes) : '.'}`;
  if (bill.gov === 'yes' && !passed) { S.approval -= 4; P.cap = Math.max(0, P.cap - 5); txt += ' A defeat for the government (−4 approval).'; }
  if (bill.gov === 'no' && passed) { S.approval -= 3; txt += ' The government was outvoted (−3 approval).'; }
  if (bill.gov === 'yes' && passed) S.approval += 1;
  if (bill.gov === 'no' && !passed && tpl.opp) S.approval += 1;
  logEvent(side, 8, (side === REP ? 'Senate vote: ' : 'Parliament vote: ') + txt, { ceil: 8, kind: passed === (bill.gov !== 'no') ? 'good' : 'bad' });
  P.history.push({ t: W.t, a: S.approval, b: P.blocs.map(b => Math.round(b.sup)), bill: tpl.name, passed });
  P.lastBill = { name: tpl.name, passed, pct: pctYes, t: W.t };
  P.bill = null; P.nextBill = W.t + DAY_LEN * (1.1 + rand() * 0.6);
}
function billAction(side, act, arg) {
  const S = W.sides[side], P = S.pol, bill = P.bill; if (!bill) return 'No bill on the floor';
  const cost = { yes: 8, no: 8, amend: 12, lobby: 6 }[act];
  if (P.cap < cost) return `Needs ${cost} political capital`;
  if (act === 'yes' || act === 'no') { if (bill.gov === act) return 'Already your position'; bill.gov = act; }
  else if (act === 'amend') { if (bill.amended) return 'Already amended'; bill.amended = true; }
  else if (act === 'lobby') { const d = bill.gov === 'no' ? -0.12 : 0.12; bill.lobby[arg] = clamp((bill.lobby[arg] || 0) + d, -0.36, 0.36); }
  P.cap -= cost;
  return null;
}
// ---- crises ----
function crisisTick(side) {
  const S = W.sides[side], P = S.pol;
  if (!P.crisis && W.t >= P.nextCrisis && dayOf(W.t) < CAMPAIGN_END + 3) {
    P.usedC = P.usedC || {};
    const pool = CRISES[side].filter(c => !P.usedC[c.id] && (!c.need || c.need()));
    if (pool.length) {
      const c = pick(pool); P.usedC[c.id] = true;
      P.crisis = { id: c.id, t0: W.t, deadline: W.t + 120 };
      logEvent(side, 8, `CRISIS — ${c.name}: ${c.text}`, { ceil: 8, kind: 'major' });
      if (playerHolds(side, 8) && typeof toast === 'function') toast(`Crisis: ${c.name} — decide in the ${side === REP ? 'Senate' : 'Parliament'} tab`);
    }
    P.nextCrisis = W.t + DAY_LEN * (1.3 + rand() * 0.8);
  }
  if (P.crisis && W.t >= P.crisis.deadline) resolveCrisis(side, playerHolds(side, 8) ? 1 : aiCrisisChoice(side));
}
function crisisTpl(side, id) { return CRISES[side].find(c => c.id === id); }
function resolveCrisis(side, i) {
  const S = W.sides[side], P = S.pol; if (!P.crisis) return;
  const c = crisisTpl(side, P.crisis.id), o = c.opts[clamp(i, 0, c.opts.length - 1)];
  try { o.run(S); } catch (e) { console.error(e); }
  P.cap = Math.max(0, P.cap);
  logEvent(side, 8, `${c.name}: ${o.l}. ${o.d}`, { ceil: 8, kind: 'info' });
  P.lastCrisis = { name: c.name, choice: o.l, t: W.t };
  P.crisis = null;
}
function aiCrisisChoice(side) {
  const P = W.sides[side].pol, c = crisisTpl(side, P.crisis.id);
  // prefer options it can afford; mildly random
  const ok = c.opts.map((o, i) => i).filter(i => !/−(\d+) credits/.test(c.opts[i].d) || W.sides[side].credits > 350);
  return ok.length ? (rand() < 0.65 ? ok[0] : pick(ok)) : 0;
}
// ---- commanders ----
function replaceCmd(side, pid, withId) {
  const P = W.sides[side].pol, old = P.cmds[pid];
  const free = P.pool.filter(c => !Object.values(P.cmds).includes(c) && c !== old);
  const nc = withId ? P.pool.find(c => c.id === withId) : pick(free);
  if (!nc) return null;
  if (old) old.at = null;
  P.cmds[pid] = nc; nc.at = pid;
  logEvent(side, 8, `${nc.name} takes command on ${worldName(pid)}${old ? ', replacing ' + old.name : ''}.`, { ceil: 8, kind: 'info', sec: sectorOfPlanet(pid) || 'varn' });
  return nc;
}
function fireCmd(side, pid, withId) {
  const S = W.sides[side], P = S.pol;
  if (P.cap < 15) return 'Needs 15 political capital';
  if (S.credits < 100) return 'Needs 100 credits';
  P.cap -= 15; S.credits -= 100;
  if (side === REP) blocShift(REP, 'loyal', -2); else blocShift(CIS, 'ibc', -2);
  return replaceCmd(side, pid, withId) ? null : 'Nobody available';
}
// ---- directives ----
function directiveFor(side, pid) {
  const S = W.sides[side]; if (!S.pol) return null;
  const ds = S.pol.directives.filter(d => !d.until || d.until > W.t);
  if (pid === null) return ds.find(d => d.kind === 'total') || null;
  return ds.find(d => d.world === pid && d.kind === 'hold') || ds.find(d => d.world === pid) || null;
}
function setDirective(side, d) {
  const S = W.sides[side], P = S.pol;
  if (P.cap < 10) return 'Needs 10 political capital';
  P.cap -= 10;
  // one standing directive per world (and one priority world)
  P.directives = P.directives.filter(x => x.until || (d.kind === 'total' ? x.kind !== 'total' : x.world !== d.world || x.kind === 'total'));
  P.directives.push(d);
  logEvent(side, 8, `Directive: ${d.text}.`, { ceil: 8, kind: 'major' });
  return null;
}
// ---- intelligence ----
function runIntelOp(side, id) {
  const S = W.sides[side], P = S.pol, op = INTEL_OPS[side].find(o => o.id === id), foe = enemyOf(side), F = W.sides[foe];
  if (!op) return 'Unknown operation';
  if (P.intel < op.cost) return `Needs ${op.cost} intelligence`;
  P.intel -= op.cost;
  let res = '';
  if (id === 'reveal') { P.reveal = W.t + DAY_LEN; res = 'Their plans are on your desk for the next day.'; }
  else if (id === 'sabotage') { if (rand() < 0.6) { for (const q of F.queue) q.prog *= 0.7; F.buffs.push({ prod: 0.8, until: W.t + DAY_LEN / 2, name: 'Sabotage' }); for (const f of liveFleets(foe)) if (!f.loc.sys && f.loc.from === 'entry' && f.troops.length) f.loc.t1 += 90; if (foe === CIS) for (const n of Object.values(W.nodes)) if (n.type === 'foundry') n.prodTimer = (n.prodTimer || 0) * 0.5; res = 'Success: enemy production and reinforcements set back.'; logEvent(foe, 8, 'Sabotage at our production lines — reinforcements delayed!', { ceil: 8, kind: 'bad' }); } else res = 'The saboteurs were caught.'; }
  else if (id === 'deny') { const FP = F.pol; if (FP.reinf) { FP.reinf.deny = (FP.reinf.deny || 0) + 0.15; res = 'Delegates paid: their reinforcement vote is in trouble.'; } else { FP.denyNext = (FP.denyNext || 0) + 0.15; res = 'Delegates paid: their next reinforcement vote will be harder.'; } }
  else if (id === 'propaganda') { F.approval -= 3; S.approval += 1; res = 'Broadcast went out: enemy approval −3.'; }
  else if (id === 'informant') { P.informant = W.t + DAY_LEN; res = 'An informant is reporting. Estimates sharpen for a day.'; }
  else if (id === 'slice') { if (rand() < 0.7) { const pid = pick(Object.keys(W.planets).filter(p => W.planets[p].nodes.some(n => W.nodes[n].owner === CIS))) || Object.keys(W.planets)[0]; W.planets[pid].sliced = W.t + DAY_LEN / 4; res = `Droid network on ${W.planets[pid].name} compromised for 6 hours.`; logEvent(CIS, 5, `Command network intrusion on ${W.planets[pid].name}: signal degraded.`, { ceil: 8, kind: 'bad' }); } else res = 'The slicers were locked out.'; }
  else if (id === 'assassin') { if (rand() < 0.4) { const pid = pick(['tessaro', 'mirrin', 'kelvarek']); const old = W.sides.REP.pol.cmds[pid]; replaceCmd(REP, pid); W.sides.REP.approval -= 3; res = `${old ? old.name : 'A Republic general'} was killed on ${worldName(pid)}.`; logEvent(REP, 8, `${old ? old.name : 'A general'} assassinated on ${W.planets[pid].name}!`, { ceil: 8, kind: 'major' }); } else res = 'The assassin failed and was captured.'; }
  P.ops.push({ t: W.t, id, name: op.name, res });
  logEvent(side, 8, `Intelligence — ${op.name}: ${res}`, { ceil: 8, kind: 'info' });
  return null;
}
// ---- budget ----
function shiftBudget(side, key, d) {
  const B = W.sides[side].pol.budget;
  const nv = clamp(B[key] + d, 0.05, 0.6);
  const delta = nv - B[key]; if (Math.abs(delta) < 1e-6) return;
  // take from (or give to) the other lines in proportion
  const others = BUDGET_KEYS.filter(k => k !== key);
  let pool = sumOf(others, k => B[k] - 0.05);
  if (delta > 0 && pool < delta) return;
  B[key] = nv;
  for (const k of others) {
    const share = delta > 0 ? (B[k] - 0.05) / Math.max(1e-6, pool) : 1 / others.length;
    B[k] = clamp(B[k] - delta * share, 0.05, 0.6);
  }
  const tot = sumOf(BUDGET_KEYS, k => B[k]); for (const k of BUDGET_KEYS) B[k] /= tot;
}
// ---- the AI head of government (when the player does not hold L8) ----
function aiPolitics(side) {
  const S = W.sides[side], P = S.pol; if (!P) return;
  if (P.bill) {
    const tpl = billTpl(side, P.bill.id);
    if (!P.bill.gov && P.cap >= 8) billAction(side, tpl.opp ? 'no' : 'yes');
    const pr = billProjection(side);
    if (P.bill.gov && P.cap >= 26 && Math.abs(pr.yes - 0.5) < 0.12) {
      const swing = pr.per.slice().sort((a, b) => Math.abs(a.p - 0.5) - Math.abs(b.p - 0.5))[0];
      if (swing) billAction(side, 'lobby', swing.id);
    }
  }
  // budget: follow the war
  const foe = enemyOf(side);
  const fr = sumOf(liveFleets(side), fleetPower) / Math.max(1, sumOf(liveFleets(foe), fleetPower));
  const want = { ...BUDGET_DEF };
  if (fr < 0.85) { want.fleet += 0.1; want.ind -= 0.05; want.intel -= 0.02; want.home -= 0.03; }
  if (S.approval < 42) { want.home += 0.08; want.ind -= 0.05; want.army -= 0.03; }
  for (const k of BUDGET_KEYS) { const d = clamp(want[k] - P.budget[k], -0.02, 0.02); if (Math.abs(d) > 0.004) shiftBudget(side, k, d); }
  // intelligence
  if (P.intel >= 60) runIntelOp(side, pick(side === REP ? ['propaganda', 'sabotage', 'slice'] : ['propaganda', 'sabotage', 'assassin']));
  else if (P.intel >= 45 && rand() < 0.3) runIntelOp(side, 'propaganda');
}

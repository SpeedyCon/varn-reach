// ============================================================================
//  GUIDED FIRST BATTLE — a real fight of the campaign, with a coach. You start as one soldier
//  (move, shoot, cover, a grenade), zoom out and lead his squad (select, move, pin, assault),
//  zoom out again and lead the company (squad orders, a fire mission). A small card says what to
//  do next and ticks each step off. Any step can be skipped, and so can the whole thing.
// ============================================================================
const TUT = { on: false, i: 0, s: {}, okT: 0, goal: null, list: [], lostT: 0, note: '', starting: false };
function tutSeen() { try { return !!localStorage.getItem('vr_tut'); } catch (e) { return false; } }
function tutMarkSeen() { try { localStorage.setItem('vr_tut', '1'); } catch (e) { } }
const tw = (rep, cis) => PL.side === REP ? rep : cis;
const K_ = (...k) => k.map(x => `<kbd>${x}</kbd>`).join(' ');
function tutOrdered(s, lvl, re) { return ORDER_LOG.list.some(o => o.n > s.n0 && o.lvl === lvl && re.test(o.text)); }

const TUT_STEPS = [
  { id: 'start', title: 'A real battle, paused',
    text: () => `You're ${tw('a clone trooper', 'a B1 battle droid')} in one of the campaign's battles. Everyone else on the field is run by the AI. Press ${K_('Space')} to start the clock.`,
    check: () => UI.speed > 0 },
  { id: 'move', lvl: 0, title: 'Move',
    text: () => `${K_('W', 'A', 'S', 'D')} move you: ${K_('W')} is up the screen. Walk a few steps toward the fighting.`,
    enter: s => { s.d = 0; s.p = null; },
    tick: (s, u) => { if (!u) { s.p = null; return; } if (s.p) s.d += Math.min(1, Math.hypot(u.x - s.p.x, u.y - s.p.y)); s.p = { x: u.x, y: u.y }; },
    prog: s => Math.min(1, s.d / 5), check: s => s.d >= 5 },
  { id: 'shoot', lvl: 0, title: 'Shoot',
    text: () => `Point at ${tw('a droid', 'a clone')} and hold the left mouse button to fire. You can only hit what you can see — keep shooting.`,
    enter: s => { s.n = PLC.shots; }, prog: s => Math.min(1, (PLC.shots - s.n) / 4), check: s => PLC.shots - s.n >= 4 },
  { id: 'cover', lvl: 0, title: 'Take cover',
    text: () => `Press ${K_('F')}: you run to the best cover close by, facing the enemy. Standing still behind it you take far fewer hits${tw(' — and you patch yourself up there', '')}.`,
    enter: s => { s.inT = 0; s.f0 = PLC.fKeyT || 0; },
    tick: (s, u, now) => { s.inT = u && !u.mv && u.cov >= 0.3 ? (s.inT || now) : 0; },
    // (in cover for a moment — or F was pressed and there was nothing better close by)
    check: (s, u, now) => (s.inT && now - s.inT > 1200) || ((PLC.fKeyT || 0) > s.f0 && now - PLC.fKeyT > 3500 && !PLC.goto) },
  { id: 'grenade', lvl: 0, title: 'Thermal detonator', skipIf: () => PL.side !== REP, skipNow: () => PLC.grenades <= 0,
    text: () => `Press ${K_('G')} to throw a grenade where you point, up to 11 tiles away. The blast hurts anyone near it — your own squad too.`,
    enter: s => { s.g = PLC.grenades; }, check: s => PLC.grenades < s.g },
  { id: 'zoom1', lvl: 0, title: () => tw('See your squad', 'See your platoon'),
    text: () => `Roll the mouse wheel to zoom out until you see your whole ${tw('squad', 'platoon')} from above.`,
    check: () => V.scene === 'iso' && V.level >= 1, onSkip: () => gotoLevel(1), leave: () => tutPromote(1) },
  { id: 'select', lvl: 1, title: () => tw('You lead the squad now', 'You lead the platoon now'),
    text: () => tw(`Your trooper fights on his own from here. The squad is split into fireteams: click a fireteam button on the right, drag a box around some troopers, or press ${K_('Q')} for all of them.`,
      `Your droid fights on its own from here. The platoon is split into sections: click a section button on the right, drag a box around some droids, or press ${K_('Q')} for all of them.`),
    glow: '.ftb', check: () => selectedFTs().length > 0 },
  { id: 'ftmove', lvl: 1, title: 'Move them',
    text: () => `Right-click the ground to send the selected ${tw('teams', 'sections')} there. They spread out and take cover around the spot. Orders take a moment to arrive.`,
    check: s => tutOrdered(s, 1, /: move$/) },
  { id: 'ftfight', lvl: 1, title: 'Pin them down, then go in',
    text: () => `Press ${K_('S')} and click where the ${tw('droids', 'clones')} are: the ${tw('team', 'section')} pours fire there and pins them down, so they shoot back less. ${K_('Shift')} + right-click is an assault: they advance firing.`,
    glow: '[data-act="ft-order"][data-v="suppress"],[data-act="ft-order"][data-v="assault"]',
    check: s => tutOrdered(s, 1, /: (suppress|assault|grenade|ion grenade)$/) },
  { id: 'zoom2', lvl: 1, title: 'Your company',
    text: () => `Zoom out once more to see the whole company${tw(' — six squads', '')}.`,
    check: () => V.scene === 'iso' && V.level >= 2, onSkip: () => gotoLevel(2), leave: () => tutPromote(2) },
  { id: 'sqorder', lvl: 2, title: 'Command squads',
    text: () => tw(`You're the captain now. Click one of your squads on the map, or drag a box over several, then right-click to move them. Their sergeants work out the rest.`,
      `You command the company now. Click one of your platoons or squads on the map, or drag a box over several, then right-click to move them.`),
    check: s => tutOrdered(s, 2, /: (move|assault|suppress|hold)$/) },
  { id: 'arty', lvl: 2, title: 'Call in fire support',
    text: () => { const hb = hotBattle(), busy = hb && hb.support[PL.side] && hb.support[PL.side].arty > 0;
      return `Press <b>${tw('Request artillery', 'Request Hailfire barrage')}</b> on the right, then click on the ${tw('droids', 'clones')}, well away from your own ${tw('troops', 'droids')}. The battalion's guns fire after a short delay.` + (busy ? ' <i>The guns are busy right now: wait for the button, or skip this step.</i>' : ''); },
    glow: '[data-act="artyreq"]', check: s => tutOrdered(s, 2, /^Fire mission/) },
  { id: 'end', final: true, title: "That's the core of it",
    text: () => `Every rank above works the same way, with bigger pieces: the battalion, the theater, the whole world, the fleet in orbit, the sector and the head of state. Orders go down, reports come up, and the AI holds every rank you don't. Press ${K_('T')} for the campaign timeline and ${K_('?')} for help.` },
];

function startTutorial(side, goal) {
  const pl = firstPlanetFor(side, 0, false);
  if (!roleAvailable(side, 0, pl, false).ok) { toast('No fighting anywhere right now — starting without the guided battle.'); UI.pick = { side, lvl: goal, cap: false, planet: firstPlanetFor(side, goal, false), sector: activeSec() }; startRole(); return; }
  UI.pick = { side, lvl: 0, cap: false, planet: pl, sector: activeSec(), cls: null };
  Object.assign(TUT, { on: true, goal, i: 0, s: {}, okT: 0, lostT: 0, note: '', starting: true });
  try { startRole(); } finally { TUT.starting = false; }
  if (!PL.started || PL.lvl !== 0 || PL.observer) { TUT.on = false; tutRender(); return; }
  PLC.tutArmor = 0.35;
  document.body.classList.add('tutoring');
  TUT.list = TUT_STEPS.map((st, i) => i).filter(i => !(TUT_STEPS[i].skipIf && TUT_STEPS[i].skipIf()));
  tutEnter(performance.now());
}
function tutStep() { return TUT_STEPS[TUT.list[TUT.i]]; }
function tutEnter(now) {
  const st = tutStep(); if (!st) return;
  TUT.s = { n0: ORDER_LOG.n, t0: now }; TUT.okT = 0; TUT.note = '';
  if (st.skipNow && st.skipNow()) { tutNext(now); return; }
  if (st.enter) st.enter(TUT.s);
  if (st.final) tutMarkSeen();
  tutRender();
}
function tutNext(now) {
  const st = tutStep(); if (st && st.leave) st.leave();
  TUT.i = Math.min(TUT.list.length - 1, TUT.i + 1);
  tutEnter(now || performance.now());
}
function tutSkip() { const st = tutStep(); if (!st || st.final) return; if (st.onSkip) st.onSkip(); tutNext(); }
// the player moves up a rank, keeping the soldier's own squad (and its company)
function tutPromote(L) {
  const hb = hotBattle(), tac = hb && hb.tac, u = tac && pcUnit(tac);
  if (u && u.g) { PL.grpId = u.g.id; if (u.g.co) PL.coId = u.g.co.id; }
  if (tac) {
    const alive = g => g && !GK[g.kind].veh && g.members.some(m => m.st === ST_ALIVE);
    if (!alive(tac.groups.get(PL.grpId))) { const co = tac.cos.get(PL.coId), g2 = co && co.groups.find(alive); if (g2) PL.grpId = g2.id; }
  }
  PL.lvl = L; PLC.tutArmor = 0; PLC.keys.clear(); PLC.firing = false;
  V.sel = null; V.multi = []; V.coId = PL.coId; if (L === 1) V.grpId = PL.grpId;
  if (V.scene !== 'iso' || V.level !== L) gotoLevel(L);
  uiDirty();
}
// the fight ended under us: on to the next one, same rank
function tutRelocate() {
  const side = PL.side, L = PL.lvl, pl = firstPlanetFor(side, L, false);
  if (!roleAvailable(side, L, pl, false).ok) return false;
  assignRole(side, L, pl, false, activeSec());
  V.planetId = PL.planetId; V.sys = PL.sysId; V.sel = null; V.multi = []; V.grpId = PL.grpId; V.coId = PL.coId;
  const bid = playerBattleId(); if (bid) V.battleId = bid;
  gotoLevel(L);
  toast('That fight is over — on to the next one.');
  return true;
}
function tutEnd(toGoal) {
  const goal = TUT.goal;
  TUT.on = false; PLC.tutArmor = 0; UI.tutOpt = false; tutMarkSeen();
  document.body.classList.remove('tutoring');
  for (const el of document.querySelectorAll('.tutglow')) el.classList.remove('tutglow');
  tutRender();
  if (toGoal && goal !== null && goal !== undefined && goal !== PL.lvl) {
    UI.pick = { side: PL.side, lvl: goal, cap: false, planet: roleAvailable(PL.side, goal, PL.planetId, false).ok ? PL.planetId : firstPlanetFor(PL.side, goal, false), sector: activeSec() };
    startRole();
  }
}
// where you should be looking for this step, if you've wandered off
function tutAway(st) {
  if (st.lvl === undefined || PL.lvl > 3) return '';
  const bid = playerBattleId(); if (!bid) return 'Your fight is over — finding the next one…';
  const want = st.lvl === 0 ? 0 : st.lvl;
  if (V.scene !== 'iso' || V.battleId !== bid || (want === 0 ? V.level !== 0 : V.level !== want && !(st.id === 'zoom1' || st.id === 'zoom2')))
    return `You've left ${want === 0 ? tw('your trooper', 'your droid') : want === 1 ? tw('your squad', 'your platoon') : 'your company'} — press ${K_(String(want))} to go back.`;
  return '';
}
function tutTick(now) {
  if (!TUT.on) return;
  if (PL.observer || PL.lvl > 3) { tutEnd(false); return; }
  const st = tutStep(); if (!st || st.final) return;
  if (TUT.okT) { if (now - TUT.okT > 900) tutNext(now); return; }
  if (st.lvl !== undefined && UI.speed > 0) {
    if (!playerBattleId()) { if (!TUT.lostT) TUT.lostT = now; else if (now - TUT.lostT > 4000) { TUT.lostT = 0; tutRelocate(); } }
    else TUT.lostT = 0;
  }
  const hb = hotBattle(), u = hb && PL.lvl === 0 ? pcUnit(hb.tac) : null;
  if (st.tick) st.tick(TUT.s, u, now);
  if (st.glow) for (const el of document.querySelectorAll(st.glow)) el.classList.add('tutglow');
  const note = tutAway(st);
  if (note !== TUT.note) { TUT.note = note; const n = document.querySelector('#tut .tutnote'); if (n) n.innerHTML = note; }
  if (st.check(TUT.s, u, now)) { TUT.okT = now; tutRender(true); return; }
  if (st.prog) { const bar = document.querySelector('#tut .tutp s'); if (bar) bar.style.width = Math.round(st.prog(TUT.s) * 100) + '%'; }
}
function tutRender(ok) {
  const el = $('tut'); if (!el) return;
  if (!TUT.on) { el.className = ''; el.innerHTML = ''; return; }
  const st = tutStep(); if (!st) return;
  const N = TUT.list.length - 1, k = TUT.i + 1, title = typeof st.title === 'function' ? st.title() : st.title;
  const goalTitle = TUT.goal !== null && TUT.goal !== undefined ? roleOf(PL.side, TUT.goal, false).title : null;
  const btns = st.final
    ? (goalTitle && TUT.goal !== PL.lvl ? `<button class="act on" data-act="tut-goal">Take command as ${esc(goalTitle)}</button><button class="act" data-act="tut-keep">Stay with this company</button>` : `<button class="act on" data-act="tut-keep">Keep fighting</button>`) + `<button class="act" data-act="tut-roles">Choose another rank</button>`
    : `<button class="lnk" data-act="tut-skip">Skip this step</button>`;
  el.className = 'show' + (ok ? ' ok' : '') + (st.final ? ' fin' : '');
  el.innerHTML = `<div class="tuth"><span>${st.final ? 'Guided battle complete' : `Guided battle · step ${k} of ${N}`}</span>${st.final ? '' : '<button class="tutx" data-act="tut-end" title="End the guided battle and go to the rank you picked">Skip the guided battle ✕</button>'}</div>
    <div class="tutt">${ok ? '✓ ' : ''}${esc(title)}</div><div class="tutb">${st.text()}</div>
    ${st.prog ? `<div class="tutp"><s style="width:${Math.round((ok ? 1 : st.prog(TUT.s)) * 100)}%"></s></div>` : ''}
    <div class="tutnote">${TUT.note || ''}</div><div class="tutbtns">${btns}</div>`;
}
function handleTutAct(act, d) {
  switch (act) {
    case 'st-side': UI.st = UI.st || { side: REP, lvl: 0 }; UI.st.side = d.v; renderRoles(); return true;
    case 'st-pick': UI.st = UI.st || { side: REP, lvl: 0 }; UI.st.lvl = +d.lvl; renderRoles(); return true;
    case 'st-tut': UI.tutOpt = !UI.tutOpt; renderRoles(); return true;
    case 'st-go': startFromStart(); return true;
    case 'roles-full': { const st = UI.st || { side: REP, lvl: 0 }; UI.rfull = true; UI.pick = { side: st.side, lvl: st.lvl, cap: false, planet: null }; renderRoles(); return true; }
    case 'roles-simple': UI.rfull = false; renderRoles(); return true;
    case 'tut-skip': tutSkip(); return true;
    case 'tut-end': case 'tut-goal': tutEnd(true); return true;
    case 'tut-keep': tutEnd(false); return true;
    case 'tut-roles': tutEnd(false); openRoles(); return true;
  }
  return false;
}

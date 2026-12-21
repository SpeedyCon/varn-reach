// ============================================================================
//  MAIN — role selection, help, render dispatch, game loop
// ============================================================================
function captainPick(side, sysId) {
  // the ship you get: a warship in that system — not the flagship
  const ships = [];
  for (const f of liveFleets(side)) for (const s of f.ships) if (SHIP[s.cls].cls !== 'transport') ships.push({ f, s, here: f.loc.sys === sysId });
  const pref = side === REP ? ['arquitens', 'venator'] : ['munificent', 'recusant', 'lucrehulk'];
  ships.sort((a, b) => (b.here - a.here) || (pref.indexOf(a.s.cls) - pref.indexOf(b.s.cls)) || (b.s.hull / b.s.maxHull - a.s.hull / a.s.maxHull));
  return ships[0] || null;
}
function assignRole(side, lvl, planetId, cap, sector) {
  if (sector && sector !== activeSec()) activateSector(sector);
  if (!W.planets[planetId]) planetId = W.planets[PL.planetId] ? PL.planetId : Object.keys(W.planets)[0];
  PL.sector = activeSec();
  PL.side = side; PL.lvl = lvl; PL.observer = false; PL.captain = !!cap && lvl === 6; PL.shipId = null; PL.jedi = !!cap && lvl === 0; PL.jediName = null; PL.jediFollow = false;
  if (PL.jediAutoRide === undefined) PL.jediAutoRide = true;
  if (PL.captain) {
    const c = captainPick(side, W.planets[planetId].systemId);
    if (c) { PL.shipId = c.s.id; if (c.f.loc.sys) planetId = W.systems[c.f.loc.sys].planetId; }
    PL.fireAtWill = true; PL.xoDC = false; W.capLog = [];
  }
  PL.planetId = planetId; PL.sysId = W.planets[planetId].systemId;
  const onPl = bnsOnPlanet(planetId, side).filter(b => b.nodeId || b.move);
  // (a fight where the enemy actually has troops on the field comes first: a lone garrison is over in moments)
  const realFight = bn => { const n = bn.nodeId && W.nodes[bn.nodeId], b = n && n.battleId && W.battles[n.battleId]; return b && b.status === 'active' && battleBns(b, enemyOf(side)).length > 0; };
  const inBattle = onPl.filter(b => b.status === 'battle').sort((a, b) => (realFight(b) ? 1 : 0) - (realFight(a) ? 1 : 0));
  let pref = null;
  if (planetId === 'tessaro') pref = side === REP ? inBattle.find(b => b.name.startsWith('7th')) : inBattle.find(b => b.nodeId === 'ridge');
  let bn = pref || inBattle.filter(realFight).sort((a, b) => bnInf(b) - bnInf(a))[0] || inBattle.sort((a, b) => bnInf(b) - bnInf(a))[0] || onPl[0] || null;
  let jediT = null;
  if (PL.jedi) {
    const jb = onPl.filter(b => allGroups(b).some(g => GK[g.kind].hero && g.strength >= 0.5)); bn = jb.find(b => b.status === 'battle') || jb[0] || null;
    if (!bn) { jediT = (W.jediTransit || []).find(t => t.planetId === planetId && t.g.side === side); if (!jediT) bn = pref || inBattle[0] || onPl[0] || null; }
  }
  PL.bnId = bn ? bn.id : null;
  const co = bn ? (bn.companies.find(c => !c.armor && coStrength(c) > coMax(c) * 0.5) || bn.companies.find(c => !c.armor) || bn.companies[0]) : null;
  PL.coId = co ? co.id : null;
  // a soldier goes to the squad that carries his class (a sniper to the sniper team, a jet trooper to a squad with a jetpack slot...)
  const want = lvl === 0 && PL.cls ? (PC_CLASSES[side].find(c => c[0] === PL.cls) || [])[2] : null;
  const inf = want || (side === REP ? 'clone_squad' : 'b1_platoon');
  const slotOK = x => PL.cls === 'cloneJet' ? x.id % 2 === 1 : PL.cls === 'cloneFlame' ? x.id % 2 === 0 : true;
  let g = null;
  if (want && bn) g = allGroups(bn).find(x => x.kind === inf && x.strength >= x.max * 0.4 && !x.offmap && slotOK(x)) || allGroups(bn).find(x => x.kind === inf && x.strength >= 1 && !x.offmap) || null;
  if (g) { PL.coId = g.coId; }
  else g = co ? (co.groups.find(x => x.kind === (side === REP ? 'clone_squad' : 'b1_platoon') && x.strength >= x.max * 0.5 && !x.offmap) || co.groups.find(x => x.kind === (side === REP ? 'clone_squad' : 'b1_platoon') && x.strength >= 1) || co.groups[0]) : null;
  if (PL.jedi && bn) { const jg = allGroups(bn).find(x => GK[x.kind].hero && x.strength >= 0.5); if (jg) { g = jg; PL.coId = jg.coId; } }
  let myName = null;
  if (lvl === 0 && !PL.jedi) {
    const mv = myVet(side), vg = mv && findGroup(mv.v.g), vbn = vg && W.battalions[vg.bnId], at = vbn && (vbn.nodeId || (vbn.move && vbn.move.to));
    if (vg && vg.strength >= 1 && !vg.offmap && at && W.nodes[at] && W.nodes[at].planetId === planetId) { g = vg; PL.bnId = vbn.id; PL.coId = vg.coId; myName = { grpId: vg.id, nm: mv.v.nm }; if (mv.v.k) PL.cls = mv.v.k; }
  }
  if (PL.jedi && jediT) { g = jediT.g; PL.bnId = null; PL.coId = null; PL.jediFollow = true; }
  PL.grpId = g ? g.id : null;
  if (PL.jedi && g && GK[g.kind].hero) PL.jediName = g.name;
  const node = bn && (bn.nodeId || (bn.move && bn.move.to));
  const P = W.planets[planetId];
  PL.theaterId = node ? W.nodes[node].theaterId : (P.theaters.find(id => W.theaters[id].nodes.some(n => W.nodes[n].owner === side)) || P.theaters.find(id => W.theaters[id].main) || P.theaters[0]);
  PL.theaters = [PL.theaterId]; PL.rec = null; PL.planetDone = null;
  PL.soldier = myName;   // (a veteran of yours is you again; otherwise a trooper of the squad)
  Object.assign(PLC, { ref: null, grenades: 2, ionUsed: false, auto: false, kia: null, shots: 0, hits: 0, goto: null, gotoFlow: null, vis: null });
}
// can this rank be taken on this world right now?
function roleAvailable(side, lvl, pid, cap) {
  if (lvl >= 7) return { ok: true };
  const P = W.planets[pid]; if (!P) return { ok: false, why: 'not in this sector' };
  const name = P.name;
  if (lvl === 6 && cap) return fleetsAt(P.systemId, side).some(f => f.ships.some(s => SHIP[s.cls].cls !== 'transport')) ? { ok: true } : { ok: false, why: `no ${FAC[side].short} warships over ${name}` };
  if (lvl === 0 && cap) {
    const hw = side === REP ? 'Jedi' : 'Sith';
    const jb = bnsOnPlanet(pid, side).filter(b => allGroups(b).some(g => GK[g.kind].hero && g.strength >= 0.5));
    const tr = (W.jediTransit || []).filter(t => t.planetId === pid && t.g.side === side);
    if (!jb.length && !tr.length) { const w = (W.jediWounded || []).filter(x => x.planetId === pid && (x.g.side || REP) === side); return { ok: false, why: w.length ? `the ${hw} on ${name} is wounded (back ${fmtDate(w[0].until)})` : `no ${hw} on ${name}` }; }
    if (jb.some(b => b.status === 'battle')) return { ok: true };
    return { ok: true, why: tr.length ? 'riding to the next fight' : 'between fights — rides to the front' };
  }
  if (lvl === 6) return { ok: true, why: fleetsAt(P.systemId, side).length ? '' : 'no ships there yet' };
  const present = bnsOnPlanet(pid, side).some(b => b.nodeId || b.move), holds = P.nodes.some(id => W.nodes[id].owner === side);
  if (lvl === 5) return { ok: true, why: present || holds ? '' : 'no troops landed yet' };
  if (lvl === 4) return present || holds ? { ok: true } : { ok: false, why: `no ${FAC[side].short} forces on ${name}` };
  // (a fight with enemy troops on the field — a lone garrison falls in moments)
  const fighting = Object.values(W.battles).some(b => b.status === 'active' && b.planetId === pid && battleBns(b, side).length && battleBns(b, enemyOf(side)).length);
  if (!present) return { ok: false, why: `no ${FAC[side].short} troops on ${name}` };
  if (!fighting) return { ok: false, why: `no fighting on ${name} right now` };
  return { ok: true };
}
function firstPlanetFor(side, lvl, cap) { const ps = Object.keys(W.planets); return ps.find(p => roleAvailable(side, lvl, p, cap).ok) || ps[0]; }
function roleAssignmentText(side, lvl, pid, cap) {
  const save = { ...PL }, saveC = { ...PLC }, saveLog = W.capLog;
  assignRole(side, lvl, pid, cap);
  W.capLog = saveLog;
  const t = myUnitLabel();
  Object.assign(PL, save); Object.assign(PLC, saveC);
  return t;
}

function renderRoles() {
  if (!UI.rfull) { renderStart(); return; }
  const pick = UI.pick || { side: REP, lvl: 1, planet: Object.keys(W.planets)[0] };
  if (!pick.observer && !W.planets[pick.planet]) pick.planet = null;
  if (!pick.observer && !pick.planet) pick.planet = firstPlanetFor(pick.side, pick.lvl, pick.cap);
  const card = (side, r) => {
    const on = !pick.observer && pick.side === side && pick.lvl === r.lvl && !!pick.cap === !!r.cap;
    const av = on ? roleAvailable(side, r.lvl, pick.planet, r.cap) : null;
    return `<button class="rc ${side} ${on ? 'on' : ''} ${r.cap ? 'cap' : ''}" data-act="role-pick" data-side="${side}" data-lvl="${r.lvl}" data-cap="${r.cap ? 1 : 0}"><span class="lv">${r.cap ? (r.lvl === 0 ? 'J' : 'S') : 'L' + r.lvl}</span><span class="rt">${esc(r.title)}</span><span class="rcmd">${esc(r.cmd)}</span>${on ? `<span class="rd">${esc(r.desc)}</span><span class="ra">${av.ok ? 'Assigned: ' + esc(roleAssignmentText(side, r.lvl, pick.planet, r.cap)) + (av.why ? ' (' + esc(av.why) + ')' : '') : esc(av.why)}</span>` : ''}</button>`;
  };
  const sectorRow = () => {
    if (pick.observer || pick.lvl >= 8) return '';
    const sel = pick.sector || activeSec();
    return `<div class="rplanet"><b class="small" style="margin-right:6px">Sector</b>` + ['varn'].concat(W.galaxy.fronts.map(F => F.id)).map(id => {
      const F = id === activeSec() ? null : frontById(id);
      const sub = F ? `${F.planets.filter(p => p.owner === pick.side).length}/${F.planets.length} worlds held · ${F.planets.filter(p => p.fight).length ? 'fighting' : 'quiet'}` : id === 'varn' ? 'Tessaro · Mirrin · Kelvarek — the main campaign' : `${Object.keys(W.planets).length} worlds — followed in detail now`;
      return `<button class="pb2 ${sel === id ? 'on' : ''}" data-act="role-sector" data-s="${id}"><b>${esc(sectorName(id))}</b><span>${esc(sub)}</span></button>`;
    }).join('') + `</div>`;
  };
  const planetRow = () => {
    if (pick.observer || pick.lvl >= 7) return sectorRow();
    const kind = { tessaro: 'desert world', mirrin: 'jungle delta', kelvarek: 'foundry world' }, bk = { desert: 'desert world', jungle: 'jungle world', industrial: 'industrial world' };
    return sectorRow() + `<div class="rplanet"><b class="small" style="margin-right:6px">${pick.lvl === 6 ? (pick.cap ? 'Ship over' : 'Fleet over') : 'Theatre of operations'}</b>` + Object.keys(W.planets).map(pid => {
      const av = roleAvailable(pick.side, pick.lvl, pid, pick.cap), P = W.planets[pid];
      const n = Object.values(W.battles).filter(b => b.status === 'active' && b.planetId === pid).length;
      return `<button class="pb2 ${pick.planet === pid ? 'on' : ''}" data-act="role-planet" data-p="${pid}" ${av.ok ? '' : 'disabled'} title="${esc(av.why || '')}"><b>${P.name}</b><span>${kind[pid] || bk[P.biome]} · ${av.ok ? (n ? n + ' battle' + (n > 1 ? 's' : '') : 'quiet') : esc(av.why)}</span></button>`;
    }).join('') + `</div>`;
  };
  const clsRow = () => {
    if (pick.observer || pick.lvl !== 0 || pick.cap) return '';
    const sel = pick.cls || (pick.side === REP ? 'clone' : 'b1');
    return `<div class="rplanet"><b class="small" style="margin-right:6px">Your class</b>` + PC_CLASSES[pick.side].map(([k, nm]) => {
      const T = UT[k], A = PC_ABILITY[k], W_ = WPN[T.w];
      const what = W_.snipe ? 'long-range rifle' : W_.lob ? 'grenade launcher' : W_.flame ? 'flamethrower' : W_.at ? 'rocket launcher' : W_.heavy ? 'repeating blaster' : k === 'bx' ? 'blaster + vibro-blade' : 'blaster';
      return `<button class="pb2 ${sel === k ? 'on' : ''}" data-act="role-cls" data-k="${k}" title="${esc(T.name + ' — ' + what + (A ? '. E: ' + A.name + ' — ' + A.desc : '') + (T.stealth ? ' Hard to spot.' : ''))}"><b>${esc(nm)}</b><span>${what}${A ? ' · ' + esc(A.name.toLowerCase()) : ''}</span></button>`;
    }).join('') + `</div>`;
  };
  const obsOn = pick.observer;
  $('roles').innerHTML = `<div class="rbox">
    <div class="rhead"><div>${UI.started ? '' : '<button class="lnk rback" data-act="roles-simple">◂ Back to the start screen</button>'}<h1>VARN REACH</h1><p>One Clone Wars campaign, simulated as a single war from the Senate floor to a single squad. Pick a rank. Every level you don't hold is commanded by an AI — orders flow down, reports flow up, and the war never stops while you look elsewhere.</p></div>${UI.started ? '<button class="x" data-act="close-roles">✕</button>' : ''}</div>
    <div class="rcols">
      <div class="rcol"><div class="rside REP"><span class="dot REP"></span>Galactic Republic</div>${ROLES.REP.slice().reverse().map(r => card(REP, r)).join('')}</div>
      <div class="rcol"><div class="rside CIS"><span class="dot CIS"></span>Confederacy of Independent Systems</div>${ROLES.CIS.slice().reverse().map(r => card(CIS, r)).join('')}</div>
    </div>
    ${planetRow()}
    ${clsRow()}
    ${obsOn ? '' : `<div class="rdiff"><b class="small" style="margin-right:6px">Difficulty</b>${Object.entries(DIFF).map(([k, D]) => `<button class="pb2 ${(UI.diff || 'veteran') === k ? 'on' : ''}" data-act="diff" data-v="${k}" title="${esc(D.desc)}"><b>${D.name}</b><span>${esc(D.desc)}</span></button>`).join('')}</div>`}
    ${typeof lastStandHTML === 'function' ? lastStandHTML() : ''}
    <div class="robs ${obsOn ? 'on' : ''}"><div><b>Observer</b> — command nothing, watch the whole war run itself. Zoom anywhere.</div>
      <div class="acts">${[['REP', 'Republic intel'], ['CIS', 'Separatist intel'], ['ALL', 'See everything']].map(([v, l]) => `<button class="act ${obsOn && pick.persp === v ? 'on' : ''}" data-act="obs-pick" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="rfoot"><div class="small">Scroll to zoom between levels · right-drag to pan · left-click select · right-click order · Space pause · 0–8 jump to a level · T campaign timeline<br>${esc(FAN_NOTE)}${repoUrl() ? '<br>' + repoLinksHTML() : ''}</div>${!UI.started && typeof autosaveMeta === 'function' && autosaveMeta() ? `<button class="go alt" data-act="load-slot" data-i="auto" title="${esc(autosaveMeta().day + ' · ' + autosaveMeta().role)}">Continue (autosave)</button>` : ''}<button class="go" data-act="start">${UI.started ? 'Take this command' : 'Take command'} ▸</button></div>
  </div>`;
}
// ---- the start screen: a side, one of three ranks to start at, and the guided first battle -------------
// (every other rank, the Jedi and Sith, other sectors, Last Stand and Observer are one click away)
const START_PICKS = { REP: [[0, 'clone', 'Soldier'], [1, 'cloneSgt', 'Squad leader'], [4, 'cloneCmdr', 'General']], CIS: [[0, 'b1', 'Soldier'], [1, 'oom', 'Squad leader'], [4, 'tactical', 'General']] };
const START_TEXT = {
  REP: { 0: 'One trooper in a fireteam. Move, aim, shoot and take cover while the battle goes on around you.', 1: 'Four fireteams, about twenty troopers. Move them from cover to cover, pin the enemy down, then flank and assault.', 4: 'Several battles at once: move battalions between objectives and keep supply open. Win your theater and you run the campaign for the whole world.' },
  CIS: { 0: 'One B1 in a section. Cheap, numerous and expendable — but there are thousands of you.', 1: 'A B1 platoon of 37 droids. No fear and no morale — but no signal, no fight.', 4: 'Garrisons, counterattacks and supply from the foundry, over several battles at once — then the campaign for the whole world.' },
};
function renderStart() {
  const st = UI.st || (UI.st = { side: REP, lvl: 0 });
  if (UI.tutOpt === undefined) UI.tutOpt = typeof tutSeen === 'function' ? !tutSeen() : false;
  const side = st.side, title = l => roleOf(side, l, false).title;
  const am = !UI.started && typeof autosaveMeta === 'function' ? autosaveMeta() : null;
  $('roles').innerHTML = `<div class="sbox">
    <div class="shead"><div><h1>VARN REACH</h1><p>One Clone Wars campaign, fought as a single war from one trooper up to the head of state. Choose where you start — an AI commands every other rank, on both sides.</p></div>${UI.started ? '<button class="x" data-act="close-roles">✕</button>' : ''}</div>
    <div class="sside">${[REP, CIS].map(s => `<button class="ss ${s} ${s === side ? 'on' : ''}" data-act="st-side" data-v="${s}"><span class="dot ${s}"></span>${s === REP ? 'Galactic Republic' : 'Separatists'}</button>`).join('')}</div>
    <div class="scards">${START_PICKS[side].map(([l, k, nm]) => `<button class="sc ${side} ${st.lvl === l ? 'on' : ''}" data-act="st-pick" data-lvl="${l}"><canvas class="scv" data-k="${k}"></canvas><span class="sk">${nm}</span><span class="stt">${esc(title(l))}</span><span class="sd">${esc(START_TEXT[side][l])}</span></button>`).join('')}</div>
    <button class="stut ${UI.tutOpt ? 'on' : ''}" data-act="st-tut" role="checkbox" aria-checked="${UI.tutOpt ? 'true' : 'false'}"><span class="box">${UI.tutOpt ? '✓' : ''}</span><span><b>Start with the guided first battle</b> — about five minutes: learn the controls as a ${side === REP ? 'trooper' : 'battle droid'}, then lead the ${side === REP ? 'squad' : 'platoon'}, then the company. Untick it to skip it.</span></button>
    <div class="sdiff"><span class="sdl">Difficulty</span>${Object.entries(DIFF).map(([k, D]) => `<button class="sdb ${(UI.diff || 'veteran') === k ? 'on' : ''}" data-act="diff" data-v="${k}" title="${esc(D.desc)}">${D.name}</button>`).join('')}<span class="sdd">${esc(DIFF[UI.diff || 'veteran'].desc)}</span></div>
    <div class="sgo">${am ? `<button class="go alt" data-act="load-slot" data-i="auto">Continue <small>${esc(am.day + ' · ' + am.role)}</small></button>` : ''}<button class="go" data-act="st-go">${UI.tutOpt ? 'Start the guided battle' : 'Start as ' + esc(title(st.lvl))} ▸</button></div>
    <div class="smore"><button class="lnk" data-act="roles-full">Every rank — battalion, orbit, sector, head of state — the Jedi and the Sith, other sectors, Last Stand and Observer ▸</button></div>
    <div class="rfoot"><div class="small">${esc(FAN_NOTE)}${repoUrl() ? '<br>' + repoLinksHTML() : ''}</div></div>
  </div>`;
  stSpritesStart();
}
function startFromStart() {
  const st = UI.st || { side: REP, lvl: 0 };
  if (UI.tutOpt && typeof startTutorial === 'function') { startTutorial(st.side, st.lvl); return; }
  UI.pick = { side: st.side, lvl: st.lvl, cap: false, planet: firstPlanetFor(st.side, st.lvl, false), sector: activeSec() };
  startRole();
}
// the figures on the three cards: the model kit draws them (the picked one slowly turns)
const STS = { raf: 0 };
function stSpritesStart() { if (!STS.raf && typeof mvSprite === 'function') STS.raf = requestAnimationFrame(stSprites); }
function stSprites(now) {
  STS.raf = 0;
  const el = $('roles'); if (!el || el.classList.contains('hidden') || UI.rfull) return;
  const cvs = el.querySelectorAll('canvas.scv'); if (!cvs.length) return;
  STS.raf = requestAnimationFrame(stSprites);
  if (typeof m3Frame === 'function') m3Frame(6);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const cv of cvs) {
    const W2 = cv.clientWidth, H2 = cv.clientHeight; if (!W2 || !H2) continue;
    if (cv.width !== Math.round(W2 * dpr) || cv.height !== Math.round(H2 * dpr)) { cv.width = Math.round(W2 * dpr); cv.height = Math.round(H2 * dpr); cv._drawn = null; }
    const k = cv.dataset.k, on = cv.parentElement.classList.contains('on');
    const hd = on ? (2 + Math.floor(now / 380)) % 16 : 2, pose = k === 'clone' || k === 'b1' ? 'aim' : 'idle';
    const s = H2 * 0.8 / 14, R = Math.min(16, Math.max(2, Math.round(s * dpr * 2) / 2));
    let S = mvSprite('troop', k, pose, hd, R);
    if (on) for (let i = 1; i <= 3; i++) mvSprite('troop', k, pose, (hd + i) % 16, R);   // (the next few sides, ready in time)
    if (!S) S = cv._last; if (!S || cv._drawn === S) continue;
    cv._last = S; cv._drawn = S;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W2, H2);
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(W2 / 2, H2 * 0.9, 15 * s * 0.36, 15 * s * 0.14, 0, 0, TAU); ctx.fill();
    m3Draw(ctx, S, W2 / 2, H2 * 0.9, s, false);
  }
}
function openRoles() { UI.rfull = true; UI.pick = PL.observer ? { observer: true, persp: PL.omni ? 'ALL' : PL.persp } : { side: PL.side, lvl: PL.lvl, planet: PL.planetId, cap: PL.captain, sector: activeSec() }; if (!UI.pick.observer && !roleAvailable(UI.pick.side, UI.pick.lvl, UI.pick.planet, UI.pick.cap).ok) UI.pick.planet = firstPlanetFor(UI.pick.side, UI.pick.lvl, UI.pick.cap); renderRoles(); $('roles').classList.remove('hidden'); setSpeed(0); }

function startRole() {
  if (typeof TUT !== 'undefined' && TUT.on && !TUT.starting) tutEnd(false);   // (another rank picked mid-way: the guided battle is over)
  const p = UI.pick || { side: REP, lvl: 1 };
  if (p.observer) { PL.observer = true; PL.omni = p.persp === 'ALL'; PL.persp = p.persp === 'ALL' ? REP : p.persp; PL.side = PL.persp; }
  else {
    if (p.sector && p.sector !== activeSec() && p.lvl < 8) activateSector(p.sector);
    const pl = W.planets[p.planet] ? p.planet : firstPlanetFor(p.side, p.lvl, p.cap);
    if (!roleAvailable(p.side, p.lvl, pl, p.cap).ok) { toast(roleAvailable(p.side, p.lvl, pl, p.cap).why, 'bad'); return; }
    PL.cls = p.lvl === 0 && !p.cap ? (p.cls || null) : null;
    assignRole(p.side, p.lvl, pl, p.cap, activeSec());
    V.planetId = PL.planetId; V.sys = PL.sysId; V.rideId = null;
  }
  PL.started = true; PL.delegate = false;
  if (typeof setDifficulty === 'function') setDifficulty(UI.diff || 'veteran', PL.observer ? null : PL.side);
  $('roles').classList.add('hidden');
  const first = !UI.started;
  UI.started = true;
  V.battleId = null; V.coId = null; V.grpId = null; V.sel = null; V.multi = [];
  let L = PL.observer ? 5 : PL.lvl;
  if (L <= 3) { const bid = playerBattleId(); if (bid) V.battleId = bid; else if (PL.jedi) { L = 4; PL.jediFollow = true; } }
  gotoLevel(L, L === 4 ? { theater: PL.theaterId } : L === 7 ? { sector: PL.sector || 'varn' } : {});
  if (!PL.observer && PL.lvl === 1) { const g = focusGroup(); if (g) { selectAllFT(); } }
  const guided = typeof TUT !== 'undefined' && TUT.on;
  if (!PL.observer && PL.lvl === 0 && first && !guided) toast('WASD to move, click to shoot, F for cover. Scroll out to see your squad.');
  setSpeed(0);
  const o = ordersFromAbove();
  if (PL.observer) showBanner('Observer mode', 'Press Space to start the war. Scroll out to the galaxy or into a single squad.', 6000);
  else if (!guided) showBanner(`${roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title} — ${myUnitLabel()}`, o ? `Orders: ${o.text}. Press Space to begin.` : 'Press Space to begin.', 7000);
  if (first && !guided) toast('Paused. Press Space (or ▶ 1×) when ready.');
  uiDirty();
}

// ---- where the game lives on GitHub ----
// Played from GitHub Pages (https://NAME.github.io/REPO/), the game works out its own repository for the
// "Report a bug" and "Source code" links. Hosted anywhere else, put the repository's address here.
const REPO_URL = 'https://github.com/SpeedyCon/varn-reach';   // (the in-game Report a bug and Source code links)
function repoUrl() {
  if (REPO_URL) return REPO_URL.replace(/\/+$/, '');
  try {
    const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i); if (!m) return null;
    const seg = location.pathname.split('/').filter(Boolean)[0];
    return 'https://github.com/' + m[1] + '/' + (seg && !seg.includes('.') ? seg : m[1] + '.github.io');
  } catch (e) { return null; }
}
function repoLinksHTML() {
  const r = repoUrl(); if (!r) return '';
  return `<a href="${r}/issues/new" target="_blank" rel="noopener">Report a bug</a> · <a href="${r}" target="_blank" rel="noopener">Source code</a>`;
}
const FAN_NOTE = 'A free, non-commercial fan game — not affiliated with, endorsed or sponsored by Lucasfilm Ltd. or Disney. Star Wars and related names are trademarks of Lucasfilm Ltd. The Varn Reach sector, its worlds, its characters and every model in the game are the game\'s own.';
function helpHTML() {
  return `<div class="hbox"><button class="x" data-act="close-help">✕</button><h2>How it works</h2>
  <div class="hcols"><div>
  <h3>One war, nine levels</h3><p>The whole war is one simulation. Galactic production and politics, five sectors, the fight for orbit, the planetary campaigns, theaters, battles, companies, squads and single soldiers all run at the same time. You hold one rank; an AI commander holds every other one, on both sides.</p>
  <h3>Five sectors, all playable</h3><p><b>Varn Reach</b> is the main campaign: <b>Tessaro</b> (desert, droid foundry), <b>Mirrin</b> (jungle delta, the Republic's world under raid) and <b>Kelvarek</b> (the Separatist foundry world), a dozen battle sites each. Four more fronts, <b>new in every campaign</b> (their names, worlds, hyperlanes and which one is the hardest), have three worlds each, with about ten battle sites per world. All five are <b>fought in full detail at the same time</b>, down to the single soldier: battles, landings and fleet actions go on in every sector whether you are looking at it or not. Pick a sector in the role menu at any rank to take a command there; as head of state or observer, zoom or double-click into any sector on the galaxy map to look at it. Production and the Senate's and Parliament's reinforcement votes go to Varn Reach; each other front gets its share of the war budget as convoys. Opinion at home follows the Varn Reach campaign blow by blow, and the other fronts mostly by which worlds change hands.</p>
  <h3>A campaign that reacts</h3><p>Four phases end when their objectives are met (or time runs out), not on fixed dates. Events happen when their conditions hold — a convoy ambushed while the enemy contests the orbit, a foundry surge when the Confederacy is losing — and reinforcements come when a general asks and the Senate or Parliament votes for them. Weather is forecast a day ahead. Press <b>T</b> for the timeline: what has happened, what could happen now, and the forecast.</p>
  <h3>Level 0: one soldier or one hero</h3><p>Be a clone or a droid — pick your class in the role menu; die, and you take over the next soldier of that class in the squad — or a <b>Jedi</b> or one of the <b>Sith</b>. Heroes block bolts from one direction at a time; crossfire, rockets and shells get through, and wounds heal slowly. A hero who falls may be dead for good: morale on that world collapses, approval drops, and only so many replacements are ever sent.</p>
  <h3>Orders down, reports up</h3><p>Your decisions become objectives for the AI below you, and they take time to arrive. Reports come up with delay and error too. Ask your superior for help (artillery, gunships, a company, a battalion, orbital fire, reinforcements) — good play earns merit, and merit buys requests.</p>
  <h3>Squads and classes</h3><p>Every clone squad has a sergeant, riflemen, a heavy gunner, an AT trooper, a <b>grenadier</b> (lobs rounds over walls and into trenches), a <b>medic</b> (heals men out of fire and gets some downed troopers back up — a red cross marks the downed) and a <b>flametrooper</b> or, in every other squad, a <b>jet trooper</b> (jumps over walls, cliffs and rivers). B1 platoons bring a grenadier, a <b>rocket droid</b> (their anti-tank weapon), a <b>repair droid</b> (fixes droids and tanks, reactivates fallen B1s) and a <b>flame droid</b>; B2 squads a B2 grenadier and a <b>B2-RP</b> rocket-jumper. Each battalion also has two special teams: <b>snipers</b> (clone sharpshooters / B1 marksmen — long range, deadly when they stand still, officers first) and <b>stealth</b> (ARF scouts, who mark what they see so everyone and the guns hit it harder / BX commando droids, who hunt officers and specialists with blades) — both are only spotted up close, less so in brush, trenches or smoke, and a shot gives them away.</p>
  <h3>Level of detail</h3><p>Only the battle you are looking at (levels 0–3) is simulated trooper by trooper — one figure for every two men, at most about 180 infantry figures (and 10 vehicles) a side on the field at once: the companies farthest from the fighting wait at their own edge as reserves and march in as the line thins, or fly in by gunship. The battlefields are 192 × 192 tiles: room to flank. Every other battle is resolved statistically from strength, morale, supply, terrain, air cover and signal. Zoom in and the detailed fight starts from that exact state; zoom out and its result flows back up.</p>
  <h3>Two different armies</h3><p><b>Clones</b>: fewer, accurate, use cover, and their morale breaks under suppression or when sergeants fall. <b>Droids</b>: huge numbers, cheap, no morale — but they need a command signal from relays, commanders, the comm array or the control ship. Cut it and they slow down, miss and shut off. Ion grenades and ion shells short droids out for a few seconds, and knock a droideka's shield down for about twenty — it comes back slowly after that.</p>
  <h3>Logistics and the long war</h3><p>Battalions cut off from supply fire slower and clones lose heart. The side that holds a field gets many of its wounded back. Scout before you attack: an unscouted assault can walk into an ambush. Engineers dig in, build barricades, minefields and anti-air guns. Battalions earn specialities, and clones who make a name for themselves become named veterans with medals. Two columns meeting on a road clash: the weaker is driven back and the stronger follows it in — fleets meeting in hyperspace do the same.</p>
  <h3>Air, orbit and politics</h3><p>Every ground battle has its own air war: gunships, fighters, anti-air guns (which you can capture or destroy) and the fleet overhead feed it. Fleet battles run long range → closing → broadsides, with ship damage, fires and damage control; as a <b>Ship Captain</b> you run one ship. Air strikes and orbital fire are stratagems with long cooldowns: a well-timed strike on a standing crowd kills thirty or more and wrecks armour, a badly timed one hits empty ground. As head of state you balance four blocs in the Senate or Parliament, vote reinforcements, split the budget, appoint generals and run intelligence operations.</p>
  </div><div>
  <h3>Armor</h3><p>Every battalion brings vehicles. <b>Republic</b>: AT-TE walkers, <b>TX-130 Saber</b> hover tanks (armor hunters), <b>AT-RT</b> scout walkers that range around the flanks, and <b>AT-AP</b> walkers that plant a third leg to fire a long-range cannon. <b>Separatists</b>: AAT tanks, dwarf spider droids, <b>STAP</b> speeders (fast and fragile raiders), <b>Hailfire</b> droids firing missile salvos at armour and crowds, and the huge <b>OG-9 homing spider droid</b>.</p>
  <h3>Reserves and strikes</h3><p>A battle holds about 180 soldiers a side on the field; the rest wait in reserve. As battalion commander you decide when and where they go in (<b>Commit left / centre / right</b>), or leave it to staff, who send them in waves to the lane under the most pressure and keep a few back for a counterattack. Troops who see an air strike or bombardment coming try to get out of the way — unless they're pinned, busy in a close fight, or inside smoke (they can't see it coming). Droid sensors see through smoke; clones can't. Strikes report what they destroyed.</p>
  <h3>Mortars</h3><p>Each side has a dug-in <b>mortar pit</b> per battalion behind its line (crew of three). Shells take a few seconds to land, and they only fall true where your side can see the target — blind fire scatters. The crews soften up targets before an assault, pin troops who have dug in, lay smoke for an attack, hunt the enemy's mortars and, at night, fire <b>flares</b> that light up the ground (the dark hides nobody under one). As an officer, use <b>Mortar fire / smoke / Flare</b> in your panel and click a spot. As a soldier, walk up to your pit and press <b>R</b> to work the tube yourself. Pits can be destroyed.</p>
  <h3>The soldier's R key</h3><p>At level 0, <b>R</b> uses whatever is next to you: ride a <b>BARC speeder</b> or an <b>AT-RT</b> parked behind the clone line (a <b>STAP</b> for droids; G fires the AT-RT's mortar), man an <b>anti-air gun</b> and shoot down aircraft yourself, <b>drag a downed mate</b> to a medic (he won't bleed out while you have him), or plant a <b>charge</b> on an enemy walker or tank (two a battle — then get clear).</p>
  <h3>Veterans</h3><p>Clones who stand out — four kills in a battle, a tank, a Sith, three mates saved, the last of their squad still fighting — earn a name, a <b>trait</b> (Sharpshooter, Hothead, Steady, Lucky, Tough, Born leader: each changes how they fight) and medals. Their names show over their heads up close. <b>Veterans</b> in the top bar (or <b>V</b>) opens the roster and the <b>memorial wall</b>. <b>You</b> can earn a name too: as a soldier your kills are counted (top of the screen, your panel, the debrief and your record in the Veterans window — this battle, and the whole war), and a battle like that makes the trooper you are a named veteran, with a trait and medals, and you go into your next battle as him. Playing the droids, your droid gets a name of its own.</p>
  <h3>Surprises</h3><p>About one battle in three, something nobody planned: a burning <b>starship</b> falls out of orbit (a huge blast, a wreck that's cover for the rest of the fight, survivors who crawl out), a <b>storm</b> rolls in, or a <b>giant creature</b> wanders in and attacks clone and droid alike. Some battles also see <b>infiltrators</b> — commando droids in clone armour walking in behind the Republic's line until someone looks too closely. Hold a <b>droid foundry</b> and its engineers reprogram captured B1s: a blue-painted squad fights for the Republic in every battle on that world.</p>
  <h3>Holotable</h3><p>As captain or battalion commander, <b>B</b> (or <b>Holotable</b> in your panel) pauses the battle and turns the field into a hologram. Click a squad or company, click its route point by point (the last point is where it attacks or holds), add smoke lines and a preparatory barrage, stagger start times — then <b>Execute</b> and the officers carry it out.</p>
  <h3>A soldier's view</h3><p>At level 0 the camera starts out taking in what your soldier can hit, and zooms out as far as he can see before it becomes the squad's view: a <b>sniper</b> (and his scope) or an ARF scout sees much farther than a rifleman; a <b>flametrooper</b>'s heavy visor sees less. A <b>Jedi</b> or a <b>Sith</b> sees far and also <b>feels</b> every enemy within about 12 tiles — through walls, smoke and the dark. Thermal detonators hurt <b>everyone</b> in the blast, our own troops too, and an ion grenade shorts out our own vehicles as readily as theirs: throw with care.</p>
  <h3>Photo mode and highlights</h3><p><b>P</b> (or 📷) freezes the battle and hides the panels: fly the camera anywhere, pick a look, add film bars and <b>save the picture</b>. The battle keeps its best moments as they happen — a tank brewing up, a hero falling, a squad caught in one blast — and <b>Highlights</b> replays them (also offered in the debrief).</p>
  <h3>Last Stand</h3><p>From the start screen: one battalion dug in at a fortified post, and droid waves that keep coming, each bigger than the last (tanks from wave 4, a Sith every fifth wave), with a supply drop between waves. Your best score is kept in this browser.</p>
  <h3>Music</h3><p>Holst's <i>The Planets</i> plays on the start screen and the maps; in battle, <i>Mars</i> while it's quiet and <i>Passage of Arms</i> when the fighting gets heavy. Volume and your own tracks for each mood are in the 🔊 panel. Music: “Passage Of Arms” by Shane Ivers — https://www.silvermansound.com (CC BY 4.0). <i>The Planets</i> (Gustav Holst), performed by the United States Air Force Heritage of America Band, 1998 (public domain).</p>
  <h3>Models</h3><p>Every soldier, droid, vehicle and aircraft is a 3D model with moving parts: troopers walk, run, aim, kneel in cover, go prone when pinned, throw, heal and fall the way the hit threw them; walkers step on their own legs and leave footprints; tank turrets turn to their targets and kick back; bikes lean into turns; a gun blown off a tank lands beside the wreck. Each <b>Jedi</b> and <b>Sith</b> has a look of their own and the colour of their blade, with cuts that trail light and bolts that spark off it. <b>Models</b> in the top bar shows them all, turning, playing each of their moves.</p>
  <h3>Sound, graphics and the camera</h3><p>The 🔊 button sets the volume, how much the troops talk (<b>Chatter</b>: Off, Low or Normal), the graphics quality (Low is the original flat look) and the <b>battle size</b>: Large is the full field; Medium and Small put fewer figures on it at once (Small is about 30–40 a side, each one standing for more men), which runs smoother on a slower computer. Your own side talks over the radio; the enemy you hear only when his troops are on screen, from where they stand — the droids' "Roger, roger" when you fight as a clone, "Clankers, dead ahead!" when you fight as a droid. <b>Your own sounds…</b> lets you load sound files from your computer for every weapon, piece of gear and voice callout on both sides (several recordings per callout, with the words its speech bubble shows); the game keeps them in your browser, and <b>Save my sounds to a file</b> carries them to another browser or another copy of the game. Sounds come from what's on screen: zoom in to hear the fighting up close. <b>C</b> or 🎬 starts the <b>cinematic camera</b>, which follows the biggest action and slows time for a moment when something big goes off; touch the camera to take it back. The game <b>saves itself</b> every few minutes and when you switch sectors — <b>Continue</b> on the start screen, or Load under Save.</p>
  <h3>Controls</h3><table class="keys">
  <tr><td>Mouse wheel</td><td>Zoom — keep scrolling past the limit to change level</td></tr>
  <tr><td>Double-click</td><td>Zoom into a battle, system, front, company or squad</td></tr>
  <tr><td>Right-drag / arrows</td><td>Pan</td></tr>
  <tr><td>Left-click / drag box</td><td>Select (fireteams at L1, squads at L2, companies at L3, battalions, fleets, worlds…)</td></tr>
  <tr><td>Right-click</td><td>Order at your level: move (Shift = assault), attack, march a battalion, jump a fleet</td></tr>
  <tr><td>0 – 8</td><td>Jump to a level (0 = one soldier)</td></tr>
  <tr><td>T</td><td>Campaign timeline: phases, events, votes, forecasts, charts</td></tr>
  <tr><td>C</td><td>Cinematic camera on / off</td></tr>
  <tr><td>P</td><td>Photo mode (and the highlight replays)</td></tr>
  <tr><td>B</td><td>Holotable: plan an attack (captain and commander)</td></tr>
  <tr><td>V</td><td>Veterans: roster and memorial wall</td></tr>
  <tr><td>R</td><td>Soldier: use what's next to you (mortar, vehicle, AA gun, a downed mate, a charge)</td></tr>
  <tr><td>Save</td><td>Save / load (three slots in this browser, or download a save file)</td></tr>
  <tr><td>Skip</td><td>"Skip to the next big event" fast-forwards until something happens for you</td></tr>
  <tr><td>L6 right-click</td><td>Focus fire on an enemy ship (Admiral) or target it (Captain)</td></tr>
  <tr><td>Hero keys</td><td>Click strike / leap · F Force push (Jedi) or Force lightning (Sith) · G deflection stance</td></tr>
  <tr><td>Space · [ ]</td><td>Pause · slower/faster (≫ = 30× skip, theater level and up)</td></tr>
  <tr><td>L1 keys</td><td>M move · A assault · H hold · S suppress · G grenade · I ion grenade · K smoke · R rally · F fall back</td></tr>
  <tr><td>Tab</td><td>Next squad / company</td></tr>
  <tr><td>U</td><td>Fold every panel away for a clear view (again: bring them back). ▤ in the top bar folds them one by one, hides tips and key reminders, and thins out the map labels</td></tr>
  <tr><td>L0 keys</td><td>WASD move · click / hold to fire · right-click run to · E class ability (steady aim, mark targets, cloak, patch up, repair, jetpack jump) · F cover (a sniper: a firing position that sees the enemy; standing still, the scope sees 30% farther) · G grenade · I ion grenade · Q autopilot</td></tr></table>
  <h3>About this game</h3><p>${esc(FAN_NOTE)} Made by fans, for fun, and free to play.${repoUrl() ? ' Found a bug, or have an idea? ' + repoLinksHTML() + '.' : ''}</p>
  <h3>Map symbols</h3><p>NATO-style counters: Republic units are rectangles, Separatist units diamonds. ✕ infantry, oval armor, bowtie aviation. A red dashed ring means cut off from supply. Dashed outline = enemy estimate from reports. On the planet map, DUG IN / AA / MINES / BARR mark your field works, SCOUTED an enemy position you have eyes on.</p>
  </div></div></div>`;
}

// ---------------------------------------------------------------------------
function resize() {
  const cv = $('cv');
  V.dpr = Math.min(2, window.devicePixelRatio || 1);
  V.cw = window.innerWidth; V.ch = window.innerHeight;
  cv.width = Math.round(V.cw * V.dpr); cv.height = Math.round(V.ch * V.dpr);
  cv.style.width = V.cw + 'px'; cv.style.height = V.ch + 'px';
  V.ctx = cv.getContext('2d');
  isoInvalidate();
  uiDirty();
}

function renderFrame(alpha) {
  if (typeof m3Frame === 'function') m3Frame();
  const ctx = V.ctx;
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  V.picks = [];
  try {
    if (V.scene === 'iso') renderIso(ctx, alpha);
    else if (V.scene === 'planet') renderPlanet(ctx);
    else if (V.scene === 'orbit') renderOrbit(ctx);
    else renderStar(ctx);
  } catch (e) { console.error(e); }
  if (V.box) { const b = V.box; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); ctx.setLineDash([]); }
  // vignette
  const g = ctx.createRadialGradient(V.cw / 2, V.ch / 2, Math.min(V.cw, V.ch) * 0.45, V.cw / 2, V.ch / 2, Math.max(V.cw, V.ch) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); ctx.fillStyle = g; ctx.fillRect(0, 0, V.cw, V.ch);
  if (V.clean) { if (typeof drawCleanOverlay === 'function') drawCleanOverlay(ctx); }
  else drawSoldierHUD(ctx);
  if (!UI.speed && UI.started && !V.clean) textOutlined(ctx, 'PAUSED — Space to resume', V.cw / 2, V.ch - (V.bh || 170) - 18, { font: `700 15px ${FONT_C}`, color: '#ffd98a' });
  if (V.trans) {
    const p = (performance.now() - V.trans.t0) / V.trans.dur;
    if (p >= 1) V.trans = null;
    else {
      const e = 1 - Math.pow(1 - p, 3);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1 - e;
      const sc = V.trans.dir === 'in' ? 1 + e * 1.8 : 1 - e * 0.6;
      const ax = V.trans.ax * V.dpr, ay = V.trans.ay * V.dpr;
      ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay);
      ctx.drawImage(V.snapCv, 0, 0);
      ctx.restore();
    }
  }
}

function watchBattleState() {
  // the battle being watched may end (or our unit may move elsewhere)
  if (V.scene === 'iso' && !hotBattle()) {
    if (!V.endWatch) {
      const b = V.battleId && W.battles[V.battleId];
      V.endWatch = performance.now();
      if (b && b.status === 'over') showBanner(`${b.name} — ${b.winner === REP ? 'Republic' : 'Separatist'} victory`, b.reason, 4500);
    } else if (performance.now() - V.endWatch > 3500) { V.endWatch = null; const b = W.battles[V.battleId]; V.battleId = null; gotoLevel(4, { theater: b ? W.nodes[b.nodeId].theaterId : V.theater }); if (b) { V.cam.planet.x = W.nodes[b.nodeId].x; V.cam.planet.y = W.nodes[b.nodeId].y; } }
  } else V.endWatch = null;
  if (W.over && !V.overShown) { V.overShown = true; showBanner(`Varn Reach: ${W.over.winner === REP ? 'Republic' : 'Separatist'} victory`, W.over.why + ' The simulation keeps running.', 9000); }
  // our unit was destroyed: reassign within the same rank
  if (UI.started && !PL.observer && PL.lvl <= 3 && !(PL.lvl === 0 && hotBattle() && hotBattle().id === playerBattleId())) {
    const bn = W.battalions[PL.bnId];
    const g = PL.lvl <= 1 && findGroup(PL.grpId), co = PL.lvl <= 2 && findCompany(PL.coId);
    const jediAway = PL.jedi && PL.jediName && (W.jediTransit || []).some(t => t.g.id === PL.grpId);
    const lost = !jediAway && (!bn || bn.destroyed || (PL.lvl <= 1 && (!g || g.strength < 0.5)) || (PL.lvl === 2 && (!co || coStrength(co) < 0.5)));
    if (lost && !V.lostT) V.lostT = performance.now();
    if (lost && performance.now() - V.lostT > 2500) {
      V.lostT = null;
      const old = myUnitLabel();
      assignRole(PL.side, PL.lvl, PL.planetId);
      toast(`Your unit is gone (${old}). Reassigned: ${myUnitLabel()}`, 'bad');
      logEvent(PL.side, PL.lvl, `Reassigned to ${myUnitLabel()}.`, { ceil: PL.lvl + 1 });
    }
    if (!lost) V.lostT = null;
  }
}

function watchSoldier() {
  if (!UI.started || PL.observer || PL.lvl !== 0) return;
  const hb = hotBattle();
  if (!hb || !hb.tac) return;
  const tac = hb.tac, u = PLC.ref;
  if (u && tac.units.includes(u) && (u.st === ST_ALIVE || u.st === ST_GONE)) { PLC.kia = null; return; }
  if (u && tac.units.includes(u) && (u.st === ST_DEAD || u.st === ST_OFF)) {
    if (!PLC.kia) {
      PLC.kia = { t: performance.now(), nm: soldierName(u) };
      const where = W.nodes[hb.nodeId].name;
      const bk = pcBattleKills(tac); pcCareer().deaths++;
      showBanner(u.st === ST_OFF ? `${soldierName(u)} — shut down` : `${soldierName(u)} — killed in action`, `${where}. ${u.kills} kill${u.kills === 1 ? '' : 's'} as ${soldierName(u)}${bk !== u.kills ? `, ${bk} this battle` : ''}, ${PLC.hits} hits from ${PLC.shots} shots.`, 3800);
      logEvent(PL.side, 1, `${soldierName(u)} ${u.st === ST_OFF ? 'shut down' : 'killed in action'} at ${where}.`, { ceil: 2, kind: 'bad' });
      PLC.firing = false; PLC.keys.clear();
    }
    if (performance.now() - PLC.kia.t < 3800) return;
  }
  // take over the next soldier: same squad first, then a fresh assignment
  const tg = tac.groups.get(PL.grpId);
  const next = tg && pickPC(tg);
  if (next) { makePC(next); PLC.grenades = 2; PLC.shots = PLC.hits = 0; toast(`You are now ${soldierName(next)}, ${tg.ag.name}.`); uiDirty(); return; }
  if (!PLC.kia && !u) { // not attached yet (battle heated before we arrived, squad off the map)
    if (tg && !tg.offmap) pcAttach(tac);
    return;
  }
  const old = PLC.kia ? PLC.kia.nm : 'your squad';
  if (PL.jedi) toast(`${old} has fallen. You fight on as a ${PL.side === REP ? 'clone trooper' : 'battle droid'}.`, 'bad');
  assignRole(PL.side, 0, PL.planetId);
  if (!PL.grpId) { toast(`${old}'s squad is gone and no other unit is fighting here.`, 'bad'); PLC.kia = null; return; }
  const bid = playerBattleId();
  if (bid && bid === hb.id) { pcAttach(tac); toast(`Reassigned: ${myUnitLabel()}`); }
  else if (bid) { V.battleId = bid; gotoLevel(0, { battleId: bid }); toast(`Reassigned: ${myUnitLabel()}`); }
  PLC.kia = null; uiDirty();
}
function drawSoldierHUD(ctx) {
  if (V.scene !== 'iso' || V.level !== 0 || PL.observer || PL.lvl !== 0) return;
  const hb = hotBattle(), u = hb && PLC.ref;
  if (!u || !hb.tac.units.includes(u)) return;
  const now = performance.now(), dt = Math.min(0.1, (now - (PLC.hudT || now)) / 1000); PLC.hudT = now;
  const R = Math.max(V.cw, V.ch);
  if (u.st === ST_ALIVE && u.sup > 0.15) { const g = ctx.createRadialGradient(V.cw / 2, V.ch / 2, R * 0.32, V.cw / 2, V.ch / 2, R * 0.72); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(40,16,6,${(u.sup * 0.55).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, V.cw, V.ch); }
  const low = u.st === ST_ALIVE && u.hp / u.maxHp < 0.3;
  if (PLC.dmgFlash > 0 || low) {
    const a = Math.max(PLC.dmgFlash * 0.3, low ? 0.12 + 0.08 * Math.sin(now / 180) : 0);
    const g = ctx.createRadialGradient(V.cw / 2, V.ch / 2, R * 0.25, V.cw / 2, V.ch / 2, R * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(190,20,20,${a.toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, V.cw, V.ch);
    PLC.dmgFlash = Math.max(0, PLC.dmgFlash - dt * 2.5);
  }
  if (u.st !== ST_ALIVE && u.st !== ST_GONE) { ctx.fillStyle = 'rgba(10,0,0,0.35)'; ctx.fillRect(0, 0, V.cw, V.ch); }
  if (u.st === ST_GONE) textOutlined(ctx, 'Aboard the gunship', V.cw / 2, V.ch / 2 - 40, { font: `700 18px ${FONT_C}`, color: '#bfe0ff' });
  // your kills this battle (top centre), and a mark for each new one
  const bk = pcBattleKills(hb.tac);
  if (bk > 0) textOutlined(ctx, `✕ ${bk} KILL${bk === 1 ? '' : 'S'}`, V.cw / 2, 62, { font: `700 15px ${FONT_C}`, color: '#ffe29a' });
  const kp = PLC.killPop;
  if (kp && PLC.bkB === hb.tac.b.id) {
    const age = hb.tac.t - kp.t;
    if (age >= 0 && age < 1.6) {
      ctx.save(); ctx.globalAlpha = clamp(1.6 - age, 0, 1);
      const [sx, sy] = isoToScreen(u.x, u.y, groundH(hb.tac.map, u.x, u.y) + 2);
      textOutlined(ctx, `+1${kp.what ? ' · ' + kp.what : ''}`, sx, sy - 30 - age * 22, { font: `700 ${kp.what ? 15 : 14}px ${FONT_C}`, color: kp.what ? '#ffc061' : '#ffe9b0' });
      ctx.restore();
    }
  }
}

let LAST = 0;
function frame(now) {
  requestAnimationFrame(frame);   // first: a drawing error must never stop the game loop
  const dt = Math.min(0.1, (now - LAST) / 1000 || 0.016); LAST = now;
  if (UI.started && UI.speed > 0) { try { simAdvance(dt * UI.speed); } catch (e) { console.error(e); UI.speed = 0; toast('Simulation error — paused (see console)', 'bad'); } }
  const oops = e => { if (!UI.drawErrT || now - UI.drawErrT > 4000) { UI.drawErrT = now; console.error(e); } if (typeof fixViewAfterSwap === 'function') try { fixViewAfterSwap(); } catch (e2) { } };
  if (typeof REPLAY !== 'undefined' && REPLAY.on) {
    // a replay: just the picture (the war and its panels wait)
    try { replayFrame(dt); updateCameras(dt); } catch (e) { oops(e); }
    try { renderFrame(1); } catch (e) { oops(e); }
    if (typeof musicTick === 'function') musicTick(dt);
    return;
  }
  try {
    if (typeof cineTick === 'function') cineTick(dt);
    updateCameras(dt);
    watchBattleState();
    watchSoldier();
    if (typeof watchCaptain === 'function') watchCaptain();
    if (typeof watchJedi === 'function') watchJedi();
    if (typeof flowTick === 'function') flowTick();
  } catch (e) { oops(e); }
  const hb = hotBattle();
  const alpha = hb ? clamp(SIM.acc / TAC_DT, 0, 1) : 1;
  try { renderFrame(alpha); } catch (e) { oops(e); }
  try { uiTick(); } catch (e) { oops(e); }
  try { if (typeof tutTick === 'function') tutTick(now); } catch (e) { oops(e); }
  try { if (typeof audioTick === 'function') audioTick(dt); } catch (e) { oops(e); }
  if (typeof musicTick === 'function') musicTick(dt);
  try { if (typeof gfxFrame === 'function') gfxFrame(now); } catch (e) { oops(e); }
  try { if (typeof autosaveTick === 'function') autosaveTick(); } catch (e) { oops(e); }
}

function boot() {
  // (a new campaign, and a new galaxy, every time: ?seed=N in the address replays one)
  let seed = 0; try { seed = +new URLSearchParams(location.search).get('seed') || 0; } catch (e) { }
  createWorld(seed || Math.floor(Math.random() * 1e6) + 1);
  $('help').innerHTML = helpHTML();
  resize();
  window.addEventListener('resize', resize);
  bindInput();
  // a backdrop for the role screen: the planetary campaign map
  V.scene = 'planet'; V.planetId = 'tessaro';
  bindTimeline();
  const f = planetFit(); V.cam.planet.s = V.cam.planet.ts = f; V.cam.planet.x = 500; V.cam.planet.y = 250 + mapCenterOffset() / f; V.level = 5;
  for (let i = 0; i < 4; i++) simAdvance(STRAT_DT); // first intel reports
  UI.pick = { side: REP, lvl: 1 };
  renderRoles();
  requestAnimationFrame(t => { LAST = t; frame(t); });
  setTimeout(warmPlanetTextures, 1500);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { isoInvalidate(); uiDirty(); });
}
window.addEventListener('DOMContentLoaded', boot);

// ============================================================================
//  INPUT & COMMANDS — mouse, keyboard, picking, and the player's orders
//  (every order travels down the chain with that level's delay)
// ============================================================================
function setSpeed(v) {
  if (v === 0 && typeof FLOW !== 'undefined' && FLOW.skip) { FLOW.skip = null; }
  if (v === 30 && hotBattle()) { toast('Strategic skip works from theater level up — zoom out of the battle first.'); return; }
  if (v > 0) UI.prevSpeed = v;
  UI.speed = v;
  uiDirty();
}
function startTargeting(type, label, onPick) { V.mode = { type, label, onPick }; toast(`${label}: click the target (Esc to cancel)`); }

// ---- selection helpers -----------------------------------------------------------
function curSel() { return V.multi.length ? V.multi : (V.sel ? [V.sel] : []); }
function selectFT(gid, ft, add) {
  const q = { kind: 'ft', g: gid, ft };
  V.grpId = gid;
  if (add) { const ex = V.multi.length ? V.multi : (V.sel ? [V.sel] : []); const has = ex.find(x => x.kind === 'ft' && x.g === gid && x.ft === ft); V.multi = has ? ex.filter(x => x !== has) : ex.concat([q]); V.sel = null; }
  else { V.sel = q; V.multi = []; }
  uiDirty();
}
function selectAllFT() { const g = focusGroup(); if (!g) return; V.multi = Array.from({ length: GK[g.kind].fts }, (_, f) => ({ kind: 'ft', g: g.id, ft: f })); V.sel = null; uiDirty(); }
function selectSquad(id, add) { const hb = hotBattle(); const g = hb && hb.tac.groups.get(id); if (g) { V.coId = g.co.id; V.grpId = id; } const q = { kind: 'grp', id }; if (add) { V.multi = curSel().filter(x => x.kind === 'grp' && x.id !== id).concat(curSel().some(x => x.kind === 'grp' && x.id === id) ? [] : [q]); V.sel = null; } else { V.sel = q; V.multi = []; } uiDirty(); }
function selectCompany(id, add) { V.coId = id; const q = { kind: 'co', id }; if (add) { V.multi = curSel().filter(x => x.kind === 'co' && x.id !== id).concat(curSel().some(x => x.kind === 'co' && x.id === id) ? [] : [q]); V.sel = null; } else { V.sel = q; V.multi = []; } uiDirty(); }

// ---- level 1: fireteam orders --------------------------------------------------------
function selectedFTs() { const hb = hotBattle(); if (!hb) return []; return curSel().filter(q => q.kind === 'ft').map(q => ({ g: hb.tac.groups.get(q.g), ft: q.ft })).filter(o => o.g && o.g.id === PL.grpId); }
function ftOrder(type, x, y) {
  if (!canCommand(1)) return;
  const fts = selectedFTs(); if (!fts.length) { toast('Select a fireteam first'); return; }
  if (x === undefined && ['move', 'assault', 'suppress', 'grenade', 'iongren'].includes(type)) { startTargeting(type, { move: 'Move', assault: 'Assault', suppress: 'Suppress', grenade: 'Grenade', iongren: 'Ion grenade' }[type], (px, py) => ftOrder(type, px, py)); return; }
  const hb = hotBattle(), tac = hb.tac, g = fts[0].g;
  const names = fts.map(o => (g.side === REP ? 'FT' : 'Sec') + (o.ft + 1)).join('+');
  const label = { move: 'move', assault: 'assault', hold: 'hold', suppress: 'suppress', grenade: 'grenade', iongren: 'ion grenade', retreat: 'fall back' }[type];
  sendOrder(PL.side, 1, `${names}: ${label}`, () => {
    if (!hb.tac) return;
    fts.forEach((o, i) => {
      const off = (i - (fts.length - 1) / 2) * 4.5;
      const face = threatDir(tac, o.g, x === undefined ? 0 : x, y === undefined ? 0 : y);
      const px = x === undefined ? 0 : x - face.fy * off, py = y === undefined ? 0 : y + face.fx * off;
      if (type === 'hold') { const c = groupCentroid(o.g, o.ft); if (c) setFTOrder(tac, o.g, o.ft, 'hold', c.x, c.y, { src: 'player' }); }
      else if (type === 'retreat') { setFTOrder(tac, o.g, o.ft, 'retreat', o.g.rally.x + off, o.g.rally.y, { src: 'player' }); }
      else if (type === 'suppress') { const c = groupCentroid(o.g, o.ft); if (c) setFTOrder(tac, o.g, o.ft, 'suppress', c.x, c.y, { sx: x, sy: y, src: 'player' }); }
      else if (type === 'grenade') { if (!throwGrenade(tac, o.g, o.ft, x, y)) toast(`${names}: target out of throwing range or grenade not ready`); }
      else if (type === 'iongren') { if (!throwGrenade(tac, o.g, o.ft, x, y, true)) toast(`${names}: out of range, or this team's ion grenade is used`); }
      else setFTOrder(tac, o.g, o.ft, type, px, py, { src: 'player' });
    });
  }, { player: true, to: o_name(g) });
}
function o_name(g) { return g.ag.name; }

// ---- level 2: squad orders --------------------------------------------------------------
function selectedSquads() { const hb = hotBattle(); if (!hb) return []; return curSel().filter(q => q.kind === 'grp').map(q => hb.tac.groups.get(q.id)).filter(g => g && g.co.id === PL.coId); }
function sqOrder(type, x, y) {
  if (!canCommand(2)) return;
  const sq = selectedSquads(); if (!sq.length) { toast('Select a squad first'); return; }
  if (x === undefined && ['move', 'assault', 'suppress'].includes(type)) { startTargeting(type, { move: 'Move', assault: 'Assault', suppress: 'Suppress' }[type], (px, py) => sqOrder(type, px, py)); return; }
  const hb = hotBattle(), tac = hb.tac;
  sendOrder(PL.side, 2, `${sq.map(g => g.ag.name).join(', ')}: ${type}`, () => {
    if (!hb.tac) return;
    sq.forEach((g, i) => {
      const off = (i - (sq.length - 1) / 2) * 7;
      const c = groupCentroid(g);
      if (type === 'hold') { if (c) setGroupOrder(tac, g, 'hold', c.x, c.y, { src: 'player' }); }
      else if (type === 'retreat') setGroupOrder(tac, g, 'retreat', g.rally.x, g.rally.y, { src: 'player' });
      else if (type === 'suppress') setGroupOrder(tac, g, 'suppress', x, y, { src: 'player' });
      else { const face = threatDir(tac, g, x, y); setGroupOrder(tac, g, type, x - face.fy * off, y + face.fx * off, { src: 'player' }); }
    });
  }, { player: true, to: focusCompany() ? focusCompany().ac.name : '' });
}
// smoke and rally (levels 1 and 2)
function aidGroups() {
  const hb = hotBattle(); if (!hb) return [];
  if (V.level === 1 && canCommand(1)) { const g = hb.tac.groups.get(PL.grpId); return g ? [g] : []; }
  if (V.level === 2 && canCommand(2)) return selectedSquads();
  return [];
}
function doSmoke() {
  const gs = aidGroups().filter(g => smokeLeft(g) > 0);
  if (!gs.length) { toast('No smoke grenades left (or not your squad)'); return; }
  startTargeting('smoke', 'Smoke screen', (x, y) => sendOrder(PL.side, V.level, `${gs[0].ag.name}: smoke`, () => { const hb = hotBattle(); if (hb && !throwSmoke(hb.tac, gs[0], x, y)) toast('Out of smoke'); }, { player: true }));
}
function doRally() {
  const gs = aidGroups(); if (!gs.length) { toast('Select one of your squads'); return; }
  sendOrder(PL.side, V.level, `${gs.map(g => g.ag.name).join(', ')}: rally`, () => { const hb = hotBattle(); if (!hb) return; for (const g of gs) { const err = rallyGroup(hb.tac, g); if (err && gs.length === 1) toast(err); } }, { player: true });
}
function doExtract() {
  const sq = selectedSquads(); if (!sq.length) return;
  const hb = hotBattle();
  sendOrder(PL.side, 2, `${sq[0].ag.name}: gunship extraction`, () => { if (hb.tac && !gunshipExtract(hb.tac, sq[0])) toast('No gunship available'); }, { player: true });
}
function doInsert(gid, x, y) {
  const hb = hotBattle(); if (!hb) return; const g = hb.tac.groups.get(gid); if (!g) return;
  sendOrder(PL.side, 2, `${g.ag.name}: gunship insertion`, () => { if (hb.tac && !gunshipInsert(hb.tac, g, x, y)) toast(hb.tac.lastAirWhy || 'No gunship available'); }, { player: true });
}
function requestArty(x, y) {
  const hb = hotBattle(); if (!hb) return;
  const side = PL.side;
  // goes up to battalion (delay), the commander approves if guns are free
  sendOrder(side, 2, 'Fire mission requested', () => {
    if (!hb.tac) return;
    const near = unitsNear(hb.tac, side, x, y, 6, []);
    if (near.length && !playerHolds(side, 3, hb.id)) { logEvent(side, 2, 'Fire mission denied: friendly troops too close.', { ceil: 3, kind: 'bad' }); toast('Battalion denies the fire mission: friendlies too close'); return; }
    if (callArtillery(hb.tac, side, x, y)) logEvent(side, 2, 'Fire mission approved.', { ceil: 3, kind: 'good' });
    else toast('Battalion guns are busy');
  }, { player: true, mult: 3 });
}

// ---- level 3: company orders ---------------------------------------------------------------
function selectedCompanies() { const hb = hotBattle(); if (!hb) return []; return curSel().filter(q => q.kind === 'co').map(q => hb.tac.cos.get(q.id)).filter(c => c && c.side === PL.side); }
function coOrder(type, lane, x, y) {
  if (!canCommand(3)) return;
  const cos = selectedCompanies(); if (!cos.length) { toast('Select a company first'); return; }
  const side = PL.side;
  if (lane !== undefined && lane !== null && lane !== '') lane = side === CIS ? +lane : +lane;
  const txt = type === 'move' ? 'Move to position' : type === 'reserve' ? 'Into reserve' : type === 'retreat' ? 'Fall back' : `${type === 'attack' ? 'Attack' : 'Defend'} — ${laneName(lane, side)} sector`;
  sendOrder(side, 3, `${cos.map(c => c.ac.name).join(', ')}: ${txt}`, () => {
    for (const c of cos) {
      if (type === 'move') { c.ac.lane = laneOf(x); c.ac.order = { type: 'move', lane: c.ac.lane, x, y, t: W.t, text: 'Move to position', player: true }; }
      else { if (lane !== undefined && lane !== null && lane !== '' && !isNaN(lane)) c.ac.lane = lane; c.ac.order = { type, lane: c.ac.lane, t: W.t, text: txt, player: true }; }
      c.plan = null;
    }
  }, { player: true });
}

// ---- strategic commands ---------------------------------------------------------------------
function cmdBattalionMove(bnId, nodeId) {
  const bn = W.battalions[bnId]; if (!bn) return;
  sendOrder(PL.side, 4, `${bn.name}: move to ${W.nodes[nodeId].name}`, () => { if (!orderBattalionMove(bn, nodeId)) toast('No route'); }, { player: true });
}

function handleAct(act, d, el, ev) {
  const side = PL.side;
  if (typeof handleSpaceAct === 'function' && handleSpaceAct(act, d, el, ev)) { uiDirty(); uiTick(true); return; }
  if (typeof handleExtraAct === 'function' && handleExtraAct(act, d, el, ev)) { uiDirty(); uiTick(true); return; }
  if (typeof handleExtraUiAct === 'function' && handleExtraUiAct(act, d, el, ev)) { uiDirty(); uiTick(true); return; }
  if (typeof handleTutAct === 'function' && handleTutAct(act, d, el, ev)) { uiDirty(); uiTick(true); return; }
  switch (act) {
    case 'speed': setSpeed(+d.v); break;
    case 'goto': gotoLevel(+d.v); break;
    case 'role': openRoles(); break;
    case 'help': $('help').classList.toggle('hidden'); break;
    case 'delegate': PL.delegate = el.checked; toast(PL.delegate ? 'The AI now runs your command' : 'You are back in command'); break;
    case 'toggle-bottom': UI.bottomOpen = !UI.bottomOpen; LAYOUT.bottom = UI.bottomOpen ? 1 : 0; LAYOUT.hidden = null; layoutSave(); layoutApply(); break;
    case 'pmin': layoutSet(d.p, LAYOUT[d.p] ? 0 : 1); break;
    case 'tips-off': layoutSet('tips', 0); toast('Tips hidden — the ▤ button in the top bar brings them back'); break;
    case 'layout': toggleLayoutPanel(); break;
    case 'sel-ft': selectFT(+d.g, +d.ft, ev && ev.shiftKey); break;
    case 'sel-allft': selectAllFT(); break;
    case 'ft-order': ftOrder(d.v); break;
    case 'sel-sq': selectSquad(+d.id, ev && ev.shiftKey); break;
    case 'sq-order': sqOrder(d.v); break;
    case 'extract': doExtract(); break;
    case 'smoke': doSmoke(); break;
    case 'rally': doRally(); break;
    case 'insert': startTargeting('insert', 'Gunship landing zone', (x, y) => doInsert(+d.g, x, y)); break;
    case 'dkrush': { const co = focusCompany(); startTargeting('dkrush', 'Droideka rush', (x, y) => sendOrder(side, 2, 'Droidekas: roll out', () => { if (hotBattle()) droidekaRush(hotBattle().tac, co, x, y); }, { player: true })); break; }
    case 'veterans': toggleVeterans(); break;
    case 'models': toggleModels(); break;
    case 'bsize': setBattleSize(d.v, true); refreshSoundPanel(); toast('Battle size: ' + BATTLE_SIZES[d.v].name + ' — from the next battle you enter'); break;
    case 'photo': togglePhoto(); break;
    case 'reel-open': hideCard(); openReel(0); break;
    case 'ph-look': case 'ph-bars': case 'ph-omni': case 'ph-save': case 'ph-hide': case 'ph-close': case 'ph-reel': photoAct(act, d); break;
    case 'rp-clip': case 'rp-prev': case 'rp-next': case 'rp-play': case 'rp-slow': case 'rp-close': replayAct(act, d); break;
    case 'holo-open': openHolotable(); break;
    case 'holo-tool': case 'holo-kind': case 'holo-delay': case 'holo-clear': case 'holo-close': case 'holo-exec': holoAct(act, d); break;
    case 'artyreq': startTargeting('arty', 'Fire mission', (x, y) => requestArty(x, y)); break;
    case 'mortar': { const kind = d.v, lvl = V.level, N = { he: 4, smoke: 3, flare: 1 }[kind];
      startTargeting('mortar', { he: 'Mortar fire mission', smoke: 'Mortar smoke', flare: 'Mortar flare' }[kind], (x, y) => sendOrder(side, Math.max(1, Math.min(3, lvl)), `Mortars: ${MORTAR_ROUNDS[kind].toLowerCase()} on the spot`, () => {
        const hb = hotBattle(); if (!hb || !hb.tac) return;
        const m = requestMortar(hb.tac, side, x, y, N, kind, { player: true });
        toast(m ? `${m.nm}: ${N > 1 ? N + ' rounds' : 'one round'} of ${MORTAR_ROUNDS[kind].toLowerCase()}, on the way` : mortarsOf(hb.tac, side).length ? 'No mortar reaches that spot' : 'No mortar pits left');
      }, { player: true })); break; }
    case 'sel-co': selectCompany(+d.id, ev && ev.shiftKey); break;
    case 'co-order': coOrder(d.v, d.l); break;
    case 'res-commit': { const hb = hotBattle(); if (hb && hb.tac) { const l = +d.l; sendOrder(PL.side, 3, `Reserves to the ${laneName(l, PL.side)}`, () => { const k = commitReserves(hb.tac, PL.side, l, RES_WAVE + 1); toast(k ? `${k} reserve group${k === 1 ? '' : 's'} moving up to the ${laneName(l, PL.side)}` : (resWaiting(hb.tac, PL.side).length ? 'No room on the field yet: the line is full' : 'No reserves waiting')); }, { player: true }); } uiDirty(); break; }
    case 'res-mode': { const hb = hotBattle(); if (hb) { (hb.resMode || (hb.resMode = {}))[PL.side] = d.v; toast(d.v === 'hold' ? 'Reserves held back: they wait for your order' : 'Staff will send reserves in as the line needs them'); } uiDirty(); break; }
    case 'arty': startTargeting('arty', side === REP ? 'Artillery barrage' : 'Hailfire barrage', (x, y) => sendOrder(side, 3, 'Fire mission', () => { const hb = hotBattle(); if (hb && !callArtillery(hb.tac, side, x, y)) toast('Guns not ready'); }, { player: true })); break;
    case 'air': startTargeting('air', side === REP ? 'Gunship strike' : 'Gunship strike', (x, y) => sendOrder(side, 3, 'Air strike', () => { const hb = hotBattle(); if (hb && !callAirStrike(hb.tac, side, x, y)) toast(hb.tac.lastAirWhy ? 'No air strike: ' + hb.tac.lastAirWhy : 'Air support not ready'); }, { player: true })); break;
    case 'artyion': startTargeting('arty', 'Ion barrage', (x, y) => sendOrder(side, 3, 'Fire mission: ion shells', () => { const hb = hotBattle(); if (hb && !callArtillery(hb.tac, side, x, y, true)) toast('Guns not ready'); }, { player: true })); break;
    case 'ion': startTargeting('ion', 'Ion strike', (x, y) => sendOrder(side, 3, 'Ion strike request', () => { const hb = hotBattle(); if (hb && !callIonStrike(hb.tac, side, x, y)) toast('Fleet cannot fire'); }, { player: true, mult: 2 })); break;
    case 'air-mission': { const hb = hotBattle(); if (hb) sendOrder(side, 3, `Air: ${AIR_MISSIONS[d.v].name}`, () => { battleAir(hb).mission[side] = d.v; }, { player: true }); break; }
    case 'orbital': startTargeting('orbital', 'Orbital strike', (x, y) => sendOrder(side, 3, 'Orbital strike request', () => { const hb = hotBattle(); if (hb && !callOrbital(hb.tac, side, x, y)) toast('Fleet cannot fire'); }, { player: true, mult: 2 })); break;
    case 'sel-bn': V.sel = { kind: 'bn', id: +d.id }; break;
    case 'bn-move': if (V.sel && V.sel.kind === 'bn') { const id = V.sel.id; V.mode = { type: 'node', label: 'Choose destination', onNode: n => cmdBattalionMove(id, n) }; toast('Click a destination node (Esc to cancel)'); } break;
    case 'bn-hold': if (V.sel && V.sel.kind === 'bn') { const bn = W.battalions[V.sel.id]; sendOrder(side, 4, `${bn.name}: hold`, () => { if (bn.move) bn.path = []; }, { player: true }); } break;
    case 'bn-withdraw': if (V.sel && V.sel.kind === 'bn') { const bn = W.battalions[V.sel.id]; const at = bn.nodeId || (bn.move && bn.move.to); const back = at && neighbors(at).find(m => W.nodes[m].owner === side && !W.nodes[m].battleId); if (back) cmdBattalionMove(bn.id, back); else toast('Nowhere safe to withdraw to'); } break;
    case 'enter-battle': V.battleId = +d.b; gotoLevel(3, { battleId: +d.b }); break;
    case 'battle-posture': { const b = W.battles[+d.b]; const np = b.posture[side] === 'attack' ? 'defend' : 'attack'; sendOrder(side, 4, `${b.name}: ${np}`, () => { b.posture[side] = np; }, { player: true }); break; }
    case 'goto-theater': V.theater = d.th; gotoLevel(4, { theater: d.th }); break;
    case 'th-posture': { const th = W.theaters[d.th]; sendOrder(side, 5, `${th.name}: ${d.v}`, () => { th.posture[side] = d.v; th.order[side] = { text: d.v, t: W.t }; }, { player: true }); break; }
    case 'main': { for (const k of W.planets[W.theaters[d.th].planetId].theaters) W.theaters[k].main = k === d.th; sendOrder(side, 5, `Main effort: ${W.theaters[d.th].name}`, () => { W.theaters[d.th].posture[side] = 'attack'; }, { player: true }); break; }
    case 'lz': { const P = W.planets[W.nodes[d.n].planetId]; sendOrder(side, 5, `Landing zone: ${W.nodes[d.n].name}`, () => { P.lz[side] = d.n; }, { player: true }); break; }
    case 'siege': { const P = W.planets[W.nodes[d.n].planetId]; const nv = P.siege[side] === d.n ? null : d.n; sendOrder(side, 5, nv ? `Besiege ${W.nodes[d.n].name}` : 'Lift siege', () => { P.siege[side] = nv; }, { player: true }); break; }
    case 'bombreq': { const P = W.planets[W.nodes[d.n].planetId]; P.bombardReq = P.bombardReq || {}; sendOrder(side, 5, `Bombardment request: ${W.nodes[d.n].name}`, () => { P.bombardReq[side] = d.n; }, { player: true }); break; }
    case 'reassign': { const bn = W.battalions[+d.bn]; sendOrder(side, 5, `${bn.name}: reassigned to ${W.theaters[d.th].name}`, () => { bn.theaterAssign = d.th; }, { player: true }); break; }
    case 'stance': for (const f of fleetsAt(V.sys, side)) { sendOrder(side, 6, `${f.name}: ${d.v}`, () => { f.stance = d.v; f.order = { player: true, t: W.t }; }, { player: true }); } break;
    case 'prio': for (const f of fleetsAt(V.sys, side)) { sendOrder(side, 6, `${f.name}: target ${d.v}`, () => { f.priority = d.v; f.order = { player: true, t: W.t }; }, { player: true }); } break;
    case 'bombard': sendOrder(side, 6, `Bombard ${W.nodes[d.n].name}`, () => { if (!orbitalBombard(side, d.n)) toast('Bombardment not possible'); }, { player: true }); break;
    case 'bombard-ion': sendOrder(side, 6, `Ion strike on ${W.nodes[d.n].name}`, () => { if (!orbitalBombard(side, d.n, true)) toast('Ion strike not possible'); }, { player: true }); break;
    case 'sel-fleet': V.sel = { kind: 'fleet', id: +d.id }; break;
    case 'sel-sys': V.sel = { kind: 'sys', id: d.id }; break;
    case 'jump': { const f = W.fleets[+d.f]; sendOrder(side, 7, `${f.name}: jump to ${W.systems[d.s].name}`, () => { f.order = { player: true, t: W.t }; if (!sendFleet(f, d.s)) toast('Jump not possible'); }, { player: true }); break; }
    case 'priority': sendOrder(side, 7, `Sector priority: ${W.systems[d.s].name}`, () => { W.sector.goal[side] = d.s; }, { player: true }); break;
    case 'build': if (!queueProduction(side, d.v)) toast('Not enough credits or queue full'); else toast('Production queued'); break;
    case 'policy': if (!runPolicy(side, d.v)) toast('Not available yet'); break;
    case 'focus': W.sides[side].focus = +el.value / 100; break;
    case 'autoprod': W.sides[side].autoProd = el.checked; break;
    case 'role-pick': UI.pick = { side: d.side, lvl: +d.lvl, cap: d.cap === '1', planet: (UI.pick && W.planets[UI.pick.planet] && UI.pick.planet) || Object.keys(W.planets)[0], sector: (UI.pick && UI.pick.sector) || activeSec() }; if (!roleAvailable(d.side, +d.lvl, UI.pick.planet, UI.pick.cap).ok) UI.pick.planet = firstPlanetFor(d.side, +d.lvl, UI.pick.cap); renderRoles(); break;
    case 'role-planet': if (UI.pick && !UI.pick.observer) { UI.pick.planet = d.p; renderRoles(); } break;
    case 'role-sector': if (UI.pick && !UI.pick.observer) {
      UI.pick.sector = d.s;
      // the detailed war moves to that sector now, so its worlds and battles can be picked
      if (d.s !== activeSec() && UI.pick.lvl < 7) { activateSector(d.s); toast(`Showing the ${sectorName(d.s)}`); }
      UI.pick.planet = firstPlanetFor(UI.pick.side, UI.pick.lvl, UI.pick.cap);
      renderRoles();
    } break;
    case 'pc-cover': { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (u) { PLC.auto = false; if (u.T.hero) { const err = pcForcePush(hb.tac, u); if (err) toast(err); } else if (u.T.cls === 'sniper') toast(pcPerch(hb.tac, u)); else if (!pcCover(hb.tac, u)) toast('No better cover close by'); } break; }
    case 'pc-ion': { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (u) { const err = pcIonGrenade(hb.tac, u); if (err) toast(err); } break; }
    case 'pc-gren': { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (u) { if (u.T.hero) { u.guard = !u.guard; toast(u.guard ? 'Deflection stance: you turn nearly every bolt, but move at half speed' : 'Deflection stance off'); } else { const err = pcGrenade(hb.tac, u); if (err) toast(err); } } break; }
    case 'pc-use': { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (u) { PLC.auto = false; const msg = pcUse(hb.tac, u); if (msg) toast(msg); } break; }
    case 'pc-round': PLC.mRound = d.v; toast(`${MORTAR_ROUNDS[d.v]} rounds`); break;
    case 'pc-abil': { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (u) { const err = pcAbility(hb.tac, u); if (err) toast(err); } break; }
    case 'role-cls': if (UI.pick) { UI.pick.cls = d.k; renderRoles(); } break;
    case 'pc-auto': PLC.auto = !PLC.auto; toast(PLC.auto ? 'Autopilot: you follow your fireteam\'s orders' : 'You have control'); break;
    case 'timeline': toggleTimeline(); break;
    case 'sound': toggleSoundPanel(); break;
    case 'cine': cineToggle(); break;
    case 'gfx-q': setGfxQuality(d.v, true); toggleSoundPanel(); toggleSoundPanel(); toast('Graphics: ' + { high: 'High', med: 'Medium', low: 'Low (the original look)' }[d.v]); break;
    case 'close-timeline': toggleTimeline(false); break;
    case 'tl-table': TL.table = !TL.table; renderTimeline(true); break;
    case 'tl-goto': toggleTimeline(false); if (!W.planets[d.p]) { if (!enterSectorView(sectorOfPlanet(d.p))) break; } V.planetId = d.p; gotoLevel(5, { planet: d.p }); break;
    case 'obs-pick': UI.pick = { observer: true, persp: d.v }; renderRoles(); break;
    case 'start': if (W.mode === 'last') { lsQuit(); toast('Last Stand over. Pick your role for the war — or Continue your campaign.'); break; } startRole(); break;
    case 'ls-start': startLastStand(+d.lvl); break;
    case 'ls-again': { const l = LS.lvl; const el = document.getElementById('lsover'); if (el) el.remove(); startLastStand(l); break; }
    case 'ls-menu': lsQuit(); break;
    case 'close-roles': if (UI.started) {
      $('roles').classList.add('hidden');
      // looked at another sector and changed your mind: the detailed war goes back to where your command is
      if (!PL.observer && PL.lvl < 8 && PL.sector && PL.sector !== activeSec()) { activateSector(PL.sector); gotoLevel(PL.lvl === 7 ? 7 : Math.min(PL.lvl, 5), PL.lvl === 7 ? { sector: PL.sector } : {}); }
    } break;
    case 'close-help': $('help').classList.add('hidden'); break;
  }
  uiDirty(); uiTick(true);
}

// ---- picking on the canvas -----------------------------------------------------------------
function pickAt(mx, my, filter) {
  let best = null, bd = 1e9;
  for (const p of V.picks || []) { if (filter && !filter(p)) continue; const d = Math.hypot(p.x - mx, p.y - my); if (d < (p.r || 12) && d < bd) { bd = d; best = p; } }
  return best;
}
function unitAt(mx, my, side) {
  const hb = hotBattle(); if (!hb) return null;
  let best = null, bd = 16;
  for (const u of hb.tac.units) {
    if (u.st !== ST_ALIVE || (side && u.side !== side) || !u.g) continue;
    const [sx, sy] = isoToScreen(u.x, u.y, groundH(hb.tac.map, u.x, u.y));
    const d = Math.hypot(sx - mx, sy - (my + 6 * V.cam.iso.s));
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

function onLeftClick(mx, my, ev) {
  const sc = V.scene, L = V.level;
  if (HOLO.on && sc === 'iso') { holoClick(mx, my); return; }
  if (V.mode && V.mode.onPick && sc === 'iso') { const [x, y] = screenToMap(mx, my); const m = V.mode; V.mode = null; m.onPick(clamp(x, 0.5, MW - 0.5), clamp(y, 0.5, MH - 0.5)); return; }
  if (V.mode && V.mode.onNode && sc === 'planet') { const p = pickAt(mx, my, q => q.kind === 'node'); if (p) { const m = V.mode; V.mode = null; m.onNode(p.id); } return; }
  if (sc === 'iso') {
    const side = viewSide() || REP;
    if (L === 0) { const u = unitAt(mx, my, omniscient() ? null : side); if (u && u.T.inf && u.g) { V.rideId = u.id; V.grpId = u.g.id; V.coId = u.g.co.id; } }
    else if (L === 1) { const u = unitAt(mx, my, omniscient() ? null : side); if (u) { V.grpId = u.g.id; V.coId = u.g.co.id; selectFT(u.g.id, u.ft, ev.shiftKey); } else { V.sel = null; V.multi = []; } }
    else if (L === 2) { const p = pickAt(mx, my, q => q.kind === 'grp'); const u = p ? null : unitAt(mx, my, omniscient() ? null : side); const id = p ? p.id : u ? u.g.id : null; if (id) selectSquad(id, ev.shiftKey); else { V.sel = null; V.multi = []; } }
    else { const p = pickAt(mx, my, q => q.kind === 'co'); const u = p ? null : unitAt(mx, my, omniscient() ? null : side); const id = p ? p.id : u ? u.g.co.id : null; if (id) selectCompany(id, ev.shiftKey); else { V.sel = null; V.multi = []; } }
  } else {
    const p = pickAt(mx, my);
    if (p && p.kind === 'ship') { V.sel = { kind: 'ship', id: p.id, fleet: p.fleet }; uiDirty(); return; }
    if (p) {
      if (p.kind === 'sector') { gotoLevel(7, { sector: p.id }); return; }
      if (p.kind === 'fsec') { handleFrontAct('fr-zoom', { s: p.id }); uiDirty(); return; }
      V.sel = { kind: p.kind, id: p.id, sec: p.sec };
      if (p.kind === 'node') V.theater = W.nodes[p.id].theaterId;
      if (p.kind === 'sys') { V.sys = p.id; V.planetId = W.systems[p.id].planetId; }
    } else V.sel = null;
  }
  uiDirty();
}
function onRightClick(mx, my, ev) {
  if (HOLO.on) { if (HOLO.pend) HOLO.pend = null; else HOLO.sel = null; holoPanel(); return; }   // (finish a route)
  if (V.mode) { V.mode = null; toast('Cancelled'); return; }
  const sc = V.scene, L = V.level;
  if (sc === 'iso') {
    const [x, y] = screenToMap(mx, my);
    const px = clamp(x, 0.5, MW - 0.5), py = clamp(y, 0.5, MH - 0.5);
    if (L === 1 && canCommand(1)) ftOrder(ev.shiftKey ? 'assault' : 'move', px, py);
    else if (L === 2 && canCommand(2)) sqOrder(ev.shiftKey ? 'assault' : 'move', px, py);
    else if (L === 3 && canCommand(3)) {
      const hb = hotBattle();
      const obj = hb.tac.objs.find(o => o.kind === 'cp' && Math.hypot(o.x - px, o.y - py) < 6);
      if (obj) coOrder(obj.owner === PL.side ? 'defend' : 'attack', obj.lane);
      else coOrder('move', null, px, py);
    } else if (L === 0 && !PL.observer && PL.lvl === 0) toast(PL.delegate ? 'You handed your soldier to the AI (untick "Let the AI run my command").' : 'Your soldier is not in this fight.');
    else if (!PL.observer) toast(`You command at ${myLvlText()}. Here the ${LEVEL_TITLES[L].toLowerCase()} level is run by the AI.`);
    return;
  }
  if (sc === 'planet' && V.sel && V.sel.kind === 'bn' && canCommand(4)) {
    const p = pickAt(mx, my, q => q.kind === 'node');
    const bn = W.battalions[V.sel.id];
    if (p && bn && bn.side === PL.side) cmdBattalionMove(bn.id, p.id);
    return;
  }
  if (sc === 'orbit') {
    const p = pickAt(mx, my, q => q.kind === 'ship');
    if (p && p.side !== PL.side && !PL.observer) spaceTargetOrder(p.id);
    return;
  }
  if (sc === 'star' && V.sel && V.sel.kind === 'ffleet') {
    const p = pickAt(mx, my, q => q.kind === 'fpl' && q.sec === V.sel.sec);
    if (p) { handleFrontAct('fr-move', { f: V.sel.id, p: p.id, s: p.sec }); uiDirty(); }
    return;
  }
  if (sc === 'star' && V.sel && V.sel.kind === 'fleet' && canCommand(7)) {
    const p = pickAt(mx, my, q => q.kind === 'sys');
    const f = W.fleets[V.sel.id];
    if (p && f && f.side === PL.side) handleAct('jump', { f: f.id, s: p.id });
  }
}
function onDoubleClick(mx, my) {
  const sc = V.scene, L = V.level;
  if (sc === 'iso') {
    const [x, y] = screenToMap(mx, my);
    if (L === 3) { const u = unitAt(mx, my); if (u) V.coId = u.g.co.id; V.cam.iso.ts = 1.05; V.zoomAnchor = { mx, my }; }
    else if (L === 2) { const u = unitAt(mx, my); if (u) { V.grpId = u.g.id; V.coId = u.g.co.id; } V.cam.iso.ts = 2.0; V.zoomAnchor = { mx, my }; }
    else if (L === 1) { const u = unitAt(mx, my, omniscient() ? null : (viewSide() || REP)); if (u && u.T.inf && u.g) { V.rideId = u.id; V.grpId = u.g.id; V.coId = u.g.co.id; V.cam.iso.ts = 3.3; } }
    return;
  }
  if (sc === 'planet') { const p = pickAt(mx, my, q => q.kind === 'battle' || q.kind === 'node'); if (p) { const id = p.kind === 'battle' ? p.id : W.nodes[p.id].battleId; if (id) { V.battleId = id; gotoLevel(3, { battleId: id }); } else if (V.level === 5) { V.theater = W.nodes[p.id].theaterId; gotoLevel(4); } } return; }
  if (sc === 'star') {
    const f = pickAt(mx, my, q => q.kind === 'fsec' || q.kind === 'fpl');
    // a world of another sector: heads of state and observers can load that sector and go down to the world
    if (f && f.kind === 'fpl' && (PL.observer || PL.lvl >= 8)) { if (enterSectorView(f.sec) && W.planets[f.id]) { V.planetId = f.id; V.sys = W.planets[f.id].systemId; gotoLevel(5, { planet: f.id }); } uiDirty(); return; }
    if (f) { handleFrontAct('fr-zoom', { s: f.kind === 'fsec' ? f.id : f.sec }); uiDirty(); return; } const p = pickAt(mx, my, q => q.kind === 'sys'); if (p) { V.sys = p.id; V.planetId = W.systems[p.id].planetId; gotoLevel(6); } else if (V.level === 8) gotoLevel(7); return; }
  if (sc === 'orbit') { V.planetId = W.systems[V.sys].planetId; gotoLevel(5); }
}
function boxSelect(x0, y0, x1, y1, add) {
  const hb = hotBattle(); if (!hb) return;
  const side = PL.observer ? viewSide() || REP : PL.side;
  const L = V.level, inside = [];
  for (const u of hb.tac.units) {
    if (u.st !== ST_ALIVE || u.side !== side || !u.g) continue;
    const [sx, sy] = isoToScreen(u.x, u.y, groundH(hb.tac.map, u.x, u.y));
    if (sx >= Math.min(x0, x1) && sx <= Math.max(x0, x1) && sy >= Math.min(y0, y1) && sy <= Math.max(y0, y1)) inside.push(u);
  }
  if (!inside.length) return;
  const sel = add ? curSel().slice() : [];
  if (L === 1) { const g = focusGroup(); for (const u of inside) if ((!g || u.g === g) && !sel.some(q => q.kind === 'ft' && q.g === u.g.id && q.ft === u.ft)) sel.push({ kind: 'ft', g: u.g.id, ft: u.ft }); }
  else if (L === 2) { for (const u of inside) if (!sel.some(q => q.kind === 'grp' && q.id === u.g.id)) sel.push({ kind: 'grp', id: u.g.id }); }
  else for (const u of inside) if (!sel.some(q => q.kind === 'co' && q.id === u.g.co.id)) sel.push({ kind: 'co', id: u.g.co.id });
  V.multi = sel; V.sel = null;
  if (sel[0] && sel[0].kind === 'grp') { const g = hb.tac.groups.get(sel[0].id); if (g) V.coId = g.co.id; }
  uiDirty();
}

function hoverInfo(mx, my) {
  const sc = V.scene;
  if (sc === 'iso') {
    const hb = hotBattle(); if (!hb) return '';
    const side = viewSide();
    const u = unitAt(mx, my);
    if (u && (omniscient() || !side || u.side === side || spottedBy(hb.tac, side, u))) {
      if (u.disg && side === REP && !omniscient()) return `<b>${esc(UT.clone.name)}</b> ${esc(u.nm)}`;   // (as far as anyone on our side can tell)
      const T = u.T, own = !side || u.side === side || omniscient();
      let s = `<b>${esc(T.name)}</b>${u.nm ? ' ' + esc(u.nm) : ''}<br>${esc(u.g.ag.name)} · ${esc(u.g.co.ac.name)}`;
      if (own) s += `<br>HP ${Math.round(u.hp)}/${u.maxHp}${u.side === REP && T.inf ? ` · morale ${Math.round(u.mor)}` : ''}${u.sup > 0.05 ? ` · suppression ${pct(u.sup)}` : ''}${T.droid ? ` · signal ${u.sig >= 0.5 ? 'OK' : u.sig >= 0.25 ? 'weak' : 'LOST'}` : ''}${u.cov > 0.3 ? ' · in cover' : ''}${u.inSmoke ? ' · in smoke' : ''}${T.hero && u.stam >= 0 ? ` · stamina ${Math.round(u.stam)}` : ''}`;
      if (own && u.sup > 0.35) { const by = pinnersOf(u, hb.tac); s += `<br><span style="color:#ffb27a">${u.sup > SUP.pinned && u.side === REP ? 'PINNED' : u.k === 'b1' && u.sup > SUP.b1Halt ? 'HALTED' : 'Under fire'}${by.length ? ' by ' + esc([...new Set(by.map(q => q.nm))].join(', ')) : ''}</span>`; }
      return s;
    }
    const [x, y] = screenToMap(mx, my);
    if (x >= 0 && y >= 0 && x < MW && y < MH) {
      const i = tIdx(x | 0, y | 0), m = hb.tac.map;
      const terr = ['sand', 'dunes', 'hardpan', 'rocky ground', 'road', 'canyon floor', 'salt flat', 'paved floor', m.biome === 'jungle' ? 'grass clearing' : 'oasis grass', 'water', 'rubble', 'trench', 'landing pad',
        'jungle floor', 'mud (slow)', 'ash', 'deck plating', 'molten metal (impassable)', 'slag (some cover)', 'ford (slow)', 'stone paving'][m.terr[i]] || 'ground';
      const ob = ['', m.biome === 'industrial' ? 'debris (cover)' : 'low rocks (cover)', 'barricade (cover)', 'crates (cover)', 'rock spire (blocks sight)', 'wall (blocks sight)', 'building', 'palms (concealment)', 'comm dish', 'pipes (cover)',
        'tree (blocks sight)', 'undergrowth (concealment)', 'scrap heap (cover)', 'tank / silo (blocks sight)', 'starship wreck (cover, blocks sight)'][m.ob[i]] || '';
      const pv = V.level === 0 && PLC.ref && PLC.vis && !PL.observer ? PLC.vis : (side ? hb.tac.vis[side] : null);
      const vis = pv ? ['unexplored', 'not in sight', 'in sight'][pv[i]] : '';
      return `${terr}${ob ? ' · ' + ob : ''} · elevation ${m.h[i]}${vis ? ' · ' + vis : ''}`;
    }
    return '';
  }
  const p = pickAt(mx, my);
  if (!p) return '';
  if (p.kind === 'node') { const n = W.nodes[p.id]; return `<b>${esc(n.name)}</b><br>${esc(NODE_TYPE_INFO[n.type] || '')}<br>${n.owner ? FAC[n.owner].short + '-held' : ''}${n.battleId ? ' · battle in progress' : ''}`; }
  if (p.kind === 'bn') { const bn = W.battalions[p.id]; if (!bn) return ''; const own = omniscient() || bn.side === viewSide(); return own ? `<b>${esc(bn.name)}</b><br>${Math.round(bnInf(bn))} inf · ${Math.round(bnVeh(bn))} veh · supply ${pct(bn.supply)} · ${bn.status}` : `<b>Enemy battalion</b><br>strength estimated from ${REPORT_DELAY[V.level]}s-old reports`; }
  if (p.kind === 'sys') { const S = W.systems[p.id]; return `<b>${esc(S.name)}</b><br>${esc(S.desc)}`; }
  if (p.kind === 'fleet') { const f = W.fleets[p.id]; return f ? `<b>${esc(f.side === viewSide() || omniscient() ? f.name : 'Enemy fleet')}</b><br>${f.ships.length} ships` : ''; }
  if (p.kind === 'ship' && typeof shipHover === 'function') return shipHover(p.id);
  if (p.kind === 'def') { const n = W.nodes[p.id], k = ORBITAL_DEF[p.id]; return `<b>${esc(n.name)} — ${DEF_NAME[k]}</b><br>${n.owner ? FAC[n.owner].short + '-held' : 'unheld'}${n.battleId ? ' · under attack (half rate)' : ''}<br>${esc(DEF_TIP[k])}`; }
  if (p.kind === 'battle') { const b = W.battles[p.id]; return b ? `<b>${esc(b.name)}</b><br>Double-click (or scroll in) to command it` : ''; }
  return '';
}

function bindInput() {
  const cv = $('cv');
  let drag = null;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    if (l0Active()) {
      pcAim(e.offsetX, e.offsetY);
      if (e.button === 0) { PLC.firing = true; if (PLC.auto) { PLC.auto = false; toast('You have control'); } drag = null; return; }
      if (e.button === 2) { const [x, y] = screenToMap(e.offsetX, e.offsetY); PLC.goto = { x: clamp(x, 0.3, MW - 0.3), y: clamp(y, 0.3, MH - 0.3) }; PLC.gotoFlow = null; PLC.auto = false; drag = null; return; }
    }
    drag = { b: e.button, x: e.offsetX, y: e.offsetY, lx: e.offsetX, ly: e.offsetY, moved: false, shift: e.shiftKey };
  });
  cv.addEventListener('pointermove', e => {
    V.mouse.x = e.offsetX; V.mouse.y = e.offsetY; V.mouse.inside = true;
    if (l0Active()) pcAim(e.offsetX, e.offsetY);
    if (drag) {
      const dx = e.offsetX - drag.lx, dy = e.offsetY - drag.ly;
      if (Math.abs(e.offsetX - drag.x) + Math.abs(e.offsetY - drag.y) > 6) drag.moved = true;
      const panning = drag.b === 2 || drag.b === 1 || (drag.b === 0 && V.scene !== 'iso');
      if (drag.moved && panning) pan(dx, dy);
      if (drag.moved && drag.b === 0 && V.scene === 'iso' && !HOLO.on) V.box = { x0: drag.x, y0: drag.y, x1: e.offsetX, y1: e.offsetY };
      drag.lx = e.offsetX; drag.ly = e.offsetY;
    } else {
      const h = hoverInfo(e.offsetX, e.offsetY), tip = $('tip');
      if (h) { tip.innerHTML = h; tip.style.left = (e.offsetX + 16) + 'px'; tip.style.top = (e.offsetY + 14) + 'px'; tip.className = 'show'; } else tip.className = '';
    }
  });
  cv.addEventListener('pointerleave', () => { V.mouse.inside = false; $('tip').className = ''; });
  cv.addEventListener('pointerup', e => {
    if (e.button === 0) PLC.firing = false;
    if (!drag) return;
    const d = drag; drag = null;
    if (V.box) { const b = V.box; V.box = null; boxSelect(b.x0, b.y0, b.x1, b.y1, d.shift); return; }
    if (d.moved) return;
    if (d.b === 0) onLeftClick(e.offsetX, e.offsetY, e);
    else if (d.b === 2) onRightClick(e.offsetX, e.offsetY, e);
  });
  cv.addEventListener('dblclick', e => onDoubleClick(e.offsetX, e.offsetY));
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
    zoomAt(f, e.offsetX, e.offsetY);
  }, { passive: false });
  // panels: delegated actions
  document.addEventListener('pointerdown', e => {
    UI.pointerDown = true;
    if (e.button !== 0) return;
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT' || el.tagName === 'LABEL' || el.tagName === 'SELECT' || el.disabled || el.id === 'cv') return;
    e.preventDefault();
    handleAct(el.dataset.act, el.dataset, el, e);
  });
  document.addEventListener('pointerup', () => { UI.pointerDown = false; });
  document.addEventListener('input', e => { const el = e.target.closest('[data-act]'); if (el && el.tagName === 'INPUT' && el.type === 'range') handleAct(el.dataset.act, el.dataset, el, e); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-act]'); if (el && ((el.tagName === 'INPUT' && el.type === 'checkbox') || el.tagName === 'SELECT')) handleAct(el.dataset.act, el.dataset, el, e); });

  window.addEventListener('keyup', e => {
    const mv = { w: 'w', a: 'a', s: 's', d: 'd', arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' }[e.key.toLowerCase()];
    if (mv) PLC.keys.delete(mv);
  });
  window.addEventListener('blur', () => { PLC.keys.clear(); PLC.firing = false; });
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (!$('roles').classList.contains('hidden')) { if (e.key === 'Enter') startRole(); return; }
    const k = e.key;
    if (document.getElementById('mvwin')) { if (k === 'Escape') closeModels(); else if (k === 'ArrowLeft') { MV.hd = (MV.hd + 15) % 16; MV.spin = false; } else if (k === 'ArrowRight') { MV.hd = (MV.hd + 1) % 16; MV.spin = false; } return; }
    if (!$('timeline').classList.contains('hidden') && (k === 'Escape' || k.toLowerCase() === 't')) { toggleTimeline(false); return; }
    if (REPLAY.on) { e.preventDefault(); if (k === 'Escape') closeReel(); else if (k === ' ') replayAct('rp-play', {}); else if (k === 'ArrowRight') replayAct('rp-next', {}); else if (k === 'ArrowLeft') replayAct('rp-prev', {}); return; }
    if (PHOTO.on) {
      const lk1 = k.toLowerCase(), P = 50;
      if (k === 'Escape' || lk1 === 'p') { photoOff(); return; }
      if (lk1 === 'h') { PHOTO.hideBar = !PHOTO.hideBar; photoBar(); return; }
      if (lk1 === 'w') { pan(0, P); return; } if (lk1 === 's') { pan(0, -P); return; } if (lk1 === 'a') { pan(P, 0); return; } if (lk1 === 'd') { pan(-P, 0); return; }
    }
    if (k.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && V.scene === 'iso' && hotBattle()) { togglePhoto(); return; }
    if (HOLO.on) {
      if (k === 'Backspace') { e.preventDefault(); holoUndo(); return; }
      if (k === 'Enter') { e.preventDefault(); holoExecute(); return; }
      if (k === 'Escape' || k.toLowerCase() === 'b') { closeHolotable(); return; }
      if (k === ' ') { e.preventDefault(); return; }   // (planning: the clock stays stopped)
    }
    if (k.toLowerCase() === 'b' && !e.ctrlKey && !e.metaKey && V.scene === 'iso' && (V.level === 2 || V.level === 3)) { openHolotable(); return; }
    if (k === ' ') { e.preventDefault(); setSpeed(UI.speed ? 0 : UI.prevSpeed || 1); return; }
    if ((k === 'u' || k === 'U' || k === '`') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggleAllPanels(); return; }   // (fold every panel / bring them back)
    if (l0Active()) {
      const mv = { w: 'w', a: 'a', s: 's', d: 'd', arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' }[k.toLowerCase()];
      if (mv) { PLC.keys.add(mv); if (PLC.auto) { PLC.auto = false; toast('You have control'); } e.preventDefault(); return; }
      const lk0 = k.toLowerCase(), hb = hotBattle(), u = hb && pcUnit(hb.tac);
      if (lk0 === 'f' && u) { PLC.auto = false; PLC.fKeyT = performance.now(); if (u.T.hero) { const err = pcForcePush(hb.tac, u); if (err) toast(err); } else if (u.T.cls === 'sniper') toast(pcPerch(hb.tac, u)); else if (!pcCover(hb.tac, u)) toast('No better cover close by'); uiDirty(); return; }
      if (lk0 === 'r' && u) { PLC.auto = false; const msg = pcUse(hb.tac, u); if (msg) toast(msg); uiDirty(); return; }
      if (lk0 === 'g' && u && PLC.mortar) { toast(pcCycleRound()); uiDirty(); return; }
      if (lk0 === 'g' && u && PLC.ride) { if (u.k === 'atrt') { if (u.cd2 > 0) toast('Mortar reloading'); else { const Wp = WPN.atrtMortar; let x = PLC.aimX, y = PLC.aimY; const d = Math.hypot(x - u.x, y - u.y); if (d < Wp.min) toast('Too close for the mortar'); else { if (d > Wp.rng) { x = u.x + (x - u.x) / d * Wp.rng; y = u.y + (y - u.y) / d * Wp.rng; } lobFire(hb.tac, u, Wp, x, y, true); u.cd2 = Wp.rof; } } } else toast('No grenades on a speeder bike'); uiDirty(); return; }
      if (lk0 === 'g' && u) { if (u.T.hero) { u.guard = !u.guard; toast(u.guard ? 'Deflection stance' : 'Deflection stance off'); } else { const err = pcGrenade(hb.tac, u); if (err) toast(err); } uiDirty(); return; }
      if (lk0 === 'i' && u && !u.T.hero) { const err = pcIonGrenade(hb.tac, u); if (err) toast(err); uiDirty(); return; }
      if (lk0 === 'e' && u && !u.T.hero) { const err = pcAbility(hb.tac, u); if (err) toast(err); uiDirty(); return; }
      if (lk0 === 'q') { PLC.auto = !PLC.auto; toast(PLC.auto ? 'Autopilot: you follow your fireteam\'s orders' : 'You have control'); uiDirty(); return; }
    }
    if (k >= '0' && k <= '8') { if (typeof CINE !== 'undefined' && CINE.on) cineStop(); gotoLevel(+k); return; }
    if (k.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey) { toggleTimeline(); return; }
    if (k.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) { toggleVeterans(); return; }
    if (k.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && typeof cineToggle === 'function') { cineToggle(); return; }
    if (k === 'Escape' && typeof CINE !== 'undefined' && CINE.on) { cineStop('Cinematic camera off'); return; }
    if (k === 'Escape') { V.mode = null; V.sel = null; V.multi = []; $('help').classList.add('hidden'); uiDirty(); return; }
    if (k === '+' || k === '=') zoomAt(1.25, V.cw / 2, V.ch / 2);
    if (k === '-' || k === '_') zoomAt(0.8, V.cw / 2, V.ch / 2);
    if (k === ']') setSpeed({ 0: 1, 1: 2, 2: 4, 4: hotBattle() ? 4 : 30, 30: 30 }[UI.speed]);
    if (k === '[') setSpeed({ 30: 4, 4: 2, 2: 1, 1: 0, 0: 0 }[UI.speed]);
    const P = 60;
    if (k === 'ArrowLeft') pan(P, 0); if (k === 'ArrowRight') pan(-P, 0); if (k === 'ArrowUp') pan(0, P); if (k === 'ArrowDown') pan(0, -P);
    const lk = k.toLowerCase();
    const L = V.level;
    const map = { m: 'move', a: 'assault', h: 'hold', s: 'suppress', g: 'grenade', f: 'retreat', i: 'iongren' };
    if (L === 1 && map[lk]) { ftOrder(map[lk]); e.preventDefault(); }
    if (L === 1 && lk === 'q') selectAllFT();
    if ((L === 1 || L === 2) && lk === 'k') { doSmoke(); e.preventDefault(); }
    if ((L === 1 || L === 2) && lk === 'r') { doRally(); e.preventDefault(); }
    if (L === 2 && map[lk] && lk !== 'g' && lk !== 'i') { sqOrder(map[lk]); e.preventDefault(); }
    if (lk === 'tab') { e.preventDefault(); cycleFocus(e.shiftKey ? -1 : 1); }
    if (lk === '?') $('help').classList.toggle('hidden');
    uiDirty();
  });
}
function cycleFocus(dir) {
  const hb = hotBattle(); if (!hb) return;
  const side = viewSide() || REP;
  if (V.level === 1) {
    const gs = [...hb.tac.groups.values()].filter(g => g.side === side && !g.offmap && !GK[g.kind].veh && g.members.some(u => u.st === ST_ALIVE));
    const i = gs.findIndex(g => g.id === V.grpId); const g = gs[(i + dir + gs.length) % gs.length]; if (!g) return;
    V.grpId = g.id; V.coId = g.co.id; const c = groupCentroid(g); if (c) centerIsoOn(c.x, c.y);
  } else {
    const cs = [...hb.tac.cos.values()].filter(c => c.side === side && companyCentroid(c));
    const i = cs.findIndex(c => c.id === V.coId); const c = cs[(i + dir + cs.length) % cs.length]; if (!c) return;
    V.coId = c.id; const p = companyCentroid(c); if (p) centerIsoOn(p.x, p.y);
  }
}

// ---- level 0 helpers ----------------------------------------------------------------
function l0Active() { if (V.clean) return false; if (V.scene !== 'iso' || V.level !== 0 || PL.observer || PL.lvl !== 0 || PL.delegate) return false; const hb = hotBattle(); return !!(hb && pcUnit(hb.tac)); }
function pcAim(mx, my) { const [x, y] = screenToMap(mx, my); PLC.aimX = clamp(x, 0, MW - 0.01); PLC.aimY = clamp(y, 0, MH - 0.01); }

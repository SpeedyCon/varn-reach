// ============================================================================
//  UI — DOM panels for every level, role select, orders, reports
// ============================================================================
const UI = { dirty: true, last: 0, speed: 0, prevSpeed: 1, started: false, bottomOpen: true, el: {} };
function uiDirty() { UI.dirty = true; }
function setHTML(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
const $ = id => UI.el[id] || (UI.el[id] = document.getElementById(id));

function toast(msg, kind) {
  const t = $('toast');
  t.textContent = msg; t.className = 'show ' + (kind || '');
  clearTimeout(UI.toastT); UI.toastT = setTimeout(() => { t.className = ''; }, 3200);
}

// ---- permissions --------------------------------------------------------------
function myBattle() { const hb = hotBattle(); return hb && !PL.observer && playerBattleId() === hb.id ? hb : null; }
function canCommand(lvl) {
  if (PL.observer || !lvlHeld(lvl) || PL.delegate) return false;
  if (lvl === 0) { const hb = hotBattle(); return !!(hb && pcUnit(hb.tac)); }
  if (lvl <= 3) { const hb = hotBattle(); if (!hb) return false; if (lvl === 3) return playerBattleId() === hb.id; if (lvl === 2) return hb.tac.cos.has(PL.coId); return hb.tac.groups.has(PL.grpId); }
  if (lvl === 4) return myTheaters().includes(V.theater);
  if (lvl === 7) return (PL.sector || 'varn') === SECVIEW.id;
  if (lvl === 6) return PL.captain ? !!captainShip() && V.sys === shipSys(PL.shipId) : V.sys === PL.sysId;
  if (lvl === 5) return V.planetId === PL.planetId;
  return true;
}
function commanderLabel(lvl) { return `${RANK_AI[PL.side][lvl]} (AI)`; }

// ---- top bar ------------------------------------------------------------------
function crumbChain() {
  const ch = [];
  ch.push({ lvl: 8, txt: 'Galaxy' });
  if (V.level >= 7 && SECVIEW.id !== activeSec()) { ch.push({ lvl: 7, txt: sectorName(SECVIEW.id) }); return ch; }
  ch.push({ lvl: 7, txt: W.sector.name });
  ch.push({ lvl: 6, txt: 'Orbit' });
  ch.push({ lvl: 5, txt: W.planets[V.planetId].name });
  {
    const P = W.planets[V.planetId];
    let th = W.theaters[V.theater];
    if (!th || th.planetId !== P.id) th = W.theaters[P.theaters.find(id => W.theaters[id].main) || P.theaters[0]];
    ch.push({ lvl: 4, txt: th.name });
    const b = hotBattle() || (V.battleId && W.battles[V.battleId]);
    if (b && b.status === 'active' && b.planetId === P.id) ch.push({ lvl: 3, txt: b.name.replace('Battle of ', '') });
    if (V.scene === 'iso' && V.level <= 2) { const co = focusCompany(); if (co) ch.push({ lvl: 2, txt: co.ac.name.replace(' Company', ' Coy').replace('Company ', 'Coy ') }); }
    if (V.scene === 'iso' && V.level <= 1) { const g = focusGroup(); if (g) ch.push({ lvl: 1, txt: g.ag.name.replace(' Squad', ' Sqd').replace(' Platoon', ' Plt') }); }
    if (V.scene === 'iso' && V.level === 0) { const u = focusSoldier(); if (u) ch.push({ lvl: 0, txt: soldierName(u) }); }
  }
  return ch;
}
const LEVEL_TITLES = { 0: 'Soldier', 1: 'Squad', 2: 'Company', 3: 'Battalion / Regiment', 4: 'Theater', 5: 'Planetary campaign', 6: 'Orbital', 7: 'Sector', 8: 'Galactic' };

function uiTop() {
  setHTML($('crumbs'), crumbChain().map(c => `<button class="crumb ${c.lvl === V.level ? 'on' : ''}" data-act="goto" data-v="${c.lvl}">${esc(c.txt)}</button>`).join('<span class="sep">›</span>'));
  setHTML($('lvltitle'), `<b>L${V.level}</b> ${LEVEL_TITLES[V.level]}`);
  setHTML($('clock'), W.campaign ? `<b>${fmtDate(W.t)}</b><span class="sub">${inVarn() ? '' : esc(sectorName(activeSec())) + ' · '}${W.campaign.reviewed ? 'after the review' : 'Phase ' + ['I', 'II', 'III', 'IV'][W.campaign.phase] + (inVarn() ? ' · ' + PHASES[W.campaign.phase].name : '')} · ${fmtT(W.t)}</span>` : fmtT(W.t));
  for (const b of $('speed').querySelectorAll('button')) {
    const v = +b.dataset.v; b.classList.toggle('on', v === UI.speed);
    if (v === 30) { const dis = !!hotBattle(); b.disabled = dis; b.title = dis ? 'Strategic skip is available from the theater level and up (zoom out of the battle)' : 'Strategic skip: 30× speed'; }
  }
  const r = PL.observer ? `Observer · ${PL.omni ? 'sees everything' : FAC[PL.persp].short + ' intel'}` : `${roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title} · ${FAC[PL.side].short}`;
  setHTML($('rolebtn'), `<span class="dot ${PL.observer ? 'obs' : PL.side}"></span>${esc(r)}`);
}

function uiLadder() {
  let h = '';
  for (let L = 8; L >= 0; L--) {
    const mine = !PL.observer && lvlHeld(L);
    h += `<button class="rung ${V.level === L ? 'on' : ''} ${mine ? 'mine' : ''}" data-act="goto" data-v="${L}" title="${LEVEL_TITLES[L]}${mine ? ' — your command' : ''}"><span class="n">${L}</span><span class="t">${LEVEL_TITLES[L].split(' ')[0]}</span>${mine ? '<span class="star">★</span>' : ''}</button>`;
  }
  h += `<button class="rung ltog" data-act="pmin" data-p="ladder" title="${LAYOUT.ladder ? 'Slim the ladder down to the numbers' : 'Show the level names'}">${LAYOUT.ladder ? '«' : '»'}</button>`;
  setHTML($('ladder'), h);
}

// ---- strip (top info panel, strategic levels) ------------------------------------
function meter(label, val, max, col, extra) {
  const f = clamp(val / max, 0, 1);
  return `<div class="meter"><div class="ml">${label}</div><div class="mb"><i style="width:${(f * 100).toFixed(1)}%;background:${col}"></i></div><div class="mv">${extra}</div></div>`;
}
function weatherKV(pid) {
  const w = weatherNow(pid), fc = forecastFor(pid, DAY_LEN)[0];
  let h = '';
  if (w) h += `<div class="kv warn"><span>Weather</span><b>${esc(w.kind)} until ${esc(fmtDate(w.until).split(' · ')[1])}</b></div>`;
  if (fc) h += `<div class="kv"><span>Forecast</span><b title="Forecasts come true about as often as their percentage says">${esc(fc.kind)} ${Math.round(fc.p * 100)}% · ${esc(fmtDate(fc.start).replace('Day ', 'D'))}</b></div>`;
  return h;
}
function uiStrip() {
  const L = V.level, side = viewSide() || REP, el = $('strip');
  if (L < 5) { el.classList.add('hidden'); document.body.classList.remove('strip-on'); return; }
  el.classList.remove('hidden'); document.body.classList.add('strip-on');
  let h = '';
  if (L === 8) {
    const S = W.sides[side], B = omniscient() ? null : belief(side, 8);
    const ap = S.approval, cr = S.credits, inc = S.incomeRate * 60; // your own treasury and polls are live; the war reports below are not
    const name = side === REP ? 'Senate approval' : 'Council confidence';
    const hist = S.history; const prev = hist.length > 6 ? hist[hist.length - 6].ap : ap; const tr = ap - prev;
    h += meter(name, ap, 100, ap > 50 ? '#5fd38d' : ap > 30 ? '#f2c14b' : '#ff6a5a', `${ap.toFixed(0)}% <span class="${tr >= 0 ? 'up' : 'dn'}">${tr >= 0 ? '▲' : '▼'}${Math.abs(tr).toFixed(1)}</span>`);
    h += `<div class="kv"><span>Credits</span><b>${fmtNum(cr)}</b></div><div class="kv"><span>Income</span><b>+${fmtNum(inc)}/min</b></div>`;
    h += `<div class="kv"><span>War weariness</span><b>${S.weariness.toFixed(1)}</b></div>`;
    const E = W.sides[enemyOf(side)];
    h += `<div class="kv"><span>${side === REP ? 'Separatist Council' : 'Republic Senate'} (est.)</span><b>${B ? Math.round(B.enemyApproval) : Math.round(E.approval)}%</b></div>`;
    h += `<div class="kv"><span>War reports</span><b>${B ? fmtAgo(W.t - B.t) : 'live'}</b></div>`;
  } else if (L === 7 && curFront()) {
    h += frontStripL7(curFront());
  } else if (L === 7) {
    const SV = sectorView();
    for (const id in W.systems) { const r = SV.systems[id] || {}; h += `<div class="kv"><span>${W.systems[id].name}</span><b>${r.control === null || r.control === undefined ? '?' : Math.round(r.control * 100) + '% R'} · ${r.orbit === null || r.orbit === undefined ? 'orbit ?' : r.orbit >= 0.6 ? 'orbit R' : r.orbit <= -0.6 ? 'orbit S' : 'contested'}</b></div>`; }
    h += `<div class="kv"><span>Priority</span><b>${W.sector.goal[side] ? W.systems[W.sector.goal[side]].name : '—'}</b></div>`;
    const B = belief(side, 7); h += `<div class="kv"><span>Reports</span><b>${B && !omniscient() ? fmtAgo(W.t - B.t) : 'live'}</b></div>`;
  } else if (L === 6) {
    const view = orbitView(V.sys), c = view.control;
    const label = c === null || c === undefined ? 'no sensor coverage' : c >= 0.6 ? 'Republic superiority' : c <= -0.6 ? 'Separatist superiority' : 'contested';
    h += `<div class="meter wide"><div class="ml">Orbit control — ${label}</div><div class="mb split"><i style="width:${c === null || c === undefined ? 50 : ((c + 1) / 2 * 100).toFixed(1)}%;background:${FAC.REP.col}"></i></div><div class="mv">${c === null || c === undefined ? '?' : (c * 100).toFixed(0)}</div></div>`;
    const P = W.planets[W.systems[V.sys].planetId];
    for (const sd of SIDES) { const ok = canBombard(V.sys, sd), cd = W.systems[V.sys].orbit.cd[sd]; if (sd === side || omniscient()) h += `<div class="kv"><span>${FAC[sd].short} bombardment</span><b>${ok ? 'READY' : sideOrbit(V.sys, sd) >= 0.6 ? 'recharging ' + fmtDur(cd) : 'needs superiority'}</b></div>`; }
    const sig = planetSignal(P.id);
    h += `<div class="kv"><span>Droid signal from orbit/array</span><b>${sig >= 0.5 ? 'strong' : sig > 0 ? 'degraded' : 'cut'}</b></div>`;
    if (P.landBlocked && P.landBlocked[side]) h += `<div class="kv warn"><span>Landings</span><b>BLOCKADED</b></div>`;
  } else if (L === 5) {
    const P = W.planets[V.planetId];
    const B = omniscient() ? null : belief(side, 5);
    const ctl = B && B.control && B.control[P.id] !== undefined ? B.control[P.id] : P.control;
    h += `<div class="meter"><div class="ml">${P.name} control</div><div class="mb split"><i style="width:${(ctl * 100).toFixed(1)}%;background:${FAC.REP.col}"></i></div><div class="mv">${Math.round(ctl * 100)}% R</div></div>`;
    const o = W.systems[P.systemId].orbit.control;
    h += `<div class="kv"><span>Orbit</span><b>${o >= 0.6 ? 'Republic' : o <= -0.6 ? 'Separatist' : 'contested'}</b></div>`;
    if (P.playable) {
      const sig = planetSignal(P.id);
      h += `<div class="kv"><span>Planet-wide droid signal</span><b>${sig >= 0.5 ? 'strong' : sig > 0 ? 'degraded (array only)' : 'cut'}</b></div>`;
      const inOrbit = sumOf(fleetsAt(P.systemId, side), f => f.troops.length);
      h += `<div class="kv"><span>Troops waiting in orbit</span><b>${inOrbit} bn${P.landBlocked && P.landBlocked[side] ? ' — blocked' : ''}</b></div>`;
      if (side === CIS) { const fs = P.nodes.map(id => W.nodes[id]).filter(n => n.type === 'foundry'); if (fs.length) h += `<div class="kv"><span>Foundry output</span><b>${fs.some(n => n.owner === CIS) ? 'next bn in ' + fmtDur(Math.max(0, 300 - Math.max(...fs.filter(n => n.owner === CIS).map(n => n.prodTimer || 0))) / foundrySurge()) : 'LOST'}</b></div>`; }
    }
    h += `<div class="kv"><span>Reports</span><b>${B ? fmtAgo(W.t - B.t) : 'live'}</b></div>`;
    h += weatherKV(P.id);
  }
  setHTML(el, h);
}

// ---- orders panel (orders from above, orders in transit) --------------------------
function ordersFromAbove() {
  if (PL.observer) return null;
  const side = PL.side, L = PL.lvl;
  const hb = hotBattle();
  if (L === 0) { const g = hb && hb.tac.groups.get(PL.grpId), u = hb && pcUnit(hb.tac); const o = g && u && g.ftOrd[u.ft]; if (o) return { from: `${RANK_AI[side][1]} · ${g.ag.name}`, text: `${side === REP ? 'Fireteam' : 'Section'} ${u.ft + 1}: ${orderText(o)}`, t: o.t || 0, tac: true }; const ag = findGroup(PL.grpId); const co = ag && findCompany(ag.coId); return co && co.order ? { from: `${RANK_AI[side][2]} · ${co.name}`, text: co.order.text || co.order.type, t: co.order.t } : null; }
  if (L === 1) { const g = hb && hb.tac.groups.get(PL.grpId); const ag = findGroup(PL.grpId); if (g && g.order) return { from: `${RANK_AI[side][2]} · ${g.co.ac.name}`, text: orderText(g.order), t: g.order.t, tac: true }; const co = ag && findCompany(ag.coId); return co && co.order ? { from: `${RANK_AI[side][2]} · ${co.name}`, text: co.order.text || co.order.type, t: co.order.t } : null; }
  if (L === 2) { const co = findCompany(PL.coId); return co && co.order ? { from: `${RANK_AI[side][3]} · ${W.battalions[co.bnId].name}`, text: co.order.text || `${co.order.type} — ${LANE_NAMES[co.lane]} sector`, t: co.order.t } : null; }
  if (L === 3) { const bn = W.battalions[PL.bnId]; const node = bn && W.nodes[bn.nodeId]; const th = node && W.theaters[node.theaterId]; const b = node && node.battleId && W.battles[node.battleId]; if (b) return { from: `${RANK_AI[side][4]} · ${th.name}`, text: `${b.posture[side] === 'attack' ? 'Attack — take' : 'Hold'} ${node.name}`, t: b.startT }; return bn ? { from: `${RANK_AI[side][4]}`, text: bn.move ? `Move to ${W.nodes[bn.move.to].name}` : `Stand by at ${node ? node.name : '—'}`, t: W.t } : null; }
  if (L === 4 && generalRunsPlanet(side)) { const g = W.planets[PL.planetId].goal[side], ths = myTheaters().map(id => W.theaters[id]); return { from: RANK_AI[side][7], text: (g ? g.text : W.sides[side].goal.text) + ' · yours: ' + ths.map(t => `${t.name} (${t.posture[side]})`).join(', '), t: g ? g.t : 0 }; }
  if (L === 4) { const ths = myTheaters().map(id => W.theaters[id]); const th = ths[ths.length - 1]; const txt = ths.map(t => `${t.name}: ${t.order[side] ? t.order[side].text : t.posture[side]}`).join(' · '); return { from: `${RANK_AI[side][5]} · ${W.planets[th.planetId].name}`, text: txt, t: th.order[side] ? th.order[side].t : 0 }; }
  if (L === 5) { const g = W.planets[PL.planetId].goal[side]; return { from: RANK_AI[side][7], text: g ? g.text : W.sides[side].goal.text, t: g ? g.t : 0 }; }
  if (L === 6 && PL.captain) { const c = captainShip(); const ft = c && fleetsAt(c.f.loc.sys || '', side).filter(g => g !== c.f).sort((a, b) => fleetPower(b) - fleetPower(a))[0]; const fl = c && (c.f.ships.length > 1 || !ft ? c.f : ft); return c ? { from: `${RANK_AI[side][6]} · ${fl.name}`, text: admiralOrderFor(fl) || 'Stand by', t: (fl.order && fl.order.t) || 0 } : null; }
  if (L === 6) { const g = W.sector.goal[side]; return { from: RANK_AI[side][7], text: g === V.sys || g === PL.sysId ? `Win orbit over ${W.systems[PL.sysId].name}; protect the transports` : `Priority is ${g ? W.systems[g].name : '—'}; hold ${W.systems[PL.sysId].name}`, t: 0 }; }
  if (L === 7 && PL.sector && PL.sector !== 'varn') { const F = frontById(PL.sector), w = (W.sides[side].frontW || {})[PL.sector]; return { from: RANK_AI[side][8], text: `Hold ${F.planets.filter(p => p.owner === side).map(p => p.name).join(', ') || 'what you can'}; take ${F.planets.filter(p => p.owner !== side).map(p => p.name).join(', ') || 'nothing more'} · priority ×${(w === undefined ? 1 : w).toFixed(1)} (${Math.round(frontBudgetRate(side) * frontShare(side, PL.sector) * 60)} cr/min of reinforcements)`, t: 0 }; }
  if (L === 7) { return { from: RANK_AI[side][8], text: W.sides[side].goal.text + ` · budget focus ${Math.round(W.sides[side].focus * 100)}% to Varn Reach`, t: 0 }; }
  return { from: side === REP ? 'The Senate' : 'The Separatist Council', text: `${side === REP ? 'Approval' : 'Confidence'} ${Math.round(W.sides[side].approval)}% — keep it above 0 or the war ends`, t: 0 };
}
function orderText(o) { if (!o) return '—'; const m = { move: 'Move to position', assault: 'Assault', hold: 'Hold position', defend: 'Defend', suppress: 'Suppress', retreat: 'Fall back', board: 'Board gunship' }; return (o.text ? o.text + ' — ' : '') + (m[o.type] || o.type); }

function uiOrders() {
  const el = $('orders');
  el.classList.toggle('pmini', !LAYOUT.orders);
  if (!LAYOUT.orders) { setHTML(el, minTab('orders', PL.observer ? 'Observer' : 'Your command', PL.observer ? '' : esc(roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title))); return; }
  const o = ordersFromAbove();
  let h = minBtn('orders');
  if (PL.observer) h += `<div class="ph">Observer</div><div class="small">No command. AI commanders run all 8 levels on both sides. Intel shown: <b>${PL.omni ? 'everything (no fog)' : FAC[PL.persp].short}</b>.</div>`;
  else {
    h += `<div class="ph">Your command</div><div class="cmd">${esc(roleOf(PL.side, PL.lvl, PL.captain || PL.jedi).title)} <span class="small">L${PL.lvl}${topLvl() !== PL.lvl ? '–' + topLvl() : ''}</span></div><div class="small">${esc(myUnitLabel())}</div>`;
    if (o) h += `<div class="ph">Orders from above</div><div class="ord"><div class="from">${esc(o.from)}</div><div class="txt">${esc(o.text)}</div>${o.t ? `<div class="small">${fmtAgo(W.t - o.t)}</div>` : ''}</div>`;
    if (!lvlHeld(V.level)) h += `<div class="small note">Viewing L${V.level}. ${V.level < PL.lvl ? 'Below you: the AI executes your orders.' : 'Above you: the AI sets your objectives.'} <button class="link" data-act="goto" data-v="${PL.lvl}">Back to my command</button></div>`;
    const pend = W.msgQ.filter(m => m.player && m.side === PL.side);
    if (pend.length) h += `<div class="ph">Orders in transit</div>` + pend.slice(-4).map(m => `<div class="pend"><span>${esc(m.text)}</span><b>${(m.at - W.t).toFixed(1)}s</b></div>`).join('');
    if (typeof extraOrdersBlock === 'function') h += extraOrdersBlock();
    h += `<label class="small chk"><input type="checkbox" data-act="delegate" ${PL.delegate ? 'checked' : ''}> Let the AI run my command</label>`;
    if (typeof canSkip === 'function') {
      if (FLOW.skip) h += `<div class="acts"><button class="act on" data-act="speed" data-v="0">Skipping… (stop)</button></div>`;
      else if (canSkip()) h += `<div class="acts">${btn('skip-action', PL.lvl <= 3 || PL.lvl === 6 ? 'Skip to my next fight' : 'Skip to the next big event', { title: 'Fast-forward until something happens for your command' })}</div>`;
      const tip = LAYOUT.tips ? currentTip() : null;
      if (tip) h += `<div class="tipline small">Tip: ${esc(tip)} <button class="link" data-act="tip-next">next</button> · <button class="link" data-act="tips-off">hide tips</button></div>`;
    }
  }
  setHTML(el, h);
}
function myUnitLabel() {
  const L = PL.lvl;
  if (L === 0 && PL.jedi && PL.jediName) { const st = jediStatus(PL.jediName); if (!st) return PL.jediName; if (st.where === 'transit') return `${PL.jediName}, riding to ${W.battles[st.to] ? W.battles[st.to].name : 'the front'} (${fmtDur(st.eta)})`; if (st.where === 'wounded') return `${PL.jediName}, wounded — back in ${fmtDur(st.back)}`; return `${PL.jediName}, with the ${st.bn.name}`; }
  if (L === 0) { const g = findGroup(PL.grpId); const bn = g && W.battalions[g.bnId]; if (g && GK[g.kind].hero) return `${g.name}, with the ${bn.name}`; return g ? `${PL.soldier && PL.soldier.nm ? PL.soldier.nm + ', ' : ''}${g.name}, ${bn.name}` : '—'; }
  if (L === 1) { const g = findGroup(PL.grpId); const co = g && findCompany(g.coId); const bn = g && W.battalions[g.bnId]; return g ? `${g.name}, ${co.name}, ${bn.name}${g.strength < 0.5 ? ' (lost)' : ''}` : '—'; }
  if (L === 2) { const co = findCompany(PL.coId); return co ? `${co.name}, ${W.battalions[co.bnId].name}` : '—'; }
  if (L === 3) { const bn = W.battalions[PL.bnId]; const at = bn && (bn.nodeId ? W.nodes[bn.nodeId].name : bn.move ? 'moving to ' + W.nodes[bn.move.to].name : '—'); return bn ? `${bn.name} at ${at}` : '—'; }
  if (L === 4) return myTheaters().map(id => W.theaters[id].name).join(' + ') + (myTheaters().length > 1 ? ' theaters, ' : ' theater, ') + W.planets[W.theaters[PL.theaterId].planetId].name;
  if (L === 5) return worldName(PL.planetId) + ' planetary campaign';
  if (L === 6 && PL.captain) { const c = captainShip(); return c ? `${SHIP[c.s.cls].name} ${c.s.name}, ${c.f.name.replace(/ \((detached|stragglers)\)$/, '')}` : 'no ship'; }
  if (L === 6) return 'Fleet over ' + W.systems[PL.sysId].name;
  if (L === 7) return sectorName(PL.sector || 'varn') + ' sector';
  return PL.side === REP ? 'The Galactic Republic' : 'The Confederacy of Independent Systems';
}

// ---- reports feed -------------------------------------------------------------
function uiFeed() {
  const side = viewSide();
  const evs = visibleEvents(side, V.level, 7), el = $('feed');
  el.classList.toggle('hidden', !evs.length);   // (nothing to report: no empty box)
  el.classList.toggle('pmini', !LAYOUT.feed);
  if (!LAYOUT.feed) { const e = evs[0]; setHTML(el, minTab('feed', 'Reports', e ? esc(e.text.length > 46 ? e.text.slice(0, 44) + '…' : e.text) : '')); return; }
  setHTML(el, minBtn('feed') + `<div class="ph">Reports at L${V.level}${REPORT_DELAY[V.level] ? ` <span class="small">(${REPORT_DELAY[V.level]}s delay)</span>` : ''}</div>` + evs.map(e => `<div class="ev ${e.kind}"><span class="t">${fmtT(e.t).slice(2)}</span>${esc(e.text)}</div>`).join(''));
}

// ---- right side panel: selection + actions ------------------------------------------
function btn(act, label, opt) {
  opt = opt || {};
  const data = Object.entries(opt.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  return `<button class="act ${opt.cls || ''}" data-act="${act}" ${data} ${opt.dis ? 'disabled' : ''} title="${esc(opt.title || '')}">${label}${opt.key ? `<kbd>${opt.key}</kbd>` : ''}</button>`;
}
function readOnlyNote(lvl) {
  if (PL.observer) return `<div class="note">Observer — read only.</div>`;
  if (lvlHeld(lvl) && PL.delegate) return `<div class="note">You delegated this command to the AI.</div>`;
  if (lvlHeld(lvl)) return `<div class="note">${lvl === 5 ? 'Your command covers your own world.' : 'This is not your unit.'} You ${lvl === 0 ? 'are' : 'command'} ${esc(myUnitLabel())}.</div>`;
  return `<div class="note">${LEVEL_TITLES[lvl]} level is run by ${esc(commanderLabel(lvl))}. You command at ${myLvlText()}.</div>`;
}

function uiSide() {
  const el = $('side'), L = V.level;
  let h = '';
  try {
    if (L === 0) h = sideL0(); else if (L === 1) h = sideL1(); else if (L === 2) h = sideL2(); else if (L === 3) h = sideL3();
    else if (L === 4) h = sideL4(); else if (L === 5) h = sideL5(); else if (L === 6) h = sideL6(); else if (L === 7) h = sideL7(); else h = sideL8();
  } catch (e) { console.error(e); h = ''; }
  el.classList.toggle('pmini', !!h && !LAYOUT.side);
  if (h && !LAYOUT.side) h = minTab('side', L === 0 ? 'Soldier' : L <= 3 ? 'Orders' : 'Details', L === 0 ? 'actions and keys' : '');
  else if (h) h = minBtn('side') + h;
  setHTML(el, h);
  el.classList.toggle('hidden', !h);
}

function sideL0() {
  const hb = hotBattle(); if (!hb) return '';
  const u = focusSoldier();
  if (!u) return `<div class="ph">Soldier</div><div class="small">${!PL.observer && PL.lvl === 0 ? 'You are between battles. Your squad is not in a fight right now.' : 'No soldier in view.'}</div>`;
  const mine = !PL.observer && PL.lvl === 0 && PLC.ref === u;
  const g = u.g, o = g && g.ftOrd[u.ft];
  let h = `<div class="ph">${esc(soldierName(u))} <span class="small">${esc(UT[u.k].name)}</span></div>`;
  if (u.vetRec) { const v = u.vetRec, T = VET_TRAITS[vetTrait(v)]; h += `<div class="small">Veteran · <b title="${esc(T.tip)}">${esc(T.name)}</b> (${esc(T.tip)}) · ${v.kills} kills before this battle${v.medals.length ? ' · <span title="' + esc(v.medals.map(k => MEDALS[k]).join(', ')) + '">' + medalGlyphs(v) + '</span>' : ''}</div>`; }
  h += `<div class="small">${esc(g.ag.name)} · ${g.side === REP ? 'Fireteam' : 'Section'} ${u.ft + 1} · ${esc(g.co.ac.name)}, ${esc(g.co.bn.name)}</div>`;
  h += `<div class="small">${g.side === REP ? 'Fireteam' : 'Section'} order: <b>${esc(orderText(o))}</b></div>`;
  if (mine && u.st !== ST_ALIVE) return h + `<div class="note">${u.st === ST_OFF ? 'Shut down' : 'Killed in action'}. Taking over the next ${u.side === REP ? 'trooper' : 'droid'} in your ${u.side === REP ? 'squad' : 'platoon'}…</div>`;
  if (!mine) return h + (PL.observer || PL.lvl !== 0 ? `<div class="note">Riding along: this ${u.side === REP ? 'trooper' : 'droid'} is run by the AI. Click another soldier of your side to follow them. Zoom out for the squad.</div>` : readOnlyNote(0));
  if (u.T.hero) {
    const hb2 = hotBattle(), pushCd = Math.max(0, 8 - (hb2.tac.t - (u.pushT || -99))), leapCd = Math.max(0, 3 - (hb2.tac.t - (PLC.leapT === undefined ? -99 : PLC.leapT)));
    const aco = u.k === 'acolyte', pw = aco ? 'Force lightning' : 'Force push';
    h += `<div class="acts">` + btn('pc-cover', pushCd ? `${pw} (${Math.ceil(pushCd)}s)` : pw, { key: 'F', dis: pushCd > 0, title: aco ? 'Lightning arcs into every clone in a cone toward the cursor, up to 6 tiles: damage and suppression' : 'Hurls every droid within 4.5 tiles back, damages them and drops droideka shields' }) + btn('pc-gren', u.guard ? 'Deflection stance: ON' : 'Deflection stance', { key: 'G', cls: u.guard ? 'on' : '', title: 'Deflect 95% of bolts and send 60% back, at half speed' }) + btn('pc-auto', PLC.auto ? 'Take control' : 'Autopilot', { key: 'Q', cls: PLC.auto ? 'on' : '' }) + `</div>`;
    h += `<div class="keyhint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>click</kbd> strike (or leap at an enemy up to 8 tiles away${leapCd ? `, ${Math.ceil(leapCd)} s` : ''}) · <kbd>F</kbd> ${pw} · <kbd>G</kbd> deflection · <kbd>Q</kbd> autopilot</div>`;
    h += `<div class="small">Bolts deflected this battle: <b>${hb2.tac.stats.deflected || 0}</b>. Blaster fire mostly bounces off you; rockets, ${aco ? 'gunship fire, walker cannons' : 'tank shells'} and artillery do not.</div>`;
    return h;
  }
  if (PLC.ride) {
    const V2 = UT[u.k];
    h += `<div class="ph">Riding <span class="small">${esc(V2.name)}</span></div>` + srow('Vehicle', u.hp / u.maxHp, strColor(u.hp / u.maxHp), `${Math.round(u.hp)} / ${u.maxHp}`);
    h += `<div class="acts">${btn('pc-use', 'Get off', { key: 'R' })}${btn('pc-auto', PLC.auto ? 'Take control' : 'Autopilot', { key: 'Q', cls: PLC.auto ? 'on' : '' })}</div>`;
    h += `<div class="keyhint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive · <kbd>click</kbd> / hold to fire${u.k === 'atrt' ? ' · <kbd>G</kbd> mortar at the cursor' : ''} · <kbd>R</kbd> get off</div><div class="small">If it's wrecked under you, you're thrown clear — hurt.</div>`;
    return h;
  }
  if (PLC.aa) {
    h += `<div class="ph">On the anti-air gun</div><div class="acts">${btn('pc-use', 'Leave the gun', { key: 'R' })}</div><div class="keyhint"><kbd>click</kbd> / hold near an enemy aircraft to fire at it · <kbd>R</kbd> leave</div><div class="small">Gunships and fighters overhead: put the cursor on one and hold the button.</div>`;
    return h;
  }
  if (PLC.mortar) {
    const m = PLC.mortar, crew = mortarCrew(m);
    h += `<div class="ph">On the mortar <span class="small">${esc(m.nm)} · crew ${crew}/3</span></div><div class="acts">` +
      ['he', 'smoke', 'flare'].map(k => btn('pc-round', MORTAR_ROUNDS[k], { data: { v: k }, cls: PLC.mRound === k ? 'on' : '' })).join('') + btn('pc-use', 'Leave the tube', { key: 'R' }) + `</div>`;
    h += `<div class="keyhint"><kbd>click</kbd> fire where the mouse is · <kbd>G</kbd> next round · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move the view · <kbd>R</kbd> leave</div>`;
    h += `<div class="small">You can only see what your side's troops can see. A round takes a few seconds to land; keep firing at the same spot and the rounds walk in closer.</div>`;
    return h;
  }
  const A = PC_ABILITY[u.k], abl = A ? Math.max(0, (PLC.abilT === undefined ? -99 : PLC.abilT) + A.cd - hb.tac.t) : 0;
  const use = pcUseTarget(hb.tac, u);
  if (PLC.drag) h += `<div class="note">Dragging ${esc(PLC.drag.nm || 'a downed mate')} — get him to a ${u.side === REP ? 'medic' : 'repair droid'}. You move slowly and can't shoot.</div>`;
  h += `<div class="acts">` + (use ? btn('pc-use', use.label, { key: 'R', cls: 'on' }) : '') + (A ? btn('pc-abil', abl ? `${A.name} (${Math.ceil(abl)}s)` : A.name, { key: 'E', dis: abl > 0, title: A.desc }) : '') + (u.T.cls === 'sniper' ? btn('pc-cover', 'Firing position', { key: 'F', title: 'Run to the nearest spot that sees the enemy you know about, on high ground or in cover and out of their reach' }) : btn('pc-cover', 'Take cover', { key: 'F', title: 'Run to the best cover within a few metres' })) +
    (u.side === REP ? btn('pc-gren', `Thermal detonator ×${PLC.grenades}`, { key: 'G', dis: PLC.grenades <= 0, title: 'Throw at the cursor, up to 11 tiles. The blast (2 tiles) hurts everyone in it — our own troops too' }) + btn('pc-ion', PLC.ionUsed ? 'Ion grenade (used)' : 'Ion grenade ×1', { key: 'I', dis: PLC.ionUsed, title: 'An ion pulse at the cursor: droids and vehicles within 2.6 tiles short out for 8 seconds (our own vehicles too); a droideka\'s shield stays down for about 20' }) : '') +
    btn('pc-auto', PLC.auto ? 'Take control' : 'Autopilot', { key: 'Q', cls: PLC.auto ? 'on' : '', title: 'Let the AI move and shoot for you, following your fireteam' }) + `</div>`;
  h += `<div class="keyhint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>click</kbd> / hold to fire · <kbd>right-click</kbd> run to · ${A ? '<kbd>E</kbd> ' + esc(A.name.toLowerCase()) + ' · ' : ''}<kbd>F</kbd> cover · ${u.side === REP ? '<kbd>G</kbd> grenade · <kbd>I</kbd> ion grenade · ' : ''}<kbd>R</kbd> use (a mortar, a vehicle, a wounded mate) · <kbd>Q</kbd> autopilot · scroll out for the squad</div>`;
  if (PLC.auto) h += `<div class="note">Autopilot: you follow your ${u.side === REP ? 'fireteam' : 'section'}'s orders. Move or shoot to take over.</div>`;
  return h;
}
function srow(label, f, col, txt) { return `<div class="srow"><span>${label}</span>${bar(f, col)}<b>${esc(txt)}</b></div>`; }
function botL0() {
  const u = focusSoldier(); if (!u) return `<div class="small">No soldier in view.</div>`;
  const T = u.T, Wp = WPN[T.w], mine = PLC.ref === u;
  const hp = clamp(u.hp / u.maxHp, 0, 1);
  const hbk = hotBattle(), bk = mine && hbk ? pcBattleKills(hbk.tac) : 0, C = mine ? pcCareer() : null;
  let h = `<div class="cols soldier"><div><div class="sname">${esc(soldierName(u))}</div><div class="small">${esc(T.name)} · ${mine ? `<b>${bk} kill${bk === 1 ? '' : 's'}</b> this battle · ${C.kills} in the war · ${PLC.hits} hits from ${PLC.shots} shots` : `${u.kills} kill${u.kills === 1 ? '' : 's'} · AI`}</div>`;
  h += srow('Health', hp, hp > 0.5 ? '#5fd38d' : hp > 0.25 ? '#f2c14b' : '#ff6a5a', `${Math.round(u.hp)} / ${Math.round(u.maxHp)}`);
  h += srow('Suppression', u.sup, '#f2a24b', u.sup > 0.68 ? 'pinned' : u.sup > 0.35 ? 'under fire' : 'calm');
  if (u.side === REP) h += srow('Morale', u.mor / 100, u.mor > 50 ? '#5fd38d' : u.mor > 25 ? '#f2c14b' : '#ff6a5a', u.mor > 50 ? 'steady' : u.mor > 25 ? 'shaken' : 'breaking');
  else h += srow('Signal', u.sig, '#7fc8ff', u.sig >= 0.5 ? 'strong' : u.sig >= 0.25 ? 'weak' : 'lost');
  h += srow('Cover', u.cov, '#9fb7c9', u.mv ? 'moving' : u.cov > 0.4 ? 'good' : u.cov > 0.15 ? 'partial' : 'exposed');
  h += `</div><div><div class="ph">Weapon</div><div class="small"><b>${esc({ rifle: 'Blaster rifle', rotary: 'Rotary blaster', rocket: 'Rocket launcher', e5: 'E-5 blaster', wrist: 'Wrist blasters', twin: 'Twin blasters', saber: 'Lightsaber', saber2: 'Red lightsaber', pistols: 'Twin blaster pistols', stapGun: 'Twin blaster cannons', atrtGun: 'Repeating blaster (and a mortar on G)', carbine: 'Blaster carbine', sniper: 'Sniper rifle', launcher: 'Grenade launcher', flame: 'Flamethrower' }[T.w] || T.w)}</b> · range ${Wp.rng} tiles · ${u.cd > 0 ? 'cycling' : 'ready'}</div>`;
  if (u.side === REP && !T.hero) h += `<div class="small">Thermal detonators: <b>${mine ? PLC.grenades : '—'}</b></div>`;
  const hb = hotBattle(), foes = hb ? (mine && PLC.vis ? hb.tac.units.filter(e => e.side !== u.side && e.st === ST_ALIVE && PLC.vis[tIdx(e.x | 0, e.y | 0)] === 2).length : hb.tac.spotted[u.side].length) : 0;
  h += `<div class="small">Enemies in sight: <b>${foes}</b></div>`;
  const o = u.g.ftOrd[u.ft];
  h += `<div class="ph">Orders</div><div class="small">${esc(u.g.ag.name)}: <b>${esc(orderText(u.g.order))}</b><br>${u.side === REP ? 'Fireteam' : 'Section'} ${u.ft + 1}: <b>${esc(orderText(o))}</b></div>`;
  h += `</div><div><div class="ph">${u.side === REP ? 'Fireteam' : 'Section'} ${u.ft + 1}</div><div class="mates">`;
  const mates = u.g.members.filter(m => m.ft === u.ft && m !== u);
  for (const m of mates.slice(0, 9)) {
    const dead = m.st !== ST_ALIVE && m.st !== ST_GONE;
    h += `<div class="trp ${dead ? 'dead' : ''}"><span>${esc(m.nm || (UT[m.k].short + '-' + (m.id % 9000 + 1000)))}</span>${dead ? '<span></span>' : bar(m.hp / m.maxHp)}<span class="small">${dead ? (m.st === ST_OFF ? 'shut down' : 'KIA') : m.sup > 0.68 && m.side === REP ? 'pinned' : m.mv ? 'moving' : m.cov > 0.3 ? 'in cover' : 'exposed'}</span></div>`;
  }
  if (mates.length > 9) h += `<div class="small">+${mates.length - 9} more</div>`;
  if (!mates.length) h += `<div class="small">You are the last one.</div>`;
  return h + `</div></div></div>`;
}

function sideL1() {
  const hb = hotBattle(); if (!hb) return '';
  const g = focusGroup(); if (!g) return `<div class="ph">Squad</div><div class="small">No squad in view.</div>`;
  const can = canCommand(1) && g.id === PL.grpId;
  const K = GK[g.kind];
  const sel = V.multi.length ? V.multi : (V.sel ? [V.sel] : []);
  const fts = sel.filter(q => q.kind === 'ft' && q.g === g.id).map(q => q.ft);
  let h = `<div class="ph">${esc(g.ag.name)} <span class="small">${esc(g.co.ac.name)} · ${esc(g.co.bn.name)}</span></div>`;
  h += `<div class="small">Order: <b>${esc(orderText(g.order))}</b></div>`;
  h += `<div class="ftsel">` + Array.from({ length: K.fts }, (_, f) => { const n = g.members.filter(u => u.ft === f && u.st === ST_ALIVE).length; const o = g.ftOrd[f]; return `<button class="ftb ${fts.includes(f) ? 'on' : ''}" data-act="sel-ft" data-g="${g.id}" data-ft="${f}"><b>${g.side === REP ? 'FT' : 'SEC'} ${f + 1}</b><span>${n} · ${o ? o.type : '—'}</span></button>`; }).join('') + `</div>`;
  if (!can) return h + readOnlyNote(1);
  const dis = !fts.length;
  h += `<div class="small">${fts.length ? `${fts.length} ${g.side === REP ? 'fireteam' : 'section'}(s) selected` : 'Select fireteams (click a trooper, drag a box, or the buttons above). Right-click the map to move.'}</div>`;
  h += `<div class="acts">` +
    btn('ft-order', 'Move', { data: { v: 'move' }, dis, key: 'M', title: 'Then click a spot — troopers pick cover there' }) +
    btn('ft-order', 'Assault', { data: { v: 'assault' }, dis, key: 'A', title: 'Advance while firing' }) +
    btn('ft-order', 'Hold', { data: { v: 'hold' }, dis, key: 'H' }) +
    btn('ft-order', 'Suppress', { data: { v: 'suppress' }, dis, key: 'S', title: 'Click an area: pin anything there' }) +
    (g.side === REP ? btn('ft-order', 'Grenade', { data: { v: 'grenade' }, dis, key: 'G', title: 'Thermal detonator, ~10 tiles. It hurts anyone in the blast — mind your own troops' }) + btn('ft-order', 'Ion grenade', { data: { v: 'iongren' }, dis, key: 'I', title: 'One per fireteam: droids and vehicles within 2.6 tiles short out for 8 s (our own vehicles too); a droideka\'s shield stays down for about 20 s' }) : '') +
    btn('ft-order', 'Fall back', { data: { v: 'retreat' }, dis, key: 'F' }) +
    btn('sel-allft', 'All teams', { key: 'Q' }) + `</div>`;
  h += squadAidRow(hb, g);
  if (can) h += mortarRow(hb, g.side);
  return h;
}
// smoke / rally buttons and the "pinned by" line for a squad
function squadAidRow(hb, g) {
  if (g.side !== REP || GK[g.kind].veh || GK[g.kind].hero) return pinLine(hb, [g]);
  const sm = smokeLeft(g), rc = Math.max(0, (g.rallyCd || 0) - hb.tac.t), L = groupLeader(hb.tac, g);
  return `<div class="acts">` + btn('smoke', `Smoke ×${sm}`, { key: 'K', dis: sm <= 0, title: 'Then click: a smoke screen blocks sight and fire for ~25 s, and troops inside shake off suppression faster' }) +
    btn('rally', rc ? `Rally (${Math.ceil(rc)}s)` : 'Rally', { key: 'R', dis: rc > 0 || !L, title: L ? 'The sergeant gets everyone moving: suppression and panic wear off fast for 7 s' : 'No sergeant or officer left' }) + `</div>` + pinLine(hb, [g]);
}
function pinLine(hb, gs) {
  let pinned = 0, under = 0, n = 0; const by = new Map();
  for (const g of gs) for (const u of g.members) {
    if (u.st !== ST_ALIVE) continue; n++;
    if (u.sup > 0.35) under++;
    if (u.sup > SUP.pinned) pinned++;
    if (u.sup > 0.35) for (const q of pinnersOf(u, hb.tac)) by.set(q.nm, (by.get(q.nm) || 0) + q.n);
  }
  if (!under) return '';
  const src = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  return `<div class="small pinline">${pinned ? `<b class="bad">${pinned} pinned</b>, ` : ''}${under - pinned} under fire${src.length ? ` — from ${esc(src.join(', '))}` : ''}. ${pinned ? 'Pinned troops crawl but won\'t advance: smoke, rally, cover or a flank breaks it.' : ''}</div>`;
}

// the mortar pits: a fire mission, smoke or (at night) a flare, on the spot you click
function mortarRow(hb, side) {
  const t = hb.tac; if (!t || !t.mortars) return '';
  const all = t.mortars.filter(m => m.side === side), up = all.filter(m => m.st === ST_ALIVE), busy = up.reduce((a, m) => a + m.mort.mq.reduce((b, q) => b + Math.max(0, q.n), 0), 0);
  if (!all.length && !(hb.mortarsLost && hb.mortarsLost[side])) return '';
  const night = nightAmt(W.t) > 0.15;
  return `<div class="ph">Mortars <span class="small">${up.length ? `${up.length} pit${up.length === 1 ? '' : 's'}${busy ? ` · ${busy} rounds to fire` : ''}` : 'all pits lost'}</span></div><div class="acts">` +
    btn('mortar', 'Mortar fire', { data: { v: 'he' }, dis: !up.length, title: 'Then click a spot: four high-explosive rounds. They land a few seconds later, and where nobody of ours can see the target they scatter widely.' }) +
    (side === REP ? btn('mortar', 'Mortar smoke', { data: { v: 'smoke' }, dis: !up.length, title: 'Then click a spot: three smoke rounds screen it for half a minute' }) : '') +
    btn('mortar', 'Flare', { data: { v: 'flare' }, dis: !up.length || !night, title: night ? 'Then click a spot: a flare lights the ground there for ~25 s — the dark hides nobody under it' : 'Flares only help in the dark' }) + `</div>`;
}
function sideL2() {
  const hb = hotBattle(); if (!hb) return '';
  const co = focusCompany(); if (!co) return '';
  const can = canCommand(2) && co.id === PL.coId;
  const sel = (V.multi.length ? V.multi : (V.sel ? [V.sel] : [])).filter(q => q.kind === 'grp').map(q => hb.tac.groups.get(q.id)).filter(Boolean);
  let h = `<div class="ph">${esc(co.ac.name)} <span class="small">${esc(co.bn.name)}</span></div>`;
  h += `<div class="small">Order: <b>${esc(co.ac.order ? (co.ac.order.text || co.ac.order.type) : '—')}</b></div>`;
  if (sel.length) h += `<div class="small">Selected: ${sel.map(g => esc(g.ag.name)).join(', ')}</div>`;
  if (!can) return h + readOnlyNote(2);
  const dis = !sel.length;
  h += `<div class="acts">` + btn('sq-order', 'Move', { data: { v: 'move' }, dis, key: 'M' }) + btn('sq-order', 'Assault', { data: { v: 'assault' }, dis, key: 'A' }) + btn('sq-order', 'Hold', { data: { v: 'hold' }, dis, key: 'H' }) + btn('sq-order', 'Suppress', { data: { v: 'suppress' }, dis, key: 'S' }) + btn('sq-order', 'Fall back', { data: { v: 'retreat' }, dis, key: 'F' }) + `</div>`;
  if (sel.length) { const sm = sumOf(sel, g => smokeLeft(g)); h += `<div class="acts">` + btn('smoke', `Smoke (${sm} left)`, { key: 'K', dis: !sm, title: 'Then click: the selected squad screens that spot with smoke' }) + btn('rally', 'Rally selected', { key: 'R', title: 'Sergeants rally their squads (40 s cooldown each)' }) + `</div>`; }
  if (sel.length) h += pinLine(hb, sel);
  if (co.side === REP) {
    const busy = hb.tac.air.filter(a => a.kind === 'laat' && a.mode !== 'strike' && a.bnId === co.bn.id).length;
    const off = co.groups.filter(g => g.offmap && !g.inbound), ships = Math.floor((co.bn.gunships || 0) + 1e-6);   // (a ship being repaired doesn't count yet)
    h += `<div class="ph">LAAT/i gunships <span class="small">${Math.max(0, ships - busy)}/${ships} free</span></div><div class="acts">` +
      btn('extract', 'Extract selected', { dis: dis || busy >= ships || sel.some(g => g.offmap), title: 'A gunship lifts the squad out (rest & recover)' }) +
      off.slice(0, 4).map(g => btn('insert', g.reserve ? `Fly in ${esc(g.ag.name)} (reserve)` : `Insert ${esc(g.ag.name)}`, { data: { g: g.id }, dis: busy >= ships, title: g.reserve ? 'A reserve squad waiting at the edge of the field: a gunship flies it straight to the spot you click' : 'Then click a landing zone' })).join('') + `</div>`;
  } else {
    h += `<div class="ph">Droidekas</div><div class="acts">` + btn('dkrush', 'Droideka rush', { title: 'Then click: droidekas roll there and deploy shields' }) + `</div>`;
  }
  const S = hb.support[co.side];
  h += `<div class="ph">Fire support <span class="small">request to battalion</span></div><div class="acts">` + btn('artyreq', co.side === REP ? 'Request artillery' : 'Request Hailfire barrage', { dis: S.arty > 0, title: S.arty > 0 ? `Battalion guns busy (${fmtDur(S.arty)})` : 'Then click a target. The battalion commander decides.' }) + `</div>`;
  h += mortarRow(hb, co.side);
  h += `<div class="acts">${btn('holo-open', 'Holotable: plan an attack', { key: 'B', title: 'Pause and draw routes for your squads, smoke lines and a barrage; then execute' })}</div>`;
  return h;
}

function sideL3() {
  const hb = hotBattle(); if (!hb) return '';
  const side = viewSide() || REP;
  const can = canCommand(3);
  const sel = (V.multi.length ? V.multi : (V.sel ? [V.sel] : [])).filter(q => q.kind === 'co').map(q => hb.tac.cos.get(q.id)).filter(Boolean);
  let h = `<div class="ph">${esc(hb.name)}</div>`;
  h += `<div class="small">Posture: <b>${hb.posture[side]}</b> · Droid signal: <b>${hb.relayAlive ? 'relay up' : 'relay down'}</b></div>`;
  if (sel.length) h += `<div class="small">Selected: ${sel.map(c => esc(c.ac.name + ' (' + c.bn.name.split(' ')[0] + ')')).join(', ')}</div>`;
  if (!can) return h + readOnlyNote(3);
  const dis = !sel.length;
  h += `<div class="ph">Company orders</div><div class="acts">` +
    [0, 1, 2].map(l => btn('co-order', `Attack ${laneName(l, side)}`, { data: { v: 'attack', l }, dis })).join('') +
    [0, 1, 2].map(l => btn('co-order', `Defend ${laneName(l, side)}`, { data: { v: 'defend', l }, dis })).join('') +
    btn('co-order', 'Reserve', { data: { v: 'reserve' }, dis }) + btn('co-order', 'Fall back', { data: { v: 'retreat' }, dis }) + `</div><div class="small">Or right-click the map: move there; on an objective: attack/defend it.</div>`;
  // reserves waiting off the map: staff sends them in waves, or the commander holds them and commits them by hand
  { const t = hb.tac, rI = t ? resWaiting(t, side, false).length : 0, rV = t ? resWaiting(t, side, true).length : 0, mode = (hb.resMode && hb.resMode[side]) || 'staff';
    const room = t ? Math.max(0, FIELD_CAP.inf - fieldCount(t, side, false)) : 0;
    h += `<div class="ph">Reserves <span class="small">${rI ? `${rI} squad${rI === 1 ? '' : 's'}` : 'no squads'}${rV ? ` and ${rV} vehicle group${rV === 1 ? '' : 's'}` : ''} waiting · room on the field for ~${room} more</span></div><div class="acts">` +
      [0, 1, 2].map(l => btn('res-commit', `Commit ${laneName(l, side)}`, { data: { l }, dis: !rI && !rV, title: `Send up to ${RES_WAVE} waiting squads (and a vehicle group) to the ${laneName(l, side)} now, as many as there's room for` })).join('') +
      btn('res-mode', mode === 'hold' ? 'Holding them back' : 'Staff decides', { data: { v: mode === 'hold' ? 'staff' : 'hold' }, cls: mode === 'hold' ? 'on' : '', title: mode === 'hold' ? 'Reserves wait for your order. Click to let staff send them in waves again.' : 'Staff sends reserves in waves to the lane under the most pressure, and keeps a few back for a counterattack. Click to hold them all back for your order.' }) + `</div>`; }
  const S = hb.support[side], sys = W.planets[hb.planetId].systemId;
  const orbOK = canBombard(sys, side), orbTxt = orbOK ? 'Orbital strike' : sideOrbit(sys, side) >= 0.6 ? `Orbital (${fmtDur(W.systems[sys].orbit.cd[side])})` : 'Orbital (no superiority)';
  const airWhy = airCanStrike(hb, side);
  h += `<div class="ph">Fire support</div><div class="acts">` +
    btn('arty', S.arty > 0 ? `Artillery (${fmtDur(S.arty)})` : (side === REP ? 'Artillery barrage' : 'Hailfire barrage'), { dis: S.arty > 0 }) +
    (side === REP ? btn('artyion', S.arty > 0 ? `Ion shells (${fmtDur(S.arty)})` : 'Ion barrage', { dis: S.arty > 0, title: 'The battalion guns fire ion shells: little blast damage, but every droid and droideka shield where they land shorts out for ~10 s. Shares the artillery cooldown.' }) : '') +
    btn('air', S.air > 0 ? `Air strike (${fmtDur(S.air)})` : (side === REP ? 'Gunship strike' : 'Droid gunship strike'), { dis: S.air > 0 || (!!airWhy && battleAir(hb)[side].ftr < 1), title: airWhy || 'A wave of gunships strafes and bombs the spot you pick' }) +
    btn('orbital', orbTxt, { dis: !orbOK, cls: 'warn', title: 'Needs orbital superiority over this world. Shares the fleet\'s bombardment cooldown.' }) +
    btn('ion', 'Ion strike', { dis: !orbOK, cls: 'warn', title: side === REP ? 'Orbital ion fire: every droid and vehicle in a wide area shuts down for ~15 s, droideka shields drop, some droids are fried for good.' : 'Orbital ion fire: clone walkers in the area stall for a while. Clones themselves are unaffected.' }) + `</div>`;
  h += mortarRow(hb, side);
  h += `<div class="acts">${btn('holo-open', 'Holotable: plan an attack', { key: 'B', title: 'Pause and draw routes for your companies, smoke lines and a barrage; then execute' })}</div>`;
  h += airPanel(hb, side, true);
  return h;
}
// the fight in the sky over this battle, and (at L3) the air missions
function airPanel(hb, side, canSet) {
  const A = battleAir(hb), foe = enemyOf(side), s = airSup(hb, side), aaF = battleAA(hb, foe), aaM = battleAA(hb, side);
  let h = `<div class="ph">Air <span class="small">${s > 0.3 ? 'we own the sky' : s < -0.3 ? '<b class="bad">the enemy owns the sky</b>' : 'contested'}</span></div>`;
  h += `<div class="meter wide"><div class="ml">Sky</div><div class="mb split"><i style="width:${((s + 1) / 2 * 100).toFixed(0)}%;background:${FAC[side].col}"></i></div><div class="mv">${s >= 0 ? '+' : ''}${Math.round(s * 100)}</div></div>`;
  h += `<div class="small">Fighters ${A[side].ftr.toFixed(1)} vs ${A[foe].ftr.toFixed(1)} · ${side === REP ? 'gunships' : 'gunships/bombers'} ${A[side].atk.toFixed(1)} vs ${A[foe].atk.toFixed(1)} · anti-air: ours ${aaM}, theirs ${aaF}${A.aaKilled[side] ? ` (${A.aaKilled[side]} knocked out)` : ''}</div>`;
  if (canSet && canCommand(3)) h += `<div class="acts">` + Object.entries(AIR_MISSIONS).map(([k, M]) => btn('air-mission', M.name, { data: { v: k }, cls: A.mission[side] === k ? 'on' : '', title: M.tip })).join('') + `</div>`;
  else h += `<div class="small">Mission: <b>${AIR_MISSIONS[A.mission[side]].name}</b></div>`;
  return h;
}
function laneName(l, side) { return side === CIS ? LANE_NAMES[2 - l] : LANE_NAMES[l]; }

function sideL4() {
  const side = viewSide() || REP, sel = V.sel;
  const can = canCommand(4);
  let h = `<div class="ph">${esc(W.theaters[V.theater].name)} theater</div>`;
  if (sel && sel.kind === 'bn') {
    const bn = W.battalions[sel.id];
    if (bn && !bn.destroyed) {
      const own = bn.side === side || omniscient();
      h += `<div class="sub">${own ? esc(bn.name) : 'Enemy battalion (estimate)'}</div>`;
      if (own) h += `<div class="small">${Math.round(bnInf(bn))} infantry · ${Math.round(bnVeh(bn))} vehicles · supply ${pct(bn.supply)} · morale ${pct(bnMorale(bn))} · ${bn.status}${bn.move ? ' → ' + W.nodes[bn.move.to].name : bn.nodeId ? ' at ' + W.nodes[bn.nodeId].name : ''}</div>`;
      const mineBn = can && bn.side === PL.side && myTheaters().some(th => inTheater(bn, th));
      if (mineBn) h += `<div class="acts">` + btn('bn-move', 'Move / attack…', { title: 'Then click a node (or right-click a node)' }) + btn('bn-hold', 'Hold') + btn('bn-withdraw', 'Withdraw') + `</div>`;
      if (own) h += bnLogisticsBlock(bn, mineBn || (!PL.observer && !PL.delegate && PL.lvl === 3 && PL.bnId === bn.id));
    }
  } else if (sel && sel.kind === 'node') {
    const n = W.nodes[sel.id];
    h += `<div class="sub">${esc(n.name)}</div><div class="small">${esc(NODE_TYPE_INFO[n.type] || n.type)} · value ${n.value}${n.fort ? ' · fortified ' + pct(n.fort) : ''}</div>`;
    h += nodeWorksBlock(n, side);
    if (n.battleId) h += `<div class="acts">${btn('enter-battle', 'Zoom into the battle', { data: { b: n.battleId } })}</div>`;
  } else h += `<div class="small">Select a battalion or an objective node. Double-click a battle to zoom in.</div>`;
  if (!can) h += readOnlyNote(4);
  return h;
}
function sideL5() {
  const side = viewSide() || REP, P = W.planets[V.planetId];
  if (!P.playable) return `<div class="ph">${esc(P.name)}</div><div class="small">${esc(W.systems[P.systemId].desc)}</div>`;
  const can = canCommand(5), sel = V.sel;
  let h = `<div class="ph">Planetary command</div>`;
  if (sel && sel.kind === 'node') {
    const n = W.nodes[sel.id];
    h += `<div class="sub">${esc(n.name)}</div><div class="small">${esc(NODE_TYPE_INFO[n.type] || '')}</div>`;
    if (can) {
      h += `<div class="acts">`;
      if (n.owner === side && LANDABLE[side].includes(n.type)) h += btn('lz', P.lz[side] === n.id ? 'Current landing zone' : 'Land reinforcements here', { data: { n: n.id }, dis: P.lz[side] === n.id });
      if (n.owner !== side) h += btn('siege', P.siege[side] === n.id ? 'Lift siege' : 'Besiege (starve, don\'t storm)', { data: { n: n.id } }) + btn('bombreq', 'Request orbital bombardment', { data: { n: n.id }, cls: 'warn' });
      h += `</div>`;
    }
  } else if (sel && sel.kind === 'bn') {
    const bn = W.battalions[sel.id];
    if (bn && bn.side === side) {
      h += `<div class="sub">${esc(bn.name)}</div><div class="small">${Math.round(bnInf(bn))} inf · ${bn.status}</div>`;
      if (can) h += `<div class="acts">` + P.theaters.map(id => W.theaters[id]).map(t => btn('reassign', `Assign to ${t.name}`, { data: { bn: bn.id, th: t.id } })).join('') + `</div>`;
    }
  } else h += `<div class="small">Select a node to set landing zones, sieges and bombardment requests.</div>`;
  if (!can) h += readOnlyNote(5);
  return h;
}
function sideL7() {
  if (curFront()) return frontSideL7(curFront()) + (canCommand(7) || PL.observer ? '' : readOnlyNote(7));
  const side = viewSide() || REP, can = canCommand(7), sel = V.sel;
  let h = `<div class="ph">Sector command</div>`;
  if (sel && sel.kind === 'fleet') {
    const f = W.fleets[sel.id];
    if (f && !f.destroyed && (f.side === side || omniscient())) {
      h += `<div class="sub">${esc(f.name)}</div><div class="small">${f.ships.map(s => SHIP[s.cls].short).join(' ')} · ${f.troops.length} bn aboard · ${f.loc.sys ? 'at ' + W.systems[f.loc.sys].name : 'in hyperspace, ETA ' + fmtDur(f.loc.t1 - W.t)}</div>`;
      if (can && f.side === PL.side && f.loc.sys) h += `<div class="acts">` + Object.keys(W.systems).filter(id => id !== f.loc.sys).map(id => btn('jump', `Jump to ${W.systems[id].name}`, { data: { f: f.id, s: id } })).join('') + `</div><div class="small">Or right-click a system.</div>`;
      if (headOfState() && f.side === PL.side) { const why = varnCanLeave(f); h += why ? `<div class="small">Can't redeploy to another sector now: ${esc(why)}.</div>` : redeployButtons(f, activeSec()); }
    }
  } else if (sel && sel.kind === 'sys') {
    const S = W.systems[sel.id];
    h += `<div class="sub">${esc(S.name)}</div><div class="small">${esc(S.desc)}</div>`;
    if (can) h += `<div class="acts">${btn('priority', W.sector.goal[PL.side] === S.id ? 'Current priority' : 'Make this the priority', { data: { s: S.id }, dis: W.sector.goal[PL.side] === S.id })}</div>`;
  } else h += `<div class="small">Select a fleet (counters beside each system) or a system.</div>`;
  if (!can) h += readOnlyNote(7);
  return h;
}

// ---- bottom panel: level information ---------------------------------------------------
function uiBottom() {
  const el = $('bottom'), L = V.level;
  let h = '';
  try {
    if (L === 0) h = botL0(); else if (L === 1) h = botL1(); else if (L === 2) h = botL2(); else if (L === 3) h = botL3(); else if (L === 4) h = botL4();
    else if (L === 5) h = botL5(); else if (L === 6) h = botL6(); else if (L === 7) h = botL7(); else h = botL8();
  } catch (e) { console.error(e); }
  document.body.classList.toggle('bottom-closed', !UI.bottomOpen);
  setHTML(el, `<button class="collapse" data-act="toggle-bottom" title="${UI.bottomOpen ? 'Fold the bottom bar' : 'Open the bottom bar'}">${UI.bottomOpen ? '▾' : '▴'}</button>` + (UI.bottomOpen ? h : L === 0 ? botL0Line() : `<div class="small">L${L} panel folded — ▴ opens it</div>`));
}
function bar(f, col) { return `<span class="bar"><i style="width:${(clamp(f, 0, 1) * 100).toFixed(0)}%;background:${col || strColor(f)}"></i></span>`; }

function botL1() {
  const g = focusGroup(); if (!g) return '';
  const K = GK[g.kind];
  let h = `<div class="roster">`;
  for (let f = 0; f < K.fts; f++) {
    const mem = g.members.filter(u => u.ft === f);
    const o = g.ftOrd[f];
    h += `<div class="ftcol"><div class="fth" data-act="sel-ft" data-g="${g.id}" data-ft="${f}">${g.side === REP ? 'Fireteam' : 'Section'} ${f + 1} <span>${o ? o.type : ''}</span></div>`;
    for (const u of mem) {
      const dead = u.st !== ST_ALIVE && u.st !== ST_GONE;
      const st = dead ? (u.st === ST_OFF ? 'SHUTDOWN' : 'KIA') : u.st === ST_GONE ? (u.g && u.g.reserve ? 'in reserve' : 'aboard') : u.brk ? 'BROKEN' : u.sup > 0.68 && u.side === REP ? 'PINNED' : u.sup > 0.35 ? 'suppressed' : u.mv ? 'moving' : u.cov > 0.3 ? 'in cover' : 'exposed';
      const nm = u.side === REP ? (u.nm || UT[u.k].short) : UT[u.k].short + '-' + (u.id % 9000 + 1000);
      h += `<div class="trp ${dead ? 'dead' : ''}"><span class="g">${UT[u.k].glyph || '·'}</span><span class="nm">${esc(nm)}</span>${dead ? '' : bar(u.hp / u.maxHp)}${!dead && u.side === REP ? `<span class="mor" title="morale">${Math.round(u.mor)}</span>` : ''}${!dead && u.T.droid ? `<span class="mor" title="signal">${u.sig >= 0.5 ? 'sig' : u.sig >= 0.25 ? 'weak' : 'LOST'}</span>` : ''}<span class="st ${st === 'PINNED' || st === 'BROKEN' || st === 'LOST' ? 'bad' : ''}" ${u.sup > 0.35 && !dead ? `title="${esc('Fire from: ' + (pinnersOf(u, hotBattle() && hotBattle().tac).map(q => q.nm).join(', ') || 'unknown'))}"` : ''}>${st}</span>${u.kills ? `<span class="k">${u.kills}✕</span>` : ''}</div>`;
    }
    h += `</div>`;
  }
  return h + `</div>`;
}
function botL2() {
  const co = focusCompany(); if (!co) return '';
  let h = `<table class="tbl"><thead><tr><th>Squad</th><th>Strength</th><th>Morale</th><th>Order</th><th>Status</th></tr></thead><tbody>`;
  for (const g of co.groups) {
    const alive = g.members.filter(u => u.st === ST_ALIVE || u.st === ST_GONE);
    const mor = g.side === REP && alive.length ? sumOf(alive, u => u.mor) / alive.length : null;
    const pinned = alive.filter(u => u.sup > 0.68).length;
    const contact = contactNear(hotBattle().tac, g.side, (groupCentroid(g) || { x: 0 }).x, (groupCentroid(g) || { y: 0 }).y, 24);
    const sel = (V.multi.length ? V.multi : (V.sel ? [V.sel] : [])).some(q => q.kind === 'grp' && q.id === g.id);
    h += `<tr class="${sel ? 'sel' : ''}" data-act="sel-sq" data-id="${g.id}"><td><b>${esc(g.ag.name)}</b></td><td>${bar(alive.length * (g.scale || 1) / g.ag.max)} ${Math.round(alive.length * (g.scale || 1))}/${g.ag.max}${g.reserve ? ' <span class="small">reserve</span>' : ''}</td><td>${mor === null ? '—' : bar(mor / 100, mor > 50 ? '#5fd38d' : mor > 25 ? '#f2c14b' : '#ff6a5a') + ' ' + Math.round(mor)}</td><td>${esc(orderText(g.order))}</td><td>${g.offmap ? 'off map (gunship)' : g.broken ? '<span class="bad">falling back</span>' : pinned > alive.length / 2 ? `<span class="bad">pinned${(() => { const q = alive.map(u => pinnersOf(u, hotBattle().tac)[0]).filter(Boolean)[0]; return q ? ' by ' + esc(q.nm) : ''; })()}</span>` : contact ? `in contact (~${contact.n})` : 'no contact'}</td></tr>`;
  }
  return h + `</tbody></table>`;
}
function botL3() {
  const hb = hotBattle(); if (!hb) return '';
  const side = viewSide() || REP, omni = omniscient();
  let h = `<div class="cols"><div><table class="tbl"><thead><tr><th>Company</th><th>Lane</th><th>Order</th><th>Strength</th><th>Morale</th><th>Supply</th></tr></thead><tbody>`;
  for (const co of hb.tac.cos.values()) {
    if (!omni && co.side !== side) continue;
    const sel = (V.multi.length ? V.multi : (V.sel ? [V.sel] : [])).some(q => q.kind === 'co' && q.id === co.id);
    const s = coStrength(co.ac), m = coMax(co.ac);
    h += `<tr class="${sel ? 'sel' : ''}" data-act="sel-co" data-id="${co.id}"><td><span class="dot ${co.side}"></span><b>${esc(co.ac.name)}</b> <span class="small">${esc(co.bn.name.split(' ')[0])}</span></td><td>${laneName(co.ac.lane, co.side)}</td><td>${esc(co.ac.order ? co.ac.order.type : '—')}</td><td>${bar(s / m)} ${Math.round(s)}</td><td>${co.side === REP && !co.ac.armor ? bar(co.ac.morale) : '—'}</td><td>${bar(co.bn.supply, '#7fc8ff')}</td></tr>`;
  }
  h += `</tbody></table></div><div class="objs">`;
  for (let l = 0; l < 3; l++) h += `<div class="lane"><span>${laneName(l, side)}</span>${hb.tac.objs.filter(o => o.lane === l && o.kind === 'cp').sort((a, b) => b.y - a.y).map(o => `<b class="ob ${o.owner}">${o.name}</b>`).join('')}<i class="frontbar"><u style="width:${(hb.lanes[l].p * 100).toFixed(0)}%"></u></i></div>`;
  const foe = enemyOf(side), est = omni ? Math.round(battleInf(hb, foe)) : '~' + roundEst(noisy(battleInf(hb, foe), 3));
  // what's fighting right now (figures on the field) and what waits behind it
  const t = hb.tac, onF = fieldCount(t, side, false), res = [...t.groups.values()].filter(g => g.side === side && g.reserve).length;
  const foeF = omni ? fieldCount(t, foe, false) : '~' + roundEst(noisy(fieldCount(t, foe, false), 3));
  h += `<div class="small">On the field now: <b>${onF}</b> of ours vs <b>${foeF}</b>${res ? ` · ${res} squad${res === 1 ? '' : 's'} waiting in reserve` : ''}</div>`;
  h += `<div class="small">Whole battle: own infantry ${Math.round(battleInf(hb, side))} · enemy ${est} · losses ${Math.round(hb.losses[side])} vs ${Math.round(hb.losses[foe])} (troopers: each figure stands for 2)${side === REP || omni ? ` · droid relay ${hb.relayAlive ? 'UP' : 'DESTROYED'}` : ''}</div></div></div>`;
  return h;
}
function botL4() {
  const side = viewSide() || REP, th = W.theaters[V.theater];
  const B = omniscient() ? null : belief(side, 4);
  let h = `<div class="cols"><div><div class="ph">Battles</div>`;
  const battles = Object.values(W.battles).filter(b => b.status === 'active' && !b.abstractOnly && b.planetId === th.planetId);
  if (!battles.length) h += `<div class="small">No battles in progress on ${esc(W.planets[th.planetId].name)}.</div>`;
  for (const b of battles) {
    const bb = B ? B.battles.find(x => x.id === b.id) : null;
    const lanes = bb ? bb.lanes : b.lanes.map(l => l.p), str = bb ? bb.str : { REP: battleInf(b, REP), CIS: battleInf(b, CIS) };
    const ths = !PL.observer && PL.lvl === 4 && myTheaters().includes(V.theater) ? myTheaters() : [V.theater];
    const inTh = ths.includes(W.nodes[b.nodeId].theaterId);
    const can = canCommand(4) && inTh && b.posture[PL.side];
    h += `<div class="brow ${inTh ? '' : 'dim'}"><b data-act="enter-battle" data-b="${b.id}" class="lnk">${esc(b.name)}</b> <span class="small">${esc(W.theaters[W.nodes[b.nodeId].theaterId].name)} · ${fmtDur(W.t - b.startT)}</span><span class="lanes">${lanes.map(p => `<i class="frontbar"><u style="width:${(p * 100).toFixed(0)}%"></u></i>`).join('')}</span><span class="small">${Math.round(str[side] || 0)} vs ${omniscient() ? '' : '~'}${Math.round(str[enemyOf(side)] || 0)}</span>${can ? btn('battle-posture', b.posture[PL.side] === 'attack' ? 'Switch to defend' : 'Switch to attack', { data: { b: b.id } }) : ''}</div>`;
  }
  const myThs = !PL.observer && PL.lvl === 4 && myTheaters().includes(V.theater) ? myTheaters() : [V.theater];
  h += `</div><div><div class="ph">${esc(myThs.map(id => W.theaters[id].name).join(' + '))} — battalions</div>`;
  const list = B ? B.bns : bnsOnPlanet(th.planetId).map(bn => ({ id: bn.id, side: bn.side, name: bn.name, nodeId: bn.nodeId, move: bn.move ? { to: bn.move.to } : null, inf: bnInf(bn), supply: bn.supply, status: bn.status }));
  for (const b of list) {
    const at = b.nodeId || (b.move && b.move.to); if (!at || !myThs.includes(W.nodes[at].theaterId)) continue;
    if (!omniscient() && b.side !== side && !b.est) continue;
    h += `<div class="brow" data-act="sel-bn" data-id="${b.id}"><span class="dot ${b.side}"></span><b>${esc(b.est ? (b.side === REP ? 'Clone bn (est.)' : 'Droid bn (est.)') : b.name)}</b> <span class="small">${b.move ? '→ ' + W.nodes[b.move.to].name : 'at ' + W.nodes[b.nodeId].name} · ${b.est ? '~' : ''}${Math.round(b.inf)} · ${b.status}${b.supply !== null && b.supply !== undefined && b.supply < 0.5 ? ' · <span class="bad">low supply</span>' : ''}${b.stale ? ' · last seen ' + fmtAgo(W.t - b.t) : ''}</span></div>`;
  }
  return h + `</div></div>`;
}
function botL5() {
  const side = viewSide() || REP, P = W.planets[V.planetId];
  if (!P.playable) return `<div class="small">${esc(P.name)}: statistical ground war. Republic ${Math.round(P.control * 100)}%.</div>`;
  const can = canCommand(5);
  const B = omniscient() ? null : belief(side, 5);
  let h = `<div class="cols">`;
  for (const id of P.theaters) {
    const th = W.theaters[id];
    const st = theaterStrength(side, id, B || planetSnapshot(side, 5, {}));
    h += `<div class="thc ${V.theater === id ? 'on' : ''}"><div class="ph lnk" data-act="goto-theater" data-th="${id}">${esc(th.name)}${th.main ? ' ★' : ''}</div>`;
    h += `<div class="small">${th.nodes.filter(n => W.nodes[n].owner === side).length}/${th.nodes.length} objectives held · strength ${Math.round(st.mine)} vs ~${Math.round(st.foe)}</div>`;
    h += `<div class="small">Posture: <b>${th.posture[side]}</b>${th.order[side] ? ' · ' + esc(th.order[side].text) : ''}</div>`;
    if (can) h += `<div class="acts">` + ['attack', 'hold', 'defend'].map(p => btn('th-posture', p, { data: { th: id, v: p }, cls: th.posture[side] === p ? 'on' : '' })).join('') + btn('main', 'Main effort', { data: { th: id }, cls: th.main ? 'on' : '' }) + `</div>`;
    h += `</div>`;
  }
  h += `<div class="thc"><div class="ph">Logistics</div><div class="small">Landing zone: <b>${P.lz[side] ? W.nodes[P.lz[side]].name : '—'}</b><br>Siege: <b>${P.siege[side] ? W.nodes[P.siege[side]].name : 'none'}</b><br>Bombardment request: <b>${P.bombardReq && P.bombardReq[side] ? W.nodes[P.bombardReq[side]].name : 'none'}</b></div></div>`;
  return h + `</div>`;
}
function botL7() {
  if (curFront()) return frontBotL7(curFront());
  const side = viewSide() || REP, SV = sectorView();
  let h = `<div class="cols"><div><div class="ph">Systems</div><table class="tbl"><thead><tr><th>System</th><th>Planet</th><th>Orbit</th><th>Ground</th><th>Fleets</th></tr></thead><tbody>`;
  for (const id in W.systems) {
    const r = SV.systems[id] || {};
    const fr = (r.fleets || []).filter(f => f.side === side), fe = (r.fleets || []).filter(f => f.side !== side);
    h += `<tr data-act="sel-sys" data-id="${id}"><td><b>${W.systems[id].name}</b></td><td>${r.control === null || r.control === undefined ? '?' : `<i class="frontbar"><u style="width:${(r.control * 100).toFixed(0)}%"></u></i>`}</td><td>${r.orbit === null || r.orbit === undefined ? '?' : r.orbit >= 0.6 ? 'Republic' : r.orbit <= -0.6 ? 'Separatist' : 'contested'}</td><td>${r.ground ? Math.round(r.ground[side] || 0) + ' vs ' + (r.ground[enemyOf(side)] === null ? '?' : '~' + Math.round(r.ground[enemyOf(side)])) : ''}</td><td>${fr.reduce((a, f) => a + f.ships.length, 0)} vs ${r.vis === false ? '?' : fe.reduce((a, f) => a + f.ships.length, 0)}</td></tr>`;
  }
  h += `</tbody></table></div><div><div class="ph">Fleets</div>`;
  for (const f of liveFleets(omniscient() ? null : side)) h += `<div class="brow" data-act="sel-fleet" data-id="${f.id}"><span class="dot ${f.side}"></span><b>${esc(f.name)}</b> <span class="small">${f.ships.length} ships · ${f.troops.length} bn · ${f.loc.sys ? W.systems[f.loc.sys].name : '→ ' + W.systems[f.loc.to].name + ' ' + fmtDur(f.loc.t1 - W.t)}</span></div>`;
  return h + `</div></div>`;
}

function uiTick(force) {
  const now = performance.now();
  if (!force && !UI.dirty && now - UI.last < 220) return;
  UI.last = now; UI.dirty = false;
  if (!W) return;
  if (UI.pointerDown) return; // don't rebuild a panel under a dragging slider
  uiTop(); uiLadder(); uiStrip(); uiOrders(); uiFeed(); uiSide(); uiBottom();
  if (typeof LS !== 'undefined' && LS.on) lsBarUpdate();
  if (typeof holoTick === 'function') holoTick();
  if (TL.open) renderTimeline(false);
  const bh = $('bottom').offsetHeight + 18; if (Math.abs((V.bh || 0) - bh) > 4) { V.bh = bh; document.documentElement.style.setProperty('--bh', bh + 'px'); }
  if (V.banner && now > V.banner.until) { $('banner').className = ''; V.banner = null; }
}
function showBanner(title, sub, ms) {
  V.banner = { until: performance.now() + (ms || 4000) };
  $('banner').innerHTML = `<div class="bt">${esc(title)}</div>${sub ? `<div class="bs">${esc(sub)}</div>` : ''}`;
  $('banner').className = 'show';
}

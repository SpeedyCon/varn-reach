// ============================================================================
//  EXTRA UI — command-panel blocks for newer systems: the Jedi's whereabouts,
//  requests up and down the chain, merit, the air war and more.
// ============================================================================
function extraOrdersBlock() {
  let h = '';
  if (PL.jedi && PL.lvl === 0) h += jediBlock();
  if (typeof requestsBlock === 'function') h += requestsBlock();
  return h;
}
// ---- the Jedi between fights -----------------------------------------------------------
function jediBlock() {
  const st = PL.jediName ? jediStatus(PL.jediName) : null, hw = PL.side === REP ? 'Jedi' : 'Sith';
  if (!st) return `<div class="ph">${hw}</div><div class="small">${esc(PL.jediName || 'Your ' + hw)} is not on the field.</div>`;
  let h = `<div class="ph">${hw}</div>`;
  if (st.where === 'transit') h += `<div class="small">Riding to <b>${esc(W.battles[st.to] ? W.battles[st.to].name : 'the front')}</b> — arrives in ${fmtDur(st.eta)}. You'll be taken there.</div>`;
  else if (st.where === 'wounded') h += `<div class="small bad">Wounded and evacuated. Back on duty in ${fmtDur(st.back)}.</div>`;
  else if (st.bn.status === 'battle') h += `<div class="small">In the fight at <b>${esc(W.nodes[st.bn.nodeId].name)}</b> with the ${esc(st.bn.name)}.</div>`;
  else {
    const b = jediTargetBattle(st.bn.planetId, PL.side);
    h += `<div class="small">Between fights with the ${esc(st.bn.name)}${st.bn.nodeId ? ' at ' + esc(W.nodes[st.bn.nodeId].name) : ''}.</div>`;
    h += `<div class="acts">${btn('jedi-ride', b ? `${PL.side === REP ? 'Ride' : 'Fly'} to ${esc(b.name.replace('Battle of ', ''))}` : 'No fighting on this world', { dis: !b, title: PL.side === REP ? 'A gunship takes you to the battle that needs a Jedi most' : 'A transport takes you to the battle where the droids need you most' })}</div>`;
  }
  h += `<label class="small chk"><input type="checkbox" data-act="jedi-auto" ${PL.jediAutoRide ? 'checked' : ''}> Ride to the next fight automatically</label>`;
  return h;
}
function watchJedi() {
  if (!UI.started || PL.observer || !PL.jedi || PL.lvl !== 0) return;
  const bid = playerBattleId();
  if (bid && PL.jediBattle !== bid) {
    PL.jediBattle = bid;
    const hb = hotBattle();
    if (PL.jediFollow || !hb || V.scene !== 'iso') { PL.jediFollow = false; V.battleId = bid; gotoLevel(0, { battleId: bid }); toast(`${PL.jediName || 'Your hero'} joins the ${W.battles[bid].name}`); }
  }
  if (!bid) PL.jediBattle = null;
}
function handleExtraUiAct(act, d, el) {
  switch (act) {
    case 'jedi-ride': {
      const st = PL.jediName && jediStatus(PL.jediName);
      if (!st || st.where !== 'field') return true;
      const b = jediTargetBattle(st.bn.planetId, PL.side);
      if (b && rideToFront(st.g, b, 'your call')) { PL.jediFollow = true; toast(`Riding to ${b.name}`); }
      return true;
    }
    case 'jedi-auto': PL.jediAutoRide = el.checked; return true;
  }
  if (typeof handleRequestAct === 'function' && handleRequestAct(act, d, el)) return true;
  if (handleLogisticsAct(act, d)) return true;
  if (handleFrontAct(act, d)) return true;
  return false;
}

// ---- requests: up the chain, and from AI subordinates to you --------------------------
function requestsBlock() {
  if (PL.observer) return '';
  meritInit();
  const side = PL.side, L = W.reqs || [];
  let h = '';
  const inbox = L.filter(r => r.down && r.side === side && r.status === 'pending');
  if (inbox.length) {
    h += `<div class="ph">Requests to you</div>`;
    for (const r of inbox) h += `<div class="ord req"><div class="txt">${esc(r.text)}</div><div class="small">${fmtDur(Math.max(0, r.expire - W.t))} to answer</div><div class="acts">${btn('req-yes', 'Approve', { data: { id: r.id }, cls: 'on' })}${btn('req-no', 'Refuse', { data: { id: r.id } })}</div></div>`;
  }
  const kinds = Object.keys(REQ).filter(k => reqMine(k) && !(k === 'fleet5' && PL.lvl === 6 && PL.captain));
  if (kinds.length) {
    h += `<div class="ph">Ask ${topLvl() !== PL.lvl ? 'Sector Command and the fleet' : 'the ' + esc(RANK_AI[side][Math.min(8, PL.lvl + 1)])} <span class="small">merit ${Math.round(PL.merit)}</span></div><div class="acts">`;
    for (const k of kinds) {
      const K = REQ[k], pend = L.some(r => r.player && r.status === 'pending' && r.kind === k);
      h += btn('req', pend ? K.short + '…' : K.short, { data: { k }, dis: pend, title: `${K.tip} Costs ${K.merit} merit if approved.` });
    }
    h += `</div>`;
    const mine = L.filter(r => r.player && r.side === side).slice(-3).reverse();
    for (const r of mine) h += `<div class="small reqline ${r.status}">${esc(REQ[r.kind].short)}: <b>${r.status === 'pending' ? 'waiting for an answer' : r.status}</b>${r.why ? ' — ' + esc(r.why) : ''}</div>`;
  } else h += `<div class="small">Merit <b>${Math.round(PL.merit)}</b> — earned by good play in your role.</div>`;
  // the merit log: what earned (or cost) it lately
  const ML = (PL.meritLog || []).slice(0, UI.meritOpen ? 12 : 3);
  if (ML.length) {
    h += `<div class="small meritlog">${ML.map(m => `<span class="${m.n >= 0 ? 'up' : 'bad'}">${m.n >= 0 ? '+' : ''}${m.n}</span> ${esc(m.why)} <span class="dim">${fmtDate(m.t)}</span>`).join('<br>')}</div>`;
    if ((PL.meritLog || []).length > 3) h += `<div class="acts">${btn('merit-more', UI.meritOpen ? 'Fewer' : 'Merit history')}</div>`;
  }
  if (PL.lvl === 4) { const R = PL.rec; if (R) h += `<div class="small">Your record: ${R.won} battles won · ${R.lost} lost · ${R.taken} objectives taken · ${R.lostN} lost${genScore(R) >= 4 ? ' — <b class="up">reinforcements earned</b>' : genScore(R) <= -4 ? ' — <b class="bad">your command is in danger</b>' : ''}</div>`; }
  return h;
}
function handleRequestAct(act, d, el) {
  if (act === 'merit-more') { UI.meritOpen = !UI.meritOpen; uiDirty(); return true; }
  if (act === 'req') {
    const k = d.k, K = REQ[k];
    const hb = hotBattle();
    const send = arg => { const err = playerRequest(k, arg); if (err) toast(err); else toast(`${K.short}: request sent up the chain`); uiDirty(); };
    if ((K.target === 'map' || (K.target === 'node3' && PL.lvl <= 3)) && PL.lvl <= 3) {
      if (!hb || hb.id !== playerBattleId()) { toast('You need to be in your battle to pick a target'); return true; }
      startTargeting('req', K.short, (x, y) => send({ x, y, nodeId: hb.nodeId }));
      return true;
    }
    if (K.target === 'node3' && PL.lvl >= 4) {
      if (V.scene !== 'planet') { toast('Pick the target node on the theater or planet map'); return true; }
      V.mode = { type: 'node', label: K.short, onNode: n => send({ nodeId: n }) }; toast(`${K.short}: click the target node (Esc to cancel)`);
      return true;
    }
    send({});
    return true;
  }
  if (act === 'req-yes' || act === 'req-no') { answerDown(+d.id, act === 'req-yes'); return true; }
  return false;
}
function showCommandCard(title, html) {
  if (typeof showCard !== 'function') return;
  showCard(`<div class="cardh">${esc(title)}</div><div class="cardb">${html}</div><div class="cardbtns"><button class="act" data-act="card-close">Understood</button></div>`, 'brief', 20000);
}

// ---- logistics: engineers, scouts, the wounded, specialities and named veterans ---------------
function bnLogisticsBlock(bn, can) {
  let h = '';
  const sp = bnSpecs(bn);
  if (sp.length) h += `<div class="small">Known as: ${sp.map(k => `<b>${esc(SPEC[k])}</b>`).join(', ')} <span class="small">(+8% where it counts)</span></div>`;
  if (bn.nodeId && W.supplied && !bn.supplied && bn.status !== 'embarked') h += `<div class="small bad">CUT OFF — no supply line. ${bn.side === REP ? 'Ammunition and morale are running down.' : 'Power cells are running down.'}</div>`;
  if ((bn.wounded || 0) >= 1) h += `<div class="small">${bn.side === REP ? 'Wounded in the medical station' : 'Droids in the repair shop'}: <b>${Math.round(bn.wounded)}</b> — back while the battalion rests in supply.</div>`;
  if (bn.vets && bn.vets.length) {
    const top = bn.vets.slice().sort((a, b) => b.kills - a.kills).slice(0, 4);
    h += `<div class="small">Named veterans: ${top.map(v => `<b>${esc(v.nm)}</b> <span class="dim">${esc(VET_TRAITS[vetTrait(v)].name.toLowerCase())}</span> ${v.kills} kills${v.medals.length ? ` <span class="medals" title="${esc(v.medals.map(k => MEDALS[k]).join(', '))}">${medalGlyphs(v)}</span>` : ''}`).join(' · ')}${bn.vets.length > 4 ? ` +${bn.vets.length - 4}` : ''} · <button class="link" data-act="veterans">all veterans</button></div>`;
  }
  const T = bn.task;
  if (T) h += `<div class="small">${T.kind === 'recon' ? `Scouting ${esc(W.nodes[T.node].name)}` : ENG[T.kind].name + ' at ' + esc(W.nodes[T.node].name)}: ${bar(clamp((W.t - T.t0) / T.dur, 0, 1), '#7fb3d5')} ${fmtDur(Math.max(0, T.dur - (W.t - T.t0)))}</div>`;
  if (!can) return h;
  h += `<div class="ph">Engineers &amp; scouts</div><div class="acts">`;
  for (const k of ['dig', 'barricades', 'mines', 'aa']) {
    const err = engCan(bn, k);
    h += btn('eng', ENG[k].name + (ENG[k].cost ? ` (${ENG[k].cost} cr)` : ''), { data: { k, bn: bn.id }, dis: !!err || !!T, title: err || ENG[k].tip });
  }
  const scoutable = bn.nodeId ? neighbors(bn.nodeId).filter(m => W.nodes[m].owner !== bn.side) : [];
  h += btn('eng-scout', 'Scout…', { data: { bn: bn.id }, dis: !scoutable.length || !!T || bn.move || bn.status === 'battle', title: scoutable.length ? ENG.recon.tip + ' Then click the neighbouring node.' : 'No enemy position next to this battalion' });
  h += `</div>`;
  return h;
}
function nodeWorksBlock(n, side) {
  let h = '';
  if (n.owner === side) {
    const w = [];
    if (n.fortBonus > 0.01) w.push(`dug in +${pct(n.fortBonus)}`);
    if (n.fortDmg > 0.01) w.push(`<span class="bad">shell damage ${pct(n.fortDmg)}</span>`);
    if (n.aa) w.push(`${n.aa} anti-air`);
    if (n.mines && n.minesBy === side) w.push(`${n.mines} minefield${n.mines > 1 ? 's' : ''}`);
    if (n.barricades) w.push(`barricades ×${n.barricades}`);
    if (w.length) h += `<div class="small">Works: ${w.join(' · ')}</div>`;
  } else {
    const sc = n.scouted && n.scouted[side];
    if (sc && W.t - sc.t < DAY_LEN) h += `<div class="small">Scout report (${fmtDur(W.t - sc.t)} ago): ~<b>${sc.inf}</b> troops, garrison ${sc.gar}, fortification ${pct(sc.fort)}, anti-air ${sc.aa}${sc.mines ? ', <span class="bad">minefield</span>' : ''}.</div>`;
    else h += `<div class="small">${scoutedRecently(side, n.id) ? 'We have eyes on this position — no ambush waiting.' : 'Not scouted: attacking blind risks an ambush.'}</div>`;
  }
  return h;
}
function handleLogisticsAct(act, d) {
  if (act === 'eng') {
    const bn = W.battalions[+d.bn]; if (!bn) return true;
    sendOrder(PL.side, PL.lvl, `${bn.name}: ${ENG[d.k].name.toLowerCase()}`, () => { const err = startEngJob(bn, d.k); if (err) toast(err); }, { player: true });
    return true;
  }
  if (act === 'eng-scout') {
    const bn = W.battalions[+d.bn]; if (!bn) return true;
    V.mode = { type: 'node', label: 'Scout which position?', onNode: id => sendOrder(PL.side, PL.lvl, `${bn.name}: scout ${W.nodes[id].name}`, () => { const err = startEngJob(bn, 'recon', id); if (err) toast(err); }, { player: true }) };
    toast('Click the neighbouring enemy node to scout (Esc to cancel)');
    return true;
  }
  return false;
}

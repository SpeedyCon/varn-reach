// ============================================================================
//  POLITICS UI — L8: the Senate / Parliament, the war cabinet, intelligence.
// ============================================================================
const KEY_NODES = { tessaro: ['khar', 'ridge', 'array', 'foundry', 'ruun'], mirrin: ['mi_ellis', 'mi_bridge', 'mi_hydro', 'mi_kesh'], kelvarek: ['ke_elev', 'ke_citadel', 'ke_foundry', 'ke_array'] };

function sideL8() {
  const side = PL.observer ? (viewSide() || REP) : PL.side, can = canCommand(8), S = W.sides[side], P = S.pol;
  let h = `<div class="ph">${side === REP ? 'Office of the Chancellor' : 'Office of the Head of State'}</div>`;
  h += `<div class="small">${esc(S.goal.text)}</div>`;
  if (!P) return h;
  const tab = UI.polTab || 'senate';
  h += `<div class="tabs">${[['senate', side === REP ? 'Senate' : 'Parliament'], ['cabinet', 'War cabinet'], ['fronts', 'Fronts'], ['intel', 'Intelligence']].map(([v, l]) => `<button class="tab ${tab === v ? 'on' : ''}" data-act="pol-tab" data-v="${v}">${l}${v === 'senate' && (P.crisis || P.bill || P.reinf) ? ' <b class="dotw">●</b>' : ''}</button>`).join('')}</div>`;
  h += `<div class="kv"><span>${side === REP ? 'Approval' : 'Confidence'}</span><b>${Math.round(S.approval)}%</b></div>`;
  h += `<div class="kv" title="Earned over time (faster when approval is high). Spent on lobbying, policies, directives and replacing generals."><span>Political capital</span><b>${bar(P.cap / 100, '#ffd36b')} ${Math.floor(P.cap)}</b></div>`;
  if (tab === 'senate') h += polSenate(side, can);
  else if (tab === 'cabinet') h += polCabinet(side, can);
  else if (tab === 'fronts') h += polFronts(side, can);
  else h += polIntel(side, can);
  if (!can) h += readOnlyNote(8);
  return h;
}
function polSenate(side, can) {
  const S = W.sides[side], P = S.pol;
  let h = `<div class="ph">Blocs</div><table class="tbl blocs">`;
  BLOCS[side].forEach((bd, i) => {
    const b = P.blocs[i], arrow = b.mood > 0.6 ? '<b class="up">▲</b>' : b.mood < -0.6 ? '<b class="dn">▼</b>' : '';
    h += `<tr title="${esc(bd.wants)}"><td>${esc(bd.name)} <span class="small">${Math.round(bd.w * 100)}%</span></td><td>${bar(b.sup / 100, b.sup >= 50 ? '#7fc8ff' : '#ff8e7a')}</td><td>${Math.round(b.sup)}</td><td>${arrow}</td></tr>`;
  });
  h += `</table>`;
  // a crisis
  if (P.crisis) {
    const c = crisisTpl(side, P.crisis.id);
    h += `<div class="crisis"><div class="ph">Crisis — ${esc(c.name)} <span class="small">${fmtDur(Math.max(0, P.crisis.deadline - W.t))} to decide</span></div><div class="small">${esc(c.text)}</div>`;
    c.opts.forEach((o, i) => { h += can ? `<button class="act opt" data-act="pol-crisis" data-i="${i}"><b>${esc(o.l)}</b><span>${esc(o.d)}</span></button>` : `<div class="small">• ${esc(o.l)}: ${esc(o.d)}</div>`; });
    if (!can) h += `<div class="small">The AI will decide when time runs out.</div>`;
    else h += `<div class="small">No decision in time means: <b>${esc(c.opts[1].l)}</b>.</div>`;
    h += `</div>`;
  } else if (P.lastCrisis && W.t - P.lastCrisis.t < 300) h += `<div class="small">Last crisis: <b>${esc(P.lastCrisis.name)}</b> — ${esc(P.lastCrisis.choice)}.</div>`;
  // reinforcements: the generals asked, the house votes
  if (P.reinf) {
    const R = P.reinf, pr = reinfProjection(side);
    h += `<div class="bill reinf"><div class="ph">Reinforcements for ${esc(worldName(R.pid))} <span class="small">vote in ${fmtDur(Math.max(0, R.vote - W.t))}</span></div>`;
    h += `<div class="small">${R.n} battalion${R.n > 1 ? 's' : ''} requested — ${esc(R.why)}. Passing sends all of them; a narrow miss (over 42%) sends fewer, later; below that, nothing comes.${R.deny ? ' <b class="bad">Enemy agents are working against it.</b>' : ''}</div>`;
    h += `<div class="vote"><i style="width:${(pr.yes * 100).toFixed(0)}%"></i><u></u><span>${Math.round(pr.yes * 100)}% yes projected</span></div>`;
    h += `<div class="small">Government: <b>${R.gov === 'yes' ? 'backing it' : R.gov === 'no' ? 'opposing it' : 'no position yet'}</b>${R.speech ? ' · you addressed the house' : ''}</div>`;
    if (can) {
      h += `<div class="acts">${btn('pol-rf', 'Back it (8)', { data: { v: 'yes' }, cls: R.gov === 'yes' ? 'on' : '', dis: P.cap < 8 })}${btn('pol-rf', side === REP ? 'Address the Senate (15)' : 'Address the Council (15)', { data: { v: 'speech' }, dis: P.cap < 15 || R.speech, title: 'A speech for the troops: every bloc +10 points toward yes' })}${btn('pol-rf', 'Oppose (8)', { data: { v: 'no' }, cls: R.gov === 'no' ? 'on' : '', dis: P.cap < 8 })}</div>`;
      h += `<table class="tbl lobby">` + pr.per.map(x => `<tr><td>${esc(x.name)}</td><td>${bar(x.p, x.p >= 0.5 ? '#7fc8ff' : '#ff8e7a')}</td><td>${Math.round(x.p * 100)}%</td><td>${btn('pol-rf', 'Lobby (6)', { data: { v: 'lobby', b: x.id }, dis: P.cap < 6 })}</td></tr>`).join('') + `</table>`;
    }
    h += `</div>`;
  } else if (P.reinfHist && P.reinfHist.length) { const L = P.reinfHist[P.reinfHist.length - 1]; h += `<div class="small">Last reinforcement vote: ${L.n} battalion${L.n > 1 ? 's' : ''} for ${esc(worldName(L.pid))} — <b>${L.res}</b> (${L.pct}% yes), ${fmtAgo(W.t - L.t)}.</div>`; }
  // the bill on the floor
  if (P.bill) {
    const tpl = billTpl(side, P.bill.id), pr = billProjection(side);
    h += `<div class="bill"><div class="ph">On the floor — ${esc(tpl.name)} <span class="small">vote in ${fmtDur(Math.max(0, P.bill.vote - W.t))}</span></div>`;
    h += `<div class="small">${esc(tpl.desc)}${tpl.opp ? ' <b class="bad">(opposition bill)</b>' : ''}<br>If it passes: <b>${esc(tpl.yes)}</b></div>`;
    h += `<div class="vote"><i style="width:${(pr.yes * 100).toFixed(0)}%"></i><u></u><span>${Math.round(pr.yes * 100)}% yes projected</span></div>`;
    h += `<div class="small">Government position: <b>${P.bill.gov === 'yes' ? 'backing it' : P.bill.gov === 'no' ? 'opposing it' : 'none yet'}</b>${P.bill.amended ? ' · amended (smaller effect, easier to pass)' : ''}</div>`;
    if (can) {
      h += `<div class="acts">${btn('pol-bill', 'Back it (8)', { data: { v: 'yes' }, cls: P.bill.gov === 'yes' ? 'on' : '', dis: P.cap < 8, title: 'Blocs that like you lean toward yes. If it fails anyway: −4 approval.' })}${btn('pol-bill', 'Oppose (8)', { data: { v: 'no' }, cls: P.bill.gov === 'no' ? 'on' : '', dis: P.cap < 8, title: 'Blocs that like you lean toward no. If it passes anyway: −3 approval.' })}${btn('pol-bill', 'Amend (12)', { data: { v: 'amend' }, dis: P.cap < 12 || P.bill.amended, title: 'Water it down: smaller effect, and reluctant blocs come around.' })}</div>`;
      h += `<table class="tbl lobby">` + pr.per.map(x => `<tr><td>${esc(x.name)}</td><td>${bar(x.p, x.p >= 0.5 ? '#7fc8ff' : '#ff8e7a')}</td><td>${Math.round(x.p * 100)}%</td><td>${btn('pol-lobby', 'Lobby (6)', { data: { b: x.id }, dis: P.cap < 6, title: P.bill.gov === 'no' ? 'Push this bloc toward no' : 'Push this bloc toward yes' })}</td></tr>`).join('') + `</table>`;
    }
    h += `</div>`;
  } else {
    h += `<div class="small">${P.lastBill ? `Last vote: <b>${esc(P.lastBill.name)}</b> ${P.lastBill.passed ? 'passed' : 'failed'} (${P.lastBill.pct}% yes). ` : ''}Next bill in about ${fmtDur(Math.max(0, P.nextBill - W.t))}.</div>`;
  }
  // policies
  h += `<div class="ph">Policy</div><div class="acts col">` + POLICY[side].map(p => btn('policy', `${p.name}${S.cooldowns[p.id] ? ' (' + fmtDur(S.cooldowns[p.id]) + ')' : ''}`, { data: { v: p.id }, dis: !can || S.cooldowns[p.id] > 0 || (p.cost && S.credits < p.cost) || (p.capCost && P.cap < p.capCost), title: p.desc })).join('') + `</div>`;
  return h;
}
function polCabinet(side, can) {
  const S = W.sides[side], P = S.pol;
  let h = `<div class="ph">War budget</div><table class="tbl budget">`;
  for (const k of BUDGET_KEYS) {
    const v = P.budget[k];
    h += `<tr title="${esc(BUDGET_TIP[k])}"><td>${BUDGET_NAME[k]}</td><td>${bar(v / 0.6, '#7fc8ff')}</td><td>${Math.round(v * 100)}%</td><td>${can ? btn('pol-budget', '−', { data: { k, d: -0.05 }, dis: v <= 0.06 }) + btn('pol-budget', '+', { data: { k, d: 0.05 }, dis: v >= 0.59 }) : ''}</td></tr>`;
  }
  h += `</table><div class="small">Effects relative to the default split: fleet ×${budgetMul(side, 'fleet').toFixed(2)} · army ×${budgetMul(side, 'army').toFixed(2)} · income ×${(0.75 + 0.25 * P.budget.ind / BUDGET_DEF.ind).toFixed(2)} · intel +${(0.05 * P.budget.intel / BUDGET_DEF.intel * 60).toFixed(1)}/min</div>`;
  h += `<div class="ph">Share of the war budget sent to Varn Reach</div><div class="small"><b>${Math.round(S.focus * 100)}%</b>. The rest holds the other fronts, and ${side === REP ? 'the Senate' : 'the Council'} watches them.</div>${can ? `<input type="range" min="20" max="90" value="${Math.round(S.focus * 100)}" data-act="focus" class="range">` : ''}`;
  // directives
  h += `<div class="ph">Strategic directives <span class="small">10 capital each</span></div>`;
  const ds = P.directives;
  h += ds.length ? ds.map((d, i) => `<div class="small">• <b>${esc(d.text)}</b>${d.until ? ` (${fmtDur(d.until - W.t)} left)` : ''} ${can && !d.until ? btn('pol-dir-clear', '✕', { data: { i } }) : ''}</div>`).join('') : `<div class="small">None. The AI commanders follow the campaign plan.</div>`;
  if (can) {
    h += `<div class="small">Priority world (the fleets and the reserves go there):</div><div class="acts">${Object.keys(W.planets).map(p => btn('pol-dir', W.planets[p].name, { data: { kind: 'total', w: p }, dis: P.cap < 10 })).join('')}</div>`;
    const pw = W.planets[UI.dirWorld] ? UI.dirWorld : Object.keys(W.planets)[0];
    h += `<div class="small">Hold at all costs on <select data-act="pol-dirw">${Object.keys(W.planets).map(p => `<option value="${p}" ${p === pw ? 'selected' : ''}>${W.planets[p].name}</option>`).join('')}</select>:</div><div class="acts">${(KEY_NODES[pw] || W.planets[pw].nodes.slice().sort((a, b) => W.nodes[b].value - W.nodes[a].value).slice(0, 4)).map(id => btn('pol-dir', W.nodes[id].name, { data: { kind: 'hold', w: pw, n: id }, dis: P.cap < 10 })).join('')}${btn('pol-dir', `Spare the troops on ${W.planets[pw].name}`, { data: { kind: 'caution', w: pw }, dis: P.cap < 10, title: 'Attack only at overwhelming odds on this world.' })}</div>`;
  }
  // generals
  h += `<div class="ph">Planetary commanders <span class="small">replace: 15 capital + 100 credits</span></div>`;
  for (const pid of ['tessaro', 'mirrin', 'kelvarek']) {
    const c = P.cmds[pid];
    h += `<div class="cmdrow"><div><b>${esc(worldName(pid))}</b>: ${c ? esc(c.name) : '—'}</div><div>${c ? c.traits.map(t => `<span class="trait" title="${esc(TRAITS[t].desc)}">${TRAITS[t].name}</span>`).join('') : ''} ${can ? btn('pol-cmd-open', UI.cmdOpen === pid ? 'Cancel' : 'Replace', { data: { p: pid } }) : ''}</div></div>`;
    if (can && UI.cmdOpen === pid) {
      const free = P.pool.filter(x => !Object.values(P.cmds).includes(x));
      h += `<div class="cands">` + free.map(x => `<button class="act opt" data-act="pol-cmd" data-p="${pid}" data-id="${x.id}" ${P.cap < 15 || S.credits < 100 ? 'disabled' : ''}><b>${esc(x.name)}</b><span>${x.traits.map(t => TRAITS[t].name + ' — ' + TRAITS[t].desc).join(' ')}</span></button>`).join('') + `</div>`;
    }
  }
  return h;
}
function polIntel(side, can) {
  const S = W.sides[side], P = S.pol, foe = enemyOf(side);
  let h = `<div class="kv"><span>Intelligence</span><b>${bar(P.intel / 150, '#b39cff')} ${Math.floor(P.intel)}</b></div>`;
  h += `<div class="acts col">` + INTEL_OPS[side].map(o => can ? `<button class="act opt" data-act="pol-op" data-v="${o.id}" ${P.intel < o.cost ? 'disabled' : ''}><b>${esc(o.name)} (${o.cost})</b><span>${esc(o.desc)}</span></button>` : `<div class="small">• ${esc(o.name)} (${o.cost}): ${esc(o.desc)}</div>`).join('') + `</div>`;
  if (P.informant > W.t) h += `<div class="small">Informant reporting: ${fmtDur(P.informant - W.t)} left.</div>`;
  if (P.reveal > W.t) {
    h += `<div class="ph">Enemy plans <span class="small">${fmtDur(P.reveal - W.t)} left</span></div>`;
    const ph = curPhase();
    if (ph) h += `<div class="small"><b>Their objectives:</b> ${ph.obj[foe].map(o => esc(o.text)).join(' · ')}</div>`;
    const up = CAMPAIGN_EVENTS.filter(E => E.side === foe && eventPossible(E)).slice(0, 4);
    if (up.length) h += `<div class="small"><b>Could happen to them now:</b> ${up.map(E => `${esc(E.name)} (~${Math.round(E.odds * 100)}%/day)`).join(' · ')}</div>`;
    const FP = W.sides[foe].pol; if (FP.reinf) h += `<div class="small"><b>Their reinforcement vote:</b> ${FP.reinf.n} battalions for ${esc(worldName(FP.reinf.pid))}, ${Math.round(reinfProjection(foe).yes * 100)}% yes projected — vote in ${fmtDur(FP.reinf.vote - W.t)}.</div>`;
    const ops = [];
    for (const k in W.theaters) { const T = W.theaters[k]; for (const o of (T.ops && T.ops[foe]) || []) if (!o.dead) ops.push(`${W.nodes[o.target].name} (${o.phase})`); }
    h += `<div class="small"><b>Their operations:</b> ${ops.length ? ops.map(esc).join(' · ') : 'none right now'}</div>`;
  }
  if (P.ops.length) h += `<div class="ph">Operations</div>` + P.ops.slice(-5).reverse().map(o => `<div class="small">${fmtAgo(W.t - o.t)} · <b>${esc(o.name)}</b>: ${esc(o.res)}</div>`).join('');
  return h;
}
function botL8() {
  const side = PL.observer ? (viewSide() || REP) : PL.side, S = W.sides[side], can = canCommand(8);
  let h = `<div class="cols"><div><div class="ph">Production ${can ? `<label class="small chk"><input type="checkbox" data-act="autoprod" ${S.autoProd ? 'checked' : ''}> automatic</label>` : ''}</div><div class="prod">`;
  for (const p of PROD[side]) h += can ? btn('build', `<b>${esc(p.name)}</b><span>${p.cost} cr · ${p.time}s</span>`, { data: { v: p.id }, dis: S.credits < p.cost || S.queue.length >= 6, title: p.desc, cls: 'pb' }) : `<div class="pb ro"><b>${esc(p.name)}</b><span>${p.cost} cr · ${p.time}s</span></div>`;
  h += `</div><div class="small">Speed ×${prodSpeed(side).toFixed(2)}${side === CIS ? ' (foundries)' : ' (Kamino)'} · ${S.lines} lines · buffs: ${S.buffs.filter(b => b.until > W.t).map(b => esc(b.name)).join(', ') || 'none'}</div></div><div><div class="ph">Queue</div>`;
  if (!S.queue.length) h += `<div class="small">empty</div>`;
  S.queue.forEach((q, i) => { h += `<div class="qrow"><span>${esc(q.name)}</span>${bar(q.prog, i < S.lines ? '#7fc8ff' : '#556')}<span class="small">${i < S.lines ? fmtDur((1 - q.prog) * q.time / prodSpeed(side)) : 'waiting'}</span></div>`; });
  h += `</div><div><div class="ph">Other fronts</div>`;
  for (const f of W.galaxy.fronts) h += `<div class="qrow" data-act="fr-zoom" data-s="${f.id}" title="${esc(frontDesc(f, side))}"><span>${esc(f.name)} <span class="small">${f.planets.filter(p => p.owner === side).length}/${f.planets.length} worlds${f.planets.some(p => p.fight) ? ' · fighting' : ''}</span></span><i class="frontbar"><u style="width:${((f.b + 1) / 2 * 100).toFixed(0)}%"></u></i></div>`;
  h += `<div class="small">Lost so far: ${Math.round(S.stats.infLost)} ${side === REP ? 'clones' : 'droids'}, ${Math.round(S.stats.vehLost)} vehicles, ${S.stats.shipsLost} ships · battles won ${S.stats.battlesWon}, lost ${S.stats.battlesLost}</div></div>`;
  // approval trend
  const P = S.pol;
  if (P && P.history.length > 2) {
    const pts = P.history.slice(-60), w = 220, hgt = 48;
    const xs = i => (i / (pts.length - 1)) * w, ys = a => hgt - (clamp(a, 0, 100) / 100) * hgt;
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.a).toFixed(1)}`).join('');
    h += `<div><div class="ph">${side === REP ? 'Approval' : 'Confidence'} trend</div><svg width="${w}" height="${hgt + 2}" class="spark"><line x1="0" x2="${w}" y1="${ys(50)}" y2="${ys(50)}" stroke="rgba(255,255,255,.15)" stroke-dasharray="3 3"/><path d="${path}" fill="none" stroke="#7fc8ff" stroke-width="2"/>${pts.map((p, i) => p.bill ? `<circle cx="${xs(i)}" cy="${ys(p.a)}" r="3" fill="${p.passed ? '#8fe3a1' : '#ff8e7a'}"><title>${esc(p.bill)} ${p.passed ? 'passed' : 'failed'}</title></circle>` : '').join('')}</svg><div class="small">dots: votes (green passed, red failed)</div></div>`;
  }
  return h + `</div>`;
}
function handleExtraAct(act, d, el) {
  const side = PL.side;
  if (!act.startsWith('pol-')) return typeof handleFlowAct === 'function' ? handleFlowAct(act, d, el) : false;
  if (act === 'pol-tab') { UI.polTab = d.v; return true; }
  if (act === 'pol-dirw') { UI.dirWorld = el.value; return true; }
  if (act === 'pol-cmd-open') { UI.cmdOpen = UI.cmdOpen === d.p ? null : d.p; return true; }
  if (!canCommand(8)) { toast('Only the head of government can do that'); return true; }
  let err = null;
  switch (act) {
    case 'pol-bill': err = billAction(side, d.v); if (!err) toast(d.v === 'amend' ? 'Amendment tabled' : d.v === 'yes' ? 'The government backs the bill' : 'The government opposes the bill'); break;
    case 'pol-lobby': err = billAction(side, 'lobby', d.b); if (!err) toast('Lobbying…'); break;
    case 'pol-crisis': resolveCrisis(side, +d.i); toast('Decision made'); break;
    case 'pol-budget': shiftBudget(side, d.k, +d.d); break;
    case 'pol-dir': { const w = d.w, kind = d.kind; const text = kind === 'total' ? `Priority world: ${W.planets[w].name}` : kind === 'hold' ? `Hold ${W.nodes[d.n].name} at all costs` : `Spare the troops on ${W.planets[w].name}`; err = setDirective(side, { kind, world: w, node: d.n || null, text, t: W.t }); break; }
    case 'pol-dir-clear': W.sides[side].pol.directives.splice(+d.i, 1); toast('Directive withdrawn'); break;
    case 'pol-cmd': err = fireCmd(side, d.p, d.id); if (!err) { UI.cmdOpen = null; toast('New commander appointed'); } break;
    case 'pol-op': err = runIntelOp(side, d.v); if (!err) toast(W.sides[side].pol.ops.slice(-1)[0].res); break;
    case 'pol-rf': err = reinfAction(side, d.v, d.b); if (!err) toast(d.v === 'speech' ? 'You address the house on behalf of the troops' : d.v === 'lobby' ? 'Lobbying…' : d.v === 'yes' ? 'The government backs the request' : 'The government opposes the request'); break;
  }
  if (err) toast(err, 'bad');
  return true;
}

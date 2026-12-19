// ============================================================================
//  SPACE UI — the admiral's fleet panel, the captain's bridge, ship tooltips,
//  and what happens when the captain's ship is lost.
// ============================================================================

function pips(n, max) { let h = ''; for (let i = 0; i < max; i++) h += `<i class="pip ${i < n ? 'on' : ''}"></i>`; return `<span class="pips">${h}</span>`; }
function pctTxt(f) { return Math.round(clamp(f, 0, 1) * 100) + '%'; }

// ---- side panel at L6 ----
function sideL6() {
  if (PL.captain && !PL.observer) return sideCaptain();
  const side = viewSide() || REP, can = canCommand(6) && !PL.captain;
  const S = W.systems[V.sys], E = S.orbit.eng, P = W.planets[S.planetId];
  const mine = fleetsAt(V.sys, PL.observer ? side : PL.side);
  let h = `<div class="ph">Fleet command — ${esc(S.name)}</div>`;
  if (E) h += `<div class="kv ${E.phase === 'brawl' ? 'warn' : ''}"><span>Engagement</span><b>${PHASE_NAME[E.phase]} · ${fmtDur(W.t - E.t0)}</b></div>`;
  if (!mine.length) h += `<div class="small">No ${FAC[side].short} ships in orbit.</div>`;
  for (const f of mine) {
    h += `<div class="sub">${esc(f.name)}</div><div class="small">${f.ships.length} ships · ${Math.round(f.fighters)} fighter / ${Math.round(f.bombers || 0)} bomber sqns · ${f.troops.length} bn aboard<br>stance <b>${f.stance}</b> · formation <b>${f.mode === 'screen' ? 'screen' : f.mode === 'guns' ? 'under the guns' : 'line'}</b> · targets <b>${f.priority}</b>${f.jump ? ' · <b class="bad">JUMPING</b>' : ''}</div>`;
  }
  // a selected ship
  const sel = V.sel && V.sel.kind === 'ship' ? findShip(V.sel.id) : null;
  if (sel) h += shipCard(sel.s, sel.f, omniscient() || sel.f.side === side);
  if (!can || !mine.length) return h + readOnlyNote(6);
  const f = mine[0];
  h += `<div class="ph">Stance</div><div class="acts">` + ['engage', 'hold', 'withdraw'].map(s => btn('stance', { engage: 'Engage — close in', hold: 'Hold range', withdraw: 'Withdraw' }[s], { data: { v: s }, cls: f.stance === s ? 'on' : '', title: { engage: 'Close to broadside range. Brawlers (Recusant, Lucrehulk, Venator) do best up close.', hold: 'Keep the enemy at long range where long-range ships (Munificent, Arquitens) and bombers do the work. Out of reach of enemy ion cannons.', withdraw: 'Open the range and jump out after 15 s.' }[s] })).join('') + `</div>`;
  h += `<div class="ph">Target priority</div><div class="acts">` + ['capital', 'escorts', 'transports'].map(s => btn('prio', { capital: 'Capital ships', escorts: 'Escorts', transports: side === REP ? 'Control ship & transports' : 'Transports' }[s], { data: { v: s }, cls: f.priority === s ? 'on' : '' })).join('') + `</div>`;
  // mid-battle orders
  const foc = f.focus && findShip(f.focus);
  h += `<div class="ph">Battle orders</div>`;
  h += `<div class="small">Focus fire: <b>${foc ? esc(shipLabel(foc.s)) : 'none — fire spreads by priority'}</b>. Right-click an enemy ship to focus every gun on it.</div>`;
  h += `<div class="acts">`;
  if (sel && sel.f.side !== PL.side) h += btn('sp-focus', `Focus on ${esc(SHIP[sel.s.cls].short)}`, { data: { id: sel.s.id }, cls: 'on' });
  if (foc) h += btn('sp-focus', 'Clear focus', { data: { id: '' } });
  h += btn('sp-mode', 'Screen', { data: { v: 'screen' }, cls: f.mode === 'screen' ? 'on' : '', title: 'Escorts put themselves between the enemy and your transports' + (side === CIS ? ' and the droid control ship' : '') + ': those take half damage, escorts take 15% more and shoot 25% less.' });
  h += btn('sp-mode', 'Under the guns', { data: { v: 'guns' }, cls: f.mode === 'guns' ? 'on' : '', dis: !canGuns(f), title: canGuns(f) ? 'Pull back into low orbit under your ion cannon / defense platforms: −20% incoming, platforms fire harder, but you give up the high orbit (counts half toward orbital control).' : 'You hold no planetary defenses on this world.' });
  const cdS = Math.max(0, (f.cdStrike || 0) - W.t);
  h += btn('sp-strike', cdS ? `Bomber strike (${Math.ceil(cdS)}s)` : `Bomber strike (${Math.round(f.bombers || 0)})`, { dis: !E || cdS > 0 || (f.bombers || 0) < 0.5, title: 'Every bomber squadron makes a torpedo run on the focus target for 20 s: 2.5× damage, knocks out shields or hangar, but losses are heavy if enemy fighters are up.' });
  h += btn('sp-jump', 'Emergency jump', { cls: 'warn', dis: !!f.jump, title: '8 s spool. Ships with engines below 25% or ion-disabled are left behind. You take extra fire while spooling and lose squadrons that cannot get back aboard.' });
  h += `</div>`;
  if (P.playable) {
    const ok = canBombard(V.sys, PL.side);
    h += `<div class="ph">Orbital bombardment</div><div class="acts">` + (ok ? P.nodes.filter(id => W.nodes[id].owner !== PL.side || W.nodes[id].battleId).map(id => { const dome = shieldCovers(id, PL.side); return btn('bombard', W.nodes[id].name, { data: { n: id }, cls: 'warn', dis: !!dome, title: dome ? `Covered by the planetary shield at ${dome.name}` : 'Turbolasers: cracks forts, thins the garrison, knocks out anti-air and flattens cover before an assault' }) + (PL.side === REP && W.nodes[id].battleId ? btn('bombard-ion', 'ion', { data: { n: id }, dis: !!dome, title: 'Ion fire: the droids there shut down for over a minute' }) : ''); }).join('') : `<span class="small">${sideOrbit(V.sys, PL.side) >= 0.6 ? 'Recharging ' + fmtDur(W.systems[V.sys].orbit.cd[PL.side]) : 'Requires orbital superiority'}</span>`) + `</div>`;
  }
  return h;
}
function shipCard(s, f, own) {
  const S = SHIP[s.cls];
  let h = `<div class="ph">${esc(own ? S.name + ' ' + s.name : 'Enemy ' + S.name)}</div>`;
  const hf = own ? s.hull / s.maxHull : Math.round(s.hull / s.maxHull * 10) / 10;
  h += `<div class="kv"><span>Hull</span><b>${bar(hf)} ${pctTxt(hf)}${own ? '' : ' (est.)'}</b></div>`;
  h += `<div class="kv"><span>Shields</span><b>${bar(s.shield / Math.max(1, s.maxShield), '#7fd4ff')} ${pctTxt(s.shield / Math.max(1, s.maxShield))}</b></div>`;
  if (own) {
    h += `<div class="small">` + SUBSYS.filter(k => k !== 'hangar' || hasHangar(s)).map(k => `${SUB_SHORT[k]} ${pctTxt(s.sub[k])}${s.fire[k] ? ' <b class="bad">fire</b>' : ''}`).join(' · ') + (s.breach > 0.02 ? ' · <b class="bad">hull breach</b>' : '') + `</div>`;
    if (s.kills) h += `<div class="small">Kills this campaign: ${s.kills}</div>`;
  }
  if (ionized(s)) h += `<div class="small bad">Ion-disabled for ${Math.ceil(s.ionT - W.t)} s</div>`;
  return h;
}

// ---- the captain's bridge ----
function sideCaptain() {
  const c = captainShip();
  if (!c) return `<div class="ph">Ship Captain</div><div class="small">You have no ship right now. A new command is being arranged…</div>`;
  const s = c.s, f = c.f, S = SHIP[s.cls], X = SHIPX[s.cls];
  const sysId = f.loc.sys, E = sysId && W.systems[sysId].orbit.eng;
  const live = canCommand(6);
  let h = `<div class="ph">Bridge — ${esc(S.name)} ${esc(s.name)}</div>`;
  h += `<div class="small">${esc(f.name)} · crew ${Math.round(X.crew * s.crew).toLocaleString()} ${f.side === REP ? 'clones' : 'droids'} · kills ${s.kills || 0}</div>`;
  if (!sysId) { h += `<div class="kv"><span>Hyperspace</span><b>${esc(W.systems[f.loc.to] ? W.systems[f.loc.to].name : '?')} in ${fmtDur(Math.max(0, f.loc.t1 - W.t))}</b></div>`; return h; }
  if (!live) h += `<div class="note">Your ship is at ${esc(W.systems[sysId].name)}. ${btn('goto-ship', 'Go to your ship')}</div>`;
  h += `<div class="kv"><span>Hull</span><b>${bar(s.hull / s.maxHull)} ${pctTxt(s.hull / s.maxHull)}</b></div>`;
  h += `<div class="kv"><span>Shields</span><b>${bar(s.shield / s.maxShield, '#7fd4ff')} ${pctTxt(s.shield / s.maxShield)} <span class="small">cap ${pctTxt(shieldCap(s) / s.maxShield)}</span></b></div>`;
  if (ionized(s)) h += `<div class="kv warn"><span>ION</span><b>All systems offline ${Math.ceil(s.ionT - W.t)} s</b></div>`;
  if (E) h += `<div class="kv ${E.phase === 'brawl' ? 'warn' : ''}"><span>Engagement</span><b>${PHASE_NAME[E.phase]} · ${fmtDur(W.t - E.t0)}</b></div>`;
  else h += `<div class="kv"><span>Status</span><b>No contact — repair crews at work</b></div>`;
  if (!live) return h;
  // power
  h += `<div class="ph">Power <span class="small">6 units · each system 0–4</span></div><table class="tbl pw">`;
  for (const [k, nm, tip] of [['sh', 'Shields', 'Shield recharge and absorption'], ['wp', 'Weapons', 'Turbolaser damage (−30% at 0, +30% at 4)'], ['en', 'Engines', 'Speed, evasion, and how fast you can get away']]) {
    h += `<tr title="${tip}"><td>${nm}</td><td>${pips(s.pow[k], 4)}</td><td>${btn('cap-powd', '−', { data: { k }, dis: s.pow[k] <= 0 })}${btn('cap-pow', '+', { data: { k }, dis: s.pow[k] >= 4 })}</td></tr>`;
  }
  h += `</table><div class="acts">${[['Balanced', '2,2,2'], ['Batteries', '1,4,1'], ['Shields', '4,1,1'], ['Engines', '1,1,4']].map(([l, v]) => btn('cap-powset', l, { data: { v }, cls: [s.pow.sh, s.pow.wp, s.pow.en].join(',') === v ? 'on' : '' })).join('')}</div>`;
  // damage control
  const teams = s.dc.length;
  h += `<div class="ph">Damage control <span class="small">${teams} team${teams > 1 ? 's' : ''}</span></div><table class="tbl dc">`;
  const rows = SUBSYS.filter(k => k !== 'hangar' || hasHangar(s)).concat(s.breach > 0.02 || s.dc.includes('hull') ? ['hull'] : []);
  for (const k of rows) {
    const n = s.dc.filter(x => x === k).length, fire = s.fire[k];
    const val = k === 'hull' ? 1 - s.breach : s.sub[k];
    h += `<tr class="${fire || (k === 'hull' && s.breach > 0.02) ? 'hot' : ''}"><td>${SUB_SHORT[k]}</td><td>${bar(val)}</td><td>${k === 'hull' ? (s.breach > 0.02 ? '<b class="bad">breach</b>' : '') : fire ? `<b class="bad">fire ${pctTxt(fire)}</b>` : pctTxt(val)}</td><td>${'●'.repeat(n)}</td><td>${btn('cap-dc', '+', { data: { k }, title: 'Send a team here' })}${btn('cap-dcx', '−', { data: { k }, dis: !n, title: 'Pull a team off' })}</td></tr>`;
  }
  h += `</table><label class="chk"><input type="checkbox" data-act="cap-xo" ${PL.xoDC ? 'checked' : ''}> Let the XO run damage control</label>`;
  // maneuver
  h += `<div class="ph">Maneuver</div><div class="acts">` + [['line', 'Hold the line', 'Normal fire, normal exposure'], ['advance', 'Advance', '+15% damage dealt and taken'], ['fallback', 'Fall back', '−20% damage dealt and taken'], ['evasive', 'Evasive', 'Up to −40% incoming (needs engines and engine power), −40% outgoing']].map(([v, l, t]) => btn('cap-man', l, { data: { v }, cls: s.man === v ? 'on' : '', title: t })).join('') + `</div>`;
  // weapons
  const tg = s.tgt && findShip(s.tgt), fleetFoc = f.focus && findShip(f.focus);
  h += `<div class="ph">Weapons</div><div class="small">Target: <b>${tg ? esc(shipLabel(tg.s)) : fleetFoc ? 'fleet focus — ' + esc(shipLabel(fleetFoc.s)) : 'fire at will'}</b>${PL.fireAtWill === false ? ' · <b class="bad">HOLDING FIRE</b>' : ''}. Right-click an enemy ship to target it.</div><div class="acts">`;
  const sel = V.sel && V.sel.kind === 'ship' ? findShip(V.sel.id) : null;
  if (sel && sel.f.side !== f.side) h += btn('cap-tgt', `Target ${esc(SHIP[sel.s.cls].short)} ${esc(sel.s.name)}`, { data: { id: sel.s.id }, cls: 'on' });
  if (tg) h += btn('cap-tgt', 'Follow the fleet', { data: { id: '' } });
  h += btn('cap-hold', PL.fireAtWill === false ? 'Open fire' : 'Hold fire', { cls: PL.fireAtWill === false ? 'warn' : '' });
  h += `</div>`;
  // hangar
  if (hasHangar(s)) {
    const cdS = Math.max(0, (s.cdStrike || 0) - W.t), docked = (s.dockF || 0) + (s.dockB || 0) > 0.05;
    h += `<div class="ph">Hangar <span class="small">${SUB_SHORT.hangar} ${pctTxt(s.sub.hangar)}</span></div><div class="small">${docked ? `Docked and rearming: ${(s.dockF || 0).toFixed(1)} fighter, ${(s.dockB || 0).toFixed(1)} bomber sqns` : `Squadrons out with the fleet (${Math.round(f.fighters)} fighter, ${Math.round(f.bombers || 0)} bomber sqns in ${esc(f.name)})`}</div><div class="acts">`;
    h += docked ? btn('cap-launch', 'Launch') : btn('cap-recall', 'Recall to rearm', { title: 'Your squadrons come home and are rebuilt while docked. They stop fighting until you launch them.' });
    h += btn('cap-strike', cdS ? `Bomber run (${Math.ceil(cdS)}s)` : 'Bomber run on target', { dis: !E || cdS > 0 || s.sub.hangar < 0.3 || !(s.tgt || f.focus), title: 'Your own bombers make one concentrated torpedo run on your target.' });
    h += `</div>`;
  }
  // jump
  h += `<div class="ph">Helm</div><div class="acts">`;
  h += btn('cap-jump', 'Emergency jump', { cls: 'warn', dis: !!f.jump || s.sub.engines < 0.25 || ionized(s), title: 'Break formation and jump to the nearest friendly system (8 s spool). Needs engines above 25%.' });
  if (s.detached && fleetsAt(sysId, f.side).some(g => g !== f)) h += btn('cap-rejoin', 'Rejoin the fleet');
  if (!E && typeof startSkip === 'function') h += btn('skip-action', 'Skip to next engagement', { data: { v: 'space' } });
  h += `</div>`;
  // log
  const log = (W.capLog || []).slice(-7).reverse();
  if (log.length) h += `<div class="ph">Bridge log</div><div class="caplog">` + log.map(l => `<div class="${l.kind}"><span>${fmtAgo(W.t - l.t)}</span> ${esc(l.text)}</div>`).join('') + `</div>`;
  return h;
}

// ---- bottom panel at L6 ----
function botL6() {
  const view = orbitView(V.sys), side = viewSide() || REP, S = W.systems[V.sys], E = S.orbit.eng, P = W.planets[S.planetId];
  let h = `<div class="cols">`;
  for (const sd of SIDES) {
    const fl = view.fleets.filter(f => f.side === sd);
    h += `<div><div class="ph"><span class="dot ${sd}"></span>${FAC[sd].short} ships ${sd !== side && !omniscient() ? '(sensor estimate)' : ''}</div>`;
    if (!fl.length) h += `<div class="small">none</div>`;
    for (const f of fl) {
      const real = W.fleets[f.id];
      h += `<div class="small"><b>${esc(f.name)}</b> · ${Math.round(f.fighters)} fighter${real ? ` / ${Math.round(real.bombers || 0)} bomber` : ''} sqns${f.stance ? ' · ' + f.stance : ''}</div><div class="ships">`;
      h += f.ships.map(s => { const rs = real && real.ships.find(x => x.id === s.id); const fires = rs && (sd === side || omniscient()) ? Object.keys(rs.fire || {}).length : 0; return `<span class="ship ${PL.captain && s.id === PL.shipId ? 'mine' : ''}" title="${esc(SHIP[s.cls].name)}${rs && (sd === side || omniscient()) ? ' ' + esc(rs.name) : ''}">${SHIP[s.cls].short}${bar(s.hull)}${s.shield !== null && s.shield !== undefined ? `<span class="bar"><i style="width:${(s.shield * 100).toFixed(0)}%;background:#7fd4ff"></i></span>` : ''}${fires ? '<b class="bad">•</b>' : ''}</span>`; }).join('');
      h += `</div>`;
    }
    h += `</div>`;
  }
  // the battlefield: terrain, defenses, squadrons
  const T = SPACE_TERRAIN[V.sys];
  h += `<div><div class="ph">Battlespace</div>`;
  if (T) h += `<div class="small"><b>${esc(T.name)}</b> — ${esc(T.tip)}</div>`;
  const defs = (P.nodes || []).filter(id => ORBITAL_DEF[id]);
  for (const id of defs) { const n = W.nodes[id], k = ORBITAL_DEF[id]; const st = k === 'platform' && S.orbit.plat && S.orbit.plat[id] !== undefined ? ` · ${pctTxt(S.orbit.plat[id])}` : ''; h += `<div class="small"><span class="dot ${n.owner || ''}"></span>${esc(n.name)}: <b>${DEF_NAME[k]}</b>${st}${n.battleId ? ' · contested' : ''}</div>`; }
  if (E) h += `<div class="small">Squadrons lost: ${FAC.REP.short} ${E.ftrLost.REP.toFixed(1)} · ${FAC.CIS.short} ${E.ftrLost.CIS.toFixed(1)} · ion hits ${E.ion.REP}/${E.ion.CIS}</div>`;
  h += `</div>`;
  return h + `</div>`;
}

// ---- tooltips ----
function shipHover(id) {
  const r = findShip(id); if (!r) return '';
  const s = r.s, f = r.f, S = SHIP[s.cls], side = viewSide(), own = omniscient() || !side || f.side === side;
  let h = `<b>${esc(own ? S.name + ' ' + s.name : 'Enemy ' + S.name)}</b>${PL.captain && s.id === PL.shipId ? ' — your ship' : ''}<br>`;
  h += `hull ${pctTxt(own ? s.hull / s.maxHull : Math.round(s.hull / s.maxHull * 10) / 10)} · shields ${pctTxt(s.shield / Math.max(1, s.maxShield))}`;
  if (own) { const fires = Object.keys(s.fire); h += `<br>${SUBSYS.filter(k => s.sub[k] < 0.9 && (k !== 'hangar' || hasHangar(s))).map(k => SUB_SHORT[k] + ' ' + pctTxt(s.sub[k])).join(' · ') || 'all systems nominal'}${fires.length ? ' · fire in ' + fires.map(k => SUB_SHORT[k].toLowerCase()).join(', ') : ''}`; }
  if (ionized(s)) h += `<br>ion-disabled`;
  const X = SHIPX[s.cls];
  h += `<br><span class="small">${X.lr >= 0.8 ? 'long-range battery' : X.br >= 1.1 ? 'brawler — best up close' : 'all-round'}${S.fighters + X.bmb ? ' · carrier' : ''}${S.control ? ' · controls the droid starfighters' : ''}</span>`;
  if (!PL.observer && f.side !== PL.side && (canCommand(6) || PL.captain)) h += `<br><i>Right-click: ${PL.captain ? 'target' : 'focus fire'}</i>`;
  return h;
}

// ---- orders ----
function spaceTargetOrder(id) {
  const t = findShip(id); if (!t) return;
  if (PL.captain) { if (!canCommand(6)) { toast('Your ship is not here'); return; } captainSet('tgt', id); toast(`Target: ${shipLabel(t.s)}`); uiDirty(); return; }
  if (!canCommand(6)) { toast(`You command at ${myLvlText()}. The fleet here answers to ${commanderLabel(6)}.`); return; }
  for (const f of fleetsAt(V.sys, PL.side)) sendOrder(PL.side, 6, `${f.name}: focus fire on the enemy ${SHIP[t.s.cls].name}`, () => fleetOrder(f, 'focus', id), { player: true });
  toast(`Focus fire: enemy ${SHIP[t.s.cls].name}`);
}
function dcMove(s, to, away) {
  // move one damage-control team to (or away from) a station
  const imp = k => k === 'hull' ? (s.breach > 0.02 ? 3 : 0) : (s.fire[k] ? 3 + s.fire[k] : 1 - s.sub[k]);
  if (!away) {
    let i = s.dc.findIndex(k => k !== to && imp(k) <= 0.02);
    if (i < 0) { let lo = Infinity; s.dc.forEach((k, j) => { if (k !== to && imp(k) < lo) { lo = imp(k); i = j; } }); }
    if (i >= 0) s.dc[i] = to;
  } else {
    const i = s.dc.indexOf(to); if (i < 0) return;
    let best = null, hi = -1; for (const k of SUBSYS.concat(['hull'])) if (k !== to && (k !== 'hangar' || hasHangar(s)) && imp(k) > hi) { hi = imp(k); best = k; }
    s.dc[i] = best || 'shields';
  }
}
function handleSpaceAct(act, d, el) {
  const side = PL.side;
  const c = PL.captain ? captainShip() : null;
  switch (act) {
    case 'sp-focus': for (const f of fleetsAt(V.sys, side)) sendOrder(side, 6, d.id ? `${f.name}: focus fire` : `${f.name}: clear focus`, () => fleetOrder(f, 'focus', d.id ? +d.id : null), { player: true }); return true;
    case 'sp-mode': for (const f of fleetsAt(V.sys, side)) sendOrder(side, 6, `${f.name}: formation ${d.v}`, () => fleetOrder(f, 'mode', d.v), { player: true }); return true;
    case 'sp-strike': for (const f of fleetsAt(V.sys, side)) sendOrder(side, 6, `${f.name}: bomber strike`, () => { if (!fleetOrder(f, 'strike', f.focus)) toast('No bombers ready'); }, { player: true }); return true;
    case 'sp-jump': for (const f of fleetsAt(V.sys, side)) sendOrder(side, 6, `${f.name}: emergency jump`, () => fleetOrder(f, 'jump'), { player: true }); return true;
    case 'goto-ship': { const sid = shipSys(PL.shipId); if (sid) { V.sys = sid; V.planetId = W.systems[sid].planetId; gotoLevel(6); } return true; }
  }
  if (!act.startsWith('cap-')) return false;
  if (!c) { toast('You have no ship'); return true; }
  if (!canCommand(6)) { toast('Go to your ship first'); return true; }
  const s = c.s;
  switch (act) {
    case 'cap-pow': captainSet('pow', d.k); break;
    case 'cap-powd': { const P = s.pow; if (P[d.k] > 0) { const to = ['sh', 'wp', 'en'].filter(k => k !== d.k && P[k] < 4).sort((a, b) => P[a] - P[b])[0]; if (to) { P[d.k]--; P[to]++; } } break; }
    case 'cap-powset': captainSet('powset', d.v.split(',').map(Number)); break;
    case 'cap-dc': dcMove(s, d.k, false); break;
    case 'cap-dcx': dcMove(s, d.k, true); break;
    case 'cap-xo': PL.xoDC = el.checked; toast(PL.xoDC ? 'The XO runs damage control' : 'You run damage control'); break;
    case 'cap-man': captainSet('man', d.v); break;
    case 'cap-tgt': captainSet('tgt', d.id ? +d.id : null); break;
    case 'cap-hold': captainSet('hold-fire'); toast(PL.fireAtWill === false ? 'Holding fire' : 'Weapons free'); break;
    case 'cap-recall': captainSet('recall'); break;
    case 'cap-launch': captainSet('launch'); break;
    case 'cap-strike': if (!captainSet('strike')) toast('Bombers not ready'); break;
    case 'cap-jump': if (captainSet('jump')) toast('Emergency jump — 8 s'); break;
    case 'cap-rejoin': if (!captainSet('rejoin')) toast('No fleet to rejoin here'); break;
  }
  return true;
}

// ---- the captain's ship: follow it, and a new command if it is lost ----
function onCaptainShipLost(s, f, sys) {
  W.capStats = W.capStats || { lost: 0, ships: [] };
  W.capStats.lost++; W.capStats.ships.push({ name: shipLabel(s), kills: s.kills || 0, t: W.t, sys: sys.name });
  captainLog(`ABANDON SHIP! ${shipLabel(s)} is lost over ${sys.name}. The crew takes to the escape pods.`, 'bad');
  PL.shipId = null; PL.lostT = W.t;
  if (typeof showBanner === 'function') showBanner(`${s.name} is lost`, `Your ship went down over ${sys.name} after ${s.kills || 0} kill${s.kills === 1 ? '' : 's'}. The escape pods got clear. A new command is being arranged…`, 6000);
}
function watchCaptain() {
  if (!PL.captain || PL.observer || !PL.started) return;
  if (!PL.shipId) {
    if (W.t - (PL.lostT || 0) > 5) {
      const c = captainPick(PL.side, PL.sysId);
      if (c) { PL.shipId = c.s.id; PL.fireAtWill = true; captainLog(`New command: ${SHIP[c.s.cls].name} ${c.s.name}, ${c.f.name}.`, 'good'); toast(`New command: ${shipLabel(c.s)}`); if (c.f.loc.sys) { PL.sysId = c.f.loc.sys; PL.planetId = W.systems[c.f.loc.sys].planetId; if (V.level === 6) { V.sys = PL.sysId; V.planetId = PL.planetId; } } }
    }
    return;
  }
  const sid = shipSys(PL.shipId);
  if (sid && sid !== PL.sysId) {
    const was = PL.sysId; PL.sysId = sid; PL.planetId = W.systems[sid].planetId;
    if (V.level === 6 && V.sys === was) { V.sys = sid; V.planetId = PL.planetId; toast(`Your ship arrives at ${W.systems[sid].name}`); }
  }
}

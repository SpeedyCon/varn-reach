// ============================================================================
//  30_laststand.js — Last Stand: one Republic battalion dug in at a fortified post, and droid waves that keep
//  coming, each bigger than the last (tanks from wave 4, a Dark Acolyte every fifth wave). Between waves a supply
//  drop: the wounded patched up, fresh troopers, smoke and grenades. Hold as many waves as you can; the best
//  score is kept in this browser. The rest of the war stands still while you fight.
// ============================================================================
const LS = { on: false };
function lsBest() { try { return JSON.parse(localStorage.getItem('vr_last') || 'null') || { score: 0, wave: 0 }; } catch (e) { return { score: 0, wave: 0 }; } }
function lsSaveBest(score, wave) { const B = lsBest(); if (score > B.score) { try { localStorage.setItem('vr_last', JSON.stringify({ score, wave, t: Date.now() })); } catch (e) { /* ignore */ } return true; } return false; }
function lastStandHTML() {
  const B = lsBest();
  return `<div class="robs lsrow"><div><b>Last Stand</b> — hold a fortified post against endless droid waves, each bigger than the last. Supply drops between waves. ${B.score ? `Your best: <b>${B.score.toLocaleString()}</b> (wave ${B.wave}).` : 'No record yet.'}</div>
    <div class="acts">${LS.on ? '<button class="act" data-act="ls-menu">Leave this Last Stand</button>' : ''}${[[0, 'As a trooper'], [1, 'As a squad leader'], [2, 'As a captain'], [3, 'As the commander']].map(([l, t]) => `<button class="act" data-act="ls-start" data-lvl="${l}" title="Level ${l}">${t}</button>`).join('')}</div></div>`;
}
async function startLastStand(lvl) {
  // a campaign in progress is saved first (Continue on the start screen brings it back)
  if (UI.started && PL.started && W.mode !== 'last' && typeof doAutosave === 'function' && !(W.campaign && W.campaign.verdict)) {
    try { AUTO.busy = false; await doAutosave(); toast('Your campaign is saved: Continue on the start screen brings it back'); } catch (e) { /* ignore */ }
  }
  const seed = (Math.random() * 1e9) | 0;
  createWorld(seed);
  W.mode = 'last';
  // the war outside stands still: no other battles, nobody else on this world
  for (const b of Object.values(W.battles)) { b.status = 'over'; b.hot = false; b.tac = null; const n = W.nodes[b.nodeId]; if (n) n.battleId = null; }
  W.hotBattleId = null;
  const pid = 'tessaro', P = W.planets[pid];
  const node = P.nodes.map(id => W.nodes[id]).find(n => n.type === 'fort') || P.nodes.map(id => W.nodes[id]).find(n => n.owner === REP) || W.nodes[P.nodes[0]];
  for (const bn of Object.values(W.battalions)) { bn.destroyed = true; bn.nodeId = null; bn.status = 'idle'; }
  node.owner = REP; node.barricades = 3; node.mines = 2; node.minesBy = REP; node.aa = 1;
  const rep = mkBattalion(REP, 'Varn Guard', pid, node.id, 1);
  rep.nodeId = node.id; rep.status = 'idle';
  // a garrison, not an army: two rifle companies, a few walkers and a Jedi
  rep.companies = rep.companies.filter(c => c.name === 'A Company' || c.name === 'B Company' || c.armor);
  const arm = rep.companies.find(c => c.armor); if (arm) arm.groups = arm.groups.filter(g => g.kind === 'atte_plt' || g.kind === 'atrt_sec');
  assignJedi(rep);
  const cis = lsWaveBattalion(1, pid, node.id);
  const b = startBattle(node.id, CIS, { noAmbush: true, lanes: [0.6, 0.6, 0.6] });
  b.name = 'Last Stand at ' + node.name; b.surprise = null; b.infil = false; b.infilDone = true;
  LS.on = true; LS.bid = b.id; LS.pid = pid; LS.nodeId = node.id; LS.wave = 1; LS.state = 'fight'; LS.waveT = 0; LS.breakEnd = 0; LS.over = false;
  LS.spawned = 0; LS.kills0 = 0; LS.t0 = 0; LS.lvl = lvl; LS.bnIds = [cis.id]; LS.repId = rep.id;
  // the player's place in it
  PL.cls = lvl === 0 ? (UI.pick && UI.pick.cls) || null : null;
  assignRole(REP, lvl, pid, false);
  PL.started = true; PL.delegate = false;
  if (typeof setDifficulty === 'function') setDifficulty(UI.diff || 'veteran', REP);
  heatBattle(b);
  LS.spawned = lsCisCount(b.tac);
  $('roles').classList.add('hidden');
  UI.started = true;
  V.battleId = b.id; V.coId = null; V.grpId = null; V.sel = null; V.multi = [];
  gotoLevel(lvl, {});
  setSpeed(0);
  showBanner(`Last Stand at ${node.name}`, 'Hold the line. The droids come in waves. Press Space to begin.', 7000);
  lsBar(true);
  uiDirty();
}
// a wave: B1 platoons from the start, then B2s, droidekas, marksmen, commandos, tanks; a Dark Acolyte every fifth
function lsWaveBattalion(n, pid, nodeId) {
  const bn = mkBattalion(CIS, `Wave ${n}`, pid, nodeId, 1);
  bn.companies = [];
  const frac = Math.min(1, 0.6 + 0.08 * n);
  const nB1 = Math.min(15, 1 + Math.round(n * 1.6)), nB2 = Math.min(8, Math.floor(n * 0.7)), nDk = n >= 3 ? Math.min(5, Math.floor((n - 1) / 2)) : 0;
  const kinds = [[], [], []];
  for (let i = 0; i < nB1; i++) kinds[i % 3].push('b1_platoon');
  for (let i = 0; i < nB2; i++) kinds[(i + 1) % 3].push('b2_squad');
  for (let i = 0; i < nDk; i++) kinds[(i + 2) % 3].push('dk_squad');
  if (n >= 3) kinds[0].push('marksman_team');
  if (n >= 4) kinds[2].push('bx_squad');
  kinds.forEach((ks, i) => { if (ks.length) { const co = mkCompany(CIS, bn, `Company ${i + 1}`, ks, false, frac); co.lane = i; bn.companies.push(co); } });
  if (n >= 4) { const arm = ['aat_plt']; if (n >= 6) arm.push('spider_sec'); if (n >= 7) arm.push('hailfire_sec'); if (n >= 9) arm.push('og9_sec'); bn.companies.push(mkCompany(CIS, bn, 'Armor', arm, true, frac)); }
  if (n % 5 === 0) assignAcolyte(bn);
  bn.nodeId = nodeId; bn.arty = n >= 3 ? 2 : 0; bn.gunships = 0;
  return bn;
}
function lsCisCount(tac) { let n = 0; for (const u of tac.units) if (u.side === CIS && u.st === ST_ALIVE && !u.T.struct) n++; return n; }
function lsRepCount(tac) { let n = 0; for (const u of tac.units) if (u.side === REP && u.st === ST_ALIVE && u.T.inf) n++; return n; }
function lsScore(b) { return Math.round((b.losses.CIS || 0) * 10 + (LS.wave - 1) * LS.wave * 250 + (b.tac ? b.tac.t : 0) * 2); }
// every step of the battle (called from tacticalStep)
function lastStandTick(tac, dt) {
  if (!LS.on || LS.over || tac.b.id !== LS.bid) return;
  const b = tac.b;
  const cis = lsCisCount(tac);
  if (LS.state === 'fight') {
    LS.waveT += dt;
    const waiting = tac.groups && [...tac.groups.values()].some(g => g.side === CIS && g.offmap && g.members.some(u => u.st === ST_GONE));
    if ((cis <= Math.max(3, LS.spawned * 0.08) && !waiting) || LS.waveT > 240) lsWaveCleared(tac);
  } else if (LS.state === 'break' && tac.t >= LS.breakEnd) lsNextWave(tac);
  // the end: every objective lost, or almost nobody left
  const held = tac.objs.filter(o => o.kind === 'cp' && o.owner === REP).length;
  if (held === 0 || lsRepCount(tac) < 6) lsGameOver(tac, held === 0 ? 'The droids overran every position.' : 'Your battalion has been wiped out.');
}
function lsWaveCleared(tac) {
  (LS.log || (LS.log = [])).push({ wave: LS.wave, t: Math.round(tac.t), dur: Math.round(LS.waveT), left: lsCisCount(tac), spawned: LS.spawned, rep: lsRepCount(tac) });
  LS.state = 'break'; LS.breakEnd = tac.t + 25;
  // the supply drop: the wounded patched up, fresh troopers for the thinned squads, smoke, grenades, a mortar pit rebuilt
  let fresh = 0;
  for (const tg of tac.groups.values()) {
    if (tg.side !== REP || tg.offmap) continue;
    const K = GK[tg.kind];
    for (const u of tg.members) if (u.st === ST_ALIVE) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.5); u.mor = Math.min(95, u.mor + 25); u.sup = 0; }
    if (K.veh || K.hero || !K.list) continue;
    const alive = tg.members.filter(u => u.st === ST_ALIVE), want = Math.round(K.size * TAC_SCALE);
    const add = Math.min(3, Math.max(0, Math.round(want * 0.75) - alive.length));
    const c = alive.length ? { x: sumOf(alive, u => u.x) / alive.length, y: sumOf(alive, u => u.y) / alive.length } : tg.rally;
    for (let i = 0; i < add && c; i++) {
      const k = K.list[Math.min(K.list.length - 1, 1 + ((rand() * 6) | 0))], p = findOpenTile(tac.map, c.x + gauss() * 1.5, c.y + 2 + gauss());
      const u = spawnUnit(tac, k, REP, tg, p[0], p[1]); u.ft = i % (K.fts || 1); u.mor = 80; tg.members.push(u); fresh++;
    }
    tg.ag.strength = Math.min(tg.ag.max, tg.ag.strength + add * (tg.scale || 1));
    if (tg.smoke !== undefined) tg.smoke = Math.max(tg.smoke, SMOKE_KITS[tg.kind] || 0);
  }
  PLC.grenades = Math.max(PLC.grenades, 2); PLC.charges = Math.max(PLC.charges || 0, 1);
  if (tac.mortars && !mortarsOf(tac, REP).length && tac.mortars.some(m => m.side === REP)) { const m = tac.mortars.find(x => x.side === REP); m.st = ST_ALIVE; m.hp = m.maxHp; if (!tac.units.includes(m)) tac.units.push(m); }
  rebuildCells(tac);
  const msg = `Wave ${LS.wave} beaten! Supply drop: the wounded patched up${fresh ? `, ${fresh} fresh trooper${fresh === 1 ? '' : 's'}` : ''}, smoke and grenades. Next wave in 25 seconds.`;
  logEvent(REP, 2, msg, { ceil: 8, kind: 'good' });
  if (typeof showBanner === 'function') showBanner(`Wave ${LS.wave} beaten`, msg.replace(/^Wave \d+ beaten! /, ''), 5000);
  addBoom(tac, laneCX(1), uToY(0.3), 1.5, 'heal');
}
function lsNextWave(tac) {
  LS.wave++; LS.state = 'fight'; LS.waveT = 0;
  const b = tac.b, bn = lsWaveBattalion(LS.wave, LS.pid, LS.nodeId);
  LS.bnIds.push(bn.id);
  joinBattle(b, bn);   // (a battle being fought brings the newcomers straight onto the field)
  rebuildCells(tac);
  LS.spawned = lsCisCount(tac);
  const what = [LS.wave >= 4 ? 'tanks' : '', LS.wave % 5 === 0 ? 'a Sith' : '', LS.wave >= 3 ? 'droidekas' : ''].filter(Boolean);
  logEvent(REP, 2, `Wave ${LS.wave} incoming: ${LS.spawned} droids${what.length ? ', with ' + what.join(' and ') : ''}.`, { ceil: 8, kind: 'bad' });
  if (typeof showBanner === 'function') showBanner(`Wave ${LS.wave}`, `${LS.spawned} droids${what.length ? ', with ' + what.join(' and ') : ''}.`, 3500);
}
function lsGameOver(tac, why) {
  LS.over = true;
  const b = tac.b, score = lsScore(b), record = lsSaveBest(score, LS.wave), B = lsBest();
  setSpeed(0);
  let el = document.getElementById('lsover');
  if (!el) { el = document.createElement('div'); el.id = 'lsover'; el.className = 'overlay'; document.body.appendChild(el); }
  el.innerHTML = `<div class="hbox lsbox"><h2>The line has fallen</h2><p>${esc(why)}</p>
    <div class="lsstats"><div><b>${LS.wave - 1}</b><span>waves beaten</span></div><div><b>${Math.round(b.losses.CIS || 0)}</b><span>droids destroyed</span></div><div><b>${fmtDur(tac.t)}</b><span>held</span></div><div><b>${score.toLocaleString()}</b><span>score${record ? ' · new best!' : ''}</span></div></div>
    <p class="small">${record ? 'A new record for this browser.' : `Your best: ${B.score.toLocaleString()} (wave ${B.wave}).`}</p>
    <div class="acts"><button class="act" data-act="ls-again">Try again</button><button class="act" data-act="ls-menu">Back to the start screen</button></div></div>`;
}
function lsQuit() {
  LS.on = false; LS.over = false;
  const el = document.getElementById('lsover'); if (el) el.remove();
  lsBar(false);
  createWorld(1977); W.mode = null;
  UI.started = false; PL.started = false;
  V.scene = 'planet'; V.planetId = 'tessaro'; V.battleId = null; V.level = 5;
  for (let i = 0; i < 4; i++) simAdvance(STRAT_DT);
  openRoles();
}
// the bar across the top while it lasts
function lsBar(on) {
  let el = document.getElementById('lsbar');
  if (!on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'lsbar'; document.body.appendChild(el); }
  lsBarUpdate();
}
function lsBarUpdate() {
  const el = document.getElementById('lsbar'); if (!el || !LS.on) return;
  const b = W.battles[LS.bid], tac = b && b.tac; if (!tac) return;
  const cis = lsCisCount(tac), B = lsBest();
  const mid = LS.state === 'break' ? `<b class="good">Wave ${LS.wave} beaten</b> · next wave in ${Math.max(0, Math.ceil(LS.breakEnd - tac.t))} s` : `<b>Wave ${LS.wave}</b> · ${cis} droid${cis === 1 ? '' : 's'} left`;
  el.innerHTML = `<span class="lst">LAST STAND</span> ${mid} · ${tac.objs.filter(o => o.kind === 'cp' && o.owner === REP).length}/9 positions held · score <b>${lsScore(b).toLocaleString()}</b>${B.score ? ` · best ${B.score.toLocaleString()}` : ''}`;
}

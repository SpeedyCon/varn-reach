// ============================================================================
//  THE WIDER WAR — UI: the other fronts on the star map (zoom in to see their
//  worlds, fleets and battles), their sector-level panels, the war cabinet's
//  front priorities, and redeploying fleets between sectors.
// ============================================================================
function frontPlGal(F, p) { return { x: F.x * 1000 + (p.x - 500) * 0.05, y: F.y * 1000 + (p.y - 300) * 0.05 }; }
function nearestSector(gx, gy) {
  let best = 'varn', bd = Math.hypot(gx - W.galaxy.sectorPos.x * 1000, gy - W.galaxy.sectorPos.y * 1000);
  for (const F of W.galaxy.fronts || []) { const d = Math.hypot(gx - F.x * 1000, gy - F.y * 1000); if (d < bd) { bd = d; best = F.id; } }
  return best;
}
function updateSecView() {
  if (V.scene !== 'star' || V.level >= 8) { if (V.level <= 6) SECVIEW.id = activeSec(); return; }
  SECVIEW.id = nearestSector(V.cam.star.x, V.cam.star.y);
}
function curFront() { return SECVIEW.id !== activeSec() ? frontById(SECVIEW.id) : null; }
// after the detailed war has moved to another sector: point the camera at that sector's worlds
function fixViewAfterSwap() {
  if (!W.planets[V.planetId]) { V.planetId = Object.keys(W.planets)[0]; V.sys = W.planets[V.planetId].systemId; V.theater = W.planets[V.planetId].theaters[0]; }
  if (!W.systems[V.sys]) V.sys = W.planets[V.planetId].systemId;
  if (!W.theaters[V.theater]) V.theater = W.planets[V.planetId].theaters[0];
  if (V.battleId && !W.battles[V.battleId]) V.battleId = null;
  if (V.sel && V.sel.kind !== 'fpl' && V.sel.kind !== 'ffleet') V.sel = null;
  V.multi = []; V.rideId = null; V.coId = null; V.grpId = null;
  if (V.scene === 'iso' && !hotBattle()) gotoLevel(5, { planet: V.planetId });
  if (V.level <= 6) SECVIEW.id = activeSec();
  if (typeof FLOW !== 'undefined' && FLOW.track && FLOW.track.battleId && !W.battles[FLOW.track.battleId]) FLOW.track = null;
  uiDirty();
}
// switch the detailed war to another sector (observers and heads of state can look anywhere; everyone else picks a role there)
function enterSectorView(id) {
  if (!id || id === activeSec()) return true;
  const own = !PL.observer && PL.lvl < 8 && id === (PL.sector || 'varn');
  if (!PL.observer && PL.lvl < 8 && !own) { toast(`You command in the ${sectorName(PL.sector || activeSec())}. To fight in the ${sectorName(id)}, pick a role there (role menu, top right).`); return false; }
  activateSector(id);
  if (own) { V.planetId = PL.planetId && W.planets[PL.planetId] ? PL.planetId : Object.keys(W.planets)[0]; V.sys = W.planets[V.planetId].systemId; uiDirty(); return true; }
  V.planetId = Object.keys(W.planets)[0]; V.sys = W.planets[V.planetId].systemId; V.theater = W.planets[V.planetId].theaters[0]; V.battleId = null; V.sel = null;
  PL.planetId = V.planetId; PL.sysId = V.sys; PL.theaterId = V.theater; PL.sector = id;
  toast(`Now looking at the ${sectorName(id)}`);
  uiDirty();
  return true;
}
// (orders from this summary panel only for a sector still on the sector model; a sector fought in detail is commanded from inside it)
function frontCommand(F) { return !!F && !PL.observer && !PL.delegate && PL.lvl === 7 && PL.sector === F.id && !(typeof secLive === 'function' && secLive(F.id)); }
function headOfState() { return !PL.observer && !PL.delegate && PL.lvl === 8; }
// what a side knows of the enemy on a front: exact where it has a presence, nothing elsewhere
function frontSees(F, side, p) { if (!side) return true; return p.owner === side || p.g[side] >= 1 || orbitPow(F, p.id, side) > 0; }
function estTroops(n) { return n < 1 ? 0 : Math.max(50, Math.round(n / 50) * 50); }

// ---- the star map ----------------------------------------------------------------------
function renderFrontsStar(ctx, s, gf, L, side) {
  const detail = clamp((s / gf - 4) / 8, 0, 1), now = performance.now();
  for (const F of coarseRecs()) {
    if (!F.planets) continue;
    const [fx, fy] = starToScreen(F.x * 1000, F.y * 1000);
    if (fx < -400 || fy < -400 || fx > V.cw + 400 || fy > V.ch + 400) continue;
    if (detail < 0.2) {
      // galactic level: the front's name, its balance, and its worlds as dots
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(fx - 38, fy + 14, 76, 6);
      ctx.fillStyle = FAC.CIS.col; ctx.fillRect(fx - 38, fy + 14, 76, 6);
      ctx.fillStyle = FAC.REP.col; ctx.fillRect(fx - 38, fy + 14, 76 * clamp((F.b + 1) / 2, 0, 1), 6);
      for (const p of F.planets) {
        const g = frontPlGal(F, p), [px, py] = starToScreen(g.x, g.y);
        ctx.fillStyle = p.owner === REP ? FAC.REP.col : FAC.CIS.col; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, TAU); ctx.fill();
        if (p.fight) { ctx.strokeStyle = `rgba(255,200,90,${0.5 + 0.5 * Math.sin(now / 250)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, TAU); ctx.stroke(); }
      }
      const isSel = V.sel && V.sel.kind === 'fsec' && V.sel.id === F.id;
      textOutlined(ctx, F.name, fx, fy - 16, { font: `600 12px ${FONT_C}`, color: isSel ? '#ffe3a6' : '#d8e2ee' });
      const fights = F.planets.filter(p => p.fight).length;
      if (fights) textOutlined(ctx, `${fights} ground battle${fights > 1 ? 's' : ''}`, fx, fy + 32, { font: `500 10px ${FONT_C}`, color: '#ffcf7a' });
      V.picks.push({ kind: 'fsec', id: F.id, x: fx, y: fy, r: 42 });
      continue;
    }
    // sector level: worlds, lanes, fleets, battles
    ctx.save(); ctx.globalAlpha = 0.25 + detail * 0.75;
    for (const l of F.lanes) {
      const a = frontPlGal(F, fPlanet(F, l.a)), b = frontPlGal(F, fPlanet(F, l.b)), [ax, ay] = starToScreen(a.x, a.y), [bx, by] = starToScreen(b.x, b.y);
      ctx.strokeStyle = 'rgba(140,200,255,0.22)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,225,255,0.6)'; ctx.lineWidth = 1.3; ctx.setLineDash([2, 8]); ctx.lineDashOffset = -(now / 40) % 10; ctx.stroke(); ctx.setLineDash([]);
      if (detail > 0.5) textOutlined(ctx, `${l.dur}s jump`, (ax + bx) / 2, (ay + by) / 2 - 8, { font: `500 11px ${FONT_C}`, color: '#9fb4c8', lw: 2 });
    }
    ctx.restore();
    textOutlined(ctx, F.name.toUpperCase(), fx, fy - 26 * s - 26, { font: `700 ${clamp(12 + detail * 4, 12, 16)}px ${FONT_C}`, color: '#ffe3a6' });
    for (const p of F.planets) {
      const g = frontPlGal(F, p), [sx, sy] = starToScreen(g.x, g.y), pr = clamp(8 + detail * 22, 6, 30);
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, pr * 2.2); glow.addColorStop(0, 'rgba(255,230,180,0.35)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, pr * 2.2, 0, TAU); ctx.fill();
      drawPlanetGfx(ctx, p.id, sx, sy, pr, p.biome, { spin: 0.05 });
      V.picks.push({ kind: 'fpl', id: p.id, sec: F.id, x: sx, y: sy, r: pr + 12 });
      // control ring, orbit ring, a pulse while the ground war goes on
      ctx.lineWidth = 4;
      ctx.strokeStyle = FAC.CIS.col; ctx.beginPath(); ctx.arc(sx, sy, pr + 6, -Math.PI / 2 + TAU * p.ctl, Math.PI * 1.5); ctx.stroke();
      ctx.strokeStyle = FAC.REP.col; ctx.beginPath(); ctx.arc(sx, sy, pr + 6, -Math.PI / 2, -Math.PI / 2 + TAU * p.ctl); ctx.stroke();
      const ol = frontOrbitLabel(F, p);
      if (ol !== 'quiet') { ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.strokeStyle = ol === 'Republic' ? FAC.REP.col : ol === 'Separatist' ? FAC.CIS.col : '#f2c14b'; ctx.beginPath(); ctx.arc(sx, sy, pr + 13, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      if (p.fight) { ctx.strokeStyle = `rgba(255,190,80,${0.45 + 0.45 * Math.sin(now / 220)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(sx, sy, pr + 19, 0, TAU); ctx.stroke(); }
      const sel = V.sel && V.sel.kind === 'fpl' && V.sel.id === p.id;
      textOutlined(ctx, p.name.toUpperCase() + (F.entry.REP === p.id || F.entry.CIS === p.id ? ' ◆' : ''), sx, sy + pr + 26, { font: `700 ${clamp(11 + detail * 5, 11, 16)}px ${FONT_C}`, color: sel ? '#ffe3a6' : '#fff' });
      if (detail > 0.55) {
        const mine = side ? p.g[side] : p.g.REP, theirs = side ? p.g[enemyOf(side)] : p.g.CIS, sees = frontSees(F, side, p);
        textOutlined(ctx, `${Math.round(p.ctl * 100)}% Republic${p.fight ? ' · GROUND BATTLE' : ''}`, sx, sy + pr + 42, { font: `500 12px ${FONT_B}`, color: p.fight ? '#ffcf7a' : '#b9c6d4' });
        textOutlined(ctx, side ? `troops ${Math.round(mine)} vs ${sees ? '~' + estTroops(theirs) : '?'}` : `troops R ${Math.round(mine)} · S ${Math.round(theirs)}`, sx, sy + pr + 57, { font: `500 11px ${FONT_B}`, color: '#9fb4c8' });
      }
      // fleets over the world
      let kR = 0, kC = 0;
      for (const f of F.fleets) {
        if (f.at !== p.id) continue;
        if (side && f.side !== side && !frontSees(F, side, p)) continue;
        const k = f.side === REP ? kR++ : kC++;
        const cx = sx + (f.side === REP ? -1 : 1) * (pr + 46), cy = sy - 18 + k * 30;
        const isSel = V.sel && V.sel.kind === 'ffleet' && V.sel.id === f.id;
        V.picks.push({ kind: 'ffleet', id: f.id, sec: F.id, x: cx, y: cy, r: 16 });
        drawCounter(ctx, cx, cy, 26, { side: f.side, sym: 'air', label: detail > 0.6 ? (f.name.length > 20 ? f.name.slice(0, 19) + '…' : f.name) : null, sub: detail > 0.6 ? `${f.ships.length} ships${f.troops >= 1 ? ' · ' + Math.round(f.troops) + ' troops' : ''}` : null, sel: isSel, est: !!side && f.side !== side });
      }
    }
    // fleets jumping between worlds (ours, and theirs where we can see the far end)
    for (const f of F.fleets) {
      if (!f.move) continue;
      if (side && f.side !== side) continue;
      const a = frontPlGal(F, fPlanet(F, f.move.from)), b = frontPlGal(F, fPlanet(F, f.move.to)), pp = clamp((W.t - f.move.t0) / (f.move.t1 - f.move.t0), 0, 1);
      const [cx, cy] = starToScreen(lerp(a.x, b.x, pp), lerp(a.y, b.y, pp));
      V.picks.push({ kind: 'ffleet', id: f.id, sec: F.id, x: cx, y: cy, r: 14 });
      drawCounter(ctx, cx, cy, 22, { side: f.side, sym: 'air', label: detail > 0.5 ? f.name : null, sub: detail > 0.5 ? `→ ${fPlanet(F, f.move.final || f.move.to).name} ${fmtDur(f.move.t1 - W.t)}` : null, sel: V.sel && V.sel.kind === 'ffleet' && V.sel.id === f.id });
    }
  }
  // fleets redeploying between sectors (your own)
  for (const x of W.galaxy.transit || []) {
    if (side && x.side !== side) continue;
    const A = sectorPos(x.from), B = sectorPos(x.to), pp = clamp((W.t - x.t0) / (x.t1 - x.t0), 0, 1);
    const [ax, ay] = starToScreen(A.x * 1000, A.y * 1000), [bx, by] = starToScreen(B.x * 1000, B.y * 1000);
    ctx.strokeStyle = x.side === REP ? 'rgba(79,163,255,0.35)' : 'rgba(255,106,77,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    const cx = lerp(ax, bx, pp), cy = lerp(ay, by, pp);
    drawCounter(ctx, cx, cy, 20, { side: x.side, sym: 'air', label: x.fleet.name, sub: `→ ${sectorName(x.to)} ${fmtDur(x.t1 - W.t)}` });
  }
}

// ---- panels at the sector level when looking at another front ----------------------------------
function frontStripL7(F) {
  const side = viewSide() || REP;
  let h = '';
  for (const p of F.planets) h += `<div class="kv"><span>${esc(p.name)}${F.entry[side] === p.id ? ' ◆' : ''}</span><b>${Math.round(p.ctl * 100)}% R · orbit ${frontOrbitLabel(F, p)}${p.fight ? ' · fighting' : ''}</b></div>`;
  const w = (W.sides[side].frontW || {})[F.id];
  h += `<div class="kv"><span>War-cabinet priority</span><b>×${(w === undefined ? 1 : w).toFixed(1)} · ${Math.round(frontBudgetRate(side) * frontShare(side, F.id) * 60)} cr/min</b></div>`;
  return h;
}
function frontSideL7(F) {
  const side = viewSide() || REP, can = frontCommand(F), sel = V.sel, foe = enemyOf(side);
  let h = `<div class="ph">${esc(F.name)}</div>`;
  if (sel && sel.kind === 'ffleet' && sel.sec === F.id) {
    const f = F.fleets.find(x => x.id === sel.id);
    if (f && (f.side === side || PL.omni)) return h + frontFleetPanel(F, f, can);
  }
  if (sel && sel.kind === 'fpl' && sel.sec === F.id) {
    const p = fPlanet(F, sel.id), sees = frontSees(F, side, p);
    h += `<div class="sub">${esc(p.name)} <span class="small">${esc(p.biome)} world · value ${p.value}${F.entry.REP === p.id ? ' · Republic staging world' : F.entry.CIS === p.id ? ' · Separatist staging world' : ''}</span></div>`;
    h += `<div class="meter"><div class="ml">Control</div><div class="mb split"><i style="width:${(p.ctl * 100).toFixed(1)}%;background:${FAC.REP.col}"></i></div><div class="mv">${Math.round(p.ctl * 100)}% R</div></div>`;
    h += `<div class="kv"><span>Held by</span><b>${FAC[p.owner].short} · defences ${pct(p.fort)}</b></div>`;
    h += `<div class="kv"><span>Our troops</span><b>${Math.round(p.g[side])}</b></div><div class="kv"><span>Enemy troops</span><b>${sees ? '~' + estTroops(p.g[foe]) : 'no contact'}</b></div>`;
    h += `<div class="kv"><span>Orbit</span><b>${frontOrbitLabel(F, p)} · ships ${Math.round(orbitPow(F, p.id, side))} vs ${sees ? Math.round(orbitPow(F, p.id, foe)) : '?'}</b></div>`;
    if (p.fight) h += `<div class="small warn">Ground battle in progress. Whoever holds the orbit gets fire support (+30%) and bombards the other army.</div>`;
    if (can) {
      const mine = F.fleets.filter(f => f.side === PL.side && f.at && f.at !== p.id);
      if (mine.length) h += `<div class="acts">${mine.map(f => btn('fr-move', `Send ${esc(f.name)}`, { data: { f: f.id, p: p.id, s: F.id } })).join('')}</div>`;
    }
    return h;
  }
  h += `<div class="small">${esc(F.desc)}</div><div class="small">${esc(frontDesc(F, side))}</div>`;
  h += `<div class="small">Select a world or a fleet. ${frontCommand(F) ? 'Right-click a world to send the selected fleet there; troops land on your order.' : 'The AI sector commander runs this front' + (!PL.observer && PL.lvl <= 7 && PL.sector !== F.id ? ' (you command in the ' + sectorName(PL.sector || activeSec()) + ')' : '') + '.'}</div>`;
  if (PL.observer || PL.lvl >= 8) h += `<div class="acts">${btn('fr-enter', 'Go to this sector', { data: { s: F.id }, title: 'Its worlds, battle sites, battalions and fleets: zoom into any battle, down to a single soldier.' })}</div>`;
  else if (PL.sector === F.id) h += `<div class="acts">${btn('fr-enter', 'Back to my command', { data: { s: F.id } })}</div>`;
  else h += `<div class="small">To fight here, pick a role in the ${esc(F.name)} from the role menu.</div>`;
  if (headOfState()) h += `<div class="small">As head of state you can redeploy fleets between sectors: select a fleet.</div>`;
  return h;
}
function frontFleetPanel(F, f, can) {
  const cap = frontCargo(f);
  let h = `<div class="sub">${esc(f.name)}</div><div class="small">${f.ships.map(s => `${SHIP[s.cls].short} ${bar(s.hp)}`).join(' ')}</div>`;
  h += `<div class="kv"><span>Where</span><b>${f.at ? 'over ' + esc(fPlanet(F, f.at).name) : 'jumping to ' + esc(fPlanet(F, f.move.to).name) + ' — ' + fmtDur(f.move.t1 - W.t)}</b></div>`;
  h += `<div class="kv"><span>Troops aboard</span><b>${Math.round(f.troops)} / ${cap}</b></div><div class="kv"><span>Strength</span><b>${Math.round(fFleetPow(f))}</b></div>`;
  if (can && f.side === PL.side && f.at) {
    h += `<div class="acts">${F.planets.filter(p => p.id !== f.at).map(p => btn('fr-move', `Jump to ${esc(p.name)}`, { data: { f: f.id, p: p.id, s: F.id } })).join('')}</div>`;
    const here = fPlanet(F, f.at), room = cap - f.troops, spare = Math.max(0, here.g[f.side] - 100);
    h += `<div class="acts">`;
    if (cap) h += btn('fr-load', `Embark troops${room > 0 && spare > 0 ? ' (' + Math.round(Math.min(room, spare)) + ')' : ''}`, { data: { f: f.id, s: F.id }, dis: room < 1 || spare < 1 || here.g[enemyOf(f.side)] >= 1, title: 'Take troops aboard from this world (leaves 100 behind). Not possible while the world is being fought over.' });
    if (f.troops >= 1) h += btn('fr-land', f.land ? 'Landing as soon as the orbit is safe' : 'Land troops', { data: { f: f.id, s: F.id }, cls: f.land ? 'on' : '', title: 'Troops go down once the orbit is ours (or no enemy ships are over the world).' });
    h += `</div>`;
  }
  if (headOfState() && f.side === PL.side && f.at) h += redeployButtons(f, F.id);
  return h;
}
function redeployButtons(f, from) {
  const dests = ['varn'].concat((W.galaxy.fronts || []).map(F => F.id)).filter(id => id !== from);
  return `<div class="ph">Redeploy to another sector</div><div class="acts">${dests.map(id => btn('fr-xfer', `${esc(sectorName(id))} (${fmtDur(sectorTravel(from, id))})`, { data: { f: f.id, from, to: id } })).join('')}</div>`;
}
function frontBotL7(F) {
  const side = viewSide() || REP, foe = enemyOf(side);
  let h = `<div class="cols"><div><div class="ph">${esc(F.name)} — worlds</div><table class="tbl"><thead><tr><th>World</th><th>Control</th><th>Orbit</th><th>Troops</th><th>Ships</th></tr></thead><tbody>`;
  for (const p of F.planets) {
    const sees = frontSees(F, side, p);
    h += `<tr data-act="fr-sel" data-p="${p.id}" data-s="${F.id}"><td><b>${esc(p.name)}</b>${p.fight ? ' <span class="small warn">fighting</span>' : ''}</td><td><i class="frontbar"><u style="width:${(p.ctl * 100).toFixed(0)}%"></u></i></td><td>${frontOrbitLabel(F, p)}</td><td>${Math.round(p.g[side])} vs ${sees ? '~' + estTroops(p.g[foe]) : '?'}</td><td>${Math.round(orbitPow(F, p.id, side))} vs ${sees ? Math.round(orbitPow(F, p.id, foe)) : '?'}</td></tr>`;
  }
  h += `</tbody></table><div class="small">Losses so far: ${Math.round(F.lost[side].troops)} troops, ${F.lost[side].ships} ships (enemy ~${estTroops(F.lost[foe].troops)} troops, ${F.lost[foe].ships} ships)</div></div><div><div class="ph">Our fleets</div>`;
  for (const f of F.fleets.filter(x => x.side === side || PL.omni)) h += `<div class="brow" data-act="fr-self" data-f="${f.id}" data-s="${F.id}"><span class="dot ${f.side}"></span><b>${esc(f.name)}</b> <span class="small">${f.ships.length} ships · ${Math.round(f.troops)} troops · ${f.at ? fPlanet(F, f.at).name : '→ ' + fPlanet(F, f.move.to).name + ' ' + fmtDur(f.move.t1 - W.t)}</span></div>`;
  return h + `</div></div>`;
}

// ---- the war cabinet: fronts and priorities (L8) ----------------------------------------------
function polFronts(side, can) {
  const S = W.sides[side];
  let h = `<div class="ph">Where the war effort goes</div>`;
  h += `<div class="kv"><span>Varn Reach</span><b>${Math.round(S.focus * 100)}% of the budget ${can ? btn('fr-focus', '−', { data: { d: -0.05 } }) + btn('fr-focus', '+', { data: { d: 0.05 } }) : ''}</b></div>`;
  h += `<div class="small">The rest (${Math.round(frontBudgetRate(side) * 60)} cr/min) buys convoys and battle groups for the other fronts, split by priority.</div><table class="tbl">`;
  for (const F of W.galaxy.fronts || []) {
    const w = (S.frontW || {})[F.id], wv = w === undefined ? 1 : w;
    h += `<tr><td><a data-act="fr-zoom" data-s="${F.id}" class="lnk">${esc(F.name)}</a><div class="small">${esc(frontDesc(F, side))}</div></td><td><i class="frontbar"><u style="width:${((F.b + 1) / 2 * 100).toFixed(0)}%"></u></i></td><td class="nowrap">×${wv.toFixed(1)} ${can ? btn('fr-w', '−', { data: { s: F.id, d: -0.5 } }) + btn('fr-w', '+', { data: { s: F.id, d: 0.5 } }) : ''}</td></tr>`;
  }
  h += `</table>`;
  const tr = (W.galaxy.transit || []).filter(x => x.side === side);
  if (tr.length) h += `<div class="small">Redeploying: ${tr.map(x => `${esc(x.fleet.name)} → ${esc(sectorName(x.to))} (${fmtDur(x.t1 - W.t)})`).join(' · ')}</div>`;
  h += `<div class="small">Worlds won on the other fronts raise ${side === REP ? 'approval' : 'confidence'} and income; worlds lost cost both. To move a fleet between sectors, select it on the star map (Varn Reach fleets too).</div>`;
  return h;
}
function handleFrontAct(act, d) {
  if (!act.startsWith('fr-')) return false;
  const side = PL.side;
  const F = d.s ? frontById(d.s) : null;
  switch (act) {
    case 'fr-zoom': { const P = sectorPos(d.s); V.cam.star.tx = P.x * 1000; V.cam.star.ty = P.y * 1000; V.cam.star.x = V.cam.star.tx; V.cam.star.y = V.cam.star.ty; V.cam.star.ts = galaxyFit() * 26; V.cam.star.s = V.cam.star.ts; if (V.scene !== 'star') gotoLevel(7, { sector: d.s }); SECVIEW.id = d.s; V.level = levelFromCam(); V.sel = null; return true; }
    case 'fr-sel': V.sel = { kind: 'fpl', id: d.p, sec: d.s }; return true;
    case 'fr-enter': if (enterSectorView(d.s)) gotoLevel(7, { sector: d.s }); return true;
    case 'fr-self': V.sel = { kind: 'ffleet', id: +d.f, sec: d.s }; return true;
    case 'fr-move': { if (!frontCommand(F)) { toast('Only the commander of this sector can do that'); return true; } const f = F.fleets.find(x => x.id === +d.f); if (f && f.side === side) sendOrder(side, 7, `${f.name}: jump to ${fPlanet(F, d.p).name}`, () => { if (!frontMove(F, f, d.p)) toast('No route from here'); }, { player: true }); return true; }
    case 'fr-load': { if (!frontCommand(F)) return true; const f = F.fleets.find(x => x.id === +d.f); if (f) { const here = fPlanet(F, f.at), n = frontLoad(F, f, Math.max(0, here.g[f.side] - 100)); toast(n ? `${Math.round(n)} troops embark` : 'No troops can embark here'); } return true; }
    case 'fr-land': { if (!frontCommand(F)) return true; const f = F.fleets.find(x => x.id === +d.f); if (f) { f.land = !f.land; toast(f.land ? 'Troops will land as soon as the orbit is safe' : 'Landing cancelled'); } return true; }
    case 'fr-xfer': {
      if (!headOfState()) { toast('Only the head of state can move fleets between sectors'); return true; }
      const from = d.from, f = from === 'varn' ? W.fleets[+d.f] : (frontById(from) || { fleets: [] }).fleets.find(x => x.id === +d.f);
      if (!f) return true;
      const err = transferFleet(side, f, from, d.to);
      if (err) toast(`Can't redeploy ${f.name}: ${err}`, 'bad'); else { toast(`${f.name} redeploys to ${sectorName(d.to)}`); V.sel = null; }
      return true;
    }
    case 'fr-w': { if (!canCommand(8)) return true; const S = W.sides[side]; setFrontWeight(side, d.s, ((S.frontW || {})[d.s] === undefined ? 1 : S.frontW[d.s]) + +d.d); return true; }
    case 'fr-focus': { if (!canCommand(8)) return true; const S = W.sides[side]; S.focus = clamp(S.focus + +d.d, 0.3, 0.85); S.focusSet = W.t; return true; }
  }
  return false;
}

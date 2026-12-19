// ============================================================================
//  31_holotable.js — the holotable: plan an attack on the map before it starts. The battle pauses and the field
//  turns to a blue hologram. Pick a company (as commander) or a squad (as captain) and click to draw its route;
//  the last point is where it attacks (or holds). Lay a smoke line, mark spots for a preparatory barrage, stagger
//  start times. Execute, and the officers carry it out: the barrage and smoke go in, then each unit follows its
//  arrow, point by point.
// ============================================================================
const HOLO = { on: false, tool: 'arrow', sel: null, arrows: [], smokes: [], barrages: [], pend: null, exec: null, prevSpeed: 1 };
const HOLO_COL = ['#6fe3ff', '#ffd36b', '#9dff8a', '#ff9df0', '#ffb07a', '#b7a7ff', '#7affd9', '#ff8a8a'];
function holoLevel() { return V.scene === 'iso' && (V.level === 2 || V.level === 3) && canCommand(V.level) ? V.level : 0; }
function openHolotable() {
  const L = holoLevel();
  if (!L) { toast(PL.lvl === 2 || PL.lvl === 3 ? 'The holotable is for your own command: go to your level in your battle' : 'The holotable is for a captain or a battalion commander'); return; }
  if (HOLO.exec && HOLO.exec.lvl !== L) HOLO.exec = null;
  HOLO.on = true; HOLO.lvl = L; HOLO.prevSpeed = UI.speed || HOLO.prevSpeed || 1; HOLO.pend = null;
  if (HOLO.bid !== hotBattle().id || HOLO.lvlFor !== L) { HOLO.arrows = []; HOLO.smokes = []; HOLO.barrages = []; HOLO.sel = null; HOLO.bid = hotBattle().id; HOLO.lvlFor = L; }
  setSpeed(0); V.mode = null;
  holoPanel();
}
function closeHolotable() { HOLO.on = false; HOLO.pend = null; const el = document.getElementById('holo'); if (el) el.remove(); uiDirty(); }
function holoUnitName(q) { const hb = hotBattle(); if (!hb) return ''; if (q.kind === 'co') { const c = hb.tac.cos.get(q.id); return c ? c.ac.name : '?'; } const g = hb.tac.groups.get(q.id); return g ? g.ag.name : '?'; }
function holoCentroid(q) { const hb = hotBattle(); if (!hb) return null; if (q.kind === 'co') { const c = hb.tac.cos.get(q.id); return c ? companyCentroid(c) : null; } const g = hb.tac.groups.get(q.id); return g ? groupCentroid(g) : null; }
function holoArrowOf(q) { return HOLO.arrows.find(a => a.who.kind === q.kind && a.who.id === q.id); }
function holoPanel() {
  let el = document.getElementById('holo');
  if (!HOLO.on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'holo'; el.className = 'pan'; document.body.appendChild(el); }
  const tool = (k, t, tip) => `<button class="act ${HOLO.tool === k ? 'on' : ''}" data-act="holo-tool" data-v="${k}" title="${esc(tip)}">${t}</button>`;
  const who = HOLO.lvl === 3 ? 'company' : 'squad';
  let h = `<div class="ph">Holotable <span class="small">the battle is paused while you plan</span></div>
    <div class="acts">${tool('arrow', 'Route', `Click one of your ${who === 'company' ? 'companies' : 'squads'}, then click points on the map: its route. The last point is where it attacks (or holds).`)}${tool('smoke', 'Smoke line', 'Click two points: mortars lay smoke along that line when the plan starts')}${tool('barrage', 'Barrage', 'Click a spot: guns (or the mortars) shell it when the plan starts. Two at most.')}${tool('erase', 'Erase', 'Click a route, a smoke line or a barrage to remove it')}</div>`;
  if (HOLO.arrows.length) {
    h += `<div class="holol">` + HOLO.arrows.map((a, i) => `<div class="hrow"><i style="background:${a.col}"></i><b>${esc(holoUnitName(a.who))}</b><span class="small">${a.pts.length} point${a.pts.length === 1 ? '' : 's'}</span>
      <button class="act" data-act="holo-kind" data-i="${i}" title="What it does at the end of its route">${a.kind === 'advance' ? 'then attack' : 'then hold'}</button>
      <button class="act" data-act="holo-delay" data-i="${i}" title="When it sets off">${a.delay ? `starts +${a.delay} s` : 'starts at once'}</button></div>`).join('') + `</div>`;
  } else h += `<div class="small">${HOLO.sel ? `Now click points on the map for ${esc(holoUnitName(HOLO.sel))}'s route.` : `Click one of your ${who === 'company' ? 'companies' : 'squads'} to give it a route.`}</div>`;
  h += `<div class="small">${HOLO.smokes.length ? HOLO.smokes.length + ' smoke line' + (HOLO.smokes.length > 1 ? 's' : '') : 'No smoke'} · ${HOLO.barrages.length ? HOLO.barrages.length + ' barrage' + (HOLO.barrages.length > 1 ? 's' : '') : 'no barrage'} · Backspace: undo a point · right-click: finish a route</div>
    <div class="acts"><button class="act on" data-act="holo-exec" ${HOLO.arrows.some(a => a.pts.length) || HOLO.barrages.length || HOLO.smokes.length ? '' : 'disabled'}>Execute the plan</button><button class="act" data-act="holo-clear">Clear</button><button class="act" data-act="holo-close">Close</button></div>`;
  el.innerHTML = h;
}
// a click on the map while the holotable is up
function holoClick(mx, my) {
  const hb = hotBattle(); if (!hb) return;
  const [x0, y0] = screenToMap(mx, my), x = clamp(x0, 1, MW - 1), y = clamp(y0, 1, MH - 1);
  const side = PL.side;
  if (HOLO.tool === 'arrow') {
    // a unit of ours under the cursor: pick it
    let q = null;
    if (HOLO.lvl === 3) { const p = pickAt(mx, my, z => z.kind === 'co'); if (p && hb.tac.cos.get(p.id) && hb.tac.cos.get(p.id).side === side) q = { kind: 'co', id: p.id }; }
    else { const p = pickAt(mx, my, z => z.kind === 'grp'); const g = p && hb.tac.groups.get(p.id); if (g && g.side === side && g.co.id === PL.coId) q = { kind: 'grp', id: p.id }; }
    if (!q) { const u = unitAt(mx, my, side); if (u && u.g && u.g.co) { if (HOLO.lvl === 3) q = { kind: 'co', id: u.g.co.id }; else if (u.g.co.id === PL.coId) q = { kind: 'grp', id: u.g.id }; } }
    if (q && (!HOLO.sel || HOLO.sel.id !== q.id)) { HOLO.sel = q; holoPanel(); return; }
    if (!HOLO.sel) { toast(`Click one of your ${HOLO.lvl === 3 ? 'companies' : 'squads'} first`); return; }
    let a = holoArrowOf(HOLO.sel);
    if (!a) { a = { who: HOLO.sel, pts: [], kind: 'advance', delay: 0, col: HOLO_COL[HOLO.arrows.length % HOLO_COL.length] }; HOLO.arrows.push(a); }
    if (a.pts.length < 8) a.pts.push({ x, y });
  } else if (HOLO.tool === 'smoke') {
    if (!HOLO.pend) HOLO.pend = { x, y };
    else { if (HOLO.smokes.length < 3) HOLO.smokes.push({ x0: HOLO.pend.x, y0: HOLO.pend.y, x1: x, y1: y }); HOLO.pend = null; }
  } else if (HOLO.tool === 'barrage') {
    if (HOLO.barrages.length >= 2) HOLO.barrages.shift();
    HOLO.barrages.push({ x, y });
  } else if (HOLO.tool === 'erase') {
    const near = (px, py) => Math.hypot(px - x, py - y) < 4;
    const segNear = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(ax + dx * t - x, ay + dy * t - y) < 3; };
    const bi = HOLO.barrages.findIndex(b => near(b.x, b.y)); if (bi >= 0) HOLO.barrages.splice(bi, 1);
    else {
      const si = HOLO.smokes.findIndex(s => segNear(s.x0, s.y0, s.x1, s.y1)); if (si >= 0) HOLO.smokes.splice(si, 1);
      else { const ai = HOLO.arrows.findIndex(a => { const c = holoCentroid(a.who), P = (c ? [c] : []).concat(a.pts); for (let i = 1; i < P.length; i++) if (segNear(P[i - 1].x, P[i - 1].y, P[i].x, P[i].y)) return true; return a.pts.some(p => near(p.x, p.y)); }); if (ai >= 0) HOLO.arrows.splice(ai, 1); }
    }
  }
  holoPanel(); uiDirty();
}
function holoUndo() { const a = HOLO.sel && holoArrowOf(HOLO.sel); if (HOLO.pend) HOLO.pend = null; else if (a && a.pts.length) { a.pts.pop(); if (!a.pts.length) HOLO.arrows.splice(HOLO.arrows.indexOf(a), 1); } holoPanel(); }
function holoAct(a, d) {
  if (a === 'holo-tool') { HOLO.tool = d.v; HOLO.pend = null; }
  else if (a === 'holo-kind') { const A = HOLO.arrows[+d.i]; if (A) A.kind = A.kind === 'advance' ? 'move' : 'advance'; }
  else if (a === 'holo-delay') { const A = HOLO.arrows[+d.i]; if (A) A.delay = { 0: 15, 15: 30, 30: 60, 60: 0 }[A.delay] || 0; }
  else if (a === 'holo-clear') { HOLO.arrows = []; HOLO.smokes = []; HOLO.barrages = []; HOLO.sel = null; HOLO.pend = null; }
  else if (a === 'holo-close') { closeHolotable(); return; }
  else if (a === 'holo-exec') { holoExecute(); return; }
  holoPanel();
}
// the plan goes out: fire support now, then each route point by point
function holoExecute() {
  const hb = hotBattle(); if (!hb) return;
  const tac = hb.tac, side = PL.side, L = HOLO.lvl;
  const plan = { lvl: L, t0: tac.t, side, arrows: HOLO.arrows.filter(a => a.pts.length).map(a => ({ who: a.who, pts: a.pts.slice(), kind: a.kind, delay: a.delay, col: a.col, i: -1, done: false })) };
  sendOrder(side, L, `Holotable plan: ${plan.arrows.length} route${plan.arrows.length === 1 ? '' : 's'}${HOLO.barrages.length ? ', preparatory fire' : ''}${HOLO.smokes.length ? ', smoke' : ''}`, () => {
    if (!hb.tac) return;
    for (const B of HOLO.barrages) { if (!(L === 3 && callArtillery(hb.tac, side, B.x, B.y))) requestMortar(hb.tac, side, B.x, B.y, 6, 'he', { player: true }); }
    for (const S of HOLO.smokes) { const n = clamp(Math.round(Math.hypot(S.x1 - S.x0, S.y1 - S.y0) / 5) + 1, 2, 5); for (let k = 0; k < n; k++) { const f = n === 1 ? 0.5 : k / (n - 1); requestMortar(hb.tac, side, S.x0 + (S.x1 - S.x0) * f, S.y0 + (S.y1 - S.y0) * f, 1, 'smoke', { player: true }); } }
    plan.t0 = hb.tac.t;
    HOLO.exec = plan;
  }, { player: true });
  closeHolotable();
  HOLO.arrows = []; HOLO.smokes = []; HOLO.barrages = []; HOLO.sel = null;
  setSpeed(HOLO.prevSpeed || 1);
  toast('Plan sent. The officers carry it out.');
}
// carrying it out (a few times a second)
function holoTick() {
  const P = HOLO.exec, hb = hotBattle(); if (!P || !hb || !hb.tac || HOLO.bid !== hb.id) return;
  const tac = hb.tac;
  let live = 0;
  for (const A of P.arrows) {
    if (A.done) continue;
    live++;
    if (tac.t < P.t0 + A.delay) continue;
    const c = holoCentroid(A.who); if (!c) { A.done = true; continue; }
    const reach = A.who.kind === 'co' ? 7 : 4;
    if (A.i < 0 || (Math.hypot(c.x - A.pts[A.i].x, c.y - A.pts[A.i].y) < reach && A.i < A.pts.length - 1)) {
      A.i++;
      const p = A.pts[A.i], last = A.i === A.pts.length - 1;
      if (A.who.kind === 'co') {
        const co = tac.cos.get(A.who.id); if (!co) { A.done = true; continue; }
        const lane = laneOf(p.x);
        co.ac.lane = lane;
        co.ac.order = { type: 'move', lane, x: p.x, y: p.y, t: W.t, text: last ? (A.kind === 'advance' ? 'Holotable plan: to the start line' : 'Holotable plan: final position') : `Holotable plan: waypoint ${A.i + 1}`, player: true };
        co.plan = null;
      } else {
        const g = tac.groups.get(A.who.id); if (!g) { A.done = true; continue; }
        setGroupOrder(tac, g, last && A.kind === 'advance' ? 'assault' : 'move', p.x, p.y, { src: 'player', text: last ? 'Holotable plan: ' + (A.kind === 'advance' ? 'assault' : 'final position') : `Holotable plan: waypoint ${A.i + 1}` });
      }
    } else if (A.i === A.pts.length - 1) {
      const p = A.pts[A.i];
      if (Math.hypot(c.x - p.x, c.y - p.y) < reach) {
        A.done = true;
        if (A.who.kind === 'co') { const co = tac.cos.get(A.who.id); if (co) { co.ac.order = A.kind === 'advance' ? { type: 'attack', lane: laneOf(p.x), t: W.t, text: 'Holotable plan: attack', player: true } : { type: 'defend', lane: laneOf(p.x), t: W.t, text: 'Holotable plan: hold', player: true }; co.plan = null; } }
        else { const g = tac.groups.get(A.who.id); if (g && A.kind !== 'advance') setGroupOrder(tac, g, 'hold', p.x, p.y, { src: 'player', text: 'Holotable plan: hold' }); }
      }
    }
  }
  if (!live) HOLO.exec = null;
}
// the hologram over the field, and the plan drawn on it (also, faintly, while it's being carried out)
function holoDraw(ctx, tac, s) {
  if (HOLO.on && V.level !== HOLO.lvl) { closeHolotable(); return; }
  const P = HOLO.exec, planning = HOLO.on;
  if (!planning && !P) return;
  const map = tac.map, scr = (x, y) => isoToScreen(x, y, groundH(map, clamp(x, 0, MW - 1), clamp(y, 0, MH - 1)));
  ctx.save();
  if (planning) {
    // the field as a hologram: everything in shades of blue, a little dimmer, with scan lines drifting down
    ctx.globalCompositeOperation = 'color'; ctx.fillStyle = 'rgba(70,170,255,0.85)'; ctx.fillRect(0, 0, V.cw, V.ch);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(6,24,48,0.3)'; ctx.fillRect(0, 0, V.cw, V.ch);
    ctx.fillStyle = 'rgba(140,225,255,0.07)'; for (let yy = (performance.now() / 40) % 4; yy < V.ch; yy += 4) ctx.fillRect(0, yy, V.cw, 1);
  }
  const arrows = planning ? HOLO.arrows : P.arrows.filter(a => !a.done);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const A of arrows) {
    const c = holoCentroid(A.who); if (!c) continue;
    const pts = (planning ? [c] : [c].concat([])).concat(A.pts.slice(planning ? 0 : Math.max(0, A.i)));
    const S = pts.map(p => scr(p.x, p.y));
    const alpha = planning ? 1 : 0.45;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = A.col; ctx.lineWidth = 9; ctx.globalAlpha = alpha * 0.18; ctx.beginPath(); S.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    ctx.globalAlpha = alpha; ctx.lineWidth = 2.6; ctx.setLineDash(planning ? [] : [8, 6]); ctx.beginPath(); S.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]);
    if (S.length >= 2) { const [ax, ay] = S[S.length - 2], [bx, by] = S[S.length - 1], an = Math.atan2(by - ay, bx - ax); ctx.fillStyle = A.col; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - Math.cos(an - 0.45) * 16, by - Math.sin(an - 0.45) * 16); ctx.lineTo(bx - Math.cos(an + 0.45) * 16, by - Math.sin(an + 0.45) * 16); ctx.closePath(); ctx.fill(); }
    S.slice(1).forEach((p, i) => { ctx.fillStyle = 'rgba(8,20,32,0.85)'; ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, TAU); ctx.fill(); ctx.strokeStyle = A.col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = A.col; ctx.font = `700 10px ${FONT_C}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1 + (planning ? 0 : Math.max(0, A.i))), p[0], p[1] + 0.5); });
    textOutlined(ctx, holoUnitName(A.who) + (A.delay ? ` +${A.delay}s` : '') + (A.kind === 'advance' ? ' → attack' : ' → hold'), S[0][0], S[0][1] - 18, { font: `700 12px ${FONT_C}`, color: A.col });
  }
  ctx.globalAlpha = 1;
  if (planning) {
    for (const Sm of HOLO.smokes) { const [ax, ay] = scr(Sm.x0, Sm.y0), [bx, by] = scr(Sm.x1, Sm.y1); ctx.strokeStyle = 'rgba(220,225,230,0.8)'; ctx.lineWidth = 10; ctx.setLineDash([3, 9]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); textOutlined(ctx, 'SMOKE', (ax + bx) / 2, (ay + by) / 2 - 12, { font: `700 11px ${FONT_C}`, color: '#e8eef4' }); }
    if (HOLO.pend) { const [ax, ay] = scr(HOLO.pend.x, HOLO.pend.y); ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.arc(ax, ay, 5, 0, TAU); ctx.fill(); }
    for (const B of HOLO.barrages) { const [bx, by] = scr(B.x, B.y); ctx.strokeStyle = '#ff8a5a'; ctx.lineWidth = 2; for (const r of [1, 2.2, 3.6]) { ctx.beginPath(); ctx.ellipse(bx, by, r * 22.6 * s, r * 11.3 * s, 0, 0, TAU); ctx.stroke(); } textOutlined(ctx, 'PREP FIRE', bx, by - 3.6 * 11.3 * s - 10, { font: `700 11px ${FONT_C}`, color: '#ffb08a' }); }
    // the selected unit glows
    if (HOLO.sel) { const c = holoCentroid(HOLO.sel); if (c) { const [cx, cy] = scr(c.x, c.y); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.ellipse(cx, cy, 60 * s, 30 * s, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } }
  }
  ctx.restore();
}

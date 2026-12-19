// ============================================================================
//  SPACE RENDERERS — level 6 (orbital), 7 (sector star map), 8 (galaxy)
// ============================================================================
const SPACE = { stars: null, spheres: {}, galaxy: null };

function drawStarfield(ctx, par) {
  if (GFX.on) return drawStarfieldGfx(ctx, par);
  if (!SPACE.stars) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const c = cv.getContext('2d'), R = mulberry32(99);
    c.fillStyle = '#05080d'; c.fillRect(0, 0, 1024, 1024);
    const g = c.createRadialGradient(300, 700, 50, 300, 700, 700); g.addColorStop(0, 'rgba(60,40,80,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024);
    const g2 = c.createRadialGradient(800, 250, 30, 800, 250, 500); g2.addColorStop(0, 'rgba(30,60,90,0.25)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g2; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 1800; i++) { const b = R(); c.fillStyle = `rgba(${200 + b * 55},${210 + b * 45},255,${0.25 + b * 0.7})`; const sz = b > 0.97 ? 2 : 1; c.fillRect(R() * 1024, R() * 1024, sz, sz); }
    SPACE.stars = cv;
  }
  const ox = (-(V.cam.star.x || 0) * par) % 1024, oy = (-(V.cam.star.y || 0) * par) % 1024;
  for (let x = ox - 1024; x < V.cw; x += 1024) for (let y = oy - 1024; y < V.ch; y += 1024) ctx.drawImage(SPACE.stars, x, y);
}

function planetSphere(biome) {
  if (SPACE.spheres[biome]) return SPACE.spheres[biome];
  const S = 320, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S), d = img.data;
  const N = makeNoise(biome === 'desert' ? 4242 : biome === 'jungle' ? 777 : 1313);
  const L = [-0.55, -0.45, 0.7], ll = Math.hypot(...L);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const nx = (px - S / 2) / (S / 2), ny = (py - S / 2) / (S / 2), r2 = nx * nx + ny * ny;
    const k = (py * S + px) * 4;
    if (r2 > 1) { d[k + 3] = 0; continue; }
    const nz = Math.sqrt(1 - r2);
    const lon = Math.atan2(nx, nz), lat = Math.asin(ny);
    const u = (lon / Math.PI + 1) * 500, v = (lat / (Math.PI / 2) + 1) * 250;
    let col;
    const pid = biome === 'desert' ? 'tessaro' : biome === 'jungle' ? 'mirrin' : 'kelvarek';
    col = planetColor(pid, planetGeo(pid), u, v);
    if (biome === 'jungle') { const cl = N.fbm(u / 40 + 50, v / 25, 4); if (cl > 0.12) col = mixRgb(col, [235, 240, 240], clamp((cl - 0.12) * 3, 0, 0.85)); }
    const lam = clamp((nx * L[0] + ny * L[1] + nz * L[2]) / ll, 0, 1);
    const lit = 0.12 + 0.95 * Math.pow(lam, 0.85);
    let r = col[0] * lit, g = col[1] * lit, b = col[2] * lit;
    if (biome === 'industrial' && lam < 0.15 && N.n2(u / 6, v / 6) > 0.35) { r += 120; g += 90; b += 40; } // city lights on the night side
    if (col.glow) { r = Math.max(r, col[0] * 0.9); g = Math.max(g, col[1] * 0.9); b = Math.max(b, col[2] * 0.9); }
    const rim = Math.pow(1 - nz, 3);
    const atm = biome === 'desert' ? [255, 190, 120] : biome === 'jungle' ? [120, 200, 255] : [200, 160, 140];
    r += atm[0] * rim * 0.45 * (0.3 + lam); g += atm[1] * rim * 0.45 * (0.3 + lam); b += atm[2] * rim * 0.45 * (0.3 + lam);
    d[k] = clamp(r, 0, 255); d[k + 1] = clamp(g, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  SPACE.spheres[biome] = cv;
  return cv;
}

// ---------------------------------------------------------------------------
// Level 6: orbital battle
// ---------------------------------------------------------------------------
function shipPositions(sysId, view) {
  // stylised layout: each side holds an arc of the high orbit; transports sit in low orbit
  const t = performance.now() / 1000;
  const cx = V.cw / 2, cy = V.ch / 2 + 10, R = Math.min(V.cw, V.ch) * 0.2 * V.cam.orbit.s;
  const out = [];
  const sides = {};
  for (const f of view.fleets) (sides[f.side] = sides[f.side] || []).push(f);
  const contested = Object.keys(sides).length > 1;
  for (const sd in sides) {
    const ships = [];
    for (const f of sides[sd]) for (const s of f.ships) ships.push({ f, s });
    const base = contested ? (sd === REP ? -2.35 : 0.75) : -1.6;
    const n = ships.length;
    ships.forEach((o, i) => {
      const C = SHIP[o.s.cls];
      const low = C.cls === 'transport' || (C.cargo && o.f.troops > 0 && C.cls !== 'capital');
      const rr = R * (low ? 1.38 : 1.92 + (i % 2) * 0.16);
      const spread = contested ? 1.5 : TAU * 0.92;
      const a = base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0) + t * 0.02 * (sd === REP ? 1 : -1);
      out.push({ f: o.f, s: o.s, side: sd, x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.62, a, rr });
    });
  }
  return { list: out, cx, cy, R };
}

function orbitView(sysId) {
  const side = viewSide();
  if (omniscient() || !side) return { control: W.systems[sysId].orbit.control, engaged: W.systems[sysId].orbit.engaged, fleets: fleetsAt(sysId).map(f => fleetRec(f, true, 6)) };
  const B = belief(side, 6);
  return B ? B.systems[sysId] : { control: null, fleets: [] };
}

// ---- ship silhouettes (generic shapes, side colours) ----
function shipSize(cls) { const S = SHIP[cls]; return S.cls === 'capital' ? (S.control ? 58 : 54) : S.cls === 'transport' ? 38 : 34; }
function drawShipSil(ctx, cls, side, x, y, sz, facing, o) {
  o = o || {};
  if (GFX.on) return drawShipGfx(ctx, cls, side, x, y, sz, facing, o);
  const S = SHIP[cls], F = FAC[side];
  ctx.save(); ctx.translate(x, y); ctx.rotate(facing);
  const L = sz, H = sz * 0.36;
  ctx.fillStyle = o.ion ? '#bfe8ff' : F.fill; ctx.strokeStyle = o.sel ? '#ffffff' : '#0b1118'; ctx.lineWidth = o.sel ? 2.2 : 1.2;
  ctx.beginPath();
  if (S.control) {            // ring hull with a central core, open at the front
    ctx.arc(-L * 0.08, 0, L * 0.42, 0.55, TAU - 0.55); ctx.arc(-L * 0.08, 0, L * 0.26, TAU - 0.62, 0.62, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-L * 0.08, 0, L * 0.14, 0, TAU); ctx.fill(); ctx.stroke();
  } else if (side === REP && S.cls === 'capital') {   // long wedge with a tower
    ctx.moveTo(L * 0.5, 0); ctx.lineTo(-L * 0.45, -H * 0.95); ctx.lineTo(-L * 0.5, 0); ctx.lineTo(-L * 0.45, H * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0b1118'; ctx.fillRect(-L * 0.34, -H * 0.16, L * 0.16, H * 0.32);
    ctx.strokeStyle = 'rgba(11,17,24,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L * 0.42, 0); ctx.lineTo(-L * 0.18, 0); ctx.stroke();
  } else if (side === REP && S.cls === 'transport') {  // short blunt wedge
    ctx.moveTo(L * 0.45, 0); ctx.lineTo(-L * 0.25, -H * 0.85); ctx.lineTo(-L * 0.45, -H * 0.55); ctx.lineTo(-L * 0.45, H * 0.55); ctx.lineTo(-L * 0.25, H * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (side === REP) {                            // slim cruiser with fins
    ctx.moveTo(L * 0.5, 0); ctx.lineTo(L * 0.1, -H * 0.35); ctx.lineTo(-L * 0.25, -H * 0.8); ctx.lineTo(-L * 0.5, -H * 0.35); ctx.lineTo(-L * 0.5, H * 0.35); ctx.lineTo(-L * 0.25, H * 0.8); ctx.lineTo(L * 0.1, H * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (cls === 'munificent') {                    // long spine with a forward bar and a rear bulb
    ctx.rect(-L * 0.42, -H * 0.16, L * 0.78, H * 0.32); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(L * 0.3, -H * 0.85, L * 0.12, H * 1.7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-L * 0.42, 0, H * 0.42, 0, TAU); ctx.fill(); ctx.stroke();
  } else {                                              // needle destroyer
    ctx.moveTo(L * 0.5, 0); ctx.lineTo(-L * 0.3, -H * 0.42); ctx.lineTo(-L * 0.5, -H * 0.2); ctx.lineTo(-L * 0.5, H * 0.2); ctx.lineTo(-L * 0.3, H * 0.42); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // engine glow
  if (!o.dead && !o.ion) { ctx.fillStyle = side === REP ? 'rgba(140,200,255,0.9)' : 'rgba(255,170,90,0.9)'; const ex = S.control ? -L * 0.5 : -L * 0.5; ctx.beginPath(); ctx.arc(ex, 0, Math.max(1.6, L * 0.05) * (o.jump ? 2.2 : 1), 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---- battle-line layout: each side holds a line; the gap closes with range ----
function battleFrame() {
  // the open canvas between the panels
  const box = id => { const el = document.getElementById(id); if (!el || !el.offsetWidth || el.classList.contains('hidden')) return null; return el.getBoundingClientRect(); };
  const sb = box('side'), ob = box('orders'), st = box('strip'), bt = box('bottom');
  const left = ob ? ob.right + 14 : 90, right = sb ? sb.left - 14 : V.cw - 20;
  const top = st ? st.bottom + 12 : 74, bottom = (bt ? bt.top : V.ch - 170) - 14;
  const z = clamp(V.cam.orbit.s, 0.75, 1.5);
  const R = Math.min((right - left) * 0.42, (bottom - top) * 0.75) * z;
  const cx = (left + right) / 2;
  return { top, bottom, left, right, cx, by: top + (bottom - top) * 0.40, pcx: cx, pcy: bottom + R * 0.55, R, z, w: right - left };
}
function battleLayout(sysId, E, fr) {
  const out = new Map();
  const range = E ? E.range : 1, t = performance.now() / 1000;
  const gap = lerp(fr.w * 0.12, fr.w * 0.62, range);
  const bandH = (fr.bottom - fr.top) * 0.62;
  for (const side of SIDES) {
    const fl = fleetsAt(sysId, side);
    const n = sumOf(fl, f => f.ships.length);
    const crowd = (n > 16 ? 0.62 : n > 10 ? 0.78 : 1) * 1.25;
    const dir = side === REP ? -1 : 1;
    const cols = { front: [], mid: [], rear: [] };
    for (const f of fl) for (const s of f.ships) {
      const S = SHIP[s.cls];
      const k = (f.mode === 'screen' && screened(s, f)) || S.cls === 'transport' ? 'rear' : S.cls === 'escort' ? 'front' : 'mid';
      cols[k].push({ f, s });
    }
    let xOff = 0;
    for (const k of ['front', 'mid', 'rear']) {
      const arr = cols[k]; if (!arr.length) continue;
      const sz0 = shipSize(arr[0].s.cls) * fr.z * crowd;
      const spacing = Math.max(30, sz0 * 1.12);
      const per = Math.max(1, Math.floor(bandH / spacing));
      const nCols = Math.ceil(arr.length / per);
      const colW = Math.max(50, sz0 * 1.2);
      arr.forEach((o, i) => {
        const c = Math.floor(i / per), row = i % per, inCol = Math.min(per, arr.length - c * per);
        const sz = shipSize(o.s.cls) * fr.z * crowd;
        let x = fr.cx + dir * (gap / 2 + xOff + colW * (c + 0.5));
        x = clamp(x, fr.left + sz * 0.6, fr.right - sz * 0.6);
        let y = fr.by + (row - (inCol - 1) / 2) * spacing + (c % 2) * spacing * 0.5;
        if (o.f.mode === 'guns') y += fr.R * 0.22;
        if (range < 0.33) x -= dir * ((row % 2) * 30 * fr.z * (1 - range / 0.33));
        if (o.f.jump) x += dir * 14 * Math.min(1, (W.t - o.f.jump.t) / 8);
        y += Math.sin(t * 0.8 + (o.s.id % 13)) * 2.5;
        out.set(o.s.id, { x, y, side, f: o.f, s: o.s, sz, facing: side === REP ? 0 : Math.PI });
      });
      xOff += nCols * colW;
    }
  }
  return out;
}
const SPOS = new Map();   // last drawn screen position of every ship (for explosions)
function drawTerrainBackdrop(ctx, sysId, fr) {
  const T = SPACE_TERRAIN[sysId]; if (!T) return;
  const R = mulberry32(sysId.length * 977), t = performance.now() / 1000;
  ctx.save();
  if (T.kind === 'asteroids') {
    for (let i = 0; i < 46; i++) {
      const x = (R() * V.cw + t * (4 + R() * 6)) % (V.cw + 40) - 20, y = fr.top + R() * (fr.bottom - fr.top) * 0.95, r = 2 + R() * R() * 9;
      ctx.fillStyle = `rgba(${110 + R() * 40},${100 + R() * 30},${90 + R() * 20},${0.35 + R() * 0.4})`;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r, R() * 3, 0, TAU); ctx.fill();
    }
  } else if (T.kind === 'moon') {
    const mx = V.cw * 0.16, my = fr.top + 70, mr = Math.min(V.cw, V.ch) * 0.08;
    const g = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr);
    g.addColorStop(0, '#c9cdd2'); g.addColorStop(1, '#4a5058');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    const sh = ctx.createLinearGradient(mx, my, mx + V.cw * 0.4, my + V.ch * 0.25);
    sh.addColorStop(0, 'rgba(0,0,0,0.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(mx - mr * 0.7, my + mr * 0.7); ctx.lineTo(mx + mr * 0.7, my - mr * 0.7); ctx.lineTo(V.cw * 0.62, fr.by); ctx.lineTo(V.cw * 0.4, fr.bottom); ctx.closePath(); ctx.fill();
  } else if (T.kind === 'debris') {
    ctx.strokeStyle = 'rgba(160,150,140,0.35)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) { const x = R() * V.cw, y = fr.top + R() * (fr.bottom - fr.top), l = 2 + R() * 7, a = R() * 3 + t * 0.1 * (R() - 0.5); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    const g = ctx.createRadialGradient(V.cw * 0.7, fr.by, 10, V.cw * 0.7, fr.by, V.cw * 0.5); g.addColorStop(0, 'rgba(120,70,60,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, V.cw, V.ch);
  }
  ctx.restore();
}
function planetDefPos(P, id, fr) {
  // where a ground objective sits on the visible cap of the planet
  const n = W.nodes[id], u = n.x / 1000;
  const a = -Math.PI / 2 + (u - 0.5) * 1.3;
  return { x: fr.pcx + Math.cos(a) * fr.R * 0.98, y: fr.pcy + Math.sin(a) * fr.R * 0.98 };
}

function renderOrbit(ctx) {
  if (!W.systems[V.sys]) fixViewAfterSwap();
  const S = W.systems[V.sys], P = W.planets[S.planetId], E = S.orbit.eng;
  if (!E) return renderOrbitParked(ctx);
  drawStarfield(ctx, 0.05);
  const fr = battleFrame();
  drawTerrainBackdrop(ctx, V.sys, fr);
  drawPlanetGfx(ctx, P.id, fr.pcx, fr.pcy, fr.R, P.biome, { spin: 0.012 });
  const lay = battleLayout(V.sys, E, fr);
  const side = viewSide(), omni = omniscient() || !side;
  const t = performance.now() / 1000;
  // ground objectives that fight in orbit
  for (const id of P.nodes || []) {
    const k = ORBITAL_DEF[id]; if (!k) continue;
    const p = planetDefPos(P, id, fr), own = W.nodes[id].owner;
    ctx.fillStyle = own ? FAC[own].fill : '#888'; ctx.strokeStyle = '#0b1118'; ctx.lineWidth = 1.2;
    ctx.beginPath(); if (k === 'ion') { ctx.arc(p.x, p.y, 5, 0, TAU); } else if (k === 'shield') { ctx.arc(p.x, p.y, 7, Math.PI, 0); } else ctx.rect(p.x - 5, p.y - 5, 10, 10); ctx.fill(); ctx.stroke();
    if (k === 'shield' && own) { ctx.strokeStyle = 'rgba(140,210,255,0.5)'; ctx.beginPath(); ctx.arc(p.x, p.y, 22, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    if (k === 'platform' && own) { const hp = S.orbit.plat && S.orbit.plat[id] !== undefined ? S.orbit.plat[id] : 1; for (let i = 0; i < 3; i++) { const px = p.x + (i - 1) * 26, py = p.y - 26 - (i % 2) * 8; ctx.fillStyle = hp > 0.05 ? FAC[own].fill : '#555'; ctx.fillRect(px - 4, py - 4, 8, 8); ctx.strokeRect(px - 4, py - 4, 8, 8); } }
    V.picks.push({ kind: 'def', id, x: p.x, y: p.y, r: 12 });
  }
  // ships, back to front
  const list = [...lay.values()].sort((a, b) => a.y - b.y);
  SPOS.clear(); for (const o of list) SPOS.set(o.s.id, { x: o.x, y: o.y, sz: o.sz, side: o.side, cls: o.s.cls });
  const capId = PL.captain && !PL.observer ? PL.shipId : null;
  const myFleet = !PL.observer ? fleetsAt(V.sys, PL.side)[0] : null;
  for (const o of list) {
    const s = o.s, mine = omni || o.side === side;
    const ion = ionized(s);
    // shield shimmer when hit
    const hitA = clamp(1 - (W.t - s.hitT) / 1.2, 0, 1) * (s.shield / Math.max(1, s.maxShield));
    if (hitA > 0.02) { ctx.strokeStyle = `rgba(130,210,255,${0.55 * hitA})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.sz * 0.62, o.sz * 0.36, 0, 0, TAU); ctx.stroke(); }
    drawShipSil(ctx, s.cls, o.side, o.x, o.y, o.sz, o.facing, { ion, sel: (V.sel && V.sel.kind === 'fleet' && V.sel.id === o.f.id) || (V.sel && V.sel.kind === 'ship' && V.sel.id === s.id), jump: !!o.f.jump });
    // fires and crits
    const nf = Object.keys(s.fire || {}).length;
    for (let i = 0; i < nf; i++) { const fx = o.x + Math.sin(i * 2.3 + s.id) * o.sz * 0.3, fy = o.y + Math.cos(i * 1.7 + s.id) * o.sz * 0.12; const fl = 0.6 + 0.4 * Math.sin(t * 9 + i * 3); ctx.fillStyle = `rgba(255,${120 + 60 * fl},40,${0.85 * fl})`; ctx.beginPath(); ctx.arc(fx, fy, 2.4 + fl * 1.6, 0, TAU); ctx.fill(); }
    if (ion) { ctx.strokeStyle = 'rgba(190,235,255,0.9)'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { ctx.beginPath(); let px = o.x - o.sz * 0.4, py = o.y; ctx.moveTo(px, py); for (let k = 0; k < 5; k++) { px += o.sz * 0.18; py = o.y + (Math.random() - 0.5) * o.sz * 0.4; ctx.lineTo(px, py); } ctx.stroke(); } }
    // bars
    const hf = mine ? s.hull / s.maxHull : Math.round(s.hull / s.maxHull * 10) / 10, sf = s.shield / Math.max(1, s.maxShield);
    const bw = o.sz * 0.9, bx = o.x - bw / 2, byy = o.y + o.sz * 0.34;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, byy, bw, 5);
    ctx.fillStyle = strColor(hf); ctx.fillRect(bx, byy, bw * clamp(hf, 0, 1), 2.5);
    ctx.fillStyle = '#7fd4ff'; ctx.fillRect(bx, byy + 2.5, bw * clamp(sf, 0, 1), 2.5);
    if (capId === s.id) { ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, o.sz * 0.62, 0, TAU); ctx.stroke(); textOutlined(ctx, 'YOUR SHIP', o.x, byy + 13, { font: `700 11px ${FONT_C}`, color: '#ffd36b' }); }
    else if (SHIP[s.cls].cls === 'capital' || (V.sel && V.sel.kind === 'ship' && V.sel.id === s.id)) textOutlined(ctx, mine ? s.name : SHIP[s.cls].short, o.x, byy + 13, { font: `600 10px ${FONT_C}`, color: '#cfd8e3' });
    // targeting marks: the admiral's focus (red) and the captain's target (gold)
    const focus = myFleet && myFleet.focus === s.id, ctgt = capId && captainShip() && captainShip().s.tgt === s.id;
    if (focus || ctgt) { ctx.strokeStyle = ctgt ? '#ffd36b' : '#ff5a4a'; ctx.lineWidth = 1.6; const r = o.sz * 0.58; ctx.beginPath(); for (const a of [0, 1, 2, 3]) { const an = a * Math.PI / 2 + t * 0.6; ctx.moveTo(o.x + Math.cos(an) * r, o.y + Math.sin(an) * r); ctx.lineTo(o.x + Math.cos(an) * r * 0.7, o.y + Math.sin(an) * r * 0.7); } ctx.stroke(); }
    V.picks.push({ kind: 'ship', id: s.id, fleet: o.f.id, side: o.side, x: o.x, y: o.y, r: Math.max(14, o.sz * 0.5) });
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // turbolaser fire
  for (const sh of S.orbit.shots || []) {
    const a = lay.get(sh.from), b = lay.get(sh.to); if (!a || !b) continue;
    const age = W.t - sh.t; if (age < 0 || age > 1) continue;
    const f = clamp(age * 1.6, 0, 1);
    const x0 = lerp(a.x, b.x, f), y0 = lerp(a.y, b.y, f), x1 = lerp(a.x, b.x, Math.min(1, f + 0.12)), y1 = lerp(a.y, b.y, Math.min(1, f + 0.12));
    ctx.strokeStyle = FAC[sh.side].bolt; ctx.globalAlpha = 0.9; ctx.lineWidth = SHIP[a.s.cls].cls === 'capital' ? 2.4 : 1.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (f > 0.9) { ctx.fillStyle = FAC[sh.side].bolt; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(b.x + (Math.random() - 0.5) * b.sz * 0.4, b.y + (Math.random() - 0.5) * b.sz * 0.2, 3, 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  // squadrons: the dogfight between the lines, bombers streaming at their targets
  const gapL = [...lay.values()].filter(o => o.side === REP), gapR = [...lay.values()].filter(o => o.side === CIS);
  const lx = gapL.length ? Math.max(...gapL.map(o => o.x)) : fr.cx - 80, rx = gapR.length ? Math.min(...gapR.map(o => o.x)) : fr.cx + 80;
  for (const sd of SIDES) {
    const fl = fleetsAt(V.sys, sd);
    const F = sumOf(fl, f => f.fighters), B = sumOf(fl, f => f.bombers || 0);
    const nF = Math.min(90, Math.round(F * 6)), nB = Math.min(36, Math.round(B * 5));
    ctx.fillStyle = FAC[sd].bolt;
    for (let i = 0; i < nF; i++) {
      const ph = t * (0.18 + (i % 5) * 0.03) + i * 1.7;
      const x = lerp(lx, rx, 0.5 + 0.5 * Math.sin(ph) * 0.9) + Math.sin(ph * 2.3 + i) * 18;
      const y = fr.by + Math.sin(ph * 1.3 + i * 0.7) * (fr.bottom - fr.top) * 0.3;
      ctx.beginPath(); ctx.moveTo(x + 3 * (sd === REP ? 1 : -1), y); ctx.lineTo(x - 2 * (sd === REP ? 1 : -1), y - 2); ctx.lineTo(x - 2 * (sd === REP ? 1 : -1), y + 2); ctx.closePath(); ctx.fill();
    }
    const foeLine = sd === REP ? gapR : gapL;
    const strikeF = fl.find(f => f.strike && W.t - f.strike.t < 20);
    for (let i = 0; i < nB; i++) {
      const tgt = (strikeF && lay.get(strikeF.strike.tgt)) || foeLine[i % Math.max(1, foeLine.length)];
      if (!tgt) break;
      const home = sd === REP ? lx : rx;
      const ph = (t * (strikeF ? 0.5 : 0.22) + i * 0.137) % 1;
      const x = lerp(home, tgt.x, ph), y = lerp(fr.by + Math.sin(i * 2.1) * 60, tgt.y, ph) + Math.sin(ph * Math.PI) * -24;
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
    }
  }
  // effects: explosions, ion strikes, platform fire, critical hits
  for (const x of S.orbit.fx || []) {
    const age = W.t - x.t; if (age < 0) continue;
    if (x.kind === 'boom') {
      const p = lay.get(x.ship) || SPOS.get(x.ship) || (SPACE.lastPos && SPACE.lastPos.get(x.ship)); if (!p || age > 4) continue;
      const k = age / 4, sz = shipSize(x.cls) * fr.z;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(p.x, p.y, sz * (0.2 + k * 0.9), 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, sz * (0.4 + k * 1.6), 0, TAU); ctx.stroke();
      for (let i = 0; i < 10; i++) { const a = i * 0.63 + x.ship; ctx.fillStyle = '#ffcf80'; ctx.fillRect(p.x + Math.cos(a) * sz * k * 1.8, p.y + Math.sin(a) * sz * k * 1.1, 2, 2); }
      ctx.globalAlpha = 1;
    } else if (x.kind === 'ion' && age < 1.4) {
      const p = lay.get(x.ship); if (!p) continue;
      const src = planetDefPos(P, x.node, fr);
      ctx.strokeStyle = `rgba(170,230,255,${1 - age / 1.4})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(src.x, src.y); for (let k = 1; k <= 8; k++) ctx.lineTo(lerp(src.x, p.x, k / 8) + (k < 8 ? (Math.random() - 0.5) * 18 : 0), lerp(src.y, p.y, k / 8)); ctx.stroke();
    } else if (x.kind === 'plat' && age < 0.5) {
      const p = lay.get(x.ship); if (!p) continue;
      const src = planetDefPos(P, x.node, fr);
      ctx.strokeStyle = FAC[x.side].bolt; ctx.globalAlpha = 1 - age * 2; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(src.x, src.y - 26); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (x.kind === 'crit' && age < 0.8) {
      const p = lay.get(x.ship); if (!p) continue;
      ctx.fillStyle = `rgba(255,220,150,${1 - age / 0.8})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * 0.4 * (1 + age), 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  SPACE.lastPos = new Map(SPOS);
  // fleet labels and the engagement banner
  for (const sd of SIDES) {
    const fl = fleetsAt(V.sys, sd); if (!fl.length) continue;
    const arr = [...lay.values()].filter(o => o.side === sd); if (!arr.length) continue;
    const ax = sumOf(arr, o => o.x) / arr.length, ay = Math.min(...arr.map(o => o.y - o.sz * 0.5)) - 22;
    const f = fl[0], known = omni || sd === side;
    const mode = known ? [f.stance === 'engage' ? 'engaging' : f.stance === 'hold' ? 'holding range' : 'withdrawing', f.mode === 'screen' ? 'screening' : f.mode === 'guns' ? 'under the guns' : '', f.jump ? 'JUMPING' : ''].filter(Boolean).join(' · ') : '';
    const label = (known ? f.name : (sd === REP ? 'Republic fleet' : 'Separatist fleet')) + (mode ? ' — ' + mode : '');
    ctx.font = `700 13px ${FONT_C}`; const lw = ctx.measureText(label).width;
    textOutlined(ctx, label, clamp(ax, fr.left + lw / 2 + 4, fr.right - lw / 2 - 4), Math.max(fr.top + 74, ay), { font: `700 13px ${FONT_C}`, color: FAC[sd].text });
  }
  drawEngagementBanner(ctx, S, E, fr);
}
function drawEngagementBanner(ctx, S, E, fr) {
  const w = Math.min(440, fr.w - 20), x = fr.cx - w / 2, y = fr.top;
  ctx.fillStyle = 'rgba(8,12,18,0.78)'; ctx.fillRect(x, y, w, 40); ctx.strokeStyle = 'rgba(160,190,220,0.25)'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 39);
  const T = SPACE_TERRAIN[S.id];
  textOutlined(ctx, `${S.name.toUpperCase()} — ${PHASE_NAME[E.phase].toUpperCase()}`, fr.cx, y + 13, { font: `700 13px ${FONT_C}`, color: E.phase === 'brawl' ? '#ffb27a' : '#e6edf5' });
  // range bar: long | closing | broadsides
  const bx = x + 16, bw = w - 32, by = y + 27;
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, by, bw, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(bx + bw * 0.333, by - 1, 1, 7); ctx.fillRect(bx + bw * 0.666, by - 1, 1, 7);
  const px = bx + bw * (1 - E.range);
  ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.moveTo(px, by - 3); ctx.lineTo(px + 5, by + 2.5); ctx.lineTo(px, by + 8); ctx.lineTo(px - 5, by + 2.5); ctx.closePath(); ctx.fill();
  ctx.font = `600 10px ${FONT_C}`; ctx.fillStyle = '#9fb0c2'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('long range', bx, by + 12); ctx.textAlign = 'center'; ctx.fillText('closing', bx + bw / 2, by + 12); ctx.textAlign = 'right'; ctx.fillText('broadsides', bx + bw, by + 12);
  const lostR = E.lost.REP.length, lostC = E.lost.CIS.length;
  textOutlined(ctx, `${fmtDur(W.t - E.t0)} · ships lost: ${FAC.REP.short} ${lostR} / ${FAC.CIS.short} ${lostC}${T ? ' · ' + T.name : ''}${E.ambush && W.t < E.ambushT ? ' · AMBUSH' : ''}`, fr.cx, y + 54, { font: `600 11px ${FONT_C}`, color: '#cfd8e3' });
}
// fleets parked in orbit, no fight: the old ring layout
function renderOrbitParked(ctx) {
  drawStarfield(ctx, 0.05);
  const S = W.systems[V.sys], P = W.planets[S.planetId];
  const view = orbitView(V.sys);
  const lay = shipPositions(V.sys, view);
  const { cx, cy, R } = lay;
  ctx.strokeStyle = 'rgba(160,190,220,0.18)'; ctx.lineWidth = 1; ctx.setLineDash([4, 8]);
  for (const k of [1.38, 1.92]) { ctx.beginPath(); ctx.ellipse(cx, cy, R * k, R * k * 0.62, 0, 0, TAU); ctx.stroke(); }
  ctx.setLineDash([]);
  const behind = lay.list.filter(o => Math.sin(o.a) < 0), front = lay.list.filter(o => Math.sin(o.a) >= 0);
  const capId = PL.captain && !PL.observer ? PL.shipId : null;
  const drawShips = arr => { for (const o of arr) {
    const sel = V.sel && V.sel.kind === 'fleet' && V.sel.id === o.f.id;
    V.picks.push({ kind: 'ship', id: o.s.id, fleet: o.f.id, side: o.side, x: o.x, y: o.y, r: 20 });
    const sz = shipSize(o.s.cls) * clamp(V.cam.orbit.s, 0.8, 1.3) * 0.8;
    drawShipSil(ctx, o.s.cls, o.side, o.x, o.y, sz, o.a + Math.PI / 2 * (o.side === REP ? 1 : -1), { sel });
    const hf = o.s.hull <= 1 ? o.s.hull : o.s.hull / o.s.maxHull;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(o.x - sz * 0.45, o.y + sz * 0.36, sz * 0.9, 3); ctx.fillStyle = strColor(hf); ctx.fillRect(o.x - sz * 0.45, o.y + sz * 0.36, sz * 0.9 * clamp(hf, 0, 1), 3);
    if (capId === o.s.id) { ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, sz * 0.7, 0, TAU); ctx.stroke(); textOutlined(ctx, 'YOUR SHIP', o.x, o.y - sz * 0.6, { font: `700 11px ${FONT_C}`, color: '#ffd36b' }); }
  } };
  drawShips(behind);
  drawPlanetGfx(ctx, P.id, cx, cy, R, P.biome, { spin: 0.012 });
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const bl of S.orbit.bombardLog) {
    const age = W.t - bl.t; if (age > 4) continue;
    const shooters = lay.list.filter(o => o.side === bl.side && SHIP[o.s.cls].cls !== 'transport');
    ctx.strokeStyle = FAC[bl.side].bolt; ctx.globalAlpha = 1 - age / 4; ctx.lineWidth = 2.2;
    for (const o of shooters) { ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(cx + R * 0.2, cy + R * 0.1); ctx.stroke(); }
  }
  for (const sd of SIDES) {
    const fl = fleetsAt(V.sys, sd).filter(f => f.troops.length);
    if (!fl.length || (P.landBlocked && P.landBlocked[sd])) continue;
    const srcs = lay.list.filter(o => o.side === sd && SHIP[o.s.cls].cargo);
    ctx.fillStyle = FAC[sd].bolt;
    const t = performance.now() / 1000;
    srcs.forEach((o, i) => { for (let k = 0; k < 3; k++) { const ph = (t * 0.3 + k / 3 + i * 0.2) % 1; ctx.globalAlpha = 1 - ph; ctx.fillRect(lerp(o.x, cx, ph * 0.85) - 1.5, lerp(o.y, cy, ph * 0.85) - 1.5, 3, 3); } });
  }
  ctx.restore();
  drawShips(front);
  const sides = {};
  for (const o of lay.list) (sides[o.side] = sides[o.side] || []).push(o);
  for (const sd in sides) {
    const arr = sides[sd], ax = sumOf(arr, o => o.x) / arr.length, ay = Math.min(...arr.map(o => o.y)) - 34;
    const f = view.fleets.find(x => x.side === sd);
    textOutlined(ctx, (f ? f.name : '') + (f && f.stance ? ' · ' + f.stance : ''), ax, ay, { font: `700 14px ${FONT_C}`, color: FAC[sd].text });
  }
  textOutlined(ctx, `${S.name.toUpperCase()} — ORBIT`, cx, cy + R * 1.92 * 0.62 + 46, { font: `700 18px ${FONT_C}` });
  if (!lay.list.length) textOutlined(ctx, 'No fleets in orbit', cx, cy - R * 1.4, { font: `600 14px ${FONT_C}`, color: '#9fb0c2' });
  else if (fleetsAt(V.sys).some(f => f.ships.some(s => s.sub && Object.values(s.sub).some(v => v < 0.95)))) textOutlined(ctx, 'Repair crews at work', cx, cy + R * 1.92 * 0.62 + 66, { font: `600 12px ${FONT_C}`, color: '#9fb0c2' });
}

// ---------------------------------------------------------------------------
// Levels 7-8: star map (galaxy with the sector inside it)
// ---------------------------------------------------------------------------
function buildGalaxy() {
  const S = 1100, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), R = mulberry32(2024);
  c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, S, S);
  const core = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.22);
  core.addColorStop(0, 'rgba(255,236,200,0.85)'); core.addColorStop(0.35, 'rgba(255,200,150,0.35)'); core.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = core; c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46000; i++) {
    const arm = i % 2, r = Math.pow(R(), 0.55) * S * 0.46;
    const th = Math.log(r / 18 + 1) * 2.35 + arm * Math.PI + (R() - 0.5) * (0.9 - r / S);
    const sc = (R() - 0.5) * (18 + r * 0.16);
    const x = S / 2 + Math.cos(th) * r + Math.cos(th + 1.57) * sc, y = S / 2 + Math.sin(th) * r * 0.92 + Math.sin(th + 1.57) * sc;
    const b = R();
    c.fillStyle = r < S * 0.12 ? `rgba(255,220,180,${0.06 + b * 0.12})` : b > 0.985 ? 'rgba(160,200,255,0.55)' : `rgba(${150 + b * 80},${170 + b * 60},255,${0.05 + b * 0.12})`;
    c.fillRect(x, y, b > 0.99 ? 2 : 1.3, b > 0.99 ? 2 : 1.3);
  }
  c.globalCompositeOperation = 'source-over';
  SPACE.galaxy = cv;
}

function sectorView() {
  const side = viewSide();
  if (omniscient() || !side) {
    const sys = {}; for (const id in W.systems) sys[id] = { control: W.planets[id].control, orbit: W.systems[id].orbit.control, fleets: fleetsAt(id).map(f => fleetRec(f, true, 7)), vis: true };
    return { systems: sys, transit: liveFleets().filter(f => !f.loc.sys).map(f => fleetRec(f, true, 7)), lastSeen: [] };
  }
  return belief(side, 7) || { systems: {}, transit: [], lastSeen: [] };
}

function renderStar(ctx) {
  drawStarfield(ctx, 0.15);
  if (!SPACE.galaxy) buildGalaxy();
  const c = V.cam.star, s = c.s, L = V.level, gf = galaxyFit();
  const [gx, gy] = starToScreen(0, 0);
  const ga = clamp(1.25 - s / (gf * 16), 0.12, 1);
  ctx.globalAlpha = ga; ctx.drawImage(SPACE.galaxy, gx - 50 * s, gy - 50 * s, 1100 * s, 1100 * s); ctx.globalAlpha = 1;
  const side = viewSide();
  updateSecView();
  renderFrontsStar(ctx, s, gf, L, omniscient() ? null : side);
  // regions (galactic level)
  if (L === 8) {
    const [cx, cy] = starToScreen(500, 500);
    ctx.strokeStyle = 'rgba(180,200,230,0.12)'; ctx.setLineDash([3, 6]);
    for (const [r, name] of [[130, 'CORE'], [270, 'MID RIM'], [430, 'OUTER RIM']]) { ctx.beginPath(); ctx.ellipse(cx, cy, r * s, r * s * 0.92, 0, 0, TAU); ctx.stroke(); textOutlined(ctx, name, cx, cy - r * s * 0.92 + 12, { font: `600 11px ${FONT_C}`, color: 'rgba(200,215,235,0.55)', lw: 0 }); }
    ctx.setLineDash([]);
    const sp = sectorPos(activeSec()), [sx, sy] = starToScreen(sp.x * 1000, sp.y * 1000);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 400);
    ctx.strokeStyle = `rgba(255,220,140,${0.5 + pulse * 0.4})`; ctx.lineWidth = 2; ctx.strokeRect(sx - 34 * s - 6, sy - 22 * s - 6, 68 * s + 12, 44 * s + 12);
    V.picks.push({ kind: 'sector', id: activeSec(), x: sx, y: sy, r: Math.max(40, 40 * s) });
    textOutlined(ctx, `${W.sector.name.toUpperCase()} — in view`, sx, sy - 22 * s - 18, { font: `700 13px ${FONT_C}`, color: '#ffe3a6' });
  }
  // sector detail
  const SV = sectorView();
  const lanes = W.sector.lanes;
  const sysScreen = id => { const g = sysGal(id); return starToScreen(g.x, g.y); };
  const detail = clamp((s / gf - 4) / 8, 0, 1);
  ctx.save(); ctx.globalAlpha = 0.25 + detail * 0.75;
  for (const l of lanes) {
    const [ax, ay] = sysScreen(l.a), [bx, by] = sysScreen(l.b);
    ctx.strokeStyle = 'rgba(140,200,255,0.25)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,225,255,0.7)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 8]); ctx.lineDashOffset = -(performance.now() / 40) % 10; ctx.stroke(); ctx.setLineDash([]);
    if (detail > 0.5) { textOutlined(ctx, `${l.dur}s jump`, (ax + bx) / 2, (ay + by) / 2 - 8, { font: `500 11px ${FONT_C}`, color: '#9fb4c8', lw: 2 }); }
  }
  for (const sd of SIDES) {
    const E = W.sector.entry[sd], eg = entryGal(sd), [ex, ey] = starToScreen(eg.x, eg.y), [tx, ty] = sysScreen(E.sys);
    ctx.strokeStyle = sd === REP ? 'rgba(79,163,255,0.5)' : 'rgba(255,106,77,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    if (detail > 0.5) textOutlined(ctx, E.name + (sd === REP ? ' (to the Core)' : ' (to the Outer Rim)'), lerp(ex, tx, 0.35), lerp(ey, ty, 0.35) - 10, { font: `600 11px ${FONT_C}`, color: FAC[sd].text });
  }
  ctx.restore();
  for (const id in W.systems) {
    const S = W.systems[id], [sx, sy] = sysScreen(id), rec = SV.systems[id] || {};
    const pr = clamp(8 + detail * 22, 6, 30);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, pr * 2.4); glow.addColorStop(0, 'rgba(255,230,180,0.45)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, pr * 2.4, 0, TAU); ctx.fill();
    drawPlanetGfx(ctx, id, sx, sy, pr, W.planets[id].biome, { spin: 0.05 });
    V.picks.push({ kind: 'sys', id, x: sx, y: sy, r: pr + 12 });
    if (detail > 0.2) {
      const ctl = rec.control;
      ctx.lineWidth = 4;
      if (ctl === null || ctl === undefined) { ctx.strokeStyle = 'rgba(160,160,160,0.6)'; ctx.beginPath(); ctx.arc(sx, sy, pr + 6, 0, TAU); ctx.stroke(); }
      else { ctx.strokeStyle = FAC.CIS.col; ctx.beginPath(); ctx.arc(sx, sy, pr + 6, -Math.PI / 2 + TAU * ctl, Math.PI * 1.5); ctx.stroke(); ctx.strokeStyle = FAC.REP.col; ctx.beginPath(); ctx.arc(sx, sy, pr + 6, -Math.PI / 2, -Math.PI / 2 + TAU * ctl); ctx.stroke(); }
      const o = rec.orbit;
      if (o !== null && o !== undefined) { ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.strokeStyle = o >= 0.6 ? FAC.REP.col : o <= -0.6 ? FAC.CIS.col : '#f2c14b'; ctx.beginPath(); ctx.arc(sx, sy, pr + 13, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      textOutlined(ctx, S.name.toUpperCase(), sx, sy + pr + 26, { font: `700 ${clamp(11 + detail * 5, 11, 16)}px ${FONT_C}` });
      if (detail > 0.6) textOutlined(ctx, `${ctl === null || ctl === undefined ? 'no intel' : Math.round(ctl * 100) + '% Republic'} · orbit ${o === null || o === undefined ? '?' : o >= 0.6 ? 'Republic' : o <= -0.6 ? 'Separatist' : 'contested'}`, sx, sy + pr + 42, { font: `500 12px ${FONT_B}`, color: '#b9c6d4' });
      // fleets at the system
      let k = 0;
      for (const f of (rec.fleets || [])) {
        const isSel = V.sel && V.sel.kind === 'fleet' && V.sel.id === f.id;
        const fx = sx + (f.side === REP ? -1 : 1) * (pr + 44), fy = sy - 16 + (k++ % 3) * 30;
        V.picks.push({ kind: 'fleet', id: f.id, x: fx, y: fy, r: 16 });
        drawCounter(ctx, fx, fy, 26, { side: f.side, sym: 'air', label: detail > 0.6 ? (f.name.length > 18 ? f.name.slice(0, 17) + '…' : f.name) : null, sub: detail > 0.6 ? `${f.ships.length} ships${f.troops ? ' · ' + f.troops + ' bn' : ''}` : null, sel: isSel, est: f.side !== side && side });
      }
    }
  }
  // fleets in hyperspace
  for (const f of SV.transit || []) {
    const fl = W.fleets[f.id]; if (!fl || fl.destroyed || fl.loc.sys) continue;
    const a = fl.loc.from === 'entry' ? entryGal(fl.side) : sysGal(fl.loc.from), b = sysGal(fl.loc.to);
    const p = clamp((W.t - fl.loc.t0) / (fl.loc.t1 - fl.loc.t0), 0, 1);
    const [fx, fy] = starToScreen(lerp(a.x, b.x, p), lerp(a.y, b.y, p));
    V.picks.push({ kind: 'fleet', id: f.id, x: fx, y: fy, r: 14 });
    drawCounter(ctx, fx, fy, 22, { side: f.side, sym: 'air', label: detail > 0.5 ? f.name : null, sub: detail > 0.5 ? `ETA ${fmtDur(fl.loc.t1 - W.t)}` : null, sel: V.sel && V.sel.kind === 'fleet' && V.sel.id === f.id });
  }
  for (const f of SV.lastSeen || []) {
    const [sx, sy] = sysScreen(f.sys);
    drawCounter(ctx, sx + 60, sy + 34, 20, { side: f.side, sym: 'air', est: true, stale: true, alpha: 0.45, label: detail > 0.6 ? `last seen ${fmtAgo(W.t - f.t)}` : null });
  }
}

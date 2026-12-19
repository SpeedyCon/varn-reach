// ============================================================================
//  PLANET & THEATER RENDERER — levels 4 (theater) and 5 (planetary campaign)
// ============================================================================
const PTEX = { w: 1600, h: 800 };

function desertColor(N, x, y) {
  // x in [0,1000], y in [0,500] planet-map units
  const e = N.fbm(x / 150, y / 150, 5);
  const dune = Math.sin((x * 0.85 + y * 0.35) / 5.5 + N.fbm(x / 60, y / 60, 3) * 9) * 0.5 + 0.5;
  const ridge = N.ridged(x / 70 + 13, y / 70 - 4, 4);
  const southM = smoothstep(clamp((y - 290) / 90, 0, 1)) * smoothstep(clamp((x - 470) / 120, 0, 1));
  const basin = smoothstep(clamp((330 - x) / 200, 0, 1)) * smoothstep(clamp((230 - y) / 140, 0, 1));
  let c = mixRgb([214, 178, 122], [192, 150, 98], clamp(0.5 + e * 1.4, 0, 1));
  // dune sea striping in the centre
  const duneMask = (1 - southM) * (1 - basin);
  c = mixRgb(c, mixRgb([226, 192, 135], [182, 140, 90], dune), duneMask * 0.45);
  // basin: greyer hardpan + salt
  c = mixRgb(c, [168, 158, 135], basin * 0.65);
  const salt = N.n2(x / 38 + 7, y / 38) > 0.42 ? 1 : 0;
  c = mixRgb(c, [229, 222, 204], basin * salt * 0.8);
  // red mesas in the south-east, cut by canyons
  const mesa = ridge > 0.72 ? 1 : 0;
  c = mixRgb(c, mesa ? [176, 96, 62] : [150, 86, 58], southM * 0.75);
  const canyon = N.ridged(x / 45 - 30, y / 45 + 8, 3);
  if (canyon > 0.86) c = mixRgb(c, [96, 58, 38], southM * 0.8 + 0.15);
  c.e = e + mesa * southM * 0.25 + dune * duneMask * 0.04;
  return c;
}

// ---- Mirrin (jungle) and Kelvarek (foundry world) geography ---------------------------
const MIRRIN_RIVERS = [
  { w: 7, pts: [[1010, 380], [900, 352], [790, 326], [700, 345], [640, 348], [575, 305], [505, 258], [455, 222], [400, 204], [330, 214], [262, 202], [196, 216], [110, 228]] },
  { w: 4, pts: [[330, 214], [268, 252], [190, 282], [95, 300]] },
  { w: 4, pts: [[262, 202], [214, 170], [160, 150], [100, 140]] },
  { w: 4.5, pts: [[455, 505], [438, 452], [430, 405], [468, 352], [522, 292]] },
];
const KELV_LAVA = [
  { w: 6, pts: [[-10, 95], [90, 128], [170, 168], [235, 190], [292, 186], [350, 150], [400, 92], [430, 20], [440, -10]] },
  { w: 4, pts: [[600, 510], [640, 455], [700, 430], [760, 450], [830, 420], [880, 400], [1010, 380]] },
];
const KELV_RAILS = [[[300, 362], [472, 240]], [[300, 362], [568, 402], [865, 330]], [[472, 240], [705, 258], [865, 330]], [[135, 250], [300, 362]]];
const KELV_URBAN = [[568, 402, 85], [705, 258, 95], [865, 330, 125], [472, 240, 60], [790, 300, 80]];
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
// distance (in map units, minus half the channel width) to the nearest channel, on a 2-unit grid
function channelField(lines) {
  const gw = 501, gh = 251, F = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x = gx * 2, y = gy * 2; let m = 1e9;
    for (const L of lines) for (let k = 1; k < L.pts.length; k++) { const a = L.pts[k - 1], b = L.pts[k]; const d = segDist(x, y, a[0], a[1], b[0], b[1]) - L.w; if (d < m) m = d; }
    F[gy * gw + gx] = m;
  }
  return (x, y) => {
    const fx = clamp(x / 2, 0, gw - 1.001), fy = clamp(y / 2, 0, gh - 1.001), ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * gw + ix;
    return (F[i] * (1 - tx) + F[i + 1] * tx) * (1 - ty) + (F[i + gw] * (1 - tx) + F[i + gw + 1] * tx) * ty;
  };
}
const GEO = {};
function planetBiome(pid) { return (W && W.planets && W.planets[pid] && W.planets[pid].biome) || { tessaro: 'desert', mirrin: 'jungle', kelvarek: 'industrial' }[pid] || 'desert'; }
function planetGeo(pid) {
  if (GEO[pid]) return GEO[pid];
  const known = { tessaro: 4242, mirrin: 777, kelvarek: 1313 };
  const G = { N: makeNoise(known[pid] || (hashStr(pid) % 99991) + 17) };
  if (pid === 'mirrin') G.river = channelField(MIRRIN_RIVERS);
  else if (pid === 'kelvarek') G.lava = channelField(KELV_LAVA);
  else {
    // the other sectors' worlds: a river across a jungle world, a molten channel across a foundry world
    const R = seededRand(hashStr(pid + ':geo')), b = planetBiome(pid);
    const path = (y0, y1) => { const pts = []; for (let k = 0; k <= 6; k++) pts.push([-10 + k * 170, y0 + (y1 - y0) * k / 6 + (R() - 0.5) * 120]); return pts; };
    if (b === 'jungle') G.river = channelField([{ w: 6.5, pts: path(150 + R() * 200, 150 + R() * 200) }, { w: 4, pts: [[300 + R() * 400, 510], [320 + R() * 300, 380], [330 + R() * 300, 260]] }]);
    if (b === 'industrial') G.lava = channelField([{ w: 5, pts: path(60 + R() * 120, 360 + R() * 120) }]);
  }
  return (GEO[pid] = G);
}
function jungleColor(G, x, y) {
  const N = G.N;
  const e = N.fbm(x / 110, y / 110, 5), hills = N.ridged(x / 80 + 7, y / 80 - 3, 4);
  const east = smoothstep(clamp((x - 780) / 200, 0, 1));
  const temple = Math.max(0, 1 - Math.hypot(x - 255, y - 268) / 48);
  let elev = e * 0.6 + hills * east * 0.6 + temple * 0.5;
  // canopy
  let c = mixRgb([38, 84, 40], [70, 122, 52], clamp(0.5 + e * 1.5 + N.n2(x / 18, y / 18) * 0.25, 0, 1));
  c = mixRgb(c, [58, 92, 50], east * clamp(hills, 0, 1) * 0.6);
  // wetland around the Mire
  const wet = clamp((1 - Math.hypot((x - 700) / 140, (y - 175) / 90)) * 1.6 + N.fbm(x / 40, y / 40, 3), 0, 1);
  c = mixRgb(c, [86, 104, 64], wet * 0.7);
  if (wet > 0.45 && N.n2(x / 9 + 3, y / 9) > 0.25) c = mixRgb(c, [54, 92, 96], 0.75);
  // farmland and clearings
  const farm = clamp(1 - Math.hypot(x - 205, y - 110) / 95, 0, 1);
  if (farm > 0) { const cell = ((Math.floor((x + 400) / 17) * 7 + Math.floor((y + 400) / 13) * 13) % 5); c = mixRgb(c, [[150, 160, 86], [118, 146, 70], [170, 158, 98], [96, 132, 64], [138, 150, 80]][cell], smoothstep(farm) * 0.85); }
  for (const [cx, cy, r, col] of [[335, 85, 22, [124, 140, 80]], [830, 245, 24, [112, 92, 60]], [255, 268, 14, [150, 140, 110]]]) { const f = clamp(1 - Math.hypot(x - cx, y - cy) / r, 0, 1); if (f > 0) c = mixRgb(c, col, smoothstep(f)); }
  // the sea and the harbour bay
  const coast = 122 + 26 * Math.sin(y / 63 + 0.4) + N.fbm(y / 40, 3.1, 3) * 34;
  const bay = Math.hypot(x - 145, y - 118) < 26 + N.n2(x / 9, y / 9) * 6;
  const sea = x < coast || bay;
  // rivers of the delta
  const rd = G.river(x + N.n2(x / 30, y / 30) * 6, y + N.n2(x / 30 + 9, y / 30) * 6);
  if (sea) { const depth = clamp((coast - x) / 60, 0, 1); c = mixRgb([58, 118, 132], [28, 64, 98], bay ? 0.35 : depth); elev = -0.2; }
  else if (rd < 0) { c = mixRgb([66, 112, 116], [44, 90, 108], clamp(-rd / 5, 0, 1)); elev = -0.15; }
  else if (rd < 3) c = mixRgb(c, [104, 112, 72], 0.6);
  else if (!sea && x < coast + 6) c = mixRgb(c, [196, 182, 138], 0.75);
  c.e = elev;
  return c;
}
function industrialColor(G, x, y) {
  const N = G.N;
  const e = N.fbm(x / 120, y / 120, 5), rg = N.ridged(x / 60 + 3, y / 60 - 8, 4);
  let elev = e * 0.7 + (rg > 0.82 ? (rg - 0.82) * 2.5 : 0);
  let c = mixRgb([58, 55, 54], [92, 86, 80], clamp(0.5 + e * 1.4, 0, 1));
  const dunes = Math.sin((x * 0.7 + y * 0.45) / 6 + N.fbm(x / 50, y / 50, 3) * 8) * 0.5 + 0.5;
  c = mixRgb(c, mixRgb([84, 80, 76], [52, 50, 50], dunes), 0.25 * smoothstep(clamp((520 - x) / 300, 0, 1)));
  if (rg > 0.8) c = mixRgb(c, [42, 40, 43], 0.7);
  // slag fields
  const slag = clamp((1 - Math.hypot((x - 280) / 110, (y - 150) / 70)) * 1.5 + N.fbm(x / 25, y / 25, 3) * 0.8, 0, 1);
  c = mixRgb(c, [104, 84, 66], slag * 0.6);
  // the foundry belt: blocks, streets, tank farms
  let U = 0; for (const [cx, cy, r] of KELV_URBAN) U = Math.max(U, 1 - Math.hypot(x - cx, y - cy) / r);
  U = clamp(U * 1.6 + N.fbm(x / 35, y / 35, 3) * 0.6, 0, 1);
  if (U > 0.35) {
    const bx = Math.floor((x + N.n2(y / 90, 1) * 6) / 15), by = Math.floor(y / 12);
    const street = ((x + N.n2(y / 90, 1) * 6) % 15 + 15) % 15 < 3 || (y % 12 + 12) % 12 < 2.4;
    const hsh = ((bx * 73856093) ^ (by * 19349663)) >>> 0;
    const blk = [[96, 98, 104], [80, 82, 88], [110, 104, 96], [72, 74, 80], [120, 116, 108]][hsh % 5];
    c = mixRgb(c, street ? [46, 47, 52] : blk, clamp((U - 0.35) * 2.5, 0, 0.92));
    if (!street && hsh % 11 === 0) { c = mixRgb(c, [170, 172, 176], 0.5); elev += 0.08; }
    elev += street ? 0 : 0.04;
  }
  // smog over the belt
  c = mixRgb(c, [60, 50, 42], 0.25 * smoothstep(clamp((x - 600) / 300, 0, 1)));
  // molten channels and their glow
  const ld = G.lava(x + N.n2(x / 26, y / 26) * 7, y + N.n2(x / 26 + 5, y / 26) * 7);
  if (ld < 0) { c = mixRgb([255, 196, 92], [214, 74, 26], clamp(-ld / 4 + N.n2(x / 5, y / 5) * 0.3, 0, 1)); c.glow = 1; elev = -0.1; }
  else if (ld < 22) c = mixRgb(c, [168, 70, 30], Math.pow(1 - ld / 22, 2) * 0.55);
  c.e = elev;
  return c;
}
function planetColor(pid, G, x, y) { const b = planetBiome(pid); return b === 'jungle' ? jungleColor(G, x, y) : b === 'industrial' ? industrialColor(G, x, y) : desertColor(G.N, x, y); }

// planet maps are built in slices in the background after boot, so opening a world's map doesn't stall
PTEX.jobs = {};
function texJob(pid) {
  return PTEX.jobs[pid] || (PTEX.jobs[pid] = { pid, G: planetGeo(pid), y: 0, E: new Float32Array(PTEX.w * PTEX.h), C: new Uint8ClampedArray(PTEX.w * PTEX.h * 3), GL: new Uint8Array(PTEX.w * PTEX.h) });
}
function texRows(J, rows) {
  const { pid, G, E, C, GL } = J;
  for (let n = 0; n < rows && J.y < PTEX.h; n++, J.y++) {
    const py = J.y;
    for (let px = 0; px < PTEX.w; px++) {
      const c = planetColor(pid, G, px / PTEX.w * 1000, py / PTEX.h * 500), i = py * PTEX.w + px;
      E[i] = c.e; C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2]; GL[i] = c.glow ? 1 : 0;
    }
  }
  return J.y >= PTEX.h;
}
function warmPlanetTextures() {
  const pid = Object.keys(W.planets).find(p => !PTEX[p]);
  if (!pid) return;
  const J = texJob(pid), t0 = performance.now();
  while (performance.now() - t0 < 6 && J.y < PTEX.h) texRows(J, 2);
  if (J.y >= PTEX.h) buildPlanetTexture(pid);
  setTimeout(warmPlanetTextures, 40);
}
function buildPlanetTexture(pid) {
  pid = pid || 'tessaro';
  const J = texJob(pid);
  texRows(J, PTEX.h);
  delete PTEX.jobs[pid];
  const { E, C, GL } = J;
  const cv = document.createElement('canvas');
  cv.width = PTEX.w; cv.height = PTEX.h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(PTEX.w, PTEX.h), d = img.data;
  for (let py = 0; py < PTEX.h; py++) for (let px = 0; px < PTEX.w; px++) {
    const i = py * PTEX.w + px, k = i * 4;
    const gx = E[py * PTEX.w + Math.min(PTEX.w - 1, px + 1)] - E[py * PTEX.w + Math.max(0, px - 1)];
    const gy = E[Math.min(PTEX.h - 1, py + 1) * PTEX.w + px] - E[Math.max(0, py - 1) * PTEX.w + px];
    const lit = GL[i] ? 1 : clamp(1 + (-gx - gy) * 6.5, 0.72, 1.22);
    const g = ((px * 13 + py * 7) % 9) - 4;
    d[k] = clamp(C[i * 3] * lit + g, 0, 255); d[k + 1] = clamp(C[i * 3 + 1] * lit + g, 0, 255); d[k + 2] = clamp(C[i * 3 + 2] * lit + g, 0, 255); d[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const sx = PTEX.w / 1000, sy = PTEX.h / 500;
  if (pid === 'kelvarek') {
    // mag-rail lines with sleepers
    for (const line of KELV_RAILS) {
      ctx.beginPath(); line.forEach(([x, y], i) => i ? ctx.lineTo(x * sx, y * sy) : ctx.moveTo(x * sx, y * sy));
      ctx.strokeStyle = 'rgba(20,20,24,0.8)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = 'rgba(170,172,178,0.75)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
    }
    // the orbital elevator anchor
    const [ex, ey] = [472 * sx, 240 * sy];
    const gr = ctx.createRadialGradient(ex, ey, 2, ex, ey, 40); gr.addColorStop(0, 'rgba(200,220,255,0.55)'); gr.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ex, ey, 40, 0, TAU); ctx.fill();
  }
  // (a copy without the survey grid, for the globe)
  { const g = document.createElement('canvas'); g.width = PTEX.w; g.height = PTEX.h; g.getContext('2d').drawImage(cv, 0, 0); PTEX['g_' + pid] = g; }
  // faint grid like a survey map
  ctx.strokeStyle = planetBiome(pid) === 'desert' ? 'rgba(40,30,20,0.12)' : 'rgba(10,20,10,0.14)'; ctx.lineWidth = 1;
  for (let x = 0; x <= 1000; x += 50) { const px = x / 1000 * PTEX.w; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, PTEX.h); ctx.stroke(); }
  for (let y = 0; y <= 500; y += 50) { const py = y / 500 * PTEX.h; ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(PTEX.w, py); ctx.stroke(); }
  PTEX[pid] = cv;
  return cv;
}

function theaterHull(th) {
  if (th.hull) return th.hull;
  const pts = th.nodes.map(id => [W.nodes[id].x, W.nodes[id].y]);
  // padded convex hull via angular sampling around the centroid
  const cx = sumOf(pts, p => p[0]) / pts.length, cy = sumOf(pts, p => p[1]) / pts.length;
  const out = [];
  for (let k = 0; k < 48; k++) {
    const a = k / 48 * TAU, dx = Math.cos(a), dy = Math.sin(a);
    let m = 0; for (const p of pts) { const proj = (p[0] - cx) * dx + (p[1] - cy) * dy; if (proj > m) m = proj; }
    out.push([cx + dx * (m + 55), cy + dy * (m + 42)]);
  }
  th.hull = out; th.cx = cx; th.cy = cy;
  return out;
}

function renderPlanet(ctx) {
  if (!W.planets[V.planetId]) fixViewAfterSwap();
  const P = W.planets[V.planetId];
  ctx.fillStyle = '#0d1116'; ctx.fillRect(0, 0, V.cw, V.ch);
  const tex = PTEX[P.id] || buildPlanetTexture(P.id);
  const c = V.cam.planet, s = c.s, L = V.level;
  const [ox, oy] = planetToScreen(0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tex, ox, oy, 1000 * s, 500 * s);
  if (GFX.on) planetMapOverlay(ctx, P, ox, oy, s);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(ox, oy, 1000 * s, 500 * s);
  const side = viewSide(), omni = omniscient() || !side;
  const lvl = L;
  const B = omni ? null : belief(side, lvl);
  const nodeOwner = id => (B && B.nodes[id]) ? B.nodes[id].owner : W.nodes[id].owner;
  // theaters
  for (const id of P.theaters) {
    const th = W.theaters[id], hull = theaterHull(th);
    ctx.beginPath(); hull.forEach(([x, y], i) => { const [sx, sy] = planetToScreen(x, y); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.closePath();
    const focus = V.theater === id;
    ctx.fillStyle = focus ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'; ctx.fill();
    ctx.setLineDash([8, 6]); ctx.lineWidth = focus ? 2 : 1.2; ctx.strokeStyle = focus ? 'rgba(255,240,200,0.8)' : 'rgba(40,30,20,0.55)'; ctx.stroke(); ctx.setLineDash([]);
    const top = hull.reduce((a, p) => p[1] < a[1] ? p : a, hull[0]);
    const [lx, ly] = planetToScreen(th.cx, top[1] + 6);
    const post = side ? th.posture[side] : null;
    textOutlined(ctx, th.name.toUpperCase() + (post ? ` · ${post}` : '') + (th.main && side ? ' · main effort' : ''), lx, ly, { font: `700 ${clamp(10 + s * 2, 11, 16)}px ${FONT_C}`, color: '#f3e7cf' });
  }
  // routes and supply lines
  const sup = W.supplied || { REP: new Set(), CIS: new Set() };
  for (const e of W.edges) {
    const a = W.nodes[e.a], b = W.nodes[e.b];
    if (a.planetId !== P.id) continue;
    const [ax, ay] = planetToScreen(a.x, a.y), [bx, by] = planetToScreen(b.x, b.y);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,28,18,0.45)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(240,225,195,0.55)'; ctx.stroke();
    for (const sd of SIDES) {
      if (!omni && sd !== side) continue;
      if (nodeOwner(e.a) === sd && nodeOwner(e.b) === sd && sup[sd].has(e.a) && sup[sd].has(e.b)) {
        ctx.lineWidth = 2.2; ctx.strokeStyle = sd === REP ? 'rgba(79,163,255,0.85)' : 'rgba(255,106,77,0.85)';
        ctx.setLineDash([6, 6]); ctx.lineDashOffset = -(performance.now() / 60) % 12; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  // nodes
  const r = clamp(5 + s * 2.2, 7, 15);
  for (const id of P.nodes) {
    const n = W.nodes[id], [sx, sy] = planetToScreen(n.x, n.y);
    const own = nodeOwner(id);
    drawNodeIcon(ctx, n.type, sx, sy, r, own);
    V.picks.push({ kind: 'node', id, x: sx, y: sy, r: r + 8 });
    const isLZ = P.lz[side || REP] === id;
    textOutlined(ctx, n.name + (isLZ && side ? ' ▼LZ' : ''), sx, sy + r + 9, { font: `600 ${clamp(9 + s * 1.6, 11, 15)}px ${FONT_C}`, color: own ? FAC[own].text : '#ddd' });
    if (side && P.siege[side] === id) textOutlined(ctx, 'UNDER SIEGE', sx, sy - r - 10, { font: `700 11px ${FONT_C}`, color: '#ffd34a' });
    if (W.supplied && own && !W.supplied[own].has(id) && (omni || own === side)) textOutlined(ctx, 'NO SUPPLY', sx, sy - r - (side && P.siege[side] === id ? 22 : 10), { font: `700 10px ${FONT_C}`, color: '#ff9a7a' });
    // field works (our own, or everything for an omniscient observer); fresh scout reports on enemy positions
    if (L === 4 && own && (omni || own === side)) {
      const w = [];
      if (n.fortBonus > 0.05) w.push('DUG IN');
      if (n.aa) w.push('AA×' + n.aa);
      if (n.mines && n.minesBy === own) w.push('MINES');
      if (n.barricades) w.push('BARR');
      if (w.length) textOutlined(ctx, w.join(' · '), sx, sy + r + 22, { font: `700 9px ${FONT_C}`, color: '#e8d9a8' });
    } else if (L === 4 && side && own && own !== side && scoutedRecently(side, id)) textOutlined(ctx, 'SCOUTED', sx, sy + r + 22, { font: `700 9px ${FONT_C}`, color: '#a8e0b0' });
  }
  // battles
  const battles = omni ? Object.values(W.battles).filter(b => b.status === 'active' && b.planetId === V.planetId && !b.abstractOnly).map(b => ({ id: b.id, nodeId: b.nodeId, lanes: b.lanes.map(l => l.p), str: { REP: battleInf(b, REP), CIS: battleInf(b, CIS) }, attacker: b.attacker, name: b.name })) : (B ? B.battles.filter(b => b.planetId === P.id) : []);
  for (const b of battles) {
    const n = W.nodes[b.nodeId], [sx, sy] = planetToScreen(n.x, n.y);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
    ctx.strokeStyle = `rgba(255,${200 - pulse * 80},80,0.95)`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, sy, r + 7 + pulse * 3, 0, TAU); ctx.stroke();
    // crossed swords
    ctx.lineWidth = 2.2; ctx.strokeStyle = '#ffdd99';
    ctx.beginPath(); ctx.moveTo(sx - r - 14, sy - r - 14); ctx.lineTo(sx - r - 4, sy - r - 4); ctx.moveTo(sx - r - 4, sy - r - 14); ctx.lineTo(sx - r - 14, sy - r - 4); ctx.stroke();
    // mini front bars (per lane) at L4
    if (L === 4) {
      const bw = 46, bh = 5, bx = sx - bw / 2, by = sy + r + 34;
      ctx.fillStyle = 'rgba(8,12,18,0.75)'; ctx.fillRect(bx - 3, by - 14, bw + 6, 3 * (bh + 3) + 18);
      textOutlined(ctx, 'FRONTS', bx + bw / 2, by - 7, { font: `700 10px ${FONT_C}`, color: '#ddd', lw: 0 });
      b.lanes.forEach((p, l) => { ctx.fillStyle = FAC.CIS.col; ctx.fillRect(bx, by + l * (bh + 3), bw, bh); ctx.fillStyle = FAC.REP.col; ctx.fillRect(bx, by + l * (bh + 3), bw * p, bh); });
      const rs = Math.round(b.str.REP || 0), cs = Math.round(b.str.CIS || 0);
      textOutlined(ctx, `${rs} vs ${omni || side === CIS ? '' : '~'}${cs}`, bx + bw / 2, by + 3 * (bh + 3) + 6, { font: `600 10px ${FONT_C}`, color: '#eee', lw: 2 });
    }
  }
  // battalions
  const bns = omni ? bnsOnPlanet(P.id).filter(bn => bn.nodeId || bn.move).map(bn => { const p = bnPos(bn); return { id: bn.id, side: bn.side, name: bn.name, x: p.x, y: p.y, nodeId: bn.nodeId, move: bn.move ? { from: bn.move.from, to: bn.move.to, f: bn.move.t / bn.move.dur } : null, inf: bnInf(bn), max: bnInfMax(bn), frac: bnFrac(bn), status: bn.status, supply: bn.supply }; }) : (B ? B.bns.filter(b => b.planetId === P.id) : []);
  const stack = {};
  const sel = V.sel;
  for (const b of bns) {
    const key = b.nodeId || (b.move ? b.move.from + b.move.to : b.id);
    const k = stack[key] = (stack[key] || 0) + 1;
    let [sx, sy] = planetToScreen(b.x, b.y);
    const w = clamp(14 + s * 3.5, 18, 34);
    const offx = (b.side === REP ? -1 : 1) * (w * 0.8 + r) , offy = (k - 1) * (w * 0.78) * (b.side === REP ? 1 : 1) - w * 0.5;
    if (b.nodeId) { sx += offx; sy += offy; }
    const isSel = sel && sel.kind === 'bn' && sel.id === b.id;
    V.picks.push({ kind: 'bn', id: b.id, x: sx, y: sy, r: w * 0.62 });
    const isPlayer = !PL.observer && b.id === PL.bnId;
    const real = (omni || b.side === side) ? W.battalions[b.id] : null, cut = !!(real && real.nodeId && W.supplied && !real.supplied && real.status !== 'embarked');
    if (cut) { ctx.strokeStyle = 'rgba(255,90,70,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(sx, sy, w * 0.78, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    drawCounter(ctx, sx, sy, w, { side: b.side, sym: 'bn', ech: 5, str: b.frac !== null && b.frac !== undefined ? b.frac : (b.max ? b.inf / b.max : null), est: b.est, stale: b.stale, sel: isSel || isPlayer, alpha: b.stale ? 0.5 : 1,
      label: L === 4 ? (b.est ? (b.side === REP ? 'Clone bn' : 'Droid bn') : b.name.replace(' Battalion', ' Bn')) : null, sub: L === 4 ? (b.est ? `~${b.inf} est.` : `${Math.round(b.inf)} · ${cut ? 'CUT OFF' : b.status}${!cut && b.supply !== null && b.supply < 0.5 ? ' · low sup' : ''}`) : null });
    if (b.move) { const t = W.nodes[b.move.to]; const [tx, ty] = planetToScreen(t.x, t.y); ctx.strokeStyle = b.side === REP ? 'rgba(160,210,255,0.8)' : 'rgba(255,170,150,0.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]); }
  }
  // landings and bombardment visuals
  const sys = W.systems[P.systemId];
  for (const bl of sys.orbit.bombardLog) {
    const age = W.t - bl.t; if (age > 6 || !bl.nodeId) continue;
    const n = W.nodes[bl.nodeId]; if (!n) continue;
    const [sx, sy] = planetToScreen(n.x, n.y);
    ctx.globalAlpha = 1 - age / 6; ctx.fillStyle = '#ffd08a';
    for (let k = 0; k < 6; k++) { const a = k * 1.1 + age * 3; ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 14 * age, sy + Math.sin(a) * 8 * age, 6 * (1 - age / 6) + 2, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  for (const sd of SIDES) {
    if (!omni && sd !== side) continue;
    const fl = fleetsAt(P.systemId, sd).filter(f => f.troops.length);
    if (!fl.length) continue;
    const lz = landingNode(P, sd); if (!lz) continue;
    const n = W.nodes[lz], [sx, sy] = planetToScreen(n.x, n.y);
    const prog = (P.landTimer[sd] || 0) / ((P.landInterval && P.landInterval[sd]) || 45);
    ctx.strokeStyle = sd === REP ? '#9fd3ff' : '#ffb3a6'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, r + 16, -Math.PI / 2, -Math.PI / 2 + TAU * prog); ctx.stroke();
    textOutlined(ctx, P.landBlocked && P.landBlocked[sd] ? 'LANDINGS BLOCKED' : `landing ${sumOf(fl, f => f.troops.length)} bn`, sx, sy - r - 44, { font: `700 10px ${FONT_C}`, color: sd === REP ? '#bfe0ff' : '#ffc6b8' });
  }
}

// ============================================================================
//  ISOMETRIC BATTLEFIELD RENDERER — levels 1 (squad), 2 (company), 3 (battalion)
// ============================================================================
const ISOC = { bid: null, cv: null, sc: 0.75, crat: 0, fog: null, fogVer: -1, fogSide: null, now: 0 };
function isoInvalidate() { ISOC.bid = null; ISOC.fogVer = -1; }
const ISO_PADY = 4 * ISO_E + 26;

function prepMapColors(map) {
  if (map.colors) return map.colors;
  const N = makeNoise(map.seed + 11);
  const fogF = [1, 0.6, 0.4], tint = [34, 44, 62];
  const C = { top: [[], [], []], lf: [[], [], []], rf: [[], [], []], ob: {}, };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = tIdx(x, y), h = map.h[i];
    const rgb = hexToRgb(TERR_COL[map.terr[i]]);
    const v = 1 + N.n2(x * 0.9, y * 0.9) * 0.07 + ((((x * 7 + y * 13) % 5) - 2) * 0.01);
    const hx1 = x < MW - 1 ? map.h[i + 1] : h, hy1 = y < MH - 1 ? map.h[i + MW] : h, hx0 = x > 0 ? map.h[i - 1] : h, hy0 = y > 0 ? map.h[i - MW] : h;
    const shade = 1 + 0.045 * ((hx1 + hy1) - (hx0 + hy0)) * -1 + h * 0.045;
    for (let f = 0; f < 3; f++) {
      let c = shade3(rgb, v * shade);
      if (f) c = mixRgb(shade3(c, fogF[f]), tint, 0.18 * f);
      C.top[f][i] = rgbStr(c[0], c[1], c[2]);
      C.lf[f][i] = rgbStr(c[0] * 0.74, c[1] * 0.72, c[2] * 0.7);
      C.rf[f][i] = rgbStr(c[0] * 0.58, c[1] * 0.56, c[2] * 0.56);
    }
    if (map.ob[i]) {
      const P = OBP[map.ob[i]];
      const ob = hexToRgb((BIOME_OB_COL[map.biome] || {})[map.ob[i]] || P.col), w = 1 + N.n2(x * 1.7 + 50, y * 1.7) * (map.ob[i] === OB_TREE || map.ob[i] === OB_BUSH ? 0.2 : 0.1);
      C.ob[i] = [0, 1, 2].map(f => { let c = shade3(ob, w); if (f) c = mixRgb(shade3(c, fogF[f]), tint, 0.18 * f); return [rgbStr(c[0] * 1.12, c[1] * 1.12, c[2] * 1.12), rgbStr(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8), rgbStr(c[0] * 0.62, c[1] * 0.62, c[2] * 0.62)]; });
    }
  }
  map.colors = C;
  return C;
}
function shade3(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

function drawTileAt(ctx, map, C, i, x, y, sx, sy, s, fog, hiDetail) {
  const h = map.h[i], hw = 16 * s, hh = 8 * s;
  ctx.fillStyle = C.top[fog][i];
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + hw, sy + hh); ctx.lineTo(sx, sy + 2 * hh); ctx.lineTo(sx - hw, sy + hh); ctx.closePath(); ctx.fill();
  if (hiDetail) { ctx.strokeStyle = 'rgba(30,20,10,0.07)'; ctx.lineWidth = 1; ctx.stroke(); }
  const hl = y < MH - 1 ? map.h[i + MW] : -1, hr = x < MW - 1 ? map.h[i + 1] : -1;
  if (hl < h) { const d = (h - hl) * ISO_E * s; ctx.fillStyle = C.lf[fog][i]; ctx.beginPath(); ctx.moveTo(sx - hw, sy + hh); ctx.lineTo(sx, sy + 2 * hh); ctx.lineTo(sx, sy + 2 * hh + d); ctx.lineTo(sx - hw, sy + hh + d); ctx.closePath(); ctx.fill(); }
  if (hr < h) { const d = (h - hr) * ISO_E * s; ctx.fillStyle = C.rf[fog][i]; ctx.beginPath(); ctx.moveTo(sx, sy + 2 * hh); ctx.lineTo(sx + hw, sy + hh); ctx.lineTo(sx + hw, sy + hh + d); ctx.lineTo(sx, sy + 2 * hh + d); ctx.closePath(); ctx.fill(); }
  const t = map.terr[i];
  if (hiDetail && s > 1.5) { ctx.fillStyle = 'rgba(60,40,20,0.13)'; const k = (i * 2654435761) >>> 0; ctx.fillRect(sx + ((k & 15) - 8) * s * 0.9, sy + hh + (((k >> 4) & 7) - 3) * s * 0.9, 1.4 * s, 1 * s); ctx.fillRect(sx + (((k >> 8) & 15) - 8) * s * 0.9, sy + hh + (((k >> 12) & 7) - 3) * s * 0.9, 1 * s, 1 * s); }
  if (hiDetail && (t === T_TRENCH || t === T_RUBBLE)) { ctx.fillStyle = t === T_TRENCH ? 'rgba(40,25,10,0.35)' : 'rgba(60,50,40,0.35)'; ctx.fillRect(sx - 3 * s, sy + hh - 1.5 * s, 6 * s, 3 * s); }
  if ((t === T_WATER || t === T_FORD) && hiDetail) { ctx.strokeStyle = 'rgba(200,235,255,0.25)'; ctx.beginPath(); ctx.moveTo(sx - 6 * s, sy + hh); ctx.lineTo(sx + 4 * s, sy + hh - 1 * s); ctx.stroke(); }
  if (t === T_MOLTEN && fog < 2) { const a = 0.22 + 0.18 * Math.sin(ISOC.now / 280 + i * 1.7); ctx.fillStyle = `rgba(255,214,120,${a.toFixed(3)})`; ctx.beginPath(); ctx.ellipse(sx + ((i * 7) % 5 - 2) * s, sy + hh, 7 * s, 3 * s, 0, 0, TAU); ctx.fill(); }
  if (map.ob[i]) drawObstacle(ctx, map, C, i, sx, sy, s, fog);
}

function drawObstacle(ctx, map, C, i, sx, sy, s, fog) {
  const ob = map.ob[i], P = OBP[ob], hw = 16 * s, hh = 8 * s, cols = C.ob[i][fog];
  if (ob === OB_TREE) {
    // jungle tree: trunk and a layered canopy
    const bx = sx, by = sy + hh, k = (i * 2654435761) >>> 0, z = 0.85 + ((k & 7) / 7) * 0.4, lean = (((k >> 3) & 7) - 3.5) * 0.35 * s;
    ctx.strokeStyle = fog ? '#3a2e22' : '#5a4330'; ctx.lineWidth = Math.max(1, 2.4 * s);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + lean, by - 15 * s * z); ctx.stroke();
    const cx = bx + lean, cy = by - 21 * s * z;
    ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.ellipse(cx + 2.5 * s, cy + 3 * s, 12 * s * z, 7 * s * z, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.ellipse(cx - 2 * s, cy, 10.5 * s * z, 6.5 * s * z, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.ellipse(cx - 3.5 * s, cy - 2.5 * s * z, 6 * s * z, 3.8 * s * z, 0, 0, TAU); ctx.fill();
    return;
  }
  if (ob === OB_BUSH) {
    const bx = sx, by = sy + hh;
    ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.ellipse(bx + 1 * s, by - 1 * s, 8 * s, 4 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.ellipse(bx - 3 * s, by - 3 * s, 6 * s, 3.8 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.ellipse(bx + 3 * s, by - 4 * s, 5 * s, 3.2 * s, 0, 0, TAU); ctx.fill();
    return;
  }
  if (ob === OB_SILO) {
    // a tank or silo: a cylinder with a lit top
    const bh = P.h * ISO_E * 1.55 * s, r = 12 * s, base = sy + hh;
    ctx.fillStyle = cols[1]; ctx.fillRect(sx - r, base - bh, r, bh);
    ctx.fillStyle = cols[2]; ctx.fillRect(sx, base - bh, r, bh);
    ctx.beginPath(); ctx.ellipse(sx, base, r, r * 0.5, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.ellipse(sx, base - bh, r, r * 0.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - r, base - bh * 0.45); ctx.lineTo(sx + r, base - bh * 0.45); ctx.stroke();
    return;
  }
  if (ob === OB_PALM) {
    const bx = sx, by = sy + hh;
    ctx.strokeStyle = fog ? '#4a3a28' : '#6b5133'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 1.5 * s, by - 13 * s); ctx.stroke();
    ctx.fillStyle = cols[0];
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + (i % 7); ctx.beginPath(); ctx.ellipse(bx + 1.5 * s + Math.cos(a) * 4 * s, by - 13 * s + Math.sin(a) * 2 * s, 4.5 * s, 1.6 * s, a, 0, TAU); ctx.fill(); }
    return;
  }
  const inset = (ob === OB_BLDG || ob === OB_WALL || ob === OB_DISH) ? 0.02 : (ob === OB_ROCK || ob === OB_SCRAP ? 0.22 : ob === OB_CRATE ? 0.2 : 0.12);
  const bh = P.h * ISO_E * 1.55 * s;
  const j = (k) => ob === OB_ROCK || ob === OB_TALLROCK || ob === OB_SCRAP ? (((i * 31 + k * 17) % 7) - 3) * (ob === OB_SCRAP ? 0.6 : 0.35) * s : 0;
  const tx = sx, ty = sy + 2 * hh * inset, rx = sx + hw * (1 - 2 * inset), ry = sy + hh, bx = sx, by = sy + 2 * hh * (1 - inset), lx = sx - hw * (1 - 2 * inset), ly = sy + hh;
  ctx.fillStyle = cols[1];
  ctx.beginPath(); ctx.moveTo(lx, ly - bh + j(1)); ctx.lineTo(bx, by - bh + j(2)); ctx.lineTo(bx, by); ctx.lineTo(lx, ly); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cols[2];
  ctx.beginPath(); ctx.moveTo(bx, by - bh + j(2)); ctx.lineTo(rx, ry - bh + j(3)); ctx.lineTo(rx, ry); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cols[0];
  ctx.beginPath(); ctx.moveTo(tx, ty - bh + j(0)); ctx.lineTo(rx, ry - bh + j(3)); ctx.lineTo(bx, by - bh + j(2)); ctx.lineTo(lx, ly - bh + j(1)); ctx.closePath(); ctx.fill();
  if (ob === OB_DISH) { ctx.fillStyle = fog ? '#7d8288' : '#c9ced3'; ctx.beginPath(); ctx.ellipse(sx, sy + hh - bh - 4 * s, 10 * s, 5 * s, -0.4, 0, TAU); ctx.fill(); }
  if (ob === OB_BARR && s > 0.9) { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx, ly - bh * 0.5); ctx.lineTo(bx, by - bh * 0.5); ctx.lineTo(rx, ry - bh * 0.5); ctx.stroke(); }
}

function buildIsoCache(b) {
  const map = b.tac.map, C = prepMapColors(map), sc = ISOC.sc;
  if (!ISOC.cv) ISOC.cv = document.createElement('canvas');
  const cv = ISOC.cv;
  cv.width = Math.ceil((MW + MH) * 16 * sc + 4); cv.height = Math.ceil(((MW + MH) * 8 + ISO_PADY + 30) * sc);
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (let d = 0; d < MW + MH - 1; d++) {
    for (let x = Math.max(0, d - MH + 1); x <= Math.min(d, MW - 1); x++) {
      const y = d - x, i = tIdx(x, y);
      const sx = ((x - y) * 16 + MH * 16) * sc + 2, sy = ((x + y) * 8 - map.h[i] * ISO_E + ISO_PADY) * sc;
      drawTileAt(ctx, map, C, i, x, y, sx, sy, sc, 0, false);
    }
  }
  ISOC.crat = 0;
  drawCratersOnCache(map);
  ISOC.bid = b.id; ISOC.map = map;
}
function drawCratersOnCache(map) {
  const ctx = ISOC.cv.getContext('2d'), sc = ISOC.sc;
  for (; ISOC.crat < map.craters.length; ISOC.crat++) {
    const c = map.craters[ISOC.crat]; if (c.k) continue;   // (footprints and ruts only in the detailed view)
    const sx = ((c.x - c.y) * 16 + MH * 16) * sc + 2, sy = ((c.x + c.y) * 8 - groundH(map, c.x, c.y) * ISO_E + ISO_PADY) * sc;
    craterShape(ctx, sx, sy, c.r * sc);
  }
}
function craterShape(ctx, sx, sy, r) {
  ctx.fillStyle = 'rgba(52,36,22,0.55)'; ctx.beginPath(); ctx.ellipse(sx, sy, 16 * r, 8 * r, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(25,18,12,0.45)'; ctx.beginPath(); ctx.ellipse(sx, sy + 1.5 * r, 10 * r, 5 * r, 0, 0, TAU); ctx.fill();
}

function updateFogTexture(tac, side, visArr) {
  if (!ISOC.fog) { ISOC.fog = document.createElement('canvas'); ISOC.fog.width = MW; ISOC.fog.height = MH; ISOC.fogImg = ISOC.fog.getContext('2d').createImageData(MW, MH); }
  const personal = visArr && visArr !== tac.vis[side];
  const ver = personal ? 'p' + (PLC.visVer || 0) : tac.visVer || 0;
  if (ISOC.fogVer === ver && ISOC.fogSide === side) return;
  ISOC.fogVer = ver; ISOC.fogSide = side;
  const d = ISOC.fogImg.data, vis = visArr || tac.vis[side];
  for (let i = 0; i < MN; i++) { const v = vis[i]; d[i * 4] = 18; d[i * 4 + 1] = 24; d[i * 4 + 2] = 36; d[i * 4 + 3] = v === 2 ? 0 : v === 1 ? 105 : 150; }
  if (typeof GFX !== 'undefined' && GFX.on) {
    // soften the edge of what can be seen: two box blurs of the alpha (about two tiles), so it reads as a falloff, not steps
    const A = ISOC.fogA || (ISOC.fogA = new Float32Array(MN)), Bf = ISOC.fogB || (ISOC.fogB = new Float32Array(MN)), R = 2, n = 2 * R + 1;
    for (let i = 0; i < MN; i++) A[i] = d[i * 4 + 3];
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < MH; y++) { const r0 = y * MW; let acc = 0; for (let k = -R; k <= R; k++) acc += A[r0 + clamp(k, 0, MW - 1)]; for (let x = 0; x < MW; x++) { Bf[r0 + x] = acc / n; acc += A[r0 + Math.min(MW - 1, x + R + 1)] - A[r0 + Math.max(0, x - R)]; } }
      for (let x = 0; x < MW; x++) { let acc = 0; for (let k = -R; k <= R; k++) acc += Bf[clamp(k, 0, MH - 1) * MW + x]; for (let y = 0; y < MH; y++) { A[y * MW + x] = acc / n; acc += Bf[Math.min(MH - 1, y + R + 1) * MW + x] - Bf[Math.max(0, y - R) * MW + x]; } }
    }
    for (let i = 0; i < MN; i++) d[i * 4 + 3] = A[i];
  }
  ISOC.fog.getContext('2d').putImageData(ISOC.fogImg, 0, 0);
}

// ---------------------------------------------------------------------------
function renderIso(ctx, alpha) {
  const b = hotBattle();
  ISOC.now = performance.now();
  ctx.fillStyle = '#17130f'; ctx.fillRect(0, 0, V.cw, V.ch);
  if (!b) { textOutlined(ctx, 'No battle in view', V.cw / 2, V.ch / 2, { font: `600 20px ${FONT_C}` }); return; }
  const tac = b.tac, map = tac.map, C = prepMapColors(map);
  if (M3.preTac !== tac && tac.units) { M3.preTac = tac; prebakeHeroes(tac, V.cam.iso.s); prebakeTroops(tac, troopTier(V.cam.iso.s)); prebakeVehicles(tac, V.cam.iso.s); }   // (the models this battle will need most, made in the background)
  const cam = V.cam.iso, s = cam.s, L = V.level;
  const side = viewSide(), omni = omniscient() || !side;
  const pcU = L === 0 && !PL.observer && PL.lvl === 0 ? pcUnit(tac) : null;   // the player's own eyes at level 0
  const vis = side ? (pcU && PLC.vis ? PLC.vis : tac.vis[side]) : null;
  if (!GFX.on && (ISOC.bid !== b.id || ISOC.map !== map || ISOC.rv !== (map.renderVer || 0))) { buildIsoCache(b); ISOC.rv = map.renderVer || 0; }
  if (!GFX.on && ISOC.crat < map.craters.length) drawCratersOnCache(map);
  if (GFX.on) { gfxSpawnFromFx(tac); gfxStepParts(Math.min(0.1, (ISOC.now - (ISOC.lastNow || ISOC.now)) / 1000) * (typeof REPLAY !== 'undefined' && REPLAY.on ? (REPLAY.playing && !REPLAY.ended ? REPLAY.speed : 0) : UI.speed > 0 ? Math.min(2, UI.speed) : 0)); ISOC.lastNow = ISOC.now; }
  const W2 = V.cw / 2, H2 = V.ch / 2;
  const direct = GFX.on ? s >= 0.62 : s >= 0.9;
  // ---- terrain ----
  let x0 = 0, x1 = MW - 1, y0 = 0, y1 = MH - 1;
  if (direct) {
    const pts = [screenToIso(0, 0), screenToIso(V.cw, 0), screenToIso(0, V.ch + 60), screenToIso(V.cw, V.ch + 60)].map(([ix, iy]) => [(ix / 16 + iy / 8) / 2, (iy / 8 - ix / 16) / 2]);
    x0 = clamp(Math.floor(Math.min(...pts.map(p => p[0]))) - 2, 0, MW - 1); x1 = clamp(Math.ceil(Math.max(...pts.map(p => p[0]))) + 3, 0, MW - 1);
    y0 = clamp(Math.floor(Math.min(...pts.map(p => p[1]))) - 2, 0, MH - 1); y1 = clamp(Math.ceil(Math.max(...pts.map(p => p[1]))) + 3, 0, MH - 1);
  } else {
    const sc = ISOC.sc;
    const dx = (-MH * 16 - cam.x) * s + W2 - 2 * s / sc, dy = (-ISO_PADY - cam.y) * s + H2;
    ctx.imageSmoothingEnabled = true;
    if (GFX.on) gfxDrawFar(ctx, b); else ctx.drawImage(ISOC.cv, dx, dy, ISOC.cv.width / sc * s, ISOC.cv.height / sc * s);
    if (!omni) {
      updateFogTexture(tac, side, vis);
      ctx.save(); ctx.setTransform(16 * s * V.dpr, 8 * s * V.dpr, -16 * s * V.dpr, 8 * s * V.dpr, (-cam.x * s + W2) * V.dpr, (-cam.y * s + H2 - ISO_E * s) * V.dpr);
      ctx.drawImage(ISOC.fog, 0, 0); ctx.restore();
    }
  }
  // ---- collect drawables ----
  const friends = [], foes = [];
  const lerpP = (u) => [u.px + (u.x - u.px) * alpha, u.py + (u.y - u.py) * alpha];
  for (const u of tac.units) {
    if (u.st === ST_GONE) continue;
    if (omni || u.side === side || (u.disg && side === REP)) friends.push(u);
  }
  // enemy picture depends on the level: live at L1, slightly delayed at L2, delayed + aggregated at L3
  let enemyList = [];
  if (!omni) {
    if (pcU && PLC.vis) { const pv = PLC.vis; for (const e of tac.units) { if (e.side === side || e.st !== ST_ALIVE || (e.disg && side === REP)) continue; if (e.T.stealth && Math.hypot(e.x - pcU.x, e.y - pcU.y) > stealthRange(tac, e) && (e.hid & HIDBIT[side])) continue; if (pv[tIdx(e.x | 0, e.y | 0)] === 2 || (spottedBy(tac, side, e) && Math.hypot(e.x - pcU.x, e.y - pcU.y) < 20)) enemyList.push(e); } }
    else if (L <= 1) enemyList = tac.spotted[side].filter(u => u.st === ST_ALIVE);
    else { const hist = tac.spotHist[side], want = tac.t - REPORT_DELAY[L]; let snap = hist[0]; for (const h of hist) if (h.t <= want) snap = h; enemyList = snap ? snap.list : []; }
  }
  // ---- terrain + units, depth sorted when zoomed in ----
  if (direct) {
    const buckets = new Map();
    const add = (o, d) => { const k = Math.floor(d); let a = buckets.get(k); if (!a) { a = []; buckets.set(k, a); } a.push(o); };
    for (const u of friends) { const [x, y] = lerpP(u); if (x < x0 - 2 || x > x1 + 2 || y < y0 - 2 || y > y1 + 2) continue; add({ u, x, y }, x + y); }
    for (const e of enemyList) { if (e.x < x0 - 2 || e.x > x1 + 2 || e.y < y0 - 2 || e.y > y1 + 2) continue; add({ u: e, x: e.live === false ? e.x : (e.px !== undefined ? e.px + (e.x - e.px) * alpha : e.x), y: e.py !== undefined ? e.py + (e.y - e.py) * alpha : e.y, enemy: true }, e.x + e.y); }
    // vehicles parked behind the lines, waiting for a rider
    for (const v of tac.parked || []) { if (v.x < x0 - 2 || v.x > x1 + 2 || v.y < y0 - 2 || v.y > y1 + 2) continue; if (!omni && v.side !== side && (!vis || vis[tIdx(v.x | 0, v.y | 0)] !== 2)) continue; add({ u: v, x: v.x, y: v.y, enemy: v.side !== side && !omni }, v.x + v.y); }
    // a giant creature (drawn where it's seen, or anywhere for the all-seeing)
    const Bst = tac.beast;
    if (Bst && (omni || !vis || vis[tIdx(clamp(Bst.x | 0, 0, MW - 1), clamp(Bst.y | 0, 0, MH - 1))] === 2 || Bst.st !== ST_ALIVE)) add({ u: Bst, x: Bst.px + (Bst.x - Bst.px) * alpha, y: Bst.py + (Bst.y - Bst.py) * alpha }, Bst.x + Bst.y + 1);
    const hi = s > 1.5;
    if (GFX.on) {
      // the cached, painted ground; then fog of war over it; water and lava move
      gfxEnsureFar(b, 3);   // (the whole-map picture fills in quietly in the background)
      gfxGround(ctx, b, x0, x1, y0, y1);
      if (!omni) {
        updateFogTexture(tac, side, vis);
        ctx.save(); ctx.imageSmoothingEnabled = true; ctx.setTransform(16 * s * V.dpr, 8 * s * V.dpr, -16 * s * V.dpr, 8 * s * V.dpr, (-cam.x * s + W2) * V.dpr, (-cam.y * s + H2 - ISO_E * s) * V.dpr);
        ctx.drawImage(ISOC.fog, 0, 0); ctx.restore();
      }
      gfxLiquids(ctx, map, x0, x1, y0, y1, s, vis, omni);
    }
    for (let d = x0 + y0; d <= x1 + y1; d++) {
      for (let x = Math.max(x0, d - y1); x <= Math.min(x1, d - y0); x++) {
        const y = d - x, i = tIdx(x, y);
        const fog = omni ? 0 : (vis[i] === 2 ? 0 : vis[i] === 1 ? 1 : 2);
        const sx = ((x - y) * 16 - cam.x) * s + W2, sy = ((x + y) * 8 - map.h[i] * ISO_E - cam.y) * s + H2;
        if (sx < -40 * s || sx > V.cw + 40 * s || sy < -80 * s || sy > V.ch + 40 * s) continue;
        if (!GFX.on) drawTileAt(ctx, map, C, i, x, y, sx, sy, s, fog, hi);
        else if (map.ob[i]) drawObjectAt(ctx, map, i, x, y, sx, sy + 8 * s, s, fog, false);
      }
      if (d === x0 + y0 && !GFX.on) for (const c of map.craters) { if (c.k) continue; const [sx, sy] = isoToScreen(c.x, c.y, groundH(map, c.x, c.y)); craterShape(ctx, sx, sy, c.r * s); }
      const arr = buckets.get(d - 1);
      if (arr) for (const o of arr) { drawUnit(ctx, tac, o.u, o.x, o.y, s, L, !!o.enemy); if (o.u.stunUntil > tac.t && o.u.st === ST_ALIVE && L <= 2) drawIonStun(ctx, tac, o.u, o.x, o.y, s); }
    }
  } else {
    drawObjectives(ctx, tac, s, L);
    drawFronts(ctx, tac, s);
    const vs = viewSide() || REP;
    for (let l = 0; l < 3; l++) { const [lx, ly] = isoToScreen(laneCX(l), vs === CIS ? 2 : MH - 3, 0); textOutlined(ctx, (laneName(l, vs) + ' sector').toUpperCase(), lx, ly + (vs === CIS ? -10 : 14), { font: `700 13px ${FONT_C}`, color: '#f3e3c2' }); }
    // dots (battalion level)
    for (const u of friends) { const [x, y] = lerpP(u); drawUnit(ctx, tac, u, x, y, s, L, false); if (u.stunUntil > tac.t && u.st === ST_ALIVE && L <= 2) drawIonStun(ctx, tac, u, x, y, s); }
    for (const e of enemyList) { drawUnit(ctx, tac, e, e.x, e.y, s, L, true); if (e.stunUntil > tac.t && e.st === ST_ALIVE && L <= 2) drawIonStun(ctx, tac, e, e.x, e.y, s); }
  }
  if (direct) drawObjectives(ctx, tac, s, L);
  // ---- night falls on the battlefield ----
  const na = nightAmt(W.t);
  if (na > 0.02 && !GFX.on) { ctx.save(); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); ctx.fillStyle = `rgba(8,16,48,${(0.38 * na).toFixed(3)})`; ctx.fillRect(0, 0, V.cw, V.ch); ctx.restore(); }
  // ---- effects ----
  drawEffects(ctx, tac, s, omni, side);
  if (GFX.on) { gfxDrawParts(ctx, tac, s); gfxLightOverlay(ctx, tac, s, b.planetId); }
  if (typeof drawChatter === 'function' && L <= 2 && !V.clean) drawChatter(ctx, tac, s);
  // ---- formation counters, orders, selection ----
  if (L === 0) { drawSoldierOverlay(ctx, tac, s, pcU, enemyList); return; }
  if (V.clean) return;   // (photo mode and replays: just the battle)
  drawFormationCounters(ctx, tac, s, L, side, omni, enemyList);
  drawOrderOverlays(ctx, tac, s, L);
  drawTargeting(ctx, tac, s);
  if (typeof holoDraw === 'function') holoDraw(ctx, tac, s);
}

// ---- level 0: the soldier's marker, aim line and crosshair ----------------------------
function drawSoldierOverlay(ctx, tac, s, pcU, enemyList) {
  const u = pcU || focusSoldier(); if (!u) return;
  const map = tac.map, alpha = clamp(SIM.acc / TAC_DT, 0, 1);
  const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
  const [sx, sy] = isoToScreen(x, y, groundH(map, x, y));
  ctx.strokeStyle = pcU ? '#ffd34a' : '#e8f1fb'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(sx, sy, 7 * s, 3.5 * s, 0, 0, TAU); ctx.stroke();
  textOutlined(ctx, soldierName(u) + (pcU ? '' : ' (AI)'), sx, sy - 16 * s, { font: `700 12px ${FONT_C}`, color: pcU ? '#ffe29a' : '#e8f1fb' });
  // fireteam mates
  if (u.g) for (const m of u.g.members) { if (m === u || m.ft !== u.ft || m.st !== ST_ALIVE) continue; const [mx, my] = isoToScreen(m.x, m.y, groundH(map, m.x, m.y)); ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(mx, my, 5 * s, 2.5 * s, 0, 0, TAU); ctx.stroke(); }
  if (pcU && PLC.goto) { const [gx, gy] = isoToScreen(PLC.goto.x, PLC.goto.y, groundH(map, PLC.goto.x, PLC.goto.y)); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.ellipse(gx, gy, 5 * s, 2.5 * s, 0, 0, TAU); ctx.stroke(); }
  if (pcU && !PLC.mortar) { const use = pcUseTarget(tac, pcU); if (use) textOutlined(ctx, `[R] ${use.label}`, sx, sy + 18 * s, { font: `700 12px ${FONT_C}`, color: '#ffe29a' }); }
  if (pcU && PLC.mortar) { drawMortarAim(ctx, tac, s, pcU, PLC.mortar); return; }
  if (!pcU || !V.mouse.inside || PLC.auto) return;
  // aim: a line to the cursor and a crosshair that knows the odds
  const Wp = WPN[u.T.w], ax = PLC.aimX, ay = PLC.aimY;
  const tgt = pcTargetAt(tac, u, ax, ay);
  const d = Math.hypot(ax - u.x, ay - u.y), inRange = d <= Wp.rng;
  const [ex, ey] = isoToScreen(u.x, u.y, eyeZ(u, map));
  const mx = V.mouse.x, my = V.mouse.y;
  ctx.strokeStyle = tgt ? 'rgba(255,120,90,0.7)' : inRange ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
  const col = tgt ? '#ff7a5a' : inRange ? '#ffffff' : '#8a96a3';
  ctx.strokeStyle = col; ctx.lineWidth = 1.6;
  const R = 9 + (u.mv ? 5 : 0) + u.sup * 8;
  ctx.beginPath(); ctx.arc(mx, my, R, 0, TAU); ctx.stroke();
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(mx + a * (R - 4), my + b * (R - 4)); ctx.lineTo(mx + a * (R + 5), my + b * (R + 5)); ctx.stroke(); }
  let label = '';
  if (tgt) {
    const [tx, ty] = isoToScreen(tgt.x, tgt.y, groundH(map, tgt.x, tgt.y));
    ctx.strokeStyle = '#ff7a5a'; ctx.lineWidth = 1.5; const bw = (tgt.T.veh ? 14 : 6) * s, bh = (tgt.T.veh ? 10 : 8) * s;
    ctx.strokeRect(tx - bw, ty - bh * 1.6, bw * 2, bh * 2);
    label = `${UT[tgt.k].short} · ${Math.round(hitChance(tac, u, Wp, tgt, PC_ACC, Wp.at ? null : PC_BASE[u.side]) * 100)}% to hit`;
    if (tgt.T.armor && !Wp.at) label += ' · armored';
  } else label = inRange ? '' : 'out of range';
  if (u.cd > 0 && PLC.firing) label = label || '';
  if (label) textOutlined(ctx, label, mx, my + R + 14, { font: `700 12px ${FONT_C}`, color: col });
}

// on the mortar: the range band around the pit, and where the next round would land (the circle: how far it may stray)
function drawMortarAim(ctx, tac, s, u, m) {
  const map = tac.map, [px, py] = isoToScreen(m.x, m.y, groundH(map, m.x, m.y));
  ctx.save(); ctx.lineWidth = 1.2; ctx.setLineDash([6, 6]);
  for (const R of [MORTAR.min, MORTAR.rng]) { ctx.strokeStyle = R === MORTAR.min ? 'rgba(255,140,120,0.35)' : 'rgba(255,224,138,0.35)'; ctx.beginPath(); ctx.ellipse(px, py, R * 22.6 * s, R * 11.3 * s, 0, 0, TAU); ctx.stroke(); }
  ctx.restore();
  const R0 = m.cd > 0 ? m.cd / mortarReload(m, PLC.mRound || 'he') : 0;
  let hint = `${MORTAR_ROUNDS[PLC.mRound || 'he']} · G: change round · R: leave the tube`;
  if (V.mouse.inside) {
    const ax = PLC.aimX, ay = PLC.aimY, d = Math.hypot(ax - m.x, ay - m.y), ok = d >= MORTAR.min && d <= MORTAR.rng;
    const [ex, ey] = isoToScreen(ax, ay, groundH(map, clamp(ax, 0, MW - 1), clamp(ay, 0, MH - 1)));
    const sp = mortarSpread(tac, m, ax, ay, PLC.mRound || 'he') * 1.2, col = ok ? (m.cd > 0 ? '#c9d2dc' : '#ffe08a') : '#ff8a7a';
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(ex, ey, Math.max(6, sp * 22.6 * s), Math.max(3, sp * 11.3 * s), 0, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ex - 8, ey); ctx.lineTo(ex + 8, ey); ctx.moveTo(ex, ey - 5); ctx.lineTo(ex, ey + 5); ctx.stroke();
    if (R0 > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey - 24, 7, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - R0)); ctx.stroke(); }
    ctx.restore();
    const seen = tac.vis[u.side][tIdx(clamp(ax | 0, 0, MW - 1), clamp(ay | 0, 0, MH - 1))] === 2;
    textOutlined(ctx, !ok ? (d < MORTAR.min ? 'too close' : 'out of range') : `${Math.round(d * 2)} m${seen || PLC.mRound === 'flare' ? '' : ' · unseen: the rounds will scatter'}`, ex, ey + Math.max(14, sp * 11.3 * s + 12), { font: `700 12px ${FONT_C}`, color: col });
  }
  textOutlined(ctx, hint, V.cw / 2, 64, { font: `700 13px ${FONT_C}`, color: '#ffe29a' });
}

function tokenColor(side, dim) { return side === REP ? (dim ? '#6f8fae' : '#a7d2fb') : (dim ? '#9b7569' : '#f7a08c'); }
function dotColor(side) { return side === REP ? '#4fb0ff' : '#ff6a4a'; }

// a droid or a vehicle shorted out by ion fire: blue arcs crawl over it, flickering, until it comes back on
function drawIonStun(ctx, tac, u, x, y, s) {
  const T = u.T || UT[u.k]; if (!T) return;
  const [sx, sy] = isoToScreen(x, y, groundH(tac.map, x, y));
  if (sx < -40 || sy < -60 || sx > V.cw + 40 || sy > V.ch + 40) return;
  const left = u.stunUntil - tac.t, veh = !!T.veh, h = (veh ? 14 : 7.5) * s, w = (veh ? 11 : 4) * s;
  const fl = Math.floor(tac.t * 14 + u.id * 3);   // (a new shape of arc fourteen times a second)
  const R = k => { const v = Math.sin((fl + k) * 12.9898 + u.id * 78.233) * 43758.5453; return v - Math.floor(v); };
  const pulse = 0.65 + 0.35 * Math.sin(tac.t * 9 + u.id);
  ctx.save();
  // a ring of blue light on the ground under it, readable on sand, snow or jungle
  ctx.lineWidth = Math.max(1.2, 1.1 * s);
  ctx.strokeStyle = `rgba(8,30,70,${0.55 * pulse})`; ctx.beginPath(); ctx.ellipse(sx, sy + 0.4 * s, (veh ? 13 : 5.2) * s + 1, (veh ? 6.5 : 2.6) * s + 0.6, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = `rgba(70,200,255,${0.95 * pulse})`; ctx.beginPath(); ctx.ellipse(sx, sy, (veh ? 13 : 5.2) * s, (veh ? 6.5 : 2.6) * s, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = `rgba(70,190,255,${0.16 * pulse})`; ctx.beginPath(); ctx.ellipse(sx, sy - h * 0.45, w * 1.5, h * 0.75, 0, 0, TAU); ctx.fill();
  // arcs crawling over it: a dark edge under a bright core
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const n = veh ? 3 : 2;
  for (let a = 0; a < n; a++) {
    if (R(a * 7 + 1) < (left < 2 ? 0.55 : 0.15)) continue;   // (sputtering out near the end)
    const pts = [];
    let px = sx + (R(a * 5 + 2) - 0.5) * w * 2, py = sy - R(a * 5 + 3) * h * 0.9;
    pts.push(px, py);
    for (let k = 0; k < 4; k++) { px += (R(a * 11 + k * 3 + 4) - 0.5) * w * 1.2; py -= (R(a * 11 + k * 3 + 5) - 0.3) * h * 0.35; pts.push(px, py); }
    for (const [col, lw] of [['rgba(6,24,60,0.7)', 2.4], [a % 2 ? '#d8f6ff' : '#5fd0ff', 1.1]]) {
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, lw * Math.min(s, 2.4) * 0.7);
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawUnit(ctx, tac, u, x, y, s, L, enemy) {
  if (u.T && u.T.beast) { drawBeast(ctx, tac, u, x, y, s, L); return; }   // (enemy pictures from older reports are plain records, with no T)
  const map = tac.map;
  const T = UT[u.k], side = u.disg && viewSide() === REP && !omniscient() ? REP : (u.side || T.side);   // (droids in clone armour look like clones to the clones)
  const air = u.jump ? jetHeight(u, tac.t) : 0;
  const z = groundH(map, x, y) + air;
  const [sx, sy] = isoToScreen(x, y, z);
  if (sx < -30 || sy < -40 || sx > V.cw + 30 || sy > V.ch + 30) return;
  const dead = u.st === ST_DEAD || u.st === ST_OFF;
  if (dead) {
    if (L === 3 && !T.veh) return;
    if (u.st === ST_OFF && u.downT > 0 && !enemy) {
      // down but not out: a medic (or repair droid) can still get him up
      const pulse = 0.55 + 0.45 * Math.sin(tac.t * 5);
      ctx.fillStyle = `rgba(${side === REP ? '255,90,90' : '255,190,80'},${pulse})`;
      const c = Math.max(1.2, 1.4 * s);
      ctx.fillRect(sx - c * 0.4, sy - c * 2.2, c * 0.8, c * 2.4); ctx.fillRect(sx - c * 1.2, sy - c * 1.4, c * 2.4, c * 0.8);
    }
    if (GFX.on && L <= 2) {
      if (T.veh) { if (VEH3[u.k] && drawVehDead3(ctx, tac, u, sx, sy, s)) return; const hd = ((Math.round((u.vh || 0) / TAU * 16) % 16) + 16) % 16, S = wreckSprite(u.k, hd), k = s / VSC; ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s, S.c.width * k, S.c.height * k); return; }
      if (T.struct) return;
      // a fallen trooper: his body where he fell
      if (!T.hero && drawTroopDead(ctx, tac, u, sx, sy, s)) return;
      if (T.hero && drawHeroDead3(ctx, tac, u, sx, sy, s)) return;
      const col = side === REP ? (u.st === ST_OFF ? 'rgba(220,226,232,0.9)' : 'rgba(170,176,182,0.75)') : (u.k === 'b2' ? 'rgba(70,78,88,0.8)' : 'rgba(160,140,100,0.75)');
      ctx.fillStyle = 'rgba(20,12,8,0.3)'; ctx.beginPath(); ctx.ellipse(sx, sy, 4.2 * s, 1.6 * s, 0.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, 1.6 * s); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx - 3.2 * s, sy - 0.6 * s); ctx.lineTo(sx + 2.6 * s, sy + 0.4 * s); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx + 3.2 * s, sy + 0.2 * s, 1.1 * s, 0, TAU); ctx.fill();
      return;
    }
    ctx.strokeStyle = u.st === ST_OFF ? 'rgba(120,120,120,0.7)' : 'rgba(40,25,20,0.55)'; ctx.lineWidth = Math.max(1, s);
    const r = (T.veh ? 4 : 1.6) * s;
    ctx.beginPath(); ctx.moveTo(sx - r, sy - r * 0.5); ctx.lineTo(sx + r, sy + r * 0.5); ctx.moveTo(sx + r, sy - r * 0.5); ctx.lineTo(sx - r, sy + r * 0.5); ctx.stroke();
    if (T.veh && L < 3) { ctx.fillStyle = 'rgba(60,60,60,0.5)'; ctx.beginPath(); ctx.ellipse(sx, sy, 9 * s, 4.5 * s, 0, 0, TAU); ctx.fill(); }
    return;
  }
  const selG = V.multi.length ? V.multi : (V.sel ? [V.sel] : []);
  const selected = !enemy && u.g && selG.some(q => (q.kind === 'ft' && q.g === u.g.id && q.ft === u.ft) || (q.kind === 'grp' && q.id === u.g.id) || (q.kind === 'co' && q.id === u.g.co.id));
  if (L === 3) {
    if (T.veh || T.struct) { drawCounter(ctx, sx, sy - 4, T.struct ? 18 : 14, { side, sym: T.struct ? (u.k === 'relay' ? 'relay' : u.k === 'aagun' ? 'air' : T.mortar ? 'arty' : 'hq') : 'armor', flat: true, dim: enemy, est: enemy, sel: selected }); return; }
    const r = Math.max(2.2, 3.4 * s);
    ctx.fillStyle = 'rgba(10,14,20,0.7)'; ctx.fillRect(sx - r / 2 - 0.8, sy - r - 1.8, r + 1.6, r + 1.6);
    ctx.fillStyle = dotColor(side);
    if (u.T && u.T.droid && u.sig !== undefined && u.sig < 0.5) ctx.fillStyle = '#c9a28f';
    ctx.fillRect(sx - r / 2, sy - r - 1, r, r);
    if (selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(sx - r / 2 - 1, sy - r - 2, r + 2, r + 2); }
    return;
  }
  const big = L <= 1;
  // stealth: your own scouts look ghostly while nobody has spotted them
  const ghost = T.stealth && !enemy && (u.hid & HIDBIT[enemyOf(side)]);
  if (ghost) ctx.globalAlpha = 0.5;
  // shadow (left on the ground under a jet trooper in the air)
  if (air) { const [gx, gy] = isoToScreen(x, y, groundH(map, x, y)); ctx.fillStyle = 'rgba(20,12,6,0.25)'; ctx.beginPath(); ctx.ellipse(gx, gy, 3 * s, 1.5 * s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,170,60,0.85)'; ctx.beginPath(); ctx.ellipse(sx, sy + 2 * s, 1.2 * s, 2.6 * s, 0, 0, TAU); ctx.fill(); }
  else if (!GFX.on) { ctx.fillStyle = 'rgba(20,12,6,0.32)'; ctx.beginPath(); ctx.ellipse(sx, sy, (T.veh ? 11 : 4) * s, (T.veh ? 5 : 2) * s, 0, 0, TAU); ctx.fill(); }
  if (!enemy && u.g && big && !PL.observer && u.g.id === PL.grpId) { ctx.fillStyle = 'rgba(242,193,75,0.55)'; ctx.beginPath(); ctx.ellipse(sx, sy, 5 * s, 2.5 * s, 0, 0, TAU); ctx.fill(); }
  if (selected) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(sx, sy, (T.veh ? 13 : 5.5) * s, (T.veh ? 6.5 : 2.8) * s, 0, 0, TAU); ctx.stroke(); }
  if ((T.veh || T.struct) && GFX.on) {
    const top = drawUnitGfx(ctx, tac, u, sx, sy, s, big, false, x, y);
    if (ghost) ctx.globalAlpha = 1;
    if (big && u.hp !== undefined && u.maxHp && (u.hp < u.maxHp * 0.98 || selected)) { const f = u.hp / u.maxHp, bw = 16 * Math.min(s, 2.2); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - bw / 2, top - 4 * s, bw, Math.max(2, 1.6 * s)); ctx.fillStyle = strColor(f); ctx.fillRect(sx - bw / 2, top - 4 * s, bw * f, Math.max(2, 1.6 * s)); }
    if (big && s > 1.1 && labelShows('veh', { sel: selected, s })) textOutlined(ctx, T.short, sx, top - 9 * s, { font: `600 ${Math.round(clamp(4 * s, 9, 13))}px ${FONT_C}`, col: side === REP ? '#cfe6ff' : '#ffd8cc' });
    if (enemy && !omniscient()) { ctx.strokeStyle = 'rgba(255,110,90,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(sx, sy, 14 * s, 7 * s, 0, 0, TAU); ctx.stroke(); }
    return;
  }
  if (T.veh || T.struct) {
    const w = (T.struct ? 26 : 20) * Math.min(s, 2) * (big ? 1 : 0.8);
    drawCounter(ctx, sx, sy - 10 * s, w, { side, sym: T.struct ? (u.k === 'relay' ? 'relay' : u.k === 'aagun' ? 'air' : T.mortar ? 'arty' : 'hq') : 'armor', est: enemy, sel: selected, label: big ? T.short : null, str: u.hp !== undefined && u.maxHp ? u.hp / u.maxHp : (u.hp !== undefined ? u.hp : null) });
    return;
  }
  let hy = sy - (big ? 5.5 : 4.5) * s;
  let r = (big ? 3.3 : 2.4) * s;
  if (GFX.on) {
    hy = drawUnitGfx(ctx, tac, u, sx, sy, s, big, false, x, y) + 1.5 * s; r = 2.2 * s;
    if (u.k === 'jedi' && u._m3h !== M3.frame) heroSaber(ctx, tac, u, sx + 2 * s, hy + 3 * s, r, s, heroSaberCol(u));
    if (u.k === 'acolyte' && u._m3h !== M3.frame) heroSaber(ctx, tac, u, sx + 2 * s, hy + 3 * s, r, s, '#ff3b3b');
    if ((u.k === 'oom' || u.k === 'tactical' || u.k === 'cloneCmdr') && big) { ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.moveTo(sx - 1.6 * s, hy - 2.6 * s); ctx.lineTo(sx, hy - 4 * s); ctx.lineTo(sx + 1.6 * s, hy - 2.6 * s); ctx.closePath(); ctx.fill(); }
  }
  const fill = tokenColor(side, false);
  if (!GFX.on) {
  ctx.lineWidth = Math.max(1, 0.8 * s); ctx.strokeStyle = '#0b1118';
  // little stand (pawn base)
  ctx.fillStyle = side === REP ? '#4c7091' : '#8b4f42';
  ctx.beginPath(); ctx.ellipse(sx, sy - 0.5 * s, r * 0.9, r * 0.42, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = fill;
  if (side === CIS) {
    const rr = u.k === 'b2' ? r * 1.3 : u.k === 'dk' ? r * 1.15 : r * 1.05;
    if (u.k === 'dk') { ctx.beginPath(); ctx.arc(sx, hy, rr, 0, TAU); ctx.fill(); ctx.stroke(); if (u.dep && (u.sh === undefined || u.sh > 0)) { ctx.strokeStyle = `rgba(140,220,255,${(0.85 * (0.15 + 0.85 * (u.sh === undefined ? 1 : clamp(u.sh / (u.T.shield || 1), 0, 1)))).toFixed(3)})`; ctx.lineWidth = 1.2 * s; ctx.beginPath(); ctx.arc(sx, hy, rr + 2.2 * s, 0, TAU); ctx.stroke(); } }
    else if (u.k === 'acolyte') { ctx.fillStyle = '#2a1d22'; ctx.beginPath(); ctx.arc(sx, hy, r * 1.15, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ff5a4a'; ctx.stroke(); ctx.strokeStyle = '#0b1118'; }
    else { ctx.beginPath(); ctx.moveTo(sx, hy - rr); ctx.lineTo(sx + rr * 0.85, hy); ctx.lineTo(sx, hy + rr); ctx.lineTo(sx - rr * 0.85, hy); ctx.closePath(); if (u.k === 'b2') ctx.fillStyle = '#d98872'; ctx.fill(); ctx.stroke(); }
    if ((u.k === 'oom' || u.k === 'tactical') && big) { ctx.fillStyle = '#ffd34a'; ctx.fillRect(sx - 1.2 * s, hy - rr - 1.5 * s, 2.4 * s, 2 * s); }
    if (u.k === 'acolyte') heroSaber(ctx, tac, u, sx, hy, r, s, '#ff3b3b');
    if (u.k === 'tactical') { ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = Math.max(1, 0.8 * s); ctx.beginPath(); ctx.arc(sx, hy, rr + 1.6 * s, 0, TAU); ctx.stroke(); }
  } else {
    if (u.k === 'jedi') { ctx.fillStyle = '#e8dcc4'; }
    ctx.beginPath(); ctx.arc(sx, hy, r * (u.k === 'jedi' ? 1.15 : 1), 0, TAU); ctx.fill(); ctx.stroke();
    if (u.k === 'cloneCmdr' && big) { ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.moveTo(sx - 2 * s, hy - r - 1.2 * s); ctx.lineTo(sx, hy - r - 2.6 * s); ctx.lineTo(sx + 2 * s, hy - r - 1.2 * s); ctx.closePath(); ctx.fill(); }
    if (u.k === 'jedi') heroSaber(ctx, tac, u, sx, hy, r, s, null);
  }
  if (big && T.glyph && s > 1.4) { ctx.fillStyle = '#0b1118'; ctx.font = `700 ${Math.round(3.6 * s)}px ${FONT_C}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(T.glyph, sx, hy + 0.3 * s); }
  }
  // a sniper's scope ring
  if (T.cls === 'sniper' && s > 0.9 && !GFX.on) { ctx.strokeStyle = '#0b1118'; ctx.lineWidth = Math.max(0.8, 0.5 * s); ctx.beginPath(); ctx.arc(sx, hy, r * 0.55, 0, TAU); ctx.moveTo(sx - r * 0.95, hy); ctx.lineTo(sx + r * 0.95, hy); ctx.moveTo(sx, hy - r * 0.95); ctx.lineTo(sx, hy + r * 0.95); ctx.stroke(); }
  // a target a scout has marked (as seen by the side that marked it)
  if (enemy && u.markT > tac.t && (omniscient() || u.markSide === PL.side) && s > 0.7) { ctx.strokeStyle = 'rgba(255,230,90,0.95)'; ctx.lineWidth = Math.max(1, 0.7 * s); ctx.beginPath(); ctx.moveTo(sx - 2 * s, hy - r - 4.5 * s); ctx.lineTo(sx + 2 * s, hy - r - 4.5 * s); ctx.lineTo(sx, hy - r - 2.2 * s); ctx.closePath(); ctx.stroke(); }
  if (ghost) ctx.globalAlpha = 1;
  // status
  if (!V.clean && (!enemy || omniscient())) {
    if (u.sup > 0.35) { ctx.strokeStyle = u.sup > 0.68 && side === REP ? '#ff8a3a' : '#ffd34a'; ctx.lineWidth = Math.max(1, 1.1 * s); ctx.beginPath(); ctx.arc(sx, hy, r + 2 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    if (u.brk) { ctx.fillStyle = '#ffffff'; ctx.fillRect(sx + r, hy - r * 2, 2.2 * s, 1.6 * s); ctx.fillRect(sx + r, hy - r * 2, 0.5 * s, 4 * s); }
    if (big && u.cov > 0.3 && !u.mv && side === REP) { ctx.fillStyle = 'rgba(120,200,255,0.85)'; ctx.beginPath(); ctx.moveTo(sx - r - 2.6 * s, hy - r); ctx.lineTo(sx - r - 0.4 * s, hy - r); ctx.lineTo(sx - r - 0.4 * s, hy - r + 1.8 * s); ctx.lineTo(sx - r - 1.5 * s, hy - r + 3 * s); ctx.lineTo(sx - r - 2.6 * s, hy - r + 1.8 * s); ctx.closePath(); ctx.fill(); }
    if (T.droid && u.sig !== undefined && u.sig < 0.5 && big) { ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx + r, hy - r - 2 * s); ctx.lineTo(sx + r + 2 * s, hy - r); ctx.moveTo(sx + r + 2 * s, hy - r - 2 * s); ctx.lineTo(sx + r, hy - r); ctx.stroke(); }
    if (big && u.hp !== undefined && u.maxHp && (u.hp < u.maxHp * 0.98 || selected)) {
      const f = u.hp / u.maxHp, bw = 8 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - bw / 2, hy - r - 3.4 * s, bw, 1.6 * s);
      ctx.fillStyle = strColor(f); ctx.fillRect(sx - bw / 2, hy - r - 3.4 * s, bw * f, 1.6 * s);
    }
  }
  // an infiltrator still in disguise, as seen by his own side (or the all-seeing)
  if (V.clean) return;
  if (u.disg && side === CIS && big && s > 0.8) textOutlined(ctx, 'in disguise', sx, hy - r - 6 * s, { font: `700 ${Math.round(clamp(2.8 * s, 9, 11))}px ${FONT_C}`, color: '#ffb07a' });
  // a named veteran: his nickname and medals over his head, close up
  if (u.vetRec && big && s > 1.25 && u !== PLC.ref && labelShows('vet', {})) { const v = u.vetRec; textOutlined(ctx, vetNick(v) + (v.medals && v.medals.length ? ' ' + medalGlyphs(v) : ''), sx, hy - r - 6.5 * s, { font: `700 ${Math.round(clamp(3 * s, 9, 12))}px ${FONT_C}`, color: '#ffd877' }); }
}

function drawObjectives(ctx, tac, s, L) {
  for (const o of tac.objs) {
    const z = groundH(tac.map, o.x, o.y);
    const [sx, sy] = isoToScreen(o.x, o.y, z);
    if (o.kind === 'relay' || o.kind === 'hq') {
      if (L === 3 || s < 1.2) textOutlined(ctx, o.kind === 'relay' ? 'CONTROL RELAY' : 'CP', sx, sy + 12 * Math.max(0.6, s), { font: `700 ${Math.max(10, 11 * Math.min(1.4, s * 1.4))}px ${FONT_C}`, color: o.kind === 'relay' ? (tac.b.relayAlive ? '#ffb3a6' : '#8a8a8a') : '#bfe0ff' });
      continue;
    }
    const col = o.owner === REP ? FAC.REP.col : FAC.CIS.col;
    const rx = 5 * 22.6 * s, ry = 5 * 11.3 * s;
    ctx.save();
    ctx.lineWidth = Math.max(1.2, 1.6 * Math.min(s, 1.5));
    ctx.strokeStyle = col; ctx.globalAlpha = 0.85;
    ctx.setLineDash([6 * Math.max(0.5, s), 4 * Math.max(0.5, s)]);
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // capture progress
    const prog = (o.prog + 1) / 2;
    ctx.globalAlpha = 1; ctx.lineWidth = Math.max(2, 3 * Math.min(s, 1.4));
    ctx.strokeStyle = FAC.REP.col; ctx.beginPath(); ctx.ellipse(sx, sy, rx * 0.25 + 6, ry * 0.25 + 3, 0, -Math.PI / 2, -Math.PI / 2 + TAU * prog); ctx.stroke();
    ctx.strokeStyle = FAC.CIS.col; ctx.beginPath(); ctx.ellipse(sx, sy, rx * 0.25 + 6, ry * 0.25 + 3, 0, -Math.PI / 2 + TAU * prog, -Math.PI / 2 + TAU); ctx.stroke();
    ctx.restore();
    textOutlined(ctx, o.name + (o.contested ? ' ⚔' : ''), sx, sy - ry * 0.25 - 12, { font: `700 ${Math.max(11, 12 * Math.min(1.5, s * 1.6))}px ${FONT_C}`, color: o.owner === REP ? '#cfe7ff' : '#ffd2c8' });
  }
}

function drawFronts(ctx, tac, s) {
  const b = tac.b;
  ctx.save(); ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  for (const [side, off] of [[REP, 0.9], [CIS, -0.9]]) {
    ctx.strokeStyle = side === REP ? 'rgba(79,163,255,0.85)' : 'rgba(255,106,77,0.85)';
    ctx.beginPath();
    for (let l = 0; l < 3; l++) {
      const y = uToY(b.lanes[l].p) + off;
      for (const x of [l * 32 + 0.5, l * 32 + 31.5]) {
        const [sx, sy] = isoToScreen(x, y, 1);
        if (l === 0 && x < 1) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects(ctx, tac, s, omni, side) {
  const t = tac.t, map = tac.map;
  ctx.save();
  ctx.lineCap = 'round';
  if (GFX.on) drawBoltsGfx(ctx, tac, s, omni, side);
  drawFlares(ctx, tac, s);
  if (tac.crash) drawCrashFall(ctx, tac, s);
  // charges stuck to vehicles: a red light blinking faster as the seconds run out
  for (const C of tac.charges || []) { const left = C.at - tac.t, on = Math.sin(tac.t * (8 + (5 - left) * 5)) > 0; if (!on) continue; const [cx, cy] = isoToScreen(C.x, C.y, groundH(map, C.x, C.y) + 1.1); ctx.fillStyle = '#ff2a2a'; ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, 1.6 * s), 0, TAU); ctx.fill(); }
  for (const b of (GFX.on ? [] : tac.fx.bolts)) {
    const p = (t - b.t0) / b.dur; if (p < 0 || p > 1.05) continue;
    if (!omni && side && b.side !== side) { const m2 = b.mortar && p > 0.55, vi = tac.vis[side][tIdx(clamp((m2 ? b.x1 : b.x0) | 0, 0, MW - 1), clamp((m2 ? b.y1 : b.y0) | 0, 0, MH - 1))]; if (vi !== 2) continue; }
    if (b.lob) {
      const q = Math.min(1, p), [lx, ly] = isoToScreen(lerp(b.x0, b.x1, q), lerp(b.y0, b.y1, q), lerp(b.z0, b.z1, q) + Math.sin(Math.PI * q) * b.arc);
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.2, 1.3 * s), 0, TAU); ctx.fill();
      ctx.fillStyle = b.side === REP ? 'rgba(120,200,255,0.6)' : 'rgba(255,140,110,0.6)'; ctx.beginPath(); ctx.arc(lx, ly, Math.max(0.6, 0.6 * s), 0, TAU); ctx.fill();
      continue;
    }
    const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1;
    const p1 = Math.min(1, p), p0 = Math.max(0, p - (b.heavy ? 2.6 : 1.5) / len);
    const [ax, ay] = isoToScreen(lerp(b.x0, b.x1, p0), lerp(b.y0, b.y1, p0), lerp(b.z0, b.z1, p0));
    const [bx, by] = isoToScreen(lerp(b.x0, b.x1, p1), lerp(b.y0, b.y1, p1), lerp(b.z0, b.z1, p1));
    ctx.strokeStyle = b.side === REP ? '#3fb8ff' : '#ff3b2f'; ctx.lineWidth = clamp((b.heavy ? 2.8 : 1.6) * s, 1, 3.6);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const e of tac.fx.booms) {
    if (GFX.on && e.kind !== 'rally') continue;     // (the particle system draws the rest)
    const p = (t - e.t0) / e.dur;
    const [sx, sy] = isoToScreen(e.x, e.y, groundH(map, e.x, e.y));
    if (e.kind === 'push') { ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.ellipse(sx, sy, e.r * 22 * s * (0.3 + p), e.r * 11 * s * (0.3 + p), 0, 0, TAU); ctx.stroke(); continue; }
    if (e.kind === 'rally') { ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.ellipse(sx, sy, e.r * 22 * s * (0.4 + p), e.r * 11 * s * (0.4 + p), 0, 0, TAU); ctx.stroke(); continue; }
    if (e.kind === 'flame') { ctx.globalAlpha = 0.85 * (1 - p); ctx.fillStyle = p < 0.35 ? '#ffe08a' : '#ff7a2a'; ctx.beginPath(); ctx.ellipse(sx, sy - 3 * s - 5 * s * p, e.r * 18 * s * (0.6 + p * 0.6), e.r * 10 * s * (0.6 + p * 0.6), 0, 0, TAU); ctx.fill(); continue; }
    if (e.kind === 'heal' || e.kind === 'repair') { ctx.globalAlpha = 1 - p; ctx.fillStyle = e.kind === 'heal' ? '#7dff9a' : '#8fd8ff'; const c = 2.2 * s, yy = sy - 6 * s - 8 * s * p; ctx.fillRect(sx - c * 0.35, yy - c, c * 0.7, c * 2); ctx.fillRect(sx - c, yy - c * 0.35, c * 2, c * 0.7); continue; }
    if (e.kind === 'jet') { ctx.globalAlpha = 0.7 * (1 - p); ctx.fillStyle = '#d8d2c8'; ctx.beginPath(); ctx.ellipse(sx, sy, e.r * 20 * s * (0.5 + p), e.r * 10 * s * (0.5 + p), 0, 0, TAU); ctx.fill(); continue; }
    if (e.kind === 'ion') { ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#8fe3ff'; ctx.lineWidth = 2.2 * s; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(sx, sy, e.r * 22 * s * (0.2 + p * (0.6 + k * 0.2)), e.r * 11 * s * (0.2 + p * (0.6 + k * 0.2)), 0, 0, TAU); ctx.stroke(); } continue; }
    const r = e.r * (0.3 + 0.9 * p);
    ctx.globalAlpha = 1 - p;
    ctx.fillStyle = p < 0.25 ? '#fff1b8' : '#ff9a3a';
    ctx.beginPath(); ctx.ellipse(sx, sy - 4 * s * p, r * 22 * s, r * 11 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(70,60,52,0.6)'; ctx.beginPath(); ctx.ellipse(sx, sy - 10 * s * p - 6 * s, r * 16 * s * p, r * 9 * s * p, 0, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // smoke screens
  if (GFX.on) drawSmokeGfx(ctx, tac, s);
  for (const c of (GFX.on ? [] : tac.fx.smoke)) {
    const age = t - c.t0, life = c.until - t;
    const a = clamp(Math.min(age / 1.5, life / 5), 0, 1) * 0.55;
    const grow = Math.min(1, age / 2 + 0.4);
    for (let k = 0; k < 7; k++) {
      const ang = k * 2.4 + c.t0, rr = c.r * grow * (k ? 0.55 : 0.2);
      const px = c.x + Math.cos(ang) * rr, py = c.y + Math.sin(ang) * rr;
      const [sx, sy] = isoToScreen(px, py, groundH(map, clamp(px, 0, MW - 1), clamp(py, 0, MH - 1)) + 0.8 + Math.sin(t * 0.7 + k) * 0.15);
      ctx.globalAlpha = a; ctx.fillStyle = k % 2 ? '#c9c6c0' : '#a9a7a2';
      ctx.beginPath(); ctx.ellipse(sx, sy, c.r * grow * 13 * s, c.r * grow * 8 * s, 0, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // the dogfight high overhead
  if (tac.dog && tac.dog.length) {
    const tt = performance.now() / 1000;
    for (const d of tac.dog) {
      const a = d.a + tt * d.w, x = d.cx + Math.cos(a) * d.r, y = d.cy + Math.sin(a) * d.r * 0.6;
      const [px, py] = isoToScreen(x, y, 34);
      const dir = d.w > 0 ? a + Math.PI / 2 : a - Math.PI / 2, ca = Math.cos(dir), sa = Math.sin(dir), z = clamp(7 * s, 4, 11);
      ctx.fillStyle = d.side === REP ? 'rgba(150,205,255,0.85)' : 'rgba(255,160,140,0.85)';
      ctx.beginPath(); ctx.moveTo(px + ca * z, py + sa * z * 0.5); ctx.lineTo(px - ca * z * 0.6 - sa * z * 0.5, py - sa * z * 0.3 + ca * z * 0.25); ctx.lineTo(px - ca * z * 0.6 + sa * z * 0.5, py - sa * z * 0.3 - ca * z * 0.25); ctx.closePath(); ctx.fill();
      if (Math.sin(tt * 3 + d.r) > 0.93) { ctx.strokeStyle = d.side === REP ? '#3fb8ff' : '#ff3b2f'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px + ca * z, py + sa * z * 0.5); ctx.lineTo(px + ca * z * 4, py + sa * z * 2); ctx.stroke(); }
    }
  }
  // aircraft
  if (GFX.on && V.level <= 2) drawAirGfx(ctx, tac, s);
  for (const a of (GFX.on && V.level <= 2 ? [] : tac.air)) {
    const gz = groundH(map, clamp(a.x, 0, MW - 1), clamp(a.y, 0, MH - 1));
    const [gx, gy] = isoToScreen(a.x, a.y, gz);
    const [ax, ay] = isoToScreen(a.x, a.y, gz + (a.z || 6) * 2.2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(gx, gy, 10 * s, 4 * s, 0, 0, TAU); ctx.fill();
    if (a.down) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#5a524a'; for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.arc(ax - a.vx * k * 6 * s, ay - k * 5 * s, (2 + k) * s, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; ctx.fillStyle = '#ff9a3a'; ctx.beginPath(); ctx.arc(ax, ay, 4 * s, 0, TAU); ctx.fill(); continue; }
    drawCounter(ctx, ax, ay, clamp(22 * s, 14, 34), { side: a.side, sym: 'air', label: s > 0.8 ? ({ laat: 'LAAT/i', vulture: 'VULTURE', hmp: 'GUNSHIP', fighter: 'FIGHTER' }[a.kind] || '') : null });
  }
  // fire-support marks
  for (const m of tac.fx.marks) {
    const [sx, sy] = isoToScreen(m.x, m.y, groundH(map, m.x, m.y));
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 120);
    ctx.strokeStyle = m.kind === 'orbital' ? `rgba(255,${120 + pulse * 80},80,0.95)` : m.kind === 'ion' ? `rgba(120,${200 + pulse * 50},255,0.95)` : (m.side === REP ? 'rgba(120,190,255,0.85)' : 'rgba(255,140,120,0.85)');
    ctx.lineWidth = m.kind === 'orbital' || m.kind === 'ion' ? 2.5 : 1.5; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.ellipse(sx, sy, m.r * 22.6 * s, m.r * 11.3 * s, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (m.kind === 'orbital' || m.kind === 'ion') { ctx.globalAlpha = 0.25 + pulse * 0.25; ctx.fillStyle = m.kind === 'ion' ? '#8fe3ff' : '#ffb070'; ctx.fillRect(sx - 2, 0, 4, sy); ctx.globalAlpha = 1; }
    // a countdown so troops (and you) can see it coming
    const left = m.until - 1 - t; if ((m.kind === 'orbital' || m.kind === 'ion' || m.kind === 'arty') && left > 0 && left < 9) textOutlined(ctx, `${m.kind === 'arty' ? 'INCOMING' : m.kind === 'ion' ? 'ION' : 'ORBITAL'} ${Math.ceil(left)}`, sx, sy - m.r * 11.3 * s - 8, { font: `700 ${Math.round(clamp(12 * s, 10, 16))}px ${FONT_C}`, color: m.kind === 'ion' ? '#bfefff' : '#ffd0a0' });
  }
  ctx.restore();
}

function drawFormationCounters(ctx, tac, s, L, side, omni, enemyList) {
  if (L === 0) return;
  if (L === 1) {
    // squad label floating over the focused squad
    const g = focusGroup();
    if (g) { const c = groupCentroid(g); if (c) { const [sx, sy] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y)); textOutlined(ctx, g.ag.name + ' · ' + g.co.ac.name, sx, sy - 44 * Math.min(s, 2), { font: `700 13px ${FONT_C}`, color: '#e8f1fb' }); } }
    return;
  }
  const selG = V.multi.length ? V.multi : (V.sel ? [V.sel] : []);
  if (L === 2) {
    for (const g of tac.groups.values()) {
      if (g.offmap || (!omni && g.side !== side)) continue;
      const c = groupCentroid(g); if (!c) continue;
      const [sx, sy] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y));
      const K = GK[g.kind];
      const pinned = g.members.filter(u => u.st === ST_ALIVE && u.sup > 0.68).length > c.n * 0.5;
      const sel = selG.some(q => q.kind === 'grp' && q.id === g.id);
      const foc = V.coId === g.co.id;
      V.picks.push({ kind: 'grp', id: g.id, x: sx, y: sy - 34 * Math.min(1.3, s), r: 16 });
      drawCounter(ctx, sx, sy - 34 * Math.min(1.3, s), 24, { side: g.side, sym: K.veh ? 'armor' : K.sym === 'recon' ? 'recon' : 'inf', ech: K.ech, str: g.ag.strength / g.ag.max, label: labelShows('grp', { sel, foc }) ? g.ag.name : null, sub: (foc && LAYOUT.labels === 'all') || sel ? g.co.ac.name : null, sel, pinned, broken: g.broken, alpha: foc || sel ? 1 : 0.75 });
    }
    return;
  }
  // L3: company counters + estimated enemy contacts
  for (const co of tac.cos.values()) {
    if (!omni && co.side !== side) continue;
    const c = companyCentroid(co); if (!c) continue;
    const [sx, sy] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y));
    const str = coStrength(co.ac) / Math.max(1, coMax(co.ac));
    const sel = selG.some(q => q.kind === 'co' && q.id === co.id);
    const ord = co.ac.order;
    V.picks.push({ kind: 'co', id: co.id, x: sx, y: sy - 22, r: 20 });
    drawCounter(ctx, sx, sy - 22, 30, { side: co.side, sym: co.ac.armor ? 'armor' : 'inf', ech: 4, str, label: co.ac.name.replace(' Company', ' Coy'), sub: co.bn.name.split(' ')[0] + (ord ? ' · ' + ord.type : ''), sel, broken: co.side === REP && co.ac.morale < 0.3 });
  }
  if (!omni && enemyList.length) {
    const grid = new Map();
    for (const e of enemyList) { const k = ((e.x / 12) | 0) + ((e.y / 12) | 0) * 9; const r = grid.get(k) || { n: 0, x: 0, y: 0, veh: 0 }; r.n++; r.x += e.x; r.y += e.y; if (UT[e.k].veh) r.veh++; grid.set(k, r); }
    for (const r of grid.values()) {
      if (r.n < 3 && !r.veh) continue;
      const x = r.x / r.n, y = r.y / r.n;
      const [sx, sy] = isoToScreen(x, y, groundH(tac.map, x, y));
      const est = r.n < 10 ? r.n : Math.round(r.n / 5) * 5;
      drawCounter(ctx, sx, sy - 18, 24, { side: enemyOf(side), sym: r.veh > r.n / 2 ? 'armor' : 'inf', est: true, label: '~' + est + (r.veh ? ' +' + r.veh + 'v' : ''), alpha: 0.9 });
    }
  }
}

function drawOrderOverlays(ctx, tac, s, L) {
  const sel = V.multi.length ? V.multi : (V.sel ? [V.sel] : []);
  if (L === 1) {
    ctx.save(); ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
    for (const q of sel) {
      if (q.kind !== 'ft') continue;
      const g = tac.groups.get(q.g); if (!g) continue;
      for (const u of g.members) {
        if (u.ft !== q.ft || u.st !== ST_ALIVE || !u.tgt || u.tgt.st !== ST_ALIVE) continue;
        const [ax, ay] = isoToScreen(u.x, u.y, eyeZ(u, tac.map)), [bx, by] = isoToScreen(u.tgt.x, u.tgt.y, groundH(tac.map, u.tgt.x, u.tgt.y) + 0.6);
        ctx.strokeStyle = u.side === REP ? 'rgba(120,200,255,0.55)' : 'rgba(255,150,120,0.55)';
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
  for (const q of sel) {
    if (q.kind === 'ft') {
      const g = tac.groups.get(q.g); if (!g) continue; const o = g.ftOrd[q.ft]; const c = groupCentroid(g, q.ft); if (!o || !c) continue;
      const [ax, ay] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y)), [bx, by] = isoToScreen(o.x, o.y, groundH(tac.map, o.x, o.y));
      ctx.strokeStyle = o.type === 'retreat' ? 'rgba(255,200,120,0.9)' : 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      if (o.sx !== undefined && o.type === 'suppress') { const [px, py] = isoToScreen(o.sx, o.sy, groundH(tac.map, o.sx, o.sy)); ctx.strokeStyle = 'rgba(255,210,80,0.9)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(px, py); ctx.stroke(); ctx.beginPath(); ctx.ellipse(px, py, 3 * 22.6 * s, 3 * 11.3 * s, 0, 0, TAU); ctx.stroke(); }
    } else if (q.kind === 'grp') {
      const g = tac.groups.get(q.id); if (!g || !g.order) continue; const c = groupCentroid(g); if (!c) continue;
      const [ax, ay] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y)), [bx, by] = isoToScreen(g.order.x, g.order.y, groundH(tac.map, g.order.x, g.order.y));
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    } else if (q.kind === 'co') {
      const co = tac.cos.get(q.id); if (!co) continue; const c = companyCentroid(co); if (!c) continue;
      const T = companyTarget(tac, co);
      const [ax, ay] = isoToScreen(c.x, c.y, groundH(tac.map, c.x, c.y)), [bx, by] = isoToScreen(T.x, T.y, groundH(tac.map, T.x, T.y));
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTargeting(ctx, tac, s) {
  if (!V.mode || !V.mouse.inside) return;
  const [mx, my] = screenToMap(V.mouse.x, V.mouse.y);
  const r = { arty: 4, air: 3, orbital: 6, grenade: 2, suppress: 3, insert: 2, move: 1.5, dkrush: 2, mortar: 2.6 }[V.mode.type] || 2;
  const [sx, sy] = isoToScreen(mx, my, groundH(tac.map, clamp(mx, 0, MW - 1), clamp(my, 0, MH - 1)));
  if (V.mode.type === 'mortar') {
    // which pits reach the spot: a line from each one that does; out of reach of all of them, say so
    const side = viewSide() || PL.side, pits = mortarsOf(tac, side);
    let any = false;
    for (const m of pits) { const ok = inMortarRange(m, mx, my); any = any || ok; const [px, py] = isoToScreen(m.x, m.y, groundH(tac.map, m.x, m.y)); ctx.save(); ctx.strokeStyle = ok ? 'rgba(255,224,138,0.5)' : 'rgba(160,160,160,0.25)'; ctx.setLineDash([2, 5]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke(); ctx.restore(); }
    if (!any) textOutlined(ctx, pits.length ? 'out of mortar range' : 'no mortar pits left', sx, sy + 26, { font: `700 12px ${FONT_C}`, color: '#ff9a8a' });
    else if (tac.vis[side][tIdx(clamp(mx | 0, 0, MW - 1), clamp(my | 0, 0, MH - 1))] !== 2) textOutlined(ctx, 'nobody can see it: the rounds will scatter', sx, sy + 26, { font: `700 12px ${FONT_C}`, color: '#ffd28a' });
  }
  if (V.level === 1 && ['move', 'assault'].includes(V.mode.type)) {
    const g = focusGroup(), face = g ? threatDir(tac, g, mx, my) : { fx: 0, fy: -1 };
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = (mx | 0) + dx, y = (my | 0) + dy; if (!inMap(x, y) || !tac.map.pass[tIdx(x, y)] || dx * dx + dy * dy > 18) continue;
      const c = coverAt(tac.map, x + 0.5, y + 0.5, face.fx, face.fy); if (c < 0.3) continue;
      const [cx, cy] = isoToScreen(x + 0.5, y + 0.5, tac.map.h[tIdx(x, y)]);
      ctx.fillStyle = c >= 0.5 ? 'rgba(110,210,255,0.85)' : 'rgba(110,210,255,0.5)';
      ctx.beginPath(); ctx.moveTo(cx - 3 * s, cy - 3 * s); ctx.lineTo(cx + 3 * s, cy - 3 * s); ctx.lineTo(cx + 3 * s, cy); ctx.lineTo(cx, cy + 3 * s); ctx.lineTo(cx - 3 * s, cy); ctx.closePath(); ctx.fill();
    }
  }
  ctx.save(); ctx.strokeStyle = V.mode.type === 'orbital' ? '#ff8a5a' : '#ffe08a'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.ellipse(sx, sy, r * 22.6 * s, r * 11.3 * s, 0, 0, TAU); ctx.stroke(); ctx.restore();
  textOutlined(ctx, V.mode.label || V.mode.type, sx, sy - r * 11.3 * s - 12, { font: `700 13px ${FONT_C}`, color: '#ffe08a' });
}

// a hero's lightsaber: held up, swinging when it strikes; a flash when it deflects a bolt
function heroSaber(ctx, tac, u, sx, hy, r, s, col) {
  const tt = performance.now() / 1000, swing = u.cd > (WPN[(UT[u.k] || {}).w] || WPN.saber).rof * 0.4 ? Math.sin(tt * 18) * 0.9 : 0;
  const a = -Math.PI / 3 + swing + (u.side === REP ? 0 : Math.PI), L = 9 * s;
  const x0 = sx + (u.side === REP ? r * 0.9 : -r * 0.9), y0 = hy;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = col || heroSaberCol(u); ctx.lineWidth = Math.max(1.4, 1.6 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); ctx.stroke();
  if (u.deflT && tac.t - u.deflT < 0.15) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x0 + Math.cos(a) * L * 0.7, y0 + Math.sin(a) * L * 0.7, 2.4 * s, 0, TAU); ctx.fill(); }
  ctx.restore();
  if (u.guard) { ctx.strokeStyle = u.side === REP ? 'rgba(160,220,255,0.7)' : 'rgba(255,120,110,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, hy, r + 3 * s, 0, TAU); ctx.stroke(); }
}

// ============================================================================
// 26_gfx_terrain.js — the battlefield ground, painted once into chunk caches: seamless textures laid on the
// iso ground plane, hill and cliff lighting, cliff faces with rock strata, ground detail (grass, pebbles,
// ripples, plates), craters baked in as they appear. Objects (trees, rocks, walls, buildings…) are drawn each
// frame in depth order with the troops, from cached sprites.
// ============================================================================
const TERR = { tex: {}, cliff: {}, chunks: new CanvasLRU(40), mids: new CanvasLRU(72), far: null, farBid: null, farVer: -1, mapRef: null, spr: {}, budget: 0 };
const TCH = 16, TEXP = 32;          // tiles per chunk side; texels per tile on the ground textures
function terrInvalidate() { TERR.chunks.clear(); TERR.mids.clear(); TERR.far = null; TERR.farBid = null; TERR.mapRef = null; }

// ---- ground textures: one seamless 128×128 tile per terrain type and world ----
const TEX_SZ = 128;
function terrTex(biome, t) {
  const key = biome + t;
  if (TERR.tex[key]) return TERR.tex[key];
  const S = TEX_SZ, c = mkCanvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
  const base = hexToRgb(TERR_COL[t] || '#888888');
  const F = tileFbm(S, 4, 9000 + t * 37 + (biome === 'jungle' ? 5 : biome === 'industrial' ? 11 : 0), 4);
  const G = tileFbm(S, 16, 7100 + t * 13, 2), R2 = mulberry32(300 + t);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    let v = F(px, py), g = G(px, py), k = 1 + v * 0.22 + g * 0.08;
    let col = base;
    if (t === T_SAND || t === T_DUNE) { const rip = Math.sin((px * 0.9 + py * 0.35 + v * 14) * 0.55); k += rip * (t === T_DUNE ? 0.05 : 0.025) + (R2() < 0.04 ? 0.08 : 0); }
    else if (t === T_SALT) { k = 1 + v * 0.06; if (Math.abs(Math.sin(px * 0.21 + v * 6) * Math.sin(py * 0.19 - v * 5)) < 0.04) k -= 0.16; }
    else if (t === T_ROCKY || t === T_CANYON || t === T_STONE || t === T_HARD) { k += (Math.abs(g) < 0.03 ? -0.13 : 0) + (R2() < 0.05 ? (R2() - 0.5) * 0.3 : 0); }
    else if (t === T_GRASS || t === T_JUNGLE) { k = 1 + v * 0.3 + g * 0.14 + (R2() < 0.18 ? (R2() - 0.4) * 0.35 : 0); col = mixRgb(base, [base[0] * 0.8, base[1] * 1.05, base[2] * 0.7], clamp(0.5 + v, 0, 1)); }
    else if (t === T_MUD) { k = 1 + v * 0.25; if (v > 0.18) { col = mixRgb(base, [60, 52, 40], 0.5); k += 0.1; } }
    else if (t === T_PLATE || t === T_PAD || t === T_FLOOR) {
      const gx = px % 32, gy = py % 32; k = 1 + v * 0.07;
      if (gx === 0 || gy === 0) k -= 0.2; else if (gx === 1 || gy === 1) k += 0.08;
      if ((gx === 4 || gx === 28) && (gy === 4 || gy === 28)) k += 0.25;
      if (g > 0.25) { col = mixRgb(base, [40, 34, 30], 0.35); }
    }
    else if (t === T_ROAD) { k = 1 + v * 0.12 + (R2() < 0.06 ? -0.12 : 0); }
    else if (t === T_RUBBLE) { k = 1 + v * 0.35 + (R2() < 0.08 ? 0.25 : 0); }
    else if (t === T_ASH || t === T_SLAG) { k = 1 + v * 0.3; if (t === T_SLAG && R2() < 0.012) col = [255, 120, 40]; }
    else if (t === T_TRENCH) { k = 0.82 + v * 0.2; if (py % 16 < 2) k -= 0.15; }
    else if (t === T_WATER || t === T_FORD) { k = 1 + v * 0.1 + Math.sin((px + py * 0.5) * 0.2 + v * 8) * 0.03; }
    else if (t === T_MOLTEN) { const cr = Math.abs(v); k = 1; col = cr < 0.05 ? [255, 236, 150] : cr < 0.14 ? [255, 140, 40] : [90 + v * 60, 30, 18]; }
    const i = (py * S + px) * 4;
    d[i] = clamp(col[0] * k, 0, 255); d[i + 1] = clamp(col[1] * k, 0, 255); d[i + 2] = clamp(col[2] * k, 0, 255); d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (TERR.tex[key] = c);
}
// cliff faces: horizontal strata in the world's rock colour
function cliffTex(biome) {
  if (TERR.cliff[biome]) return TERR.cliff[biome];
  const S = 64, c = mkCanvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
  const base = hexToRgb(biome === 'jungle' ? '#6c6a52' : biome === 'industrial' ? '#5d5a57' : '#9c7550'), F = tileFbm(S, 4, 4410, 3);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const v = F(px, py), band = Math.sin(py * 0.55 + v * 3) * 0.08 + (py % 9 === 0 ? -0.12 : 0), k = 0.95 + v * 0.18 + band;
    const i = (py * S + px) * 4; d[i] = clamp(base[0] * k, 0, 255); d[i + 1] = clamp(base[1] * k, 0, 255); d[i + 2] = clamp(base[2] * k, 0, 255); d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (TERR.cliff[biome] = c);
}

// ---- painting a block of tiles onto a canvas ----
// ox, oy: the canvas origin in iso pixels (scale 1); cs: canvas pixels per iso pixel. Everything is batched into a
// few paths (one per texture and height, one for the cliff faces, one per kind of ground detail): far fewer fills.
// ---- soft, wandering borders between kinds of ground (see paintTiles) ----
function blendW(wedges, k) { let W = wedges.get(k); if (!W) { W = [new Path2D(), new Path2D(), new Path2D()]; wedges.set(k, W); } return W; }
function vHash(vx, vy, salt) { return ((Math.imul((vx * 73856093) ^ (vy * 19349663) ^ salt, 2654435761) >>> 0) & 1023) / 1023; }
const BL_DEPTH = (vx, vy) => 0.2 + 0.42 * vHash(vx, vy, 0), BL_CUT = (vx, vy) => 0.2 + 0.22 * vHash(vx, vy, 0x5bd1e995);
function blendTile(map, x, y, i, t, h, sx, sy, hw, hh, wedges) {
  const pr = T_PRIO[t] || 0, cxm = sx, cym = sy + hh;
  const ty = (X, Y) => inMap(X, Y) && map.h[tIdx(X, Y)] === h ? map.terr[tIdx(X, Y)] : -1;   // the kind of ground there, at this height
  const weaker = (u) => u >= 0 && u !== t && T_BLEND.has(u) && (T_PRIO[u] || 0) < pr, stronger = (u) => u >= 0 && u !== t && T_BLEND.has(u) && (T_PRIO[u] || 0) > pr;
  const push = (px, py, g) => { const dx = px - cxm, dy = py - cym, l = Math.hypot(dx, dy) || 1; return [px + dx / l * g, py + dy / l * g]; };
  // (1) a corner of this tile poking into one weaker ground (all three other tiles there): rounded off with it
  const T = [sx, sy], R = [sx + hw, sy + hh], B = [sx, sy + 2 * hh], L = [sx - hw, sy + hh];
  const corners = [[T, L, R, x, y, x - 1, y - 1, x, y - 1, x - 1, y], [R, T, B, x + 1, y, x, y - 1, x + 1, y - 1, x + 1, y],
                   [B, R, L, x + 1, y + 1, x + 1, y, x + 1, y + 1, x, y + 1], [L, B, T, x, y + 1, x - 1, y, x - 1, y + 1, x, y + 1]];
  for (const [V, A1, A2, vx, vy, o1x, o1y, o2x, o2y, o3x, o3y] of corners) {
    const u = ty(o1x, o1y); if (!weaker(u) || ty(o2x, o2y) !== u || ty(o3x, o3y) !== u) continue;
    const f = BL_CUT(vx, vy), p1 = [V[0] + (A1[0] - V[0]) * f, V[1] + (A1[1] - V[1]) * f], p2 = [V[0] + (A2[0] - V[0]) * f, V[1] + (A2[1] - V[1]) * f];
    const W = blendW(wedges, h * 64 + u), v0 = push(V[0], V[1], 1.2), q1 = push(p1[0], p1[1], 0.8), q2 = push(p2[0], p2[1], 0.8);
    for (let bnd = 0; bnd < 3; bnd++) {
      const fk = [1, 0.76, 0.5][bnd], qx = V[0] + (p1[0] + p2[0] - 2 * V[0]) * fk, qy = V[1] + (p1[1] + p2[1] - 2 * V[1]) * fk, P = W[bnd];
      P.moveTo(v0[0], v0[1]); P.lineTo(q1[0], q1[1]); P.lineTo(p1[0], p1[1]); P.quadraticCurveTo(qx, qy, p2[0], p2[1]); P.lineTo(q2[0], q2[1]); P.closePath();
    }
  }
  // (2) lobes of stronger ground in from the edges
  const nb = [[x - 1, y, T, L], [x, y - 1, T, R], [x + 1, y, R, B], [x, y + 1, B, L]];
  // per edge, at each end: the tile across the other edge there (S), the tile diagonal to this one (D), the corner
  const ends = [[x, y - 1, x - 1, y - 1, x, y, x, y + 1, x - 1, y + 1, x, y + 1], [x - 1, y, x - 1, y - 1, x, y, x + 1, y, x + 1, y - 1, x + 1, y],
                [x, y - 1, x + 1, y - 1, x + 1, y, x, y + 1, x + 1, y + 1, x + 1, y + 1], [x + 1, y, x + 1, y + 1, x + 1, y + 1, x - 1, y, x - 1, y + 1, x, y + 1]];
  const cand = []; for (let e = 0; e < 4; e++) if (stronger(ty(nb[e][0], nb[e][1]))) cand.push(e);
  if (!cand.length) return;
  // nearly surrounded by one stronger ground: swallowed whole (a star-shaped remnant looks wrong)
  let whole = -1;
  if (cand.length >= 3) for (const e of cand) { const u = ty(nb[e][0], nb[e][1]); if (cand.filter(f => ty(nb[f][0], nb[f][1]) === u).length >= 3) { whole = u; break; } }
  if (whole >= 0) { const P = blendW(wedges, h * 64 + whole)[2]; P.moveTo(sx, sy - 1); P.lineTo(sx + hw + 2, sy + hh); P.lineTo(sx, sy + 2 * hh + 1); P.lineTo(sx - hw - 2, sy + hh); P.closePath(); }
  for (const e of cand) {
    const [nx, ny, A0, B0] = nb[e], j = tIdx(nx, ny), u = map.terr[j]; if (u === whole) continue;
    const W = blendW(wedges, h * 64 + u), E = ends[e];
    // each end: the border runs on, or turns in → meet the neighbour's lobe at depth d on the side edge;
    // turns out around a corner that gets rounded off → start back from the corner by that cut; else taper to the corner
    const endOf = (sX, sY, dX, dY, vx, vy) => {
      const su = ty(sX, sY), du = ty(dX, dY);
      if (su === u || (su === t && du === u)) return [BL_DEPTH(vx, vy), 0];
      if (su === t && du === t) return [0, BL_CUT(vx, vy)];
      return [0, 0];
    };
    const [wa, ca] = endOf(E[0], E[1], E[2], E[3], E[4], E[5]), [wb, cb] = endOf(E[6], E[7], E[8], E[9], E[10], E[11]);
    const mx = (A0[0] + B0[0]) / 2, my = (A0[1] + B0[1]) / 2, ux = (B0[0] - A0[0]) / 2, uy = (B0[1] - A0[1]) / 2, vX = 2 * (cxm - mx), vY = 2 * (cym - my);
    const ul = Math.hypot(ux, uy) || 1, vl = Math.hypot(vX, vY) || 1, gu = 0.7 / ul, gv = 0.7 / vl;
    const ua = -1 + 2 * ca, ub = 1 - 2 * cb; if (ub - ua < 0.15) continue;
    const ek = (Math.imul(Math.min(i, j) + 11, 2246822519) ^ Math.imul(Math.max(i, j) + 3, 3266489917)) >>> 0, rn = n => ((ek >>> n) & 31) / 31;
    const dm = 0.06 + rn(0) * 0.3;
    // (pushed out a little over its edges, into ground of the same look, so no hairline seam shows)
    const pt = (uu, w) => [mx + ux * uu + vX * w, my + uy * uu + vY * w];
    for (let bnd = 0; bnd < 3; bnd++) {
      const sc = [1, 0.72, 0.45][bnd], P = W[bnd];
      let p = pt(ua - (ca ? 0 : gu), -gv); P.moveTo(p[0], p[1]);
      if (wa > 0) { p = pt(-1 - gu, wa * sc); P.lineTo(p[0], p[1]); }
      for (let k2 = 1; k2 < 8; k2++) {
        const f = k2 / 8, uu = ua + (ub - ua) * f, w = clamp(wa + (wb - wa) * f + dm * 4 * f * (1 - f) + (rn((k2 * 3 + 4) % 27) - 0.5) * 0.12, 0, 1) * sc;
        p = pt(uu, w); P.lineTo(p[0], p[1]);
      }
      if (wb > 0) { p = pt(1 + gu, wb * sc); P.lineTo(p[0], p[1]); }
      p = pt(ub + (cb ? 0 : gu), -gv); P.lineTo(p[0], p[1]); P.closePath();
    }
  }
}
// which ground spills over which at a border (higher over lower)
const T_PRIO = { [T_STONE]: 1, [T_ROCKY]: 2, [T_CANYON]: 3, [T_HARD]: 4, [T_SLAG]: 5, [T_MUD]: 6, [T_SALT]: 7, [T_SAND]: 8, [T_DUNE]: 9, [T_RUBBLE]: 10, [T_ASH]: 11, [T_GRASS]: 12, [T_JUNGLE]: 13 };
// ab (optional): only the tiles with x−y in [ab0, ab1] and x+y in [ab2, ab3] (a diamond of the screen)
function paintTiles(ctx, map, x0, y0, x1, y1, ox, oy, cs, withObjects, noLight, ab) {
  const biome = map.biome, pats = {}, q = gq();
  const pat = (t, h) => {
    const k = t * 256 + h; let p = pats[k];
    if (!p) {
      p = pats[k] = ctx.createPattern(terrTex(biome, t), 'repeat');
      try { p.setTransform(new DOMMatrix([16 / TEXP * cs, 8 / TEXP * cs, -16 / TEXP * cs, 8 / TEXP * cs, -ox * cs, (-oy - h * ISO_E) * cs])); } catch (e) { /* old browsers: untransformed */ }
    }
    return p;
  };
  const cp = ctx.createPattern(cliffTex(biome), 'repeat');
  try { cp.setTransform(new DOMMatrix([cs * 0.75, 0, 0, cs * 0.75, 0, 0])); } catch (e) { /* ignore */ }
  const hw = 16 * cs, hh = 8 * cs;
  const tops = new Map(), faceL = new Path2D(), faceR = new Path2D(), rim = new Path2D(), shade = [new Path2D(), new Path2D(), new Path2D()], wedges = new Map();
  let anyFace = false;
  const D = q >= 1 || cs < 1 ? detailBatch() : null;
  for (let d = ab ? Math.max(x0 + y0, ab[2]) : x0 + y0, dEnd = ab ? Math.min(x1 + y1, ab[3]) : x1 + y1; d <= dEnd; d++) {
    const xa = ab ? Math.max(x0, d - y1, Math.ceil((d + ab[0]) / 2)) : Math.max(x0, d - y1), xb = ab ? Math.min(x1, d - y0, Math.floor((d + ab[1]) / 2)) : Math.min(x1, d - y0);
    for (let x = xa; x <= xb; x++) {
      const y = d - x, i = tIdx(x, y), h = map.h[i], t = map.terr[i];
      const sx = ((x - y) * 16 - ox) * cs, sy = ((x + y) * 8 - h * ISO_E - oy) * cs;
      const key = h * 64 + t; let P = tops.get(key); if (!P) { P = new Path2D(); tops.set(key, P); }
      P.moveTo(sx, sy - 1); P.lineTo(sx + hw + 2, sy + hh); P.lineTo(sx, sy + 2 * hh + 1); P.lineTo(sx - hw - 2, sy + hh); P.closePath();   // (a pixel of overlap: no hairlines)
      const hN = y > 0 ? map.h[i - MW] : h, hW = x > 0 ? map.h[i - 1] : h, hS = y < MH - 1 ? map.h[i + MW] : h, hE = x < MW - 1 ? map.h[i + 1] : h;
      // the foot of a cliff lies in its shade (the broad light is the smooth light map, laid over after)
      const sh = (hW > h ? Math.min(2, hW - h) * 0.08 : 0) + (hN > h ? Math.min(2, hN - h) * 0.05 : 0);
      if (sh > 0.01) { const S = shade[sh > 0.15 ? 2 : sh > 0.07 ? 1 : 0]; S.moveTo(sx, sy); S.lineTo(sx + hw, sy + hh); S.lineTo(sx, sy + 2 * hh); S.lineTo(sx - hw, sy + hh); S.closePath(); }
      if (hS < h) { const dd = (h - hS) * ISO_E * cs; faceL.moveTo(sx - hw, sy + hh); faceL.lineTo(sx, sy + 2 * hh); faceL.lineTo(sx, sy + 2 * hh + dd); faceL.lineTo(sx - hw, sy + hh + dd); faceL.closePath(); rim.moveTo(sx - hw, sy + hh); rim.lineTo(sx, sy + 2 * hh); anyFace = true; }
      if (hE < h) { const dd = (h - hE) * ISO_E * cs; faceR.moveTo(sx, sy + 2 * hh); faceR.lineTo(sx + hw, sy + hh); faceR.lineTo(sx + hw, sy + hh + dd); faceR.lineTo(sx, sy + 2 * hh + dd); faceR.closePath(); rim.moveTo(sx, sy + 2 * hh); rim.lineTo(sx + hw, sy + hh); anyFace = true; }
      // borders with differently-textured ground. The stronger ground (sand over rock, grass over dirt) spills
      // into this tile from each shared edge in an irregular, soft-edged lobe; a corner of the stronger ground
      // that pokes into weaker ground is rounded off. Neighbouring pieces meet at the same points on their common
      // edges (hashes of the map's corners), so borders wander smoothly instead of following the tile grid, and
      // every piece stays inside its own tile (chunks join without seams).
      if (q >= 1 && T_BLEND.has(t)) blendTile(map, x, y, i, t, h, sx, sy, hw, hh, wedges);
      if (D) groundDetail(D, map, i, x, y, t, sx, sy, cs);
    }
  }
  // cliff faces first (rock strata, the right-hand faces in shade), then the ground on top, lowest first
  if (anyFace) {
    ctx.fillStyle = cp; ctx.fill(faceL); ctx.fill(faceR);
    ctx.fillStyle = 'rgba(30,20,14,0.18)'; ctx.fill(faceL); ctx.fillStyle = 'rgba(10,8,16,0.42)'; ctx.fill(faceR);
  }
  for (const key of [...tops.keys()].sort((a, b) => a - b)) { ctx.fillStyle = pat(key & 63, key >> 6); ctx.fill(tops.get(key)); }
  if (wedges.size) {
    // weaker ground first, so where lobes of two kinds meet the stronger one ends on top
    for (const k of [...wedges.keys()].sort((a, c) => (T_PRIO[a & 63] || 0) - (T_PRIO[c & 63] || 0) || a - c)) {
      const Wp = wedges.get(k); ctx.fillStyle = pat(k & 63, k >> 6);
      for (let bnd = 0; bnd < 3; bnd++) { ctx.globalAlpha = [0.34, 0.5, 1][bnd]; ctx.fill(Wp[bnd]); }
    }
    ctx.globalAlpha = 1;
  }
  ['rgba(12,10,22,0.09)', 'rgba(12,10,22,0.16)', 'rgba(12,10,22,0.26)'].forEach((c, k) => { ctx.fillStyle = c; ctx.fill(shade[k]); });
  if (anyFace) { ctx.strokeStyle = 'rgba(255,240,210,0.22)'; ctx.lineWidth = Math.max(0.6, 0.8 * cs); ctx.stroke(rim); }
  if (D) detailFlush(ctx, D, cs);
  // broad light and shade: big soft patches, hill slopes facing the sun, shade under ridges
  // (source-atop: only over ground already painted, so the canvas's empty corners stay empty)
  if (!noLight) applyLight(ctx, map, ox, oy, cs);
  if (withObjects) paintObjects(ctx, map, x0, y0, x1, y1, ox, oy, cs, ab);
}
function paintObjects(ctx, map, x0, y0, x1, y1, ox, oy, cs, ab) {
  for (let d = ab ? Math.max(x0 + y0, ab[2]) : x0 + y0, dEnd = ab ? Math.min(x1 + y1, ab[3]) : x1 + y1; d <= dEnd; d++) for (let x = ab ? Math.max(x0, d - y1, Math.ceil((d + ab[0]) / 2)) : Math.max(x0, d - y1), xb = ab ? Math.min(x1, d - y0, Math.floor((d + ab[1]) / 2)) : Math.min(x1, d - y0); x <= xb; x++) {
    const y = d - x, i = tIdx(x, y); if (!map.ob[i]) continue;
    drawObjectAt(ctx, map, i, x, y, ((x - y) * 16 - ox) * cs, ((x + y) * 8 - map.h[i] * ISO_E - oy) * cs + 8 * cs, cs, 0, true);
  }
}
function applyLight(ctx, map, ox, oy, cs) {
  const LM = lightMap(map);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'source-atop';
  ctx.setTransform(16 * cs, 8 * cs, -16 * cs, 8 * cs, -ox * cs, (-oy - ISO_E * 1.2) * cs);
  ctx.drawImage(LM.dark, 0, 0); ctx.drawImage(LM.bright, 0, 0); ctx.restore();
}
// small things on the ground, placed by a hash of the tile so they never move; collected into a few paths
function detailBatch() { const P = () => new Path2D(); return { gD: P(), gL: P(), fl1: P(), fl2: P(), pS: P(), pB: P(), pBa: P(), pH: P(), mud: P(), mudR: P(), rD: P(), rL: P(), tr: P(), wDeep: P(), wShal: P(), oil: P() }; }
function detailFlush(ctx, B, cs) {
  const lw = Math.max(0.6, 0.7 * cs);
  ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(8,28,48,0.28)'; ctx.fill(B.wDeep); ctx.fillStyle = 'rgba(190,220,210,0.12)'; ctx.fill(B.wShal);
  ctx.fillStyle = 'rgba(20,14,8,0.35)'; ctx.fill(B.tr); ctx.fillStyle = 'rgba(30,26,22,0.35)'; ctx.fill(B.oil);
  ctx.fillStyle = 'rgba(40,36,30,0.45)'; ctx.fill(B.mud); ctx.strokeStyle = 'rgba(190,200,210,0.25)'; ctx.stroke(B.mudR);
  ctx.fillStyle = 'rgba(30,22,16,0.28)'; ctx.fill(B.pS); ctx.fillStyle = 'rgba(150,126,96,0.85)'; ctx.fill(B.pB); ctx.fillStyle = 'rgba(90,86,82,0.9)'; ctx.fill(B.pBa); ctx.fillStyle = 'rgba(255,240,215,0.35)'; ctx.fill(B.pH);
  ctx.fillStyle = 'rgba(70,62,54,0.6)'; ctx.fill(B.rD); ctx.fillStyle = 'rgba(200,190,175,0.55)'; ctx.fill(B.rL);
  ctx.strokeStyle = 'rgba(40,70,20,0.55)'; ctx.stroke(B.gD); ctx.strokeStyle = 'rgba(150,180,80,0.45)'; ctx.stroke(B.gL);
  ctx.fillStyle = 'rgba(240,220,90,0.8)'; ctx.fill(B.fl1); ctx.fillStyle = 'rgba(230,120,160,0.75)'; ctx.fill(B.fl2);
}
function pEll(P, x, y, rx, ry) { P.moveTo(x + rx, y); P.ellipse(x, y, rx, ry, 0, 0, TAU); }
function pDia(P, sx, sy, cs) { P.moveTo(sx, sy); P.lineTo(sx + 16 * cs, sy + 8 * cs); P.lineTo(sx, sy + 16 * cs); P.lineTo(sx - 16 * cs, sy + 8 * cs); P.closePath(); }
function groundDetail(B, map, i, x, y, t, sx, sy, cs) {
  const k = (Math.imul(i + 1, 2654435761) >>> 0), r = n => ((k >>> n) & 255) / 255, cx = sx, cy = sy + 8 * cs;
  if (cs < 0.7) return;
  if (t === T_GRASS || t === T_JUNGLE) {
    const n = 2 + (k & 3);
    for (let j = 0; j < n; j++) {
      const px = cx + (r(j * 3) - 0.5) * 22 * cs, py = cy + (r(j * 3 + 1) - 0.5) * 10 * cs, hgt = (2 + r(j * 3 + 2) * 3) * cs, P = j % 2 ? B.gD : B.gL;
      P.moveTo(px, py); P.lineTo(px - 1.2 * cs, py - hgt); P.moveTo(px, py); P.lineTo(px + 1.4 * cs, py - hgt * 0.8);
    }
    if ((k & 63) === 7) { const P = (k & 64) ? B.fl1 : B.fl2; P.rect(cx, cy - 1 * cs, 1.4 * cs, 1.4 * cs); }
  } else if (t === T_SAND || t === T_DUNE || t === T_HARD || t === T_ROCKY || t === T_CANYON || t === T_STONE || t === T_ASH || t === T_SLAG) {
    const n = t === T_ROCKY || t === T_STONE ? 3 : 1, ash = t === T_ASH || t === T_SLAG;
    if ((k & 3) === 0 || n > 1) for (let j = 0; j < n; j++) {
      const px = cx + (r(j * 4) - 0.5) * 20 * cs, py = cy + (r(j * 4 + 1) - 0.5) * 9 * cs, rr = (0.7 + r(j * 4 + 2) * 1.3) * cs;
      pEll(B.pS, px + rr * 0.5, py + rr * 0.35, rr * 1.1, rr * 0.55); pEll(ash ? B.pBa : B.pB, px, py, rr, rr * 0.6); pEll(B.pH, px - rr * 0.3, py - rr * 0.2, rr * 0.45, rr * 0.25);
    }
  } else if (t === T_MUD && (k & 7) === 0) { pEll(B.mud, cx, cy, 7 * cs, 3 * cs); B.mudR.moveTo(cx - 7 * cs, cy); B.mudR.ellipse(cx, cy, 7 * cs, 3 * cs, 0, Math.PI * 1.1, Math.PI * 1.6); }
  else if (t === T_RUBBLE) { for (let j = 0; j < 3; j++) { const px = cx + (r(j * 5) - 0.5) * 20 * cs, py = cy + (r(j * 5 + 1) - 0.5) * 9 * cs, w = (1.5 + r(j * 5 + 2) * 2.5) * cs; B.rD.rect(px, py, w, w * 0.6); B.rL.rect(px, py - w * 0.3, w, w * 0.35); } }
  else if (t === T_TRENCH) pEll(B.tr, cx, cy, 12 * cs, 5 * cs);
  else if (t === T_WATER) {
    let land = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const xx = x + dx, yy = y + dy; if (inMap(xx, yy) && map.terr[tIdx(xx, yy)] !== T_WATER) land++; }
    pDia(land === 0 ? B.wDeep : B.wShal, sx, sy, cs);
  } else if ((t === T_PLATE || t === T_PAD) && (k & 15) === 3) pEll(B.oil, cx, cy, 5 * cs, 2.2 * cs);
}
// soft borders between natural ground types: each minority type is laid again through a blurred mask of
// where it is, so sand fades into salt or grass into mud instead of stepping tile by tile
let _smoothTmp = null;
function smoothTypes(ctx, map, x0, y0, x1, y1, ox, oy, cs, pat) {
  const cnt = new Map();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = map.terr[tIdx(x, y)]; if (T_BLEND.has(t)) cnt.set(t, (cnt.get(t) || 0) + 1); }
  if (cnt.size < 2) return;
  const types = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(1).map(e => e[0]);
  const M = 2, bx0 = Math.max(0, x0 - M), by0 = Math.max(0, y0 - M), bx1 = Math.min(MW - 1, x1 + M), by1 = Math.min(MH - 1, y1 + M), w = bx1 - bx0 + 1, h = by1 - by0 + 1;
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  if (!_smoothTmp || _smoothTmp.width < cw || _smoothTmp.height < ch) _smoothTmp = mkCanvas(Math.max(cw, _smoothTmp ? _smoothTmp.width : 0), Math.max(ch, _smoothTmp ? _smoothTmp.height : 0));
  const T = _smoothTmp, tx = T.getContext('2d'), mask = mkCanvas(w, h), mx = mask.getContext('2d'), img = mx.createImageData(w, h);
  let hm = 0; { const hs = []; for (let y = y0; y <= y1; y += 4) for (let x = x0; x <= x1; x += 4) hs.push(map.h[tIdx(x, y)]); hs.sort((a, b) => a - b); hm = hs[hs.length >> 1] || 0; }
  for (const t of types) {
    const d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s2 = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = bx0 + x + dx, Y = by0 + y + dy; if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue; const wgt = dx || dy ? 1 : 2; s2 += (map.terr[Y * MW + X] === t ? 1 : 0) * wgt; n += wgt; }
      const a = s2 / n, k = (y * w + x) * 4;
      d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a > 0.02 && a < 0.98 ? Math.round(a * 235) : 0;
    }
    mx.putImageData(img, 0, 0);
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, cw, ch);
    tx.imageSmoothingEnabled = true;
    tx.setTransform(16 * cs, 8 * cs, -16 * cs, 8 * cs, (-ox + (bx0 - by0) * 16) * cs, (-oy + (bx0 + by0) * 8 - hm * ISO_E) * cs);
    tx.drawImage(mask, -0.5, -0.5);
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-in';
    tx.fillStyle = pat(t, hm); tx.fillRect(0, 0, cw, ch);
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.drawImage(T, 0, 0, cw, ch, 0, 0, cw, ch); ctx.restore();
  }
}
// the battlefield's light map: one pixel per tile, mid-grey = unchanged (drawn with 'overlay')
function lightMap(map) {
  if (map._lmap) return map._lmap;
  const N = makeNoise(map.seed + 91), lv = new Float32Array(MN);
  // a blurred height field for gentle slopes
  const hb = new Float32Array(MN);
  for (let y = 0; y < MH; y++) for (let xx = 0; xx < MW; xx++) { let s2 = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < MW && Y < MH) { s2 += map.h[Y * MW + X]; n++; } } hb[y * MW + xx] = s2 / n; }
  for (let y = 0; y < MH; y++) for (let xx = 0; xx < MW; xx++) {
    const i = y * MW + xx, hE = xx < MW - 1 ? hb[i + 1] : hb[i], hW = xx > 0 ? hb[i - 1] : hb[i], hS = y < MH - 1 ? hb[i + MW] : hb[i], hN = y > 0 ? hb[i - MW] : hb[i];
    let v = N.fbm(xx * 0.035, y * 0.035, 4) * 0.55 + N.fbm(xx * 0.12 + 40, y * 0.12, 2) * 0.18;   // patches
    v += ((hE - hW) + (hS - hN)) * 0.22;                                                      // slopes: the sun is up-left
    // shade from ridges up-sun
    for (let k = 1; k <= 3; k++) { const X = xx - k, Y = y - k; if (X >= 0 && Y >= 0 && map.h[Y * MW + X] > map.h[i] + k * 0.6) { v -= 0.25; break; } }
    lv[i] = clamp(v, -0.9, 0.9);
  }
  // two layers: shade (dark, with alpha) and light (warm white, with alpha)
  const mk = (dark) => { const c2 = mkCanvas(MW, MH), x2 = c2.getContext('2d'), im = x2.createImageData(MW, MH), dd = im.data;
    for (let i = 0; i < MN; i++) { const v = lv[i]; if (dark) { dd[i * 4] = 14; dd[i * 4 + 1] = 12; dd[i * 4 + 2] = 26; dd[i * 4 + 3] = v < 0 ? Math.min(150, -v * 170) : 0; } else { dd[i * 4] = 255; dd[i * 4 + 1] = 240; dd[i * 4 + 2] = 214; dd[i * 4 + 3] = v > 0 ? Math.min(70, v * 85) : 0; } }
    x2.putImageData(im, 0, 0); return c2; };
  return (map._lmap = { dark: mk(true), bright: mk(false) });
}
// craters and scorch onto a canvas
function paintCrater(ctx, c, ox, oy, cs, map) {
  const sx = ((c.x - c.y) * 16 - ox) * cs, sy = ((c.x + c.y) * 8 - groundH(map, c.x, c.y) * ISO_E - oy) * cs, r = c.r * cs;
  if (c.k) {
    // a walker's footprint or a wheel's rut: ground pressed down, its far lip catching the light
    const rx = 16 * r, ry = 8 * r * (c.k === 'rut' ? 0.7 : 1);
    ctx.save(); ctx.translate(sx, sy); if (c.a !== undefined) ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(22,15,10,0.32)'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(22,15,10,0.22)'; ctx.beginPath(); ctx.ellipse(0, 0.25 * ry, rx * 0.7, ry * 0.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(230,205,170,0.22)'; ctx.lineWidth = Math.max(0.6, 0.12 * rx); ctx.beginPath(); ctx.ellipse(0, 0.1 * ry, rx * 1.05, ry * 1.05, 0, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore(); return;
  }
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 22 * r);
  g.addColorStop(0, 'rgba(20,14,10,0.55)'); g.addColorStop(0.5, 'rgba(30,22,16,0.3)'); g.addColorStop(1, 'rgba(30,22,16,0)');
  ctx.save(); ctx.translate(sx, sy); ctx.scale(1, 0.5); ctx.translate(-sx, -sy);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 22 * r, 0, TAU); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(18,12,8,0.55)'; ctx.beginPath(); ctx.ellipse(sx, sy, 9 * r, 4.5 * r, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(160,130,100,0.35)'; ctx.lineWidth = Math.max(0.8, 1.2 * r); ctx.beginPath(); ctx.ellipse(sx, sy - 0.5 * r, 10 * r, 5 * r, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
}

// ---- chunks ----
function chunkBox(cx, cy, map) {
  const X0 = cx * TCH, Y0 = cy * TCH, X1 = Math.min(MW - 1, X0 + TCH - 1), Y1 = Math.min(MH - 1, Y0 + TCH - 1);
  let hmax = 0; for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) hmax = Math.max(hmax, map.h[tIdx(x, y)]);
  const ox = (X0 - Y1) * 16 - 18, oy = (X0 + Y0) * 8 - hmax * ISO_E - 4;
  const w = ((X1 - Y0) - (X0 - Y1)) * 16 + 36, h = (X1 + Y1 - X0 - Y0) * 8 + 16 + hmax * ISO_E + 8;
  return { X0, Y0, X1, Y1, ox, oy, w, h };
}
function buildChunk(map, cx, cy, cs) {
  const B = chunkBox(cx, cy, map), cv = mkCanvas(B.w * cs, B.h * cs), ctx = cv.getContext('2d');
  paintTiles(ctx, map, B.X0, B.Y0, B.X1, B.Y1, B.ox, B.oy, cs, false);
  const C = { cv, B, cs, crat: 0, ver: map.renderVer || 0 };
  chunkCraters(C, map);
  return C;
}
function chunkCraters(C, map) {
  const ctx = C.cv.getContext('2d'), B = C.B;
  for (; C.crat < map.craters.length; C.crat++) { const c = map.craters[C.crat]; if (c.x >= B.X0 - 2 && c.x <= B.X1 + 3 && c.y >= B.Y0 - 2 && c.y <= B.Y1 + 3) paintCrater(ctx, c, B.ox, B.oy, C.cs, map); }
}
// has anything in this box of tiles been changed since version v? (the map logs the areas heavy fire flattened)
function areaChanged(map, v, X0, Y0, X1, Y1) {
  if (v === (map.renderVer || 0)) return false;
  const L = map.dirty; if (!L || !L.length || L[0].v > v + 1) return true;   // (too old to tell: repaint it)
  for (let k = L.length - 1; k >= 0; k--) { const d = L[k]; if (d.v <= v) break; if (d.x1 >= X0 - 2 && d.x0 <= X1 + 2 && d.y1 >= Y0 - 2 && d.y0 <= Y1 + 2) return true; }
  return false;
}
// draw the ground for the visible tile range; returns true if every chunk was ready
function gfxGround(ctx, b, x0, x1, y0, y1) {
  const map = b.tac.map, cam = V.cam.iso, s = cam.s, W2 = V.cw / 2, H2 = V.ch / 2;
  if (TERR.mapRef !== map) { TERR.chunks.clear(); TERR.mids.clear(); TERR.mapRef = map; }
  const hi = s > 1.35, cs = hi ? (gq() === 2 ? 2 : 1.6) : 0.95, cache = hi ? TERR.chunks : TERR.mids;
  const cx0 = Math.floor(x0 / TCH), cx1 = Math.floor(x1 / TCH), cy0 = Math.floor(y0 / TCH), cy1 = Math.floor(y1 / TCH);
  const ver = map.renderVer || 0, order = [], list = [];
  // only the blocks that reach the screen (the tile range is a box around a tilted view)
  if (map._hmax === undefined) { let m = 0; for (let k = 0; k < MN; k++) m = Math.max(m, map.h[k]); map._hmax = m; }
  const vl = cam.x - W2 / s, vr = cam.x + W2 / s, vt = cam.y - H2 / s, vb = cam.y + H2 / s;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const X0 = cx * TCH, Y0 = cy * TCH, X1 = Math.min(MW - 1, X0 + TCH - 1), Y1 = Math.min(MH - 1, Y0 + TCH - 1);
    if ((X1 - Y0) * 16 + 20 < vl || (X0 - Y1) * 16 - 20 > vr || (X1 + Y1) * 8 + 40 < vt || (X0 + Y0) * 8 - map._hmax * ISO_E - 8 > vb) continue;
    order.push([cx, cy]);
  }
  order.sort((a, c) => (a[0] + a[1]) - (c[0] + c[1]));
  if (order.length + 8 > cache.n) cache.n = order.length + 12;   // (a big screen: keep every block on it)
  TERR.lastVis = order.length;
  const budget = performance.now() + 9; let built = 0, missing = false;
  for (const [cx, cy] of order) {
    const key = cx + ',' + cy; let C = cache.get(key);
    if (C && C.ver !== ver && !areaChanged(map, C.ver, C.B.X0, C.B.Y0, C.B.X1, C.B.Y1)) C.ver = ver;   // (nothing here changed)
    if ((!C || C.ver !== ver) && (built === 0 || performance.now() < budget)) { C = buildChunk(map, cx, cy, cs); cache.set(key, C); built++; }
    if (C) list.push(C); else missing = true;
  }
  // a part not painted yet: the whole-map picture underneath stands in for it meanwhile
  if (missing) { const F = gfxEnsureFar(b, 0, true); if (F) farBlit(ctx, F); }
  for (const C of list) {
    if (C.crat < map.craters.length) chunkCraters(C, map);
    const B = C.B; ctx.drawImage(C.cv, (B.ox - cam.x) * s + W2, (B.oy - cam.y) * s + H2, B.w * s, B.h * s);
  }
  return !missing;
}
// the whole battlefield at low resolution, with its objects, for the zoomed-out view.
// Painted a block at a time (back to front) over a few frames, then lit, then its objects and craters;
// later only the parts heavy fire changed are repainted.
function farStart(b) {
  const map = b.tac.map; let hmax = 0; for (let i = 0; i < MN; i++) hmax = Math.max(hmax, map.h[i]);
  const sc = gq() === 2 ? 0.5 : 0.4, ox = -MH * 16 - 20, oy = -hmax * ISO_E - 40;
  const cv = mkCanvas(((MW + MH) * 16 + 40) * sc, ((MW + MH) * 8 + hmax * ISO_E + 80) * sc);
  const nc = Math.ceil(MW / TCH), order = [];
  for (let cy = 0; cy < nc; cy++) for (let cx = 0; cx < nc; cx++) order.push([cx, cy]);
  order.sort((a, c) => (a[0] + a[1]) - (c[0] + c[1]));
  return { cv, ox, oy, sc, hmax, map, bid: b.id, ver: map.renderVer || 0, crat: 0, order, k: 0, done: false };
}
function farStep(F, budgetMs) {
  const map = F.map, x = F.cv.getContext('2d'), end = performance.now() + budgetMs;
  while (F.k < F.order.length && (F.k === 0 || performance.now() < end)) {
    const [cx, cy] = F.order[F.k++], X0 = cx * TCH, Y0 = cy * TCH;
    paintTiles(x, map, X0, Y0, Math.min(MW - 1, X0 + TCH - 1), Math.min(MH - 1, Y0 + TCH - 1), F.ox, F.oy, F.sc, false, true);
  }
  if (F.k >= F.order.length) {
    applyLight(x, map, F.ox, F.oy, F.sc);
    paintObjects(x, map, 0, 0, MW - 1, MH - 1, F.ox, F.oy, F.sc);
    F.done = true;
  }
}
// repaint one changed area of the finished picture in place (clipped to a box around it)
function farRepaint(F, d) {
  const map = F.map, k = F.sc, E = ISO_E, hm = F.hmax * E;
  const X0 = Math.max(0, d.x0 - 2), Y0 = Math.max(0, d.y0 - 2), X1 = Math.min(MW - 1, d.x1 + 2), Y1 = Math.min(MH - 1, d.y1 + 2);
  // the box: that ground, the objects standing on it, its cliffs
  const wl = (X0 - Y1) * 16 - 20, wr = (X1 - Y0) * 16 + 20, wt = (X0 + Y0) * 8 - hm - 64, wb = (X1 + Y1) * 8 + 20 + hm;
  // every tile that draws anything inside the box (objects in front reach up into it)
  const a0 = Math.floor(wl / 16) - 2, a1 = Math.ceil(wr / 16) + 2, s0 = Math.floor((wt - 20) / 8) - 1, s1 = Math.ceil((wb + hm + 64) / 8) + 1;
  const tx0 = clamp(Math.floor((s0 + a0) / 2), 0, MW - 1), tx1 = clamp(Math.ceil((s1 + a1) / 2), 0, MW - 1);
  const ty0 = clamp(Math.floor((s0 - a1) / 2), 0, MH - 1), ty1 = clamp(Math.ceil((s1 - a0) / 2), 0, MH - 1);
  const x = F.cv.getContext('2d'), bx = (wl - F.ox) * k, by = (wt - F.oy) * k, bw = (wr - wl) * k, bh = (wb - wt) * k;
  x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip(); x.clearRect(bx, by, bw, bh);
  paintTiles(x, map, tx0, ty0, tx1, ty1, F.ox, F.oy, k, true, false, [a0, a1, s0, s1]);
  for (let j = 0; j < F.crat; j++) { const c = map.craters[j]; if (c.x >= tx0 - 3 && c.x <= tx1 + 3 && c.y >= ty0 - 3 && c.y <= ty1 + 3) paintCrater(x, c, F.ox, F.oy, k, map); }
  x.restore();
}
// need: the picture is wanted on screen right now (finish it at once rather than over several frames)
function gfxEnsureFar(b, budgetMs, need) {
  const map = b.tac.map, ver = map.renderVer || 0;
  let F = TERR.far;
  if (F && (F.bid !== b.id || F.map !== map)) F = TERR.far = null;
  if (F && F.done && F.ver !== ver) {
    const L = map.dirty, now = performance.now();
    if (!L || !L.length || L[0].v > F.ver + 1) F = TERR.far = null;   // (the changes are too many to patch: start again)
    else if (need || now - (F.patchT || 0) > 250) {
      // patched at once when it is on screen; otherwise one area now and then, in the background
      const end = now + (need ? 40 : 0);
      for (const d of L) { if (d.v <= F.ver) continue; farRepaint(F, d); F.ver = d.v; F.patchT = now; if (performance.now() > end) break; }
    }
  }
  if (!F) { F = TERR.far = farStart(b); TERR.farBid = b.id; }
  if (!F.done) farStep(F, need ? Infinity : (budgetMs || 4));
  if (!F.done) return null;
  if (F.crat < map.craters.length) { const x = F.cv.getContext('2d'); for (; F.crat < map.craters.length; F.crat++) paintCrater(x, map.craters[F.crat], F.ox, F.oy, F.sc, map); }
  return F;
}
// the part of the picture that is on screen
function farBlit(ctx, F) {
  const cam = V.cam.iso, s = cam.s, k = F.sc, f = s / k;
  const sx0 = (cam.x - V.cw / 2 / s - F.ox) * k, sy0 = (cam.y - V.ch / 2 / s - F.oy) * k;
  const cx0 = Math.max(0, Math.floor(sx0)), cy0 = Math.max(0, Math.floor(sy0));
  const cx1 = Math.min(F.cv.width, Math.ceil(sx0 + V.cw / f)), cy1 = Math.min(F.cv.height, Math.ceil(sy0 + V.ch / f));
  if (cx1 <= cx0 || cy1 <= cy0) return;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(F.cv, cx0, cy0, cx1 - cx0, cy1 - cy0, (cx0 - sx0) * f, (cy0 - sy0) * f, (cx1 - cx0) * f, (cy1 - cy0) * f);
}
function gfxDrawFar(ctx, b) {
  const F = gfxEnsureFar(b, 0, true); if (F) farBlit(ctx, F);
}
// animated water and lava over the cached ground (only the visible part)
function gfxLiquids(ctx, map, x0, x1, y0, y1, s, vis, omni) {
  const now = performance.now() / 1000; let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = tIdx(x, y), t = map.terr[i];
    if (t !== T_WATER && t !== T_MOLTEN && t !== T_FORD) continue;
    if (!omni && vis && vis[i] === 0) continue;
    const [sx, sy] = isoToScreen(x + 0.5, y + 0.5, map.h[i]);
    if (sx < -30 || sx > V.cw + 30 || sy < -30 || sy > V.ch + 30) continue;
    if (++n > 900) return;
    const ph = now * 1.3 + x * 0.7 + y * 0.45;
    if (t === T_MOLTEN) { const a = 0.18 + 0.16 * Math.sin(ph * 1.6); ctx.globalAlpha = a; const r = 13 * s; ctx.drawImage(glowSprite('#ffb040'), sx - r, sy - r * 0.5, r * 2, r); ctx.globalAlpha = 1; }
    else if (((x * 7 + y * 13) & 3) === 0) { const a = 0.18 + 0.14 * Math.sin(ph); ctx.strokeStyle = `rgba(220,240,255,${a.toFixed(3)})`; ctx.lineWidth = Math.max(0.6, 0.8 * s); ctx.beginPath(); const o = Math.sin(ph * 0.7) * 3 * s; ctx.moveTo(sx - 6 * s + o, sy); ctx.lineTo(sx + 3 * s + o, sy - 1.5 * s); ctx.stroke(); }
  }
}

// ============================================================================
// Objects: drawn each frame in depth order with the troops (or baked into the far picture)
// ============================================================================
const OBJ_SPR_SC = 3;   // sprite pixels per iso pixel
function objSprite(map, ob, variant, fog) {
  const key = map.biome + ':' + ob + ':' + variant + ':' + fog;
  if (TERR.spr[key]) return TERR.spr[key];
  const S = OBJ_SPR_SC, w = 64, h = 84, c = mkCanvas(w * S, h * S), x = c.getContext('2d');
  x.scale(S, S); x.translate(w / 2, h - 14);          // origin: the tile centre on the ground
  paintObject(x, map.biome, ob, variant);
  if (fog) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = fog === 1 ? 'rgba(18,24,40,0.42)' : 'rgba(10,14,26,0.66)'; x.fillRect(0, 0, c.width, c.height); }
  return (TERR.spr[key] = { c, w, h, ax: w / 2, ay: h - 14 });
}
function shadowBlob(x, rx, ry, dx) { x.fillStyle = 'rgba(20,14,10,0.28)'; x.beginPath(); x.ellipse(dx || 0, 1, rx, ry, 0, 0, TAU); x.fill(); }
function paintObject(x, biome, ob, v) {
  const R = mulberry32(ob * 97 + v * 13 + (biome === 'jungle' ? 7 : biome === 'industrial' ? 3 : 0));
  const jitter = n => (R() - 0.5) * n;
  const col = (BIOME_OB_COL[biome] || {})[ob] || OBP[ob].col || '#888888', base = hexToRgb(col);
  const sh = (k) => rgbStr(base[0] * k, base[1] * k, base[2] * k);
  if (ob === OB_TREE) {
    shadowBlob(x, 13, 5, 5);
    x.strokeStyle = '#4a3624'; x.lineWidth = 2.6; x.lineCap = 'round'; const lean = jitter(5);
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(lean * 0.3, -12, lean, -24); x.stroke();
    const greens = biome === 'jungle' ? [[34, 72, 30], [52, 100, 40], [88, 140, 60]] : [[52, 86, 40], [74, 112, 52], [120, 150, 80]];
    const blobs = [[0, -30, 12], [-8, -24, 9], [8, -25, 9], [-3, -38, 9], [5, -35, 8]];
    for (const [k, gc] of [[0, greens[0]], [1, greens[1]]]) for (const [bx, by, br] of blobs) { x.fillStyle = rgbStr(gc[0], gc[1], gc[2]); x.beginPath(); x.arc(lean + bx + (k ? -1.5 : 1), by + (k ? -1.5 : 1.5), br * (k ? 0.82 : 1), 0, TAU); x.fill(); }
    x.fillStyle = rgbStr(greens[2][0], greens[2][1], greens[2][2]);
    for (let k = 0; k < 14; k++) { const a = R() * TAU, r = R() * 10; x.globalAlpha = 0.55; x.beginPath(); x.arc(lean - 3 + Math.cos(a) * r, -33 + Math.sin(a) * r * 0.8, 1.6 + R() * 1.6, 0, TAU); x.fill(); }
    x.globalAlpha = 1;
  } else if (ob === OB_PALM) {
    shadowBlob(x, 10, 4, 6);
    const lean = jitter(10), top = [lean, -30];
    x.strokeStyle = '#6a5132'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(lean * 0.2, -16, top[0], top[1]); x.stroke();
    x.strokeStyle = 'rgba(40,28,16,0.5)'; x.lineWidth = 0.8; for (let k = 1; k < 7; k++) { const f = k / 7, px = lean * f * f, py = -30 * f; x.beginPath(); x.moveTo(px - 1.3, py); x.lineTo(px + 1.3, py); x.stroke(); }
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * TAU + jitter(0.4), len = 12 + R() * 5, ex = top[0] + Math.cos(a) * len, ey = top[1] + Math.sin(a) * len * 0.45 + 5;
      x.strokeStyle = k % 2 ? '#4b7a2c' : '#6a9a3a'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(top[0], top[1]); x.quadraticCurveTo((top[0] + ex) / 2, top[1] - 5, ex, ey); x.stroke();
    }
  } else if (ob === OB_BUSH) {
    shadowBlob(x, 9, 3.5, 3);
    const g = biome === 'jungle' ? [[40, 80, 32], [70, 112, 46]] : biome === 'industrial' ? [[70, 72, 56], [96, 98, 76]] : [[112, 104, 62], [146, 136, 84]];
    for (let k = 0; k < 6; k++) { const c2 = g[k % 2]; x.fillStyle = rgbStr(c2[0], c2[1], c2[2]); x.beginPath(); x.arc(jitter(10), -4 - R() * 5, 3.5 + R() * 2.5, 0, TAU); x.fill(); }
  } else if (ob === OB_ROCK || ob === OB_TALLROCK) {
    // crags: angular stones with a sunlit face (left) and a shaded face (right); tall ones are spires
    const tall = ob === OB_TALLROCK;
    shadowBlob(x, tall ? 14 : 12, tall ? 5.5 : 4.5, 6);
    const stones = tall ? [[jitter(3), 0, 7 + R() * 2, 24 + R() * 12]] : [[-3 + jitter(2), 1, 7 + R() * 2, 6 + R() * 4], [5 + jitter(2), 2, 5 + R() * 2, 4 + R() * 3]];
    if (tall && R() < 0.7) stones.push([7 + jitter(2), 2, 4.5, 10 + R() * 6]);
    if (tall && R() < 0.5) stones.unshift([-6 + jitter(2), 1, 4, 8 + R() * 5]);
    for (const [cx, cy, rw, rh] of stones) {
      const tx = cx + jitter(rw * 0.5), P = [[cx - rw, cy], [cx - rw * 0.85, cy - rh * 0.45], [tx - rw * 0.45, cy - rh * (0.92 + R() * 0.08)], [tx + rw * 0.2, cy - rh], [cx + rw * 0.8, cy - rh * 0.5], [cx + rw, cy]];
      const ridge = [tx - rw * 0.05, cy - rh * 0.96], foot = [cx + rw * 0.15, cy + 1.5];
      // lit face
      const g = x.createLinearGradient(cx - rw, cy - rh, cx, cy); g.addColorStop(0, sh(1.25)); g.addColorStop(1, sh(0.95));
      x.fillStyle = g; x.beginPath(); x.moveTo(P[0][0], P[0][1]); x.lineTo(P[1][0], P[1][1]); x.lineTo(P[2][0], P[2][1]); x.lineTo(ridge[0], ridge[1]); x.lineTo(foot[0], foot[1]); x.closePath(); x.fill();
      // shaded face
      x.fillStyle = sh(0.6); x.beginPath(); x.moveTo(ridge[0], ridge[1]); x.lineTo(P[3][0], P[3][1]); x.lineTo(P[4][0], P[4][1]); x.lineTo(P[5][0], P[5][1]); x.lineTo(foot[0], foot[1]); x.closePath(); x.fill();
      // cracks and ledges
      x.strokeStyle = 'rgba(25,16,10,0.35)'; x.lineWidth = 0.55;
      const n = tall ? 4 : 1;
      for (let k = 0; k < n; k++) { const yy = cy - rh * (0.25 + k * 0.17), xx = cx - rw * 0.7 + R() * rw * 0.4; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + rw * 0.5, yy + 1 + jitter(1.5)); x.stroke(); }
      x.strokeStyle = 'rgba(255,240,215,0.28)'; x.beginPath(); x.moveTo(P[1][0], P[1][1]); x.lineTo(P[2][0], P[2][1]); x.lineTo(ridge[0], ridge[1]); x.stroke();
    }
  } else if (ob === OB_CRATE || ob === OB_SCRAP || ob === OB_BARR || ob === OB_PIPE) {
    const n = ob === OB_SCRAP ? 3 : 1;
    shadowBlob(x, 12, 4, 3);
    for (let k = 0; k < n; k++) {
      const ox2 = ob === OB_SCRAP ? jitter(12) : 0, oy2 = ob === OB_SCRAP ? jitter(4) : 0;
      const w2 = ob === OB_BARR ? 13 : ob === OB_PIPE ? 14 : ob === OB_SCRAP ? 5 + R() * 4 : 8, d2 = ob === OB_BARR ? 4 : ob === OB_PIPE ? 4 : w2 * 0.8, h2 = ob === OB_BARR ? 6 : ob === OB_PIPE ? 5 : ob === OB_SCRAP ? 3 + R() * 4 : 8;
      isoBox(x, ox2, oy2, w2, d2, h2, base, ob === OB_CRATE ? 'crate' : ob === OB_BARR ? 'barr' : ob === OB_PIPE ? 'pipe' : 'scrap');
    }
  } else if (ob === OB_DISH) {
    shadowBlob(x, 12, 4, 6);
    x.strokeStyle = '#5a5f66'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -16); x.stroke();
    x.fillStyle = '#c9ced4'; x.beginPath(); x.ellipse(-2, -26, 12, 8, -0.5, 0, TAU); x.fill();
    x.fillStyle = '#9aa1a8'; x.beginPath(); x.ellipse(-1, -25, 9, 5.5, -0.5, 0, TAU); x.fill();
    x.strokeStyle = '#7b8189'; x.lineWidth = 1; x.beginPath(); x.moveTo(-1, -25); x.lineTo(6, -33); x.stroke();
    x.fillStyle = '#ff5a4a'; x.fillRect(5.5, -34, 1.6, 1.6);
  } else if (ob === OB_SILO) {
    shadowBlob(x, 13, 5, 6);
    const g = x.createLinearGradient(-10, 0, 10, 0); g.addColorStop(0, sh(1.15)); g.addColorStop(0.5, sh(0.9)); g.addColorStop(1, sh(0.6));
    x.fillStyle = g; x.beginPath(); x.moveTo(-10, 0); x.lineTo(-10, -30); x.ellipse(0, -30, 10, 5, 0, Math.PI, 0); x.lineTo(10, 0); x.ellipse(0, 0, 10, 5, 0, 0, Math.PI); x.closePath(); x.fill();
    x.fillStyle = sh(1.2); x.beginPath(); x.ellipse(0, -30, 10, 5, 0, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 0.6; for (let k = 1; k < 4; k++) { x.beginPath(); x.ellipse(0, -k * 7.5, 10, 5, 0, 0, Math.PI); x.stroke(); }
  }
}
// a small iso box in sprite space (width along x, depth along y, height up), shaded, with a few details
function isoBox(x, cx, cy, w, d, h, base, kind) {
  const P = (u, v, z) => [cx + (u - v) * 0.7, cy + (u + v) * 0.35 - z];
  const a = P(-w / 2, -d / 2, 0), b = P(w / 2, -d / 2, 0), c = P(w / 2, d / 2, 0), e = P(-w / 2, d / 2, 0);
  const up = p => [p[0], p[1] - h];
  const col = k => rgbStr(base[0] * k, base[1] * k, base[2] * k);
  const poly = (pts, f) => { x.fillStyle = f; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) x.lineTo(p[0], p[1]); x.closePath(); x.fill(); };
  poly([e, c, up(c), up(e)], col(0.78));               // front-left face
  poly([c, b, up(b), up(c)], col(0.56));               // front-right face
  poly([up(a), up(b), up(c), up(e)], col(1.08));        // top
  x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 0.5;
  if (kind === 'crate') { x.beginPath(); x.moveTo(...up(e)); x.lineTo(...c); x.moveTo(...e); x.lineTo(...up(c)); x.stroke(); }
  if (kind === 'barr') { x.fillStyle = 'rgba(255,220,80,0.5)'; for (let k = 0; k < 3; k++) { const f = 0.2 + k * 0.3, p = [e[0] + (c[0] - e[0]) * f, e[1] + (c[1] - e[1]) * f]; x.fillRect(p[0], p[1] - h * 0.65, 2, 1.4); } }
}
// buildings and walls: lit boxes drawn per tile (neighbouring tiles join into one block)
function drawBlock(ctx, map, i, x, y, sx, sy, s, fog, kind) {
  const P = OBP[map.ob[i]], h = P.h * ISO_E * s, hw = 16 * s, hh = 8 * s;
  const base = hexToRgb((BIOME_OB_COL[map.biome] || {})[map.ob[i]] || P.col), f = fog ? (fog === 1 ? 0.62 : 0.42) : 1;
  const c = k => rgbStr(base[0] * k * f, base[1] * k * f, base[2] * k * f);
  const top = sy - hh - h;   // sy: the tile centre on the ground
  const nS = y < MH - 1 && map.ob[i + MW] === map.ob[i], nE = x < MW - 1 && map.ob[i + 1] === map.ob[i];
  if (!nS) { ctx.fillStyle = c(0.8); ctx.beginPath(); ctx.moveTo(sx - hw, sy); ctx.lineTo(sx, sy + hh); ctx.lineTo(sx, sy + hh - h); ctx.lineTo(sx - hw, sy - h); ctx.closePath(); ctx.fill(); }
  if (!nE) { ctx.fillStyle = c(0.58); ctx.beginPath(); ctx.moveTo(sx, sy + hh); ctx.lineTo(sx + hw, sy); ctx.lineTo(sx + hw, sy - h); ctx.lineTo(sx, sy + hh - h); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = c(kind === 'wall' ? 1.02 : 1.1); ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx + hw, top + hh); ctx.lineTo(sx, top + 2 * hh); ctx.lineTo(sx - hw, top + hh); ctx.closePath(); ctx.fill();
  if (kind === 'bldg' && s > 0.6) {
    // windows on the outer walls, a lit one now and then at night
    const night = nightAmt(W.t) > 0.3, k = Math.imul(i + 3, 2654435761) >>> 0;
    if (!nS) for (let j = 0; j < 2; j++) { const fx = 0.3 + j * 0.42, px = sx - hw + hw * fx, py = sy - hh * (1 - fx) - h * 0.55 + hh; ctx.fillStyle = night && ((k >> j) & 3) === 0 ? 'rgba(255,214,140,0.95)' : 'rgba(30,34,44,0.75)'; ctx.fillRect(px - 1.5 * s, py - 2.5 * s, 3 * s, 3.6 * s); }
    if (!nE) for (let j = 0; j < 2; j++) { const fx = 0.3 + j * 0.42, px = sx + hw * fx, py = sy + hh * (1 - fx) - h * 0.55; ctx.fillStyle = night && ((k >> (j + 3)) & 3) === 0 ? 'rgba(255,214,140,0.95)' : 'rgba(22,24,32,0.75)'; ctx.fillRect(px - 1.5 * s, py - 2.5 * s, 3 * s, 3.6 * s); }
    if ((k & 7) === 0) { ctx.fillStyle = c(0.7); ctx.fillRect(sx - 3 * s, top + hh - 3 * s, 6 * s, 3 * s); }   // a roof vent
    if (map.biome === 'desert' && (k & 15) === 5) { ctx.fillStyle = c(1.2); ctx.beginPath(); ctx.ellipse(sx, top + hh - 1 * s, 7 * s, 4.5 * s, 0, Math.PI, 0); ctx.fill(); }   // a dome
  }
  if (kind === 'hull') {
    // a crashed starship's hull: scorched plating, torn ribs, and seams that still glow for a while
    const k = Math.imul(i + 11, 2654435761) >>> 0;
    ctx.strokeStyle = `rgba(20,18,16,${0.5 * f})`; ctx.lineWidth = Math.max(0.6, 0.7 * s);
    ctx.beginPath(); ctx.moveTo(sx - hw * 0.6, top + hh * 0.7); ctx.lineTo(sx + hw * 0.5, top + hh * 1.3); ctx.moveTo(sx - hw * 0.2, top + hh * 0.3); ctx.lineTo(sx + hw * 0.7, top + hh * 0.85); ctx.stroke();
    ctx.fillStyle = `rgba(15,12,10,${0.35 * f})`; ctx.beginPath(); ctx.ellipse(sx + ((k & 7) - 3.5) * s, top + hh + (((k >> 3) & 7) - 3.5) * 0.6 * s, 6 * s, 3 * s, 0, 0, TAU); ctx.fill();
    if ((k & 3) === 0 && !fog) { ctx.strokeStyle = 'rgba(255,120,40,0.55)'; ctx.lineWidth = Math.max(0.8, 1 * s); ctx.beginPath(); ctx.moveTo(sx - hw * 0.4, top + hh * 1.1); ctx.lineTo(sx + hw * 0.1, top + hh * 1.4); ctx.stroke(); }
    if ((k & 15) === 3) { ctx.strokeStyle = c(0.45); ctx.lineWidth = Math.max(1, 1.6 * s); ctx.beginPath(); ctx.moveTo(sx, top + hh); ctx.lineTo(sx + 2 * s, top + hh - 9 * s); ctx.lineTo(sx + 5 * s, top + hh - 11 * s); ctx.stroke(); }
  }
  if (kind === 'wall' && s > 0.8) { ctx.strokeStyle = `rgba(0,0,0,${0.18 * f})`; ctx.lineWidth = Math.max(0.5, 0.5 * s); ctx.beginPath(); for (let j = 1; j < 3; j++) { const yy = j / 3 * h; if (!nS) { ctx.moveTo(sx - hw, sy - yy); ctx.lineTo(sx, sy + hh - yy); } if (!nE) { ctx.moveTo(sx, sy + hh - yy); ctx.lineTo(sx + hw, sy - yy); } } ctx.stroke(); }
}
// one object on the ground at (sx, sy) = the tile centre; s: iso scale; fog: 0 seen / 1 remembered / 2 unknown
function drawObjectAt(ctx, map, i, x, y, sx, sy, s, fog, baking) {
  const ob = map.ob[i];
  if (ob === OB_BLDG || ob === OB_WALL || ob === OB_HULL) { drawBlock(ctx, map, i, x, y, sx, sy, s, fog, ob === OB_BLDG ? 'bldg' : ob === OB_HULL ? 'hull' : 'wall'); return; }
  const v = (Math.imul(i + 7, 2246822519) >>> 0) % 4, S = objSprite(map, ob, v, fog);
  const k = s / OBJ_SPR_SC;
  ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s, S.c.width * k, S.c.height * k);
}

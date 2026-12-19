// ============================================================================
//  NAVIGATION — how one soldier (or one vehicle) gets to the spot he was given.
//  Straight there when the way is clear; otherwise along a path found around walls, trenches, rocks and
//  cliffs (a short search for nearby spots, the battlefield-wide distance map for far ones). Every soldier
//  always heads for his own spot — never for some other point and then back — and one who stops making
//  progress looks for another way, and in the end stands where he is instead of walking on the spot.
// ============================================================================
const NAV = { localMax: 46, pad: 9, lineEvery: 0.5, stallT: 2.5, giveUp: 3, failWait: 0.8 };
const _navHeap = new FHeap(4096);
const NAVBUF = { g: null, from: null, stamp: null, gen: 0 };
function navBuf() { if (!NAVBUF.g) { NAVBUF.g = new Float32Array(MN); NAVBUF.from = new Int32Array(MN); NAVBUF.stamp = new Uint32Array(MN); } return NAVBUF; }
function navDir(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

// can a soldier walk straight from (x0,y0) to (x1,y1)? every tile on the way open, no step up or down a cliff,
// no squeezing diagonally between two blocked corners
function navLineClear(map, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
  if (L < 0.05) return true;
  const n = Math.ceil(L / 0.25);
  let pi = tIdx(clamp(x0 | 0, 0, MW - 1), clamp(y0 | 0, 0, MH - 1)), px = x0 | 0, py = y0 | 0;
  for (let k = 1; k <= n; k++) {
    const x = clamp(x0 + dx * k / n, 0, MW - 0.01), y = clamp(y0 + dy * k / n, 0, MH - 0.01), cx = x | 0, cy = y | 0;
    if (cx === px && cy === py) continue;
    const i = tIdx(cx, cy);
    if (!map.pass[i] || Math.abs(map.h[i] - map.h[pi]) > 1) return false;
    if (cx !== px && cy !== py) { const a = tIdx(cx, py), b = tIdx(px, cy); if (!map.pass[a] || !map.pass[b]) return false; }
    pi = i; px = cx; py = cy;
  }
  return true;
}

// A* from (sx,sy) to (gx,gy) inside a box around both; returns the tiles to walk through (centres), ending at the
// goal — or at the reachable tile nearest it, if the goal can't be reached from here
function navAStar(map, sx, sy, gx, gy, pad) {
  moveMasks(map);
  const M = map.masks, EC = map.ecost, B = navBuf();
  const s = tIdx(clamp(sx | 0, 0, MW - 1), clamp(sy | 0, 0, MH - 1));
  let gxi = clamp(gx | 0, 0, MW - 1), gyi = clamp(gy | 0, 0, MH - 1);
  if (!map.pass[tIdx(gxi, gyi)]) [gxi, gyi] = nearestPassable(map, gxi, gyi);
  const goal = tIdx(gxi, gyi);
  if (s === goal) return [];
  const x0 = Math.max(0, Math.min(sx | 0, gxi) - pad), x1 = Math.min(MW - 1, Math.max(sx | 0, gxi) + pad);
  const y0 = Math.max(0, Math.min(sy | 0, gyi) - pad), y1 = Math.min(MH - 1, Math.max(sy | 0, gyi) + pad);
  const gen = ++B.gen; if (gen > 4e9) { B.stamp.fill(0); B.gen = 1; }
  const G = B.g, F = B.from, S = B.stamp, H = _navHeap;
  const h = i => { const ax = Math.abs((i % MW) - gxi), ay = Math.abs(((i / MW) | 0) - gyi); return (ax + ay) + (1.414 - 2) * Math.min(ax, ay); };
  H.clear(); G[s] = 0; F[s] = -1; S[s] = B.gen; H.push(h(s), s);
  let best = s, bestH = h(s), n = 0;
  // the start tile may be blocked (a soldier nudged into a rock): leave it in any direction
  const startBits = map.pass[s] ? M[s] : 255;
  while (H.n) {
    const i = H.pop();
    if (i === goal) { best = i; break; }
    if (++n > 6000) break;
    const gi = G[i], hi = h(i); if (hi < bestH) { bestH = hi; best = i; }
    const bits = i === s ? startBits : M[i], ix = i % MW, iy = (i / MW) | 0;
    for (let k = 0; k < 8; k++) {
      if (!(bits & (1 << k))) continue;
      const jx = ix + N8[k][0], jy = iy + N8[k][1];
      if (jx < x0 || jx > x1 || jy < y0 || jy > y1) continue;
      const j = jy * MW + jx; if (!map.pass[j]) continue;
      const ng = gi + (i === s && !map.pass[s] ? (k >= 4 ? 1.414 : 1) : EC[i * 8 + k]);
      if (S[j] === B.gen && ng >= G[j]) continue;
      S[j] = B.gen; G[j] = ng; F[j] = i; H.push(ng + h(j), j);
    }
  }
  if (best === s) return null;
  const path = [];
  for (let i = best; i !== s && i >= 0; i = F[i]) path.push(i);
  path.reverse();
  return path;
}

// which way to step this tick toward (tx,ty), d tiles away; null: stand still
function navSteer(tac, u, tx, ty, d, o) {
  const map = tac.map;
  const key = tIdx(clamp(tx | 0, 0, MW - 1), clamp(ty | 0, 0, MH - 1));
  const N = u.nav || (u.nav = { key: -1, path: null, i: 0, t: -99, lineT: -99, clear: false, best: 0, bestT: 0, fails: 0, flowT: -99 });
  if (N.key !== key) { N.key = key; N.path = null; N.i = 0; N.lineT = -99; N.best = d; N.bestT = tac.t; N.fails = 0; N.t = -99; }
  // no closer in a while: look for another way; a few times in a row, and he stands where he is
  if (d < N.best - 0.25) { N.best = d; N.bestT = tac.t; }
  else if (tac.t - N.bestT > NAV.stallT) {
    N.fails++; N.best = d; N.bestT = tac.t; N.path = null; N.lineT = -99;
    if (N.fails >= NAV.giveUp) { u.tx = u.x; u.ty = u.y; N.key = -1; return null; }
  }
  if (d < 1.2) return navDir(tx - u.x, ty - u.y);
  if (tac.t - N.lineT > NAV.lineEvery) { N.lineT = tac.t; N.clear = navLineClear(map, u.x, u.y, tx, ty); if (N.clear) N.path = null; }
  if (N.clear) return navDir(tx - u.x, ty - u.y);
  // a path to his own spot: searched for here when it's near, the battlefield's distance map when it's far
  if (d <= NAV.localMax) {
    if (!N.path || N.i >= N.path.length) {
      if (tac.t - N.t < NAV.failWait && N.path === false) return null;
      N.t = tac.t; N.path = navAStar(map, u.x, u.y, tx, ty, NAV.pad) || false; N.i = 0;
      if (!N.path) return null;
      if (!N.path.length) return navDir(tx - u.x, ty - u.y);
    }
    // the next tile of the path (skip one when the one after it can be walked to straight)
    let wi = N.path[N.i], wx = (wi % MW) + 0.5, wy = ((wi / MW) | 0) + 0.5;
    if (Math.hypot(wx - u.x, wy - u.y) < 0.45 || (u.x | 0) + (u.y | 0) * MW === wi) {
      N.i++;
      if (N.i >= N.path.length) return navDir(tx - u.x, ty - u.y);
      wi = N.path[N.i]; wx = (wi % MW) + 0.5; wy = ((wi / MW) | 0) + 0.5;
    }
    if (N.i + 1 < N.path.length) { const ni = N.path[N.i + 1], nx = (ni % MW) + 0.5, ny = ((ni / MW) | 0) + 0.5; if (navLineClear(map, u.x, u.y, nx, ny)) { N.i++; wx = nx; wy = ny; } }
    return navDir(wx - u.x, wy - u.y);
  }
  // far: down a distance map toward his spot — his team's, shared, when his spot is close to where the team is going;
  // else the one for the patch of ground his spot is in (a few men far from their spots share it)
  let f = null;
  if (o && Math.hypot(o.x - tx, o.y - ty) < 12) { if (!o.flow) o.flow = getFlow(tac, o.x, o.y) || null; f = o.flow; }
  if (!f) f = getFlow(tac, ((tx / 4) | 0) * 4 + 2, ((ty / 4) | 0) * 4 + 2);
  if (!f) return navDir(tx - u.x, ty - u.y);
  const D = f.dist, ti = tIdx(u.x | 0, u.y | 0), x0 = u.x | 0, y0 = u.y | 0;
  let best = D[ti], bi = -1;
  for (let k = 0; k < 8; k++) {
    const xx = x0 + N8[k][0], yy = y0 + N8[k][1];
    if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
    const j = yy * MW + xx;
    if (D[j] < best && (k < 4 || (map.pass[y0 * MW + xx] && map.pass[yy * MW + x0]))) { best = D[j]; bi = j; }
  }
  if (bi < 0) return navDir(tx - u.x, ty - u.y);
  return navDir((bi % MW) + 0.5 - u.x, ((bi / MW) | 0) + 0.5 - u.y);
}

/*M3LIB-BEGIN*/
// ============================================================================
// 35_m3d.js — a small 3D workshop for the battle's figures and machines.
// Models are built from shaped parts (rounded blocks, limbs, balls, barrels, plates) placed by a pose. A software
// renderer with a depth buffer lights them (sun, sky, a fill from the viewer, a rim on the edges, a glint on armour
// and glowing lights), outlines them and shrinks them smoothly into sprites — once, the first time a figure is
// needed in that pose and facing, a few each frame. Points of interest (a muzzle, a hand, a jet nozzle) come out
// with every sprite, so flashes and blades land where they belong.
// Units: one model unit = one iso pixel at zoom 1 (a tile is 16 across and 16 tall).
// ============================================================================
const M3 = {
  cache: new Map(), px: 0, maxPx: 24e6, budgetMs: 5, spent: 0, frame: 0, queue: [], qset: new Set(),
  baked: 0, bakeMs: 0, misses: 0, detail: 1,
};
// fewer facets for small sprites (a ball of 12 sides is wasted on 30 pixels)
const m3Seg = (n, lo) => Math.max(lo || 5, Math.round(n * M3.detail));
const v3 = (x, y, z) => [x, y, z];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vlerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// rotations about the up axis (headings) and turning a point by a frame
const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
// an orthonormal frame from a forward direction and a rough up
function frameOf(fwd, up) { const f = vnorm(fwd), l = vnorm(vcross(up || [0, 0, 1], f)), u = vcross(f, l); return { f, l, u }; }
// a point given in a frame (forward, left, up) around an origin
const inF = (o, F, x, y, z) => [o[0] + F.f[0] * x + F.l[0] * y + F.u[0] * z, o[1] + F.f[1] * x + F.l[1] * y + F.u[1] * z, o[2] + F.f[2] * x + F.l[2] * y + F.u[2] * z];

// ---- the light ----
const M3SUN = vnorm([-0.55, -0.25, 0.8]);    // (the same sun as the ground and the old vehicles)
const M3EYE = vnorm([1, 1, 1]);              // toward the viewer
const M3HALF = vnorm(vadd(M3SUN, M3EYE));

// ---- materials ----
// c: colour (hex), sp: glint strength, sh: glint tightness, rim: edge light, em: glow (0–1), ec: glow colour, two: both sides
function mat(c, o) { const rgb = hexToRgb(c); return Object.assign({ r: rgb[0] / 255, g: rgb[1] / 255, b: rgb[2] / 255, sp: 0.15, sh: 18, rim: 0.25, em: 0, two: false }, o || {}); }

// ---- a mesh under construction ----
class M3Mesh {
  constructor() { this.v = []; this.t = []; this.mats = []; this.matIx = new Map(); this.part = 0; this.anch = {}; this.tp = []; }
  m(mt) { let i = this.matIx.get(mt); if (i === undefined) { i = this.mats.length; this.mats.push(mt); this.matIx.set(mt, i); } return i; }
  vert(p, n) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2]); return this.v.length / 6 - 1; }
  tri(a, b, c, mi) { this.t.push(a, b, c, mi); this.tp.push(this.part); }
  next() { return ++this.part; }
  at(name, p) { this.anch[name] = p; }
}
// a superellipsoid around c, with half-axes given as vectors (orthogonal) and roundness e1 (top to bottom) and
// e2 (around): 1 is a ball, ~0.3 a rounded block, ~0.1 nearly a box. Smooth normals.
function m3Blob(M, c, A, B, C, mt, e1, e2, seg, rings) {
  e1 = e1 === undefined ? 1 : e1; e2 = e2 === undefined ? 1 : e2; seg = m3Seg(seg || 10, 6); rings = m3Seg(rings || 6, 4);
  const mi = M.m(mt); M.next();
  if (vdot(vcross(A, B), C) < 0) B = vmul(B, -1);   // (keep the axes right-handed, so faces wind outward)
  const la = vlen(A), lb = vlen(B), lc = vlen(C), ua = vmul(A, 1 / la), ub = vmul(B, 1 / lb), uc = vmul(C, 1 / lc);
  const S = (t, e) => { const s = Math.sin(t); return Math.sign(s) * Math.pow(Math.abs(s), e); };
  const Co = (t, e) => { const s = Math.cos(t); return Math.sign(s) * Math.pow(Math.abs(s), e); };
  const idx = [];
  for (let i = 0; i <= rings; i++) {
    const eta = -Math.PI / 2 + Math.PI * i / rings, row = [];
    for (let j = 0; j < seg; j++) {
      const om = TAU * j / seg - Math.PI;
      const x = Co(eta, e1) * Co(om, e2), y = Co(eta, e1) * S(om, e2), z = S(eta, e1);
      const p = [c[0] + A[0] * x + B[0] * y + C[0] * z, c[1] + A[1] * x + B[1] * y + C[1] * z, c[2] + A[2] * x + B[2] * y + C[2] * z];
      let nx = Co(eta, 2 - e1) * Co(om, 2 - e2) / la, ny = Co(eta, 2 - e1) * S(om, 2 - e2) / lb, nz = S(eta, 2 - e1) / lc;
      if (i === 0) { nx = 0; ny = 0; nz = -1; } else if (i === rings) { nx = 0; ny = 0; nz = 1; }
      const n = vnorm([ua[0] * nx + ub[0] * ny + uc[0] * nz, ua[1] * nx + ub[1] * ny + uc[1] * nz, ua[2] * nx + ub[2] * ny + uc[2] * nz]);
      row.push(M.vert(p, n));
    }
    idx.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const j2 = (j + 1) % seg, a = idx[i][j], b = idx[i][j2], c2 = idx[i + 1][j2], d = idx[i + 1][j];
    if (i > 0) M.tri(a, b, c2, mi);
    if (i < rings - 1) M.tri(a, c2, d, mi);
  }
}
// a ball / an ellipsoid with axes along a frame
const m3Ball = (M, c, r, mt, seg, rings) => m3Blob(M, c, [r, 0, 0], [0, r, 0], [0, 0, r], mt, 1, 1, seg || 10, rings || 7);
// a rounded block in a frame F: half sizes along forward, left, up
function m3Block(M, c, F, hx, hy, hz, mt, round, seg) {
  const r = round === undefined ? 0.3 : round;
  m3Blob(M, c, vmul(F.f, hx), vmul(F.l, hy), vmul(F.u, hz), mt, r, r, seg || 12, 8);
}
// a limb: a tapered tube from p0 (radius r0) to p1 (radius r1), with rounded ends
function m3Limb(M, p0, p1, r0, r1, mt, seg) {
  seg = m3Seg(Math.min(seg || 7, 8), 5); const mi = M.m(mt); M.next();
  const ax = vsub(p1, p0), L = vlen(ax) || 1e-3, d = vmul(ax, 1 / L);
  const ref = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], e1 = vnorm(vcross(d, ref)), e2 = vcross(d, e1);
  const slope = (r0 - r1) / L;   // (the side normals lean toward the thin end)
  const ring = (c, r, k, nz) => { const out = []; for (let j = 0; j < seg; j++) { const a = TAU * j / seg, ca = Math.cos(a), sa = Math.sin(a); const rad = [e1[0] * ca + e2[0] * sa, e1[1] * ca + e2[1] * sa, e1[2] * ca + e2[2] * sa]; const n = vnorm(vadd(vmul(rad, Math.sqrt(Math.max(0, 1 - nz * nz))), vmul(d, nz))); out.push(M.vert([c[0] + rad[0] * r, c[1] + rad[1] * r, c[2] + rad[2] * r], n)); } return out; };
  const rings = [];
  // end cap at p0 (half ball), the tube, end cap at p1
  const cap = 1;
  for (let i = cap; i >= 1; i--) { const t = i / (cap + 0.0001) * Math.PI / 2, s = Math.sin(t), c2 = Math.cos(t); rings.push(ring(vadd(p0, vmul(d, -r0 * s)), r0 * c2, 0, -s)); }
  const sl = Math.atan(slope), ns = Math.sin(sl);
  rings.push(ring(p0, r0, 0, ns)); rings.push(ring(p1, r1, 0, ns));
  for (let i = 1; i <= cap; i++) { const t = i / (cap + 0.0001) * Math.PI / 2, s = Math.sin(t), c2 = Math.cos(t); rings.push(ring(vadd(p1, vmul(d, r1 * s)), r1 * c2, 0, s)); }
  const tipA = M.vert(vadd(p0, vmul(d, -r0)), vmul(d, -1)), tipB = M.vert(vadd(p1, vmul(d, r1)), d);
  for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; M.tri(tipA, rings[0][j2], rings[0][j], mi); }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const j2 = (j + 1) % seg, a = rings[i][j], b = rings[i][j2], c2 = rings[i + 1][j2], dd = rings[i + 1][j];
    M.tri(a, b, c2, mi); M.tri(a, c2, dd, mi);
  }
  const last = rings[rings.length - 1];
  for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; M.tri(tipB, last[j], last[j2], mi); }
}
// a cylinder with flat ends (barrels, wheels, nozzles); r1 for a cone
function m3Cyl(M, p0, p1, r0, r1, mt, seg, caps) {
  seg = m3Seg(seg || 8, 4); r1 = r1 === undefined ? r0 : r1; const mi = M.m(mt); M.next();
  const ax = vsub(p1, p0), L = vlen(ax) || 1e-3, d = vmul(ax, 1 / L);
  const ref = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], e1 = vnorm(vcross(d, ref)), e2 = vcross(d, e1);
  const ns = (r0 - r1) / L, A = [], B = [], CA = [], CB = [];
  for (let j = 0; j < seg; j++) {
    const a = TAU * j / seg, rad = vadd(vmul(e1, Math.cos(a)), vmul(e2, Math.sin(a))), n = vnorm(vadd(rad, vmul(d, ns)));
    A.push(M.vert(vadd(p0, vmul(rad, r0)), n)); B.push(M.vert(vadd(p1, vmul(rad, r1)), n));
    if (caps !== false) { CA.push(M.vert(vadd(p0, vmul(rad, r0)), vmul(d, -1))); CB.push(M.vert(vadd(p1, vmul(rad, r1)), d)); }
  }
  for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; M.tri(A[j], A[j2], B[j2], mi); M.tri(A[j], B[j2], B[j], mi); }
  if (caps !== false) {
    const ca = M.vert(p0, vmul(d, -1)), cb = M.vert(p1, d);
    for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; M.tri(ca, CA[j2], CA[j], mi); M.tri(cb, CB[j], CB[j2], mi); }
  }
}
// a convex solid from its corner points (flat faces): hulls, wedges, fins, plates. Faces are found automatically.
function m3Hull(M, pts, mt) {
  const mi = M.m(mt); M.next();
  const n = pts.length, c = pts.reduce((a, p) => vadd(a, p), [0, 0, 0]).map(v => v / n), faces = [], seen = new Set();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let nr = vcross(vsub(pts[j], pts[i]), vsub(pts[k], pts[i])); const l = vlen(nr); if (l < 1e-6) continue; nr = vmul(nr, 1 / l);
    const dd = vdot(nr, pts[i]); let pos = 0, neg = 0;
    for (let q = 0; q < n; q++) { const s = vdot(nr, pts[q]) - dd; if (s > 1e-5) pos++; else if (s < -1e-5) neg++; }
    if (pos && neg) continue;
    if (pos) { nr = vmul(nr, -1); }
    const key = nr.map(v => Math.round(v * 1000)).join(',') + ':' + Math.round(vdot(nr, pts[i]) * 1000);
    if (seen.has(key)) continue; seen.add(key);
    // the face: every point on this plane, in order around it
    const on = []; for (let q = 0; q < n; q++) if (Math.abs(vdot(nr, pts[q]) - vdot(nr, pts[i])) < 1e-4) on.push(q);
    const fc = on.reduce((a, q) => vadd(a, pts[q]), [0, 0, 0]).map(v => v / on.length);
    const u = vnorm(vsub(pts[on[0]], fc)), w = vcross(nr, u);
    on.sort((a, b) => { const pa = vsub(pts[a], fc), pb = vsub(pts[b], fc); return Math.atan2(vdot(pa, w), vdot(pa, u)) - Math.atan2(vdot(pb, w), vdot(pb, u)); });
    faces.push({ on, nr });
  }
  for (const f of faces) { const vs = f.on.map(q => M.vert(pts[q], f.nr)); for (let q = 1; q < vs.length - 1; q++) M.tri(vs[0], vs[q], vs[q + 1], mi); }
}
// a box in a frame (flat faces), from half sizes
function m3Box(M, c, F, hx, hy, hz, mt) {
  const P = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) P.push(inF(c, F, a * hx, b * hy, d * hz));
  m3Hull(M, P, mt);
}

// ---- the renderer ----
// draw a mesh into a sprite: R sprite pixels per model unit, drawn SS×SS larger and shrunk for smooth edges
function m3Render(M, R, SS, opt) {
  opt = opt || {};
  const k = R * SS, V = M.v, nv = V.length / 6;
  const PX = new Float32Array(nv), PY = new Float32Array(nv), PD = new Float32Array(nv);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < nv; i++) {
    const x = V[i * 6], y = V[i * 6 + 1], z = V[i * 6 + 2], sx = (x - y) * k, sy = ((x + y) * 0.5 - z) * k;
    PX[i] = sx; PY[i] = sy; PD[i] = x + y + z;
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
  }
  if (!nv) { x0 = y0 = -k; x1 = y1 = k; }
  const pad = 2 * SS;
  const ox = Math.ceil((-x0 + pad) / SS) * SS, oy = Math.ceil((-y0 + pad) / SS) * SS;
  const W = Math.ceil((x1 + ox + pad) / SS) * SS, H = Math.ceil((y1 + oy + pad) / SS) * SS;
  const zb = new Float32Array(W * H).fill(-1e9), col = new Float32Array(W * H * 3), pid = new Int32Array(W * H).fill(-1);
  const T = M.t, nt = T.length / 4, mats = M.mats;
  const Lx = M3SUN[0], Ly = M3SUN[1], Lz = M3SUN[2], Hx = M3HALF[0], Hy = M3HALF[1], Hz = M3HALF[2], Ex = M3EYE[0], Ey = M3EYE[1], Ez = M3EYE[2];
  const tint = opt.tint || null, grime = M.grime || 0, gH = M.grimeH || 2.4;   // (dust and grime near the ground)
  for (let t = 0; t < nt; t++) {
    const i0 = T[t * 4], i1 = T[t * 4 + 1], i2 = T[t * 4 + 2], mt = mats[T[t * 4 + 3]];
    // cull faces turned away from the viewer (unless the material is two-sided)
    const ax = V[i1 * 6] - V[i0 * 6], ay = V[i1 * 6 + 1] - V[i0 * 6 + 1], az = V[i1 * 6 + 2] - V[i0 * 6 + 2];
    const bx = V[i2 * 6] - V[i0 * 6], by = V[i2 * 6 + 1] - V[i0 * 6 + 1], bz = V[i2 * 6 + 2] - V[i0 * 6 + 2];
    const fnx = ay * bz - az * by, fny = az * bx - ax * bz, fnz = ax * by - ay * bx;
    const facing = fnx * Ex + fny * Ey + fnz * Ez;
    if (facing <= 0 && !mt.two) continue;
    const flip = facing <= 0 ? -1 : 1;
    const X0 = PX[i0] + ox, Y0 = PY[i0] + oy, X1 = PX[i1] + ox, Y1 = PY[i1] + oy, X2 = PX[i2] + ox, Y2 = PY[i2] + oy;
    const area = (X1 - X0) * (Y2 - Y0) - (X2 - X0) * (Y1 - Y0);
    if (Math.abs(area) < 1e-6) continue;
    const minX = Math.max(0, Math.floor(Math.min(X0, X1, X2))), maxX = Math.min(W - 1, Math.ceil(Math.max(X0, X1, X2)));
    const minY = Math.max(0, Math.floor(Math.min(Y0, Y1, Y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(Y0, Y1, Y2)));
    const D0 = PD[i0], D1 = PD[i1], D2 = PD[i2], ia = 1 / area, Z0 = V[i0 * 6 + 2], Z1 = V[i1 * 6 + 2], Z2 = V[i2 * 6 + 2];
    const n0x = V[i0 * 6 + 3], n0y = V[i0 * 6 + 4], n0z = V[i0 * 6 + 5], n1x = V[i1 * 6 + 3], n1y = V[i1 * 6 + 4], n1z = V[i1 * 6 + 5], n2x = V[i2 * 6 + 3], n2y = V[i2 * 6 + 4], n2z = V[i2 * 6 + 5];
    const part = M.tp[t], mr = mt.r, mg = mt.g, mb = mt.b, sp = mt.sp, sh = mt.sh, rim = mt.rim, em = mt.em;
    const er = mt.ec ? mt.ec[0] : mr, eg = mt.ec ? mt.ec[1] : mg, eb = mt.ec ? mt.ec[2] : mb;
    const dw0 = (Y1 - Y2) * ia, dw1 = (Y2 - Y0) * ia, dD = dw0 * (D0 - D2) + dw1 * (D1 - D2);
    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5, cx0 = minX + 0.5;
      // (the barycentric weights and the depth step along the row)
      let w0 = ((X1 - cx0) * (Y2 - cy) - (X2 - cx0) * (Y1 - cy)) * ia, w1 = ((X2 - cx0) * (Y0 - cy) - (X0 - cx0) * (Y2 - cy)) * ia;
      let d = D2 + w0 * (D0 - D2) + w1 * (D1 - D2), was = false;
      for (let px = minX; px <= maxX; px++, w0 += dw0, w1 += dw1, d += dD) {
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) { if (was) break; continue; }
        was = true;
        const ix = py * W + px;
        if (d <= zb[ix]) continue;
        zb[ix] = d; pid[ix] = part;
        let nx = (w0 * n0x + w1 * n1x + w2 * n2x) * flip, ny = (w0 * n0y + w1 * n1y + w2 * n2y) * flip, nz = (w0 * n0z + w1 * n1z + w2 * n2z) * flip;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        // light: the sun (wrapped, so shade rolls off softly), the sky from above, a fill from the viewer, a rim, a glint
        const ndl = nx * Lx + ny * Ly + nz * Lz, dif = Math.max(0, (ndl + 0.25) / 1.25);
        const ndv = nx * Ex + ny * Ey + nz * Ez, ndh = Math.max(0, nx * Hx + ny * Hy + nz * Hz);
        const amb = 0.34 + 0.16 * nz, fill = 0.12 * Math.max(0, ndv);
        const lit = amb + fill + 0.72 * dif;
        const rv = 1 - (ndv > 0 ? ndv : 0), rm = rim * rv * rv * (0.6 + 0.4 * Math.max(0, nz + 0.3));
        const gl = sp > 0 && ndh > 0.6 ? sp * Math.pow(ndh, sh) * (ndl > 0 ? 1 : 0.3) : 0;
        let r = mr * lit + gl + rm * 0.85, g = mg * lit + gl + rm * 0.92, b = mb * lit + gl + rm;
        if (grime) { const z = w0 * Z0 + w1 * Z1 + w2 * Z2; if (z < gH) { const f = grime * (1 - z / gH), ff = f * f; r *= 1 - 0.32 * ff; g *= 1 - 0.4 * ff; b *= 1 - 0.52 * ff; } }
        if (em) { r = r * (1 - em) + er * em; g = g * (1 - em) + eg * em; b = b * (1 - em) + eb * em; }
        const c3 = ix * 3; col[c3] = r; col[c3 + 1] = g; col[c3 + 2] = b;
      }
    }
  }
  // outlines: dark at the silhouette, lighter where one part stands in front of another
  const out = new Uint8ClampedArray((W / SS) * (H / SS) * 4), ow = W / SS, oh = H / SS;
  const edge = new Float32Array(W * H);
  const edgeK = opt.edge === undefined ? 1 : opt.edge, th = SS === 1 ? 1 : SS - 1;
  const nbE = (ix, j) => j < 0 || pid[j] < 0 ? 0.62 : pid[j] !== pid[ix] && zb[j] > zb[ix] + 0.9 ? 0.32 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ix = y * W + x; if (pid[ix] < 0) continue;
    let e = 0;
    for (let s2 = 1; s2 <= th; s2++) {
      e = Math.max(e, nbE(ix, x >= s2 ? ix - s2 : -1), nbE(ix, x < W - s2 ? ix + s2 : -1), nbE(ix, y >= s2 ? ix - s2 * W : -1), nbE(ix, y < H - s2 ? ix + s2 * W : -1));
      if (e >= 0.62) break;
    }
    edge[ix] = e * edgeK;
  }
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let a = 0; a < SS; a++) for (let c2 = 0; c2 < SS; c2++) {
      const ix = (y * SS + a) * W + x * SS + c2; if (pid[ix] < 0) continue;
      const e = 1 - edge[ix], c3 = ix * 3;
      let rr = col[c3] * e + 0.05 * (1 - e), gg = col[c3 + 1] * e + 0.06 * (1 - e), bb = col[c3 + 2] * e + 0.08 * (1 - e);
      if (tint) { rr = rr * (1 - tint[3]) + tint[0] * tint[3]; gg = gg * (1 - tint[3]) + tint[1] * tint[3]; bb = bb * (1 - tint[3]) + tint[2] * tint[3]; }
      r += rr; g += gg; b += bb; n++;
    }
    if (!n) continue;
    const o = (y * ow + x) * 4;
    out[o] = r / n * 255; out[o + 1] = g / n * 255; out[o + 2] = b / n * 255; out[o + 3] = n / (SS * SS) * 255;
  }
  const anch = {};
  for (const name in M.anch) { const p = M.anch[name]; anch[name] = [(p[0] - p[1]), (p[0] + p[1]) * 0.5 - p[2]]; }
  return { w: ow, h: oh, data: out, ox: ox / SS, oy: oy / SS, anch, R };
}
// the rendered pixels as a canvas sprite
function m3Sprite(M, R, SS, opt) {
  const r = m3Render(M, R, SS, opt), c = mkCanvas(r.w, r.h);
  c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
  return { c, ox: r.ox, oy: r.oy, R, anch: r.anch, w: r.w, h: r.h };
}
// draw a sprite with its model origin at screen (sx, sy), at zoom s (flipped left-right if asked)
function m3Draw(ctx, S, sx, sy, s, flip) {
  const k = s / S.R;
  if (!flip) { ctx.drawImage(S.c, sx - S.ox * k, sy - S.oy * k, S.w * k, S.h * k); return; }
  ctx.save(); ctx.translate(sx, sy); ctx.scale(-1, 1); ctx.drawImage(S.c, -S.ox * k, -S.oy * k, S.w * k, S.h * k); ctx.restore();
}
// where an anchor point of the sprite falls on screen
function m3Anchor(S, name, sx, sy, s, flip) { const a = S && S.anch[name]; if (!a) return null; return [sx + (flip ? -a[0] : a[0]) * s, sy + a[1] * s]; }

// ---- the sprite cache: baked on first need, oldest dropped when full ----
// A picture is asked for by a job ({type, ...}); helpers in the background (web workers) make it when they can,
// and the game draws the nearest picture it already has meanwhile. Without helpers, it's made here, a few ms a frame.
const M3JOB = {};   // job type -> function(job) returning a mesh
function m3JobMesh(j) { M3.detail = j.detail || 1; try { return M3JOB[j.type](j); } finally { M3.detail = 1; } }
function m3Store(key, S) {
  S.used = M3.frame; S.px = S.w * S.h; M3.cache.set(key, S); M3.px += S.px;
  if (M3.px > M3.maxPx) m3Evict();
  return S;
}
function m3FromRaster(r) {
  const c = mkCanvas(r.w, r.h);
  c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
  return { c, ox: r.ox, oy: r.oy, R: r.R, anch: r.anch, w: r.w, h: r.h };
}
function m3BakeHere(key, job) {
  const t0 = performance.now(); let S = null;
  try { S = m3FromRaster(m3Render(m3JobMesh(job), job.R, job.SS, job.opt)); } catch (e) { console.error('model', key, e); }
  const dt = performance.now() - t0; M3.spent += dt; M3.bakeMs += dt; M3.baked++;
  return S ? m3Store(key, S) : null;
}
const M3W = { ws: [], alive: 0, started: false, want: new Map(), pre: [], pend: new Map(), bad: new Set(), done: 0, ms: 0, failed: 0 };
// the picture for this key, or null (and it's asked for) if it isn't made yet
function m3Want(key, job, urgent) {
  const S = M3.cache.get(key);
  if (S) { S.used = M3.frame; return S; }
  M3.misses++;
  if (!M3W.started) m3StartWorkers();
  if (M3W.bad.has(key)) { M3W.bad.delete(key); if (M3.spent < M3.budgetMs) return m3BakeHere(key, job); }
  if (!M3W.alive) { if (urgent || M3.spent < M3.budgetMs) return m3BakeHere(key, job); }
  if (M3W.pend.has(key)) return null;
  const w = M3W.want.get(key);
  if (w) { w.f = M3.frame; w.u = w.u || !!urgent; } else M3W.want.set(key, { job, f: M3.frame, u: !!urgent });
  return null;
}
// ask ahead for a picture we'll want soon (made when the helpers have nothing more pressing)
function m3Prebake(key, job) {
  if (M3.cache.has(key) || M3W.pend.has(key) || M3W.want.has(key)) return;
  if (!M3W.started) m3StartWorkers();
  if (M3W.pre.length < 6000) M3W.pre.push([key, job]);
}
// the next picture worth making: what's on screen now first (newest asked first), then what we asked for ahead
function m3NextWanted() {
  if (M3W.want.size) {
    const old = M3.frame - 90; let best = null, bk = null;
    for (const [k, w] of M3W.want) {
      if (w.f < old) { M3W.want.delete(k); continue; }
      if (!best || w.u > best.u || (w.u === best.u && w.f > best.f)) { best = w; bk = k; }
    }
    if (best) { M3W.want.delete(bk); return [bk, best.job]; }
  }
  while (M3W.pre.length) {
    const e = M3W.pre.shift();
    if (M3.lite && /(walk|run|:w)[1357]\|/.test(e[0])) continue;   // (steps the lighter mode never shows)
    if (!M3.cache.has(e[0]) && !M3W.pend.has(e[0]) && !M3W.want.has(e[0])) return e;
  }
  return null;
}
function m3Evict() {
  const arr = [...M3.cache.entries()].sort((a, b) => a[1].used - b[1].used);
  for (const [k2, S] of arr) { if (M3.px <= M3.maxPx * 0.8) break; if (S.used >= M3.frame - 2) continue; M3.cache.delete(k2); M3.px -= S.px; if (S.c.close) S.c.close(); else S.c.width = S.c.height = 1; }
}
// the code the helpers run: this file and the model files after it, cut out of the page's own script
function m3LibSource() {
  const b = '/*M3LIB-' + 'BEGIN*/', e = '/*M3LIB-' + 'END*/';
  for (const sc of document.scripts) { const t = sc.textContent; const i = t.indexOf(b), j = t.lastIndexOf(e); if (i >= 0 && j > i) return t.slice(i, j); }
  return null;
}
// without helpers (a page that may not start them), pictures are made here, a few ms a frame: walk cycles then
// use every other step, so there are half as many to make ('lite')
function m3Lite() { if (!M3.lite && M3W.started && !M3W.alive && performance.now() - M3W.t0 > 3000) M3.lite = true; return M3.lite; }
const m3Step = (k) => m3Lite() ? k & ~1 : k;
function m3StartWorkers() {
  M3W.started = true; M3W.t0 = performance.now();
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || M3.noWorkers) return;
  const lib = m3LibSource(); if (!lib) return;
  const ut = {}; for (const k in UT) ut[k] = { side: UT[k].side, droid: !!UT[k].droid, look: UT[k].look || null };
  const pre = 'const TAU = Math.PI * 2, REP = ' + JSON.stringify(REP) + ', CIS = ' + JSON.stringify(CIS) + ';\nconst UT = ' + JSON.stringify(ut) + ';\nconst GFX = { fps: 60 };\nfunction mkCanvas() { return null; }\nconst clamp = ' + clamp.toString() + ';\n' + hexToRgb.toString() + '\n';
  // (the helper hands back a finished bitmap where it can, so the page has nothing left to do with the pixels)
  const post = '\nconst canBmp = typeof createImageBitmap === "function" && typeof ImageData === "function";\nonmessage = async (ev) => { const j = ev.data; const t0 = performance.now();\n  try { const r = m3Render(m3JobMesh(j), j.R, j.SS, j.opt); const base = { key: j.key, w: r.w, h: r.h, ox: r.ox, oy: r.oy, anch: r.anch, R: r.R };\n    if (canBmp && r.w > 0 && r.h > 0) { const bmp = await createImageBitmap(new ImageData(r.data, r.w, r.h)); base.bmp = bmp; base.ms = performance.now() - t0; postMessage(base, [bmp]); }\n    else { base.data = r.data; base.ms = performance.now() - t0; postMessage(base, [r.data.buffer]); } }\n  catch (err) { postMessage({ key: j.key, err: String(err && err.stack || err) }); } };\npostMessage({ ready: 1 });\n';
  let url;
  try { url = URL.createObjectURL(new Blob([pre, lib, post], { type: 'text/javascript' })); } catch (e) { return; }
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  for (let i = 0; i < n; i++) {
    let w; try { w = new Worker(url); } catch (e) { break; }
    const h = { w, ok: false, dead: false, busy: [] };
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.ready) { if (!h.ok) { h.ok = true; M3W.alive++; } return; }
      h.busy = h.busy.filter(k => k !== m.key); M3W.pend.delete(m.key);
      if (m.err) {
        M3W.failed++; if (M3W.failed < 4) console.error('model (helper)', m.key, m.err);
        if (M3W.failed >= 6 && M3W.done < M3W.failed) { for (const x of M3W.ws) { if (!x.dead) { x.dead = true; x.ok = false; try { x.w.terminate(); } catch (e) { } } } M3W.alive = 0; M3W.pend.clear(); }
        M3W.bad.add(m.key); return;
      }
      M3W.done++; M3W.ms += m.ms; M3.baked++; M3.bakeMs += m.ms;
      if (m.bmp) m3Store(m.key, { c: m.bmp, ox: m.ox, oy: m.oy, R: m.R, anch: m.anch, w: m.w, h: m.h });
      else m3Store(m.key, m3FromRaster({ w: m.w, h: m.h, data: new Uint8ClampedArray(m.data.buffer || m.data), ox: m.ox, oy: m.oy, anch: m.anch, R: m.R }));
    };
    w.onerror = (ev) => {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (h.dead) return; h.dead = true; if (h.ok) M3W.alive--; h.ok = false;
      for (const k of h.busy) M3W.pend.delete(k); h.busy = [];
      try { w.terminate(); } catch (e) { }
    };
    M3W.ws.push(h);
  }
}
// hand the helpers the pictures most wanted right now (what's on screen first, newest first)
function m3Dispatch() {
  if (!M3W.alive) return;
  for (const h of M3W.ws) {
    if (!h.ok || h.dead) continue;
    while (h.busy.length < 3) {
      const e = m3NextWanted(); if (!e) return;
      if (M3.cache.has(e[0])) continue;
      M3W.pend.set(e[0], h); h.busy.push(e[0]); h.w.postMessage(Object.assign({ key: e[0] }, e[1]));
    }
  }
}
// once a frame: reset the allowance for pictures made here, and keep the helpers busy
function m3Frame(budgetMs) {
  M3.frame++; M3.spent = 0; M3.budgetMs = budgetMs === undefined ? (GFX.fps < 40 ? 3 : 6) : budgetMs;
  if (M3W.alive) m3Dispatch();
  else while (M3.spent < M3.budgetMs) { const e = m3NextWanted(); if (!e) break; if (!M3.cache.has(e[0])) m3BakeHere(e[0], e[1]); }   // no helpers: here, within the allowance
}
// spare time (menus, lobby): make wanted pictures here too if there are no helpers
function m3Idle(ms) {
  if (M3W.alive) { m3Dispatch(); return; }
  const t0 = performance.now();
  while (performance.now() - t0 < ms) { const e = m3NextWanted(); if (!e) break; if (!M3.cache.has(e[0])) { const sp = M3.spent; m3BakeHere(e[0], e[1]); M3.spent = sp; } }
}

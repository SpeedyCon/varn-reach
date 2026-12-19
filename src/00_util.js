'use strict';
// ============================================================================
//  UTILITIES — RNG, noise, math, heap, formatting
// ============================================================================
const TAU = Math.PI * 2;
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let RNG = mulberry32(1);
function seedRNG(s) { RNG = mulberry32(s); }
const rand = () => RNG();
const rrange = (a, b) => a + (b - a) * RNG();
const rint = (a, b) => a + Math.floor((b - a + 1) * RNG());
const pick = a => a[Math.floor(RNG() * a.length)];
const chance = p => RNG() < p;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => t * t * (3 - 2 * t);
function gauss() { let u = 0; while (u === 0) u = RNG(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * RNG()); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function sumOf(a, f) { let s = 0; for (const x of a) s += f ? f(x) : x; return s; }
function hypot(x, y) { return Math.sqrt(x * x + y * y); }
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

function fmtT(t) {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return 'T+' + (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
function fmtAgo(dt) {
  dt = Math.max(0, dt);
  if (dt < 1.5) return 'just now';
  if (dt < 60) return Math.round(dt) + 's ago';
  return Math.floor(dt / 60) + 'm ' + String(Math.round(dt % 60)).padStart(2, '0') + 's ago';
}
function fmtDur(dt) { dt = Math.max(0, dt); if (dt < 60) return Math.ceil(dt) + 's'; return Math.floor(dt / 60) + 'm' + String(Math.ceil(dt % 60)).padStart(2, '0') + 's'; }
const pct = x => Math.round(x * 100) + '%';
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtNum(n) { n = Math.round(n); return n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n); }

// Seeded 2D value/gradient-ish noise with fbm
function makeNoise(seed) {
  const r = mulberry32(seed);
  const perm = new Uint8Array(512), p = [];
  for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = new Float32Array(256);
  for (let i = 0; i < 256; i++) val[i] = r() * 2 - 1;
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const X = xi & 255, Y = yi & 255;
    const a = val[perm[X + perm[Y]]], b = val[perm[X + 1 + perm[Y]]];
    const c = val[perm[X + perm[Y + 1]]], d = val[perm[X + 1 + perm[Y + 1]]];
    return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
  }
  function fbm(x, y, oct) {
    oct = oct || 4; let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += amp * n2(x * f + i * 17.3, y * f - i * 9.1); n += amp; amp *= 0.5; f *= 2.03; }
    return s / n;
  }
  function ridged(x, y, oct) {
    oct = oct || 4; let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += amp * (1 - Math.abs(n2(x * f + i * 11.7, y * f + i * 5.3))); n += amp; amp *= 0.5; f *= 2.1; }
    return s / n;
  }
  return { n2, fbm, ridged };
}

// Min-heap on typed arrays (priority, int value)
class FHeap {
  constructor(cap) { cap = cap || 1024; this.p = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; this.lastP = 0; }
  clear() { this.n = 0; }
  push(pr, val) {
    if (this.n >= this.p.length) {
      const np = new Float64Array(this.p.length * 2); np.set(this.p); this.p = np;
      const nv = new Int32Array(this.v.length * 2); nv.set(this.v); this.v = nv;
    }
    const P = this.p, V = this.v; let i = this.n++;
    while (i > 0) { const par = (i - 1) >> 1; if (P[par] <= pr) break; P[i] = P[par]; V[i] = V[par]; i = par; }
    P[i] = pr; V[i] = val;
  }
  pop() {
    const P = this.p, V = this.v, top = V[0]; this.lastP = P[0];
    const n = --this.n;
    if (n > 0) {
      const pr = P[n], val = V[n]; let i = 0;
      for (;;) {
        const l = 2 * i + 1; if (l >= n) break;
        const r = l + 1; const c = (r < n && P[r] < P[l]) ? r : l;
        if (P[c] >= pr) break; P[i] = P[c]; V[i] = V[c]; i = c;
      }
      P[i] = pr; V[i] = val;
    }
    return top;
  }
}

// colour helpers
function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbStr(r, g, b, a) { r = clamp(Math.round(r), 0, 255); g = clamp(Math.round(g), 0, 255); b = clamp(Math.round(b), 0, 255); return a === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`; }
function shade(rgb, f) { return [rgb[0] * f, rgb[1] * f, rgb[2] * f]; }
function mixRgb(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

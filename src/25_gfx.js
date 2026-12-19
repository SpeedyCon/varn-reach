// ============================================================================
// 25_gfx.js — the graphics layer shared by every view: quality setting, frame-rate watch, seamless textures,
// soft sprites (puffs, glows), the battle particle system, and the screen-wide light (time of day, night with
// light sources, weather, vignette).
// ============================================================================
const GFX = {
  q: 'med', on: true, auto: false, fps: 60,   // (a new player starts on Medium; the quality changes only when the player says so) slowT: 0, frameMs: 16, lastNow: 0,
  puff: null, glow: {}, parts: [], seenBoom: new WeakSet(), seenBolt: new WeakSet(), lights: [], dark: null, wx: [], wxKind: '',
};
(function loadGfx() {
  try { const s = JSON.parse(localStorage.getItem('vr_gfx') || 'null'); if (s && s.q) { GFX.q = s.q; GFX.auto = s.auto === true; } } catch (e) { /* ignore */ }
  GFX.on = GFX.q !== 'low';
})();
function setGfxQuality(q, byUser) {
  GFX.q = q; GFX.on = q !== 'low'; if (byUser) GFX.auto = false;
  try { localStorage.setItem('vr_gfx', JSON.stringify({ q: GFX.q, auto: GFX.auto })); } catch (e) { /* ignore */ }
  if (typeof terrInvalidate === 'function') terrInvalidate();
  if (typeof isoInvalidate === 'function') isoInvalidate();
}
// quality knobs
function gq() { return GFX.q === 'high' ? 2 : GFX.q === 'med' ? 1 : 0; }
// keep an eye on the frame rate: if it stays low for a few seconds, step the quality down once
function gfxFrame(now) {
  const dt = GFX.lastNow ? now - GFX.lastNow : 16; GFX.lastNow = now;
  GFX.frameMs = GFX.frameMs * 0.95 + Math.min(100, dt) * 0.05; GFX.fps = 1000 / GFX.frameMs;
  // the vignette layer: on while a battle is on screen
  const vg = document.getElementById('vignette'); if (vg) vg.style.opacity = GFX.on && gq() >= 1 && V.scene === 'iso' && now - (GFX.vigT || 0) < 300 ? '1' : '0';
  if (!GFX.auto || document.hidden) return;
  // (ignore the first seconds after the view changes: the ground is still being painted)
  const sceneKey = V.scene + (hotBattle() ? hotBattle().id : '');
  if (sceneKey !== GFX.sceneKey) { GFX.sceneKey = sceneKey; GFX.sceneT = now; }
  if (now - (GFX.sceneT || 0) < 10000 || UI.speed <= 0 || dt > 250) return;
  if (GFX.fps < 30) GFX.slowT += dt / 1000; else GFX.slowT = Math.max(0, GFX.slowT - dt / 2000);
  if (GFX.slowT > 10) { GFX.slowT = 0; if (GFX.q === 'high') { setGfxQuality('med'); toast('Graphics set to Medium to keep the game smooth (change it under the 🔊 button)'); } else if (GFX.q === 'med' && GFX.fps < 20) { setGfxQuality('low'); toast('Graphics set to Low to keep the game smooth'); } }
}

// ---- seamless value noise (period P lattice cells), for textures that tile without seams ----
function tileNoise(P, seed) {
  const R = mulberry32(seed), v = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) v[i] = R() * 2 - 1;
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const X0 = ((xi % P) + P) % P, Y0 = ((yi % P) + P) % P, X1 = (X0 + 1) % P, Y1 = (Y0 + 1) % P;
    const a = v[Y0 * P + X0], b = v[Y0 * P + X1], c = v[Y1 * P + X0], d = v[Y1 * P + X1];
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}
// fbm over a texture of S px whose base period is P cells: octave k has period P·2^k cells over the same S px
function tileFbm(S, P, seed, oct) {
  const L = []; for (let k = 0; k < oct; k++) L.push(tileNoise(P << k, seed + k * 101));
  return (px, py) => { let s = 0, a = 0.5, n = 0; for (let k = 0; k < oct; k++) { const f = (P << k) / S; s += a * L[k](px * f, py * f); n += a; a *= 0.5; } return s / n; };
}
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
// a soft round puff (smoke, dust) and coloured glows (light, fire)
function puffSprite() {
  if (GFX.puff) return GFX.puff;
  const S = 64, c = mkCanvas(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return (GFX.puff = c);
}
function glowSprite(col) {
  if (GFX.glow[col]) return GFX.glow[col];
  const S = 64, c = mkCanvas(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  const [r, gg, b] = hexToRgb(col);
  g.addColorStop(0, `rgba(${r},${gg},${b},1)`); g.addColorStop(0.25, `rgba(${r},${gg},${b},0.55)`); g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return (GFX.glow[col] = c);
}
// a small LRU of canvases (chunk caches)
class CanvasLRU {
  constructor(n) { this.n = n; this.m = new Map(); }
  get(k) { const v = this.m.get(k); if (v) { this.m.delete(k); this.m.set(k, v); } return v; }
  set(k, v) { this.m.set(k, v); while (this.m.size > this.n) { const f = this.m.keys().next().value; const c = this.m.get(f); if (c && c.cv) { c.cv.width = c.cv.height = 1; } this.m.delete(f); } }
  clear() { for (const c of this.m.values()) if (c && c.cv) { c.cv.width = c.cv.height = 1; } this.m.clear(); }
}

// ============================================================================
// Battle particles: fireballs, smoke, debris, sparks, dust. Purely visual; they live in battle coordinates
// (tiles, with height in tiles) and advance with real time.
// ============================================================================
function partAdd(p) { if (GFX.parts.length < (gq() === 2 ? 650 : 280)) GFX.parts.push(p); }
// spawn the particles for the sim's new explosions, flames, jets and heals
function gfxSpawnFromFx(tac) {
  const q = gq();
  for (const e of tac.fx.booms) {
    if (GFX.seenBoom.has(e)) continue; GFX.seenBoom.add(e);
    const z = groundH(tac.map, e.x, e.y);
    if (e.kind === 'big' || e.kind === 'med' || e.kind === 'push') {
      const R = e.kind === 'push' ? 1.2 : Math.max(0.6, e.r), big = e.kind === 'big';
      partAdd({ k: 'flash', x: e.x, y: e.y, z: z + 0.3, r: R * 1.6, t: 0, life: 0.12 });
      if (e.kind !== 'push') partAdd({ k: 'fire', x: e.x, y: e.y, z: z + 0.2, r: R * 0.9, t: 0, life: big ? 0.75 : 0.5 });
      partAdd({ k: 'ring', x: e.x, y: e.y, z: z + 0.05, r: R * (e.kind === 'push' ? 2.6 : 1.4), t: 0, life: 0.45 });
      const ns = Math.round((big ? 9 : 5) * (q === 2 ? 1 : 0.6));
      for (let k = 0; k < ns; k++) partAdd({ k: 'smoke', x: e.x + gauss() * R * 0.4, y: e.y + gauss() * R * 0.4, z: z + 0.4 + Math.random() * 1.2, vz: 1.1 + Math.random() * 1.4, vx: 0.15 + gauss() * 0.15, vy: -0.1 + gauss() * 0.15, r: R * (0.5 + Math.random() * 0.5), g: 0.9, t: 0, life: 2.2 + Math.random() * (big ? 2.5 : 1.2), sh: big ? 70 : 95 });
      const nd = Math.round((big ? 16 : 8) * (q === 2 ? 1 : 0.5));
      if (e.kind !== 'push') for (let k = 0; k < nd; k++) { const a = Math.random() * TAU, v = 1.5 + Math.random() * 3.5 * R; partAdd({ k: 'debris', x: e.x, y: e.y, z: z + 0.3, g0: z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 4 + Math.random() * 8, t: 0, life: 0.9 + Math.random() * 0.6, hot: Math.random() < 0.5 }); }
      GFX.lights.push({ x: e.x, y: e.y, z: z + 0.5, r: R * 4, col: '#ffb060', t0: performance.now(), life: big ? 900 : 600, i: big ? 1 : 0.7 });
    } else if (e.kind === 'flame') {
      for (let k = 0; k < 2; k++) partAdd({ k: 'flame', x: e.x + gauss() * 0.2, y: e.y + gauss() * 0.2, z: z + 0.6, vz: 1.8, r: 0.35 + Math.random() * 0.25, t: 0, life: 0.45 + Math.random() * 0.2 });
      if (Math.random() < 0.3) partAdd({ k: 'smoke', x: e.x, y: e.y, z: z + 1.2, vz: 1.4, vx: 0.1, vy: 0, r: 0.4, g: 0.7, t: 0, life: 1.4, sh: 50 });
      if (Math.random() < 0.2) GFX.lights.push({ x: e.x, y: e.y, z: z + 0.4, r: 2.2, col: '#ff9040', t0: performance.now(), life: 350, i: 0.6 });
    } else if (e.kind === 'jet') {
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; partAdd({ k: 'dust', x: e.x, y: e.y, z: z + 0.05, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, vz: 0.2, r: 0.35, t: 0, life: 0.8 }); }
    } else if (e.kind === 'heal' || e.kind === 'repair') {
      for (let k = 0; k < 5; k++) partAdd({ k: 'spark', x: e.x + gauss() * 0.3, y: e.y + gauss() * 0.3, z: z + 0.2, vz: 2.2 + Math.random() * 2, vx: 0, vy: 0, col: e.kind === 'heal' ? '#8dff9a' : '#7fd4ff', t: 0, life: 0.9 });
    } else if (e.kind === 'muzzle') {
      // a mortar going off: a flash and a puff of smoke rolling out of the pit
      for (let k = 0; k < 4; k++) partAdd({ k: 'smoke', x: e.x + gauss() * 0.2, y: e.y + gauss() * 0.2, z: z + 0.7 + Math.random() * 0.4, vz: 1.6 + Math.random(), vx: gauss() * 0.3, vy: gauss() * 0.3, r: 0.35 + Math.random() * 0.2, g: 0.85, t: 0, life: 1.3 + Math.random() * 0.6, sh: 110 });
      GFX.lights.push({ x: e.x, y: e.y, z: z + 0.8, r: 2.6, col: '#ffd39a', t0: performance.now(), life: 160, i: 0.8 });
    } else if (e.kind === 'ion') {
      partAdd({ k: 'ion', x: e.x, y: e.y, z: z + 0.3, r: Math.max(1.5, e.r), t: 0, life: 0.8 });
      GFX.lights.push({ x: e.x, y: e.y, z: z + 0.5, r: e.r * 3, col: '#7fd4ff', t0: performance.now(), life: 700, i: 0.8 });
    }
  }
  // the wreck smoulders: smoke and flames from its fires
  if (tac.wreck && tac.wreck.fires.length && Math.random() < 0.5) {
    const f = tac.wreck.fires[(Math.random() * tac.wreck.fires.length) | 0], z = groundH(tac.map, f.x, f.y) + 2.2;
    partAdd({ k: 'smoke', x: f.x + gauss() * 0.3, y: f.y + gauss() * 0.3, z, vz: 1.4 + Math.random(), vx: 0.25 + gauss() * 0.2, vy: -0.15 + gauss() * 0.2, r: 0.7 + Math.random() * 0.5, g: 0.6, t: 0, life: 3 + Math.random() * 2.5, sh: 55 });
    if (Math.random() < 0.5) partAdd({ k: 'fire', x: f.x + gauss() * 0.2, y: f.y + gauss() * 0.2, z: z - 0.2, r: 0.5 + Math.random() * 0.3, t: 0, life: 0.5 });
  }
  // impact sparks where bolts hit, a muzzle flash where they leave
  for (const b of tac.fx.bolts) {
    if (GFX.seenBolt.has(b)) continue; GFX.seenBolt.add(b);
    if (q === 2 && !b.lob && Math.random() < 0.35) partAdd({ k: 'spark', x: b.x1, y: b.y1, z: b.z1, vz: 3, vx: gauss() * 0.8, vy: gauss() * 0.8, col: b.side === REP ? '#bfe4ff' : '#ffc0a0', t: -b.dur, life: 0.25 });
    if (!b.lob && Math.random() < 0.25) GFX.lights.push({ x: b.x0, y: b.y0, z: b.z0, r: 1.4, col: b.side === REP ? '#7fc4ff' : '#ff7a5a', t0: performance.now(), life: 90, i: 0.5 });
  }
}
function gfxStepParts(dt) {
  const P = GFX.parts;
  let w = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i]; p.t += dt;
    if (p.t > p.life) continue;
    if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.vz !== undefined) { p.z += p.vz * dt; if (p.k === 'debris') { p.vz -= 22 * dt; if (p.z < p.g0) { p.z = p.g0; p.vz *= -0.3; p.vx *= 0.5; p.vy *= 0.5; } } }
    if (p.k === 'smoke') { p.vx *= 0.995; p.vy *= 0.995; p.vz *= 0.985; }
    P[w++] = p;
  }
  P.length = w;
  const now = performance.now();
  GFX.lights = GFX.lights.filter(l => now - l.t0 < l.life);
}
// draw them (called by the battle renderer, after units)
function gfxDrawParts(ctx, tac, s) {
  if (!GFX.parts.length) return;
  const puff = puffSprite(), map = tac.map;
  ctx.save();
  // smoke and dust first (normal blending), fire and sparks after (additive)
  for (const p of GFX.parts) {
    if (p.k !== 'smoke' && p.k !== 'dust' && p.k !== 'debris') continue;
    const [sx, sy] = isoToScreen(p.x, p.y, p.z);
    if (sx < -80 || sy < -80 || sx > V.cw + 80 || sy > V.ch + 80) continue;
    const f = p.t / p.life;
    if (p.k === 'debris') { ctx.fillStyle = p.hot && f < 0.6 ? 'rgba(255,190,90,0.95)' : 'rgba(40,32,26,0.9)'; const r = Math.max(1, 0.9 * s); ctx.fillRect(sx - r / 2, sy - r / 2, r, r); continue; }
    const r = p.r * (1 + f * 1.8) * 16 * s, a = (p.k === 'dust' ? 0.35 : 0.42) * (1 - f) * Math.min(1, p.t * 6);
    ctx.globalAlpha = a;
    const sh = p.sh || 110;
    ctx.drawImage(tintedPuff(sh, p.k === 'dust' ? 'dust' : 'smoke'), sx - r, sy - r * 0.8, r * 2, r * 1.6);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';
  for (const p of GFX.parts) {
    if (p.k === 'smoke' || p.k === 'dust' || p.k === 'debris') continue;
    const [sx, sy] = isoToScreen(p.x, p.y, p.z);
    if (sx < -100 || sy < -100 || sx > V.cw + 100 || sy > V.ch + 100) continue;
    const f = clamp(p.t / p.life, 0, 1);
    if (p.t < 0) continue;
    if (p.k === 'flash') { const r = p.r * 22 * s * (0.6 + f); ctx.globalAlpha = 1 - f; ctx.drawImage(glowSprite('#fff1c8'), sx - r, sy - r * 0.7, r * 2, r * 1.4); }
    else if (p.k === 'fire') { const r = p.r * 18 * s * (0.7 + f * 0.8); ctx.globalAlpha = (1 - f) * 0.95; ctx.drawImage(glowSprite('#ff9a3c'), sx - r, sy - r * 1.1, r * 2, r * 1.6); ctx.globalAlpha = (1 - f) * 0.8; ctx.drawImage(glowSprite('#ffe08a'), sx - r * 0.5, sy - r * 0.75, r, r * 0.8); }
    else if (p.k === 'flame') { const r = p.r * 16 * s * (1 + f); ctx.globalAlpha = (1 - f) * 0.85; ctx.drawImage(glowSprite(f < 0.4 ? '#ffd36a' : '#ff7a2a'), sx - r, sy - r, r * 2, r * 2); }
    else if (p.k === 'spark') { const r = Math.max(1.5, 2.2 * s); ctx.globalAlpha = 1 - f; ctx.drawImage(glowSprite(p.col || '#ffd890'), sx - r, sy - r, r * 2, r * 2); }
    else if (p.k === 'ring') { ctx.globalAlpha = (1 - f) * 0.6; ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = Math.max(1, 2 * s * (1 - f)); ctx.beginPath(); ctx.ellipse(sx, sy, p.r * 16 * s * (0.3 + f), p.r * 8 * s * (0.3 + f), 0, 0, TAU); ctx.stroke(); }
    else if (p.k === 'ion') { ctx.globalAlpha = (1 - f); ctx.strokeStyle = '#9fe6ff'; ctx.lineWidth = Math.max(1, 1.2 * s); for (let k = 0; k < 5; k++) { let a = Math.random() * TAU, px = sx, py = sy; ctx.beginPath(); ctx.moveTo(px, py); for (let j = 0; j < 4; j++) { a += gauss() * 0.7; px += Math.cos(a) * p.r * 5 * s; py += Math.sin(a) * p.r * 2.5 * s; ctx.lineTo(px, py); } ctx.stroke(); } const r = p.r * 14 * s; ctx.drawImage(glowSprite('#6fc8ff'), sx - r, sy - r * 0.6, r * 2, r * 1.2); }
  }
  ctx.restore();
}
const _tintPuff = {};
function tintedPuff(shade, kind) {
  const key = kind + (shade | 0);
  if (_tintPuff[key]) return _tintPuff[key];
  const S = 64, c = mkCanvas(S, S), x = c.getContext('2d');
  x.drawImage(puffSprite(), 0, 0); x.globalCompositeOperation = 'source-in';
  const v = shade | 0;
  x.fillStyle = kind === 'dust' ? `rgb(${v + 70},${v + 50},${v + 25})` : `rgb(${v},${v},${v + 6})`; x.fillRect(0, 0, S, S);
  return (_tintPuff[key] = c);
}

// ============================================================================
// Screen-wide light: time of day grading, night with light sources, weather, vignette.
// ============================================================================
function todGrade(t) {
  // [r,g,b,alpha] wash for the hour: warm at dawn and dusk, cool blue at night, none at noon
  const h = hourOf(t);
  if (h >= 7 && h < 17) return null;
  if (h >= 17 && h < 19.5) return [255, 140, 60, 0.12 * (1 - Math.abs(h - 18.3) / 1.4)];
  if (h >= 5 && h < 7) return [255, 170, 110, 0.1 * (1 - Math.abs(h - 6) / 1)];
  return null;
}
function gfxLightOverlay(ctx, tac, s, planetId) {
  const na = nightAmt(W.t), q = gq();
  const tg = todGrade(W.t);
  if (tg && tg[3] > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(${tg[0]},${tg[1]},${tg[2]},${(tg[3] * 2.5).toFixed(3)})`; ctx.fillRect(0, 0, V.cw, V.ch); ctx.restore(); }
  if (na > 0.02) {
    // darkness with holes where things burn and shoot (a light map), then a coloured glow on top
    const W2 = V.cw, H2 = V.ch, k = q === 2 ? 0.5 : 0.25;
    if (!GFX.dark || GFX.dark.width !== Math.ceil(W2 * k) || GFX.dark.height !== Math.ceil(H2 * k)) GFX.dark = mkCanvas(W2 * k, H2 * k);
    const d = GFX.dark, x = d.getContext('2d');
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, d.width, d.height);
    x.fillStyle = `rgba(6,12,34,${(0.62 * na).toFixed(3)})`; x.fillRect(0, 0, d.width, d.height);
    x.globalCompositeOperation = 'destination-out';
    const now = performance.now(), g = glowSprite('#ffffff');
    const L = lightSources(tac, now);
    for (const l of L) { const [sx, sy] = isoToScreen(l.x, l.y, l.z); const r = l.r * 16 * s * k * 1.6; x.globalAlpha = clamp(l.i, 0, 1); x.drawImage(g, sx * k - r, sy * k - r * 0.7, r * 2, r * 1.4); }
    x.globalAlpha = 1;
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(d, 0, 0, W2, H2);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of L) { if (!l.col) continue; const [sx, sy] = isoToScreen(l.x, l.y, l.z); const r = l.r * 16 * s; ctx.globalAlpha = 0.28 * na * clamp(l.i, 0, 1); ctx.drawImage(glowSprite(l.col), sx - r, sy - r * 0.7, r * 2, r * 1.4); }
    ctx.restore();
  }
  gfxWeather(ctx, planetId, s);
  GFX.vigT = performance.now();     // (the vignette is a CSS layer, shown while a battle is drawn)
}
// what gives off light at night: explosions and fires (recent), muzzle flashes, burning wrecks, lava, the player
function lightSources(tac, now) {
  const L = [];
  for (const l of GFX.lights) { const f = (now - l.t0) / l.life; L.push({ x: l.x, y: l.y, z: l.z, r: l.r * (1 + f * 0.3), col: l.col, i: l.i * (1 - f) }); }
  for (const b of tac.fx.bolts) if (!b.lob && L.length < 260) { const f = clamp((tac.t - b.t0) / b.dur, 0, 1); L.push({ x: b.x0 + (b.x1 - b.x0) * f, y: b.y0 + (b.y1 - b.y0) * f, z: b.z0 + (b.z1 - b.z0) * f, r: b.heavy ? 1.6 : 0.9, col: b.side === REP ? '#6fb8ff' : '#ff6a4a', i: 0.55 }); }
  for (const u of tac.units) if (u.st === ST_DEAD && u.T.veh && tac.t - (u.deadT || 0) < 40) L.push({ x: u.x, y: u.y, z: groundH(tac.map, u.x, u.y) + 0.5, r: 2.4, col: '#ff8a3a', i: 0.8 * (1 - (tac.t - u.deadT) / 40) });
  for (const u of tac.units) if (u.st === ST_ALIVE && u.T.hero) L.push({ x: u.x, y: u.y, z: groundH(tac.map, u.x, u.y) + 0.8, r: 1.6, col: typeof heroSaberCol === 'function' ? heroSaberCol(u) : u.side === REP ? '#7fd4ff' : '#ff4a4a', i: 0.7 });
  // repulsors under the hover tanks and bikes, and the engines of whatever flies overhead
  if (typeof VKIND !== 'undefined') for (const u of tac.units) if (u.st === ST_ALIVE && VKIND[u.k] && VKIND[u.k].hover && L.length < 300) L.push({ x: u.x, y: u.y, z: groundH(tac.map, u.x, u.y) + 0.2, r: 1.2 + VKIND[u.k].size, col: u.side === REP ? '#7fc8ff' : '#ffb060', i: 0.45 });
  if (tac.air) for (const a of tac.air) if (!a.down && L.length < 320) L.push({ x: a.x, y: a.y, z: (a.z || 6) * 2.2, r: 2.6, col: a.side === REP ? '#7fc8ff' : '#ffb060', i: 0.55 });
  const pc = typeof pcUnit === 'function' && V.level === 0 ? pcUnit(tac) : null;
  if (pc) L.push({ x: pc.x, y: pc.y, z: groundH(tac.map, pc.x, pc.y) + 0.6, r: 5, col: null, i: 0.55 });
  if (tac.map.biome === 'industrial' && tac.map.glow) for (const g of tac.map.glow) L.push({ x: g.x, y: g.y, z: g.z, r: 2.5, col: '#ff7a2a', i: 0.6 });
  // a crashed starship burns for a while
  if (tac.wreck && tac.wreck.fires.length) for (const f of tac.wreck.fires) L.push({ x: f.x, y: f.y, z: groundH(tac.map, f.x, f.y) + 2.4, r: 3.4, col: '#ff8a3a', i: 0.75 + 0.2 * Math.sin(tac.t * 9 + f.x * 3) });
  if (tac.crash && !tac.crash.hit) { const C = tac.crash, q = clamp((tac.t - C.t0) / (C.t1 - C.t0), 0, 1); L.push({ x: C.x - Math.cos(C.ang) * (1 - q) * 46, y: C.y - Math.sin(C.ang) * (1 - q) * 46, z: 6 + 30 * (1 - q), r: 10 + 20 * q, col: '#ffb070', i: 1 }); }
  // mortar flares hanging over the field: a wide, white, flickering light while they drift down
  if (tac.flares) for (const f of tac.flares) { const a = (tac.t - f.t0) / f.dur, fade = clamp((1 - a) * 5, 0, 1) * clamp(a * 8, 0, 1); L.push({ x: f.x, y: f.y, z: groundH(tac.map, f.x, f.y) + 9 * (1 - a) + 2, r: MORTAR.flare.r * 0.75, col: '#fff3d2', i: 0.95 * fade * (0.9 + 0.1 * Math.sin(tac.t * 23 + f.x)) }); }
  return L;
}
// rain, ash, dust and fog, in screen space
function gfxWeather(ctx, pid, s) {
  const w = typeof weatherNow === 'function' ? weatherNow(pid) : null, kind = w ? w.kind : '';
  if (!kind) { GFX.wx.length = 0; return; }
  const q = gq(), n = q === 2 ? 260 : 120, now = performance.now() / 1000;
  if (GFX.wxKind !== kind) { GFX.wxKind = kind; GFX.wx = []; for (let i = 0; i < n; i++) GFX.wx.push({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8 }); }
  ctx.save();
  if (kind === 'Monsoon' || kind === 'Acid rain') {
    ctx.fillStyle = kind === 'Acid rain' ? 'rgba(90,110,60,0.10)' : 'rgba(40,60,80,0.14)'; ctx.fillRect(0, 0, V.cw, V.ch);
    ctx.strokeStyle = kind === 'Acid rain' ? 'rgba(190,220,140,0.35)' : 'rgba(190,210,235,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of GFX.wx) { const y = ((p.y + now * 1.9 * p.v) % 1) * (V.ch + 40) - 20, x = ((p.x + now * 0.12) % 1) * V.cw; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 16 * p.v); }
    ctx.stroke();
  } else if (kind === 'Sandstorm' || kind === 'Ash storm') {
    const ash = kind === 'Ash storm';
    ctx.fillStyle = ash ? 'rgba(70,64,60,0.28)' : 'rgba(196,150,90,0.30)'; ctx.fillRect(0, 0, V.cw, V.ch);
    ctx.fillStyle = ash ? 'rgba(190,180,170,0.5)' : 'rgba(235,200,150,0.55)';
    for (const p of GFX.wx) { const x = ((p.x + now * 0.35 * p.v) % 1) * V.cw, y = ((p.y + Math.sin(now + p.x * 9) * 0.01) % 1) * V.ch; ctx.fillRect(x, y, 2 * p.v + 0.5, 1); }
    // drifting bands
    const puff = tintedPuff(ash ? 120 : 170, 'dust');
    ctx.globalAlpha = 0.18;
    for (let k = 0; k < 6; k++) { const x = ((k * 0.21 + now * 0.05) % 1.3 - 0.15) * V.cw, y = (0.15 + (k * 0.37) % 0.8) * V.ch; ctx.drawImage(puff, x - 300, y - 120, 600, 240); }
  } else if (kind === 'Fog') {
    const puff = tintedPuff(210, 'smoke'); ctx.globalAlpha = 0.22;
    for (let k = 0; k < 8; k++) { const x = ((k * 0.17 + now * 0.012) % 1.4 - 0.2) * V.cw, y = (0.1 + (k * 0.29) % 0.9) * V.ch; ctx.drawImage(puff, x - 380, y - 140, 760, 280); }
    ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(200,210,215,0.16)'; ctx.fillRect(0, 0, V.cw, V.ch);
  } else if (kind === 'Heat haze') {
    ctx.fillStyle = 'rgba(255,210,150,0.07)'; ctx.fillRect(0, 0, V.cw, V.ch);
  }
  ctx.restore();
}

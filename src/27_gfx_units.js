// ============================================================================
// 27_gfx_units.js — the troops and machines as figures instead of tokens: clone troopers in white armour with
// their class markings, battle droids, B2s, droidekas, commandos, Jedi and acolytes (2D sprites, two facings,
// a walk cycle); walkers, tanks, speeders and droid machines as little 3D models seen from 16 headings; gunships
// overhead; glowing bolts and billowing smoke.
// ============================================================================
const USPR = { inf: {}, veh: {}, air: {} };
const ISC = 4;          // sprite pixels per iso pixel (infantry)
// ---- infantry ----
// palette per side and class
function infLook(k) {
  const T = UT[k] || {}, rep = T.side === REP;
  const mark = { cloneSgt: '#3fae4a', cloneCmdr: '#e8962e', cloneMedic: '#d33a3a', cloneFlame: '#e07a2a', cloneJet: '#3a7ad6', cloneSniper: '#6f7f56', cloneScout: '#5f6b4f', cloneH: '#3f6fd6', cloneAT: '#3f6fd6', cloneGren: '#3f6fd6' }[k] || (rep ? '#3f6fd6' : null);
  return { rep, mark };
}
function infSprite(k, frame, flip, ghost) {
  const key = k + frame + (flip ? 'f' : '') + (ghost ? 'g' : '');
  if (USPR.inf[key]) return USPR.inf[key];
  const w = 24, h = 26, c = mkCanvas(w * ISC, h * ISC), x = c.getContext('2d');
  x.scale(ISC, ISC); x.translate(w / 2, h - 3);
  if (flip) x.scale(-1, 1);
  x.lineCap = 'round'; x.lineJoin = 'round';
  paintFigure(x, k, frame);
  const S = { c, w, h, ax: w / 2, ay: h - 3 };
  return (USPR.inf[key] = S);
}
// a figure facing right, feet at (0,0), about 13 units tall
function paintFigure(x, k, f) {
  const T = UT[k] || {}, L = infLook(k), rep = T.side === REP;
  const step = f === 1 ? 1 : f === 2 ? -1 : 0;
  const line = (ax, ay, bx, by, col, wd) => { x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); };
  const ell = (cx, cy, rx, ry, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, TAU); x.fill(); };
  const rr = (x0, y0, w0, h0, r0, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(x0 + r0, y0); x.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, r0); x.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, r0); x.arcTo(x0, y0 + h0, x0, y0, r0); x.arcTo(x0, y0, x0 + w0, y0, r0); x.closePath(); x.fill(); };
  ell(0, 0.2, 4.2, 1.3, 'rgba(15,10,6,0.35)');     // shadow
  if (k === 'dk') { paintDroideka(x, f); return; }
  if (rep || k === 'jedi' || k === 'acolyte') {
    if (k === 'jedi' || k === 'acolyte') { paintRobed(x, k, step); return; }
    const W = '#eef1f4', S = '#b9c1cb', D = '#20242a', scout = k === 'cloneScout';
    const armor = scout ? '#a6a991' : W, shade = scout ? '#7f836c' : S;
    // legs
    line(-0.8, -6, -0.8 + step * 1.6, -0.3, shade, 2.2); line(0.9, -6, 0.9 - step * 1.6, -0.3, armor, 2.2);
    line(-0.8 + step * 1.6, -0.3, 0.2 + step * 1.6, -0.3, D, 1.4); line(0.9 - step * 1.6, -0.3, 1.9 - step * 1.6, -0.3, D, 1.4);
    // backpack / jetpack / tanks
    if (k === 'cloneJet') { rr(-4.2, -11.5, 2.4, 5.6, 0.6, '#8c96a3'); ell(-3, -5.6, 0.8, 0.5, '#ff9a3a'); }
    else if (k === 'cloneFlame') { rr(-4.3, -11.5, 2.2, 5.4, 1, '#b35a22'); rr(-4.6, -11.2, 1.1, 4.8, 0.5, '#e07a2a'); }
    else rr(-3.8, -11.2, 1.8, 4.6, 0.6, shade);
    // torso
    rr(-2.4, -11.6, 4.6, 6.2, 1.1, armor);
    x.fillStyle = shade; x.fillRect(-2.4, -7.2, 4.6, 1.0);
    if (scout) { x.fillStyle = '#6e6b52'; x.beginPath(); x.moveTo(-2.6, -6.2); x.lineTo(2.4, -6.2); x.lineTo(2.9, -3.4); x.lineTo(-3.2, -3.2); x.closePath(); x.fill(); }
    if (L.mark) { x.fillStyle = L.mark; x.fillRect(-2.4, -11.6, 1.5, 2.3); }
    if (k === 'cloneMedic') { x.fillStyle = '#ffffff'; x.fillRect(-2.0, -11.2, 1.2, 1.2); x.fillStyle = '#d33a3a'; x.fillRect(-1.75, -11.0, 0.7, 0.25); x.fillRect(-1.55, -11.2, 0.3, 0.8); }
    // head
    ell(0.2, -13.2, 2.0, 2.1, armor);
    x.fillStyle = D; x.fillRect(0.7, -13.9, 1.6, 0.7); x.fillRect(1.3, -13.4, 0.6, 1.6);       // the T visor
    if (L.mark) { x.fillStyle = L.mark; x.fillRect(-1.6, -15.0, 2.6, 0.6); }
    if (k === 'cloneCmdr') { x.fillStyle = '#e8962e'; x.fillRect(-2.6, -11.8, 1.6, 1.4); }
    // arms and weapon
    const gun = k === 'cloneH' ? 'rotary' : k === 'cloneAT' ? 'tube' : k === 'cloneGren' ? 'gren' : k === 'cloneFlame' ? 'flame' : k === 'cloneSniper' ? 'long' : 'rifle';
    paintGun(x, gun, rep, armor, shade);
    return;
  }
  // ---- droids ----
  if (k === 'b2' || k === 'b2Gren' || k === 'b2rp') {
    const B = '#55606c', Bs = '#3c444e', hi = '#7a8693';
    line(-1.2, -5.5, -1.2 + step * 1.4, -0.3, Bs, 2.4); line(1.2, -5.5, 1.2 - step * 1.4, -0.3, B, 2.4);
    if (k === 'b2rp') { rr(-5, -12.5, 2.4, 6.4, 0.7, '#7c858e'); ell(-3.8, -5.8, 0.9, 0.5, '#ffb04a'); }
    rr(-3.4, -12.8, 6.4, 7.6, 2.0, B); x.fillStyle = hi; x.fillRect(-2.6, -12.2, 3.2, 1.2);
    ell(0.4, -13.6, 1.1, 0.9, Bs);
    // the wrist blasters / launcher
    x.fillStyle = Bs; x.fillRect(1.5, -9.6, 4.2, 1.8); x.fillStyle = '#ff5a3a'; x.fillRect(5.4, -9.2, 0.5, 0.9);
    if (k === 'b2Gren') { x.fillStyle = '#6b5a44'; x.fillRect(1.8, -11.8, 3.4, 1.6); }
    return;
  }
  if (k === 'bx') {
    const B = '#4b5056', Bs = '#33373c';
    line(-0.8, -6, -0.8 + step * 1.8, -0.2, Bs, 1.6); line(0.8, -6, 0.8 - step * 1.8, -0.2, B, 1.6);
    rr(-1.9, -11.4, 3.8, 5.8, 1.2, B);
    rr(-0.6, -14.4, 2.6, 2.6, 0.8, Bs); x.fillStyle = '#ffcf5a'; x.fillRect(1.2, -13.6, 0.6, 0.5);
    line(1.4, -9.8, 5.6, -11.4, '#c8cdd3', 0.7);                  // a vibroblade
    line(0.6, -9.2, 2.6, -9.4, B, 1.4);
    return;
  }
  if (k === 'tactical') {
    const B = '#6f8aa8', Bs = '#4f6782';
    line(-0.8, -7, -0.8 + step * 1.6, -0.2, Bs, 1.5); line(0.8, -7, 0.8 - step * 1.6, -0.2, B, 1.5);
    rr(-2.0, -13.4, 4.0, 6.8, 1.2, B);
    rr(-1.8, -16.6, 4.4, 2.6, 1.0, Bs); x.fillStyle = '#ffd24a'; x.fillRect(1.6, -15.8, 0.8, 0.6);
    return;
  }
  // B1 battle droids (and their specialists)
  const B1 = k === 'oom' ? '#cdb27a' : '#c9b17d', B1s = '#9c8456';
  line(-0.7, -6, -0.7 + step * 1.8, -0.2, B1s, 1.1); line(0.8, -6, 0.8 - step * 1.8, -0.2, B1, 1.1);
  line(-0.7 + step * 1.8, -0.2, 0.4 + step * 1.8, -0.2, B1s, 0.9); line(0.8 - step * 1.8, -0.2, 1.9 - step * 1.8, -0.2, B1s, 0.9);
  if (k === 'b1Flame') rr(-3.4, -11.0, 1.8, 4.4, 0.8, '#c96a2a');
  else rr(-3.0, -10.8, 1.5, 3.8, 0.5, B1s);                      // backpack
  rr(-1.5, -10.8, 3.0, 4.9, 0.8, B1);                             // chest
  line(0, -10.6, 0.3, -12.2, B1s, 0.8);                           // neck
  x.fillStyle = B1; x.beginPath(); x.moveTo(-0.7, -13.4); x.lineTo(3.4, -12.6); x.lineTo(3.4, -12.0); x.lineTo(-0.5, -11.6); x.closePath(); x.fill();   // the long head
  x.fillStyle = B1s; x.beginPath(); x.ellipse(0.2, -12.6, 0.8, 0.6, 0, 0, TAU); x.fill();
  if (k === 'oom') { x.fillStyle = '#e8c23a'; x.fillRect(-0.4, -13.5, 1.4, 0.6); }
  if (k === 'repair') { x.fillStyle = '#e8eef2'; x.fillRect(-1.2, -10.4, 1.2, 1.2); x.fillStyle = '#d33a3a'; x.fillRect(-0.9, -9.95, 0.6, 0.3); }
  if (k === 'b1Sniper') { x.fillStyle = '#5a6f8a'; x.fillRect(-1.5, -10.8, 3.0, 1.0); }
  const gun = k === 'b1Gren' ? 'gren' : k === 'b1Rocket' ? 'tube' : k === 'b1Flame' ? 'flame' : k === 'b1Sniper' ? 'long' : k === 'repair' ? 'tool' : 'e5';
  paintGun(x, gun, false, B1, B1s);
}
function paintGun(x, gun, rep, armor, shade) {
  const line = (ax, ay, bx, by, col, wd) => { x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); };
  const metal = '#2a2e34';
  line(-0.6, -10.2, 1.6, -8.6, shade, rep ? 1.3 : 0.9);          // upper arm
  line(1.6, -8.6, 3.0, -9.4, armor, rep ? 1.2 : 0.8);            // forearm
  if (gun === 'rifle' || gun === 'e5') { line(0.6, -9.6, 6.2, -9.8, metal, 1.0); line(1.4, -9.2, 1.6, -8.2, metal, 0.7); if (gun === 'e5') line(5.4, -9.8, 6.6, -9.85, '#6b5f4c', 0.6); }
  else if (gun === 'long') { line(0.2, -9.6, 8.6, -10.0, metal, 0.9); x.fillStyle = metal; x.fillRect(2.6, -11.0, 2.2, 0.7); }
  else if (gun === 'rotary') { line(0.4, -9.2, 6.0, -9.4, '#454b54', 2.0); for (let k = 0; k < 3; k++) line(5.6, -9.9 + k * 0.5, 7.2, -9.9 + k * 0.5, metal, 0.4); }
  else if (gun === 'tube') { line(-1.6, -12.0, 5.4, -12.6, '#4f5a3a', 1.8); x.fillStyle = '#2a2e24'; x.fillRect(5.0, -13.4, 0.8, 1.6); }
  else if (gun === 'gren') { line(0.6, -9.6, 5.6, -9.8, metal, 1.2); x.fillStyle = '#5a5246'; x.beginPath(); x.arc(2.4, -8.9, 1.0, 0, TAU); x.fill(); }
  else if (gun === 'flame') { line(0.6, -9.4, 5.2, -9.4, '#3a3a3a', 1.0); x.fillStyle = '#e07a2a'; x.fillRect(4.8, -9.9, 0.9, 1.0); }
  else if (gun === 'tool') { line(0.6, -9.4, 3.8, -8.2, '#7f8b95', 0.8); x.fillStyle = '#ffd24a'; x.fillRect(3.6, -8.6, 0.8, 0.8); }
}
function paintRobed(x, k, step) {
  const jedi = k === 'jedi', robe = jedi ? '#6b4a2e' : '#1d1a1f', tunic = jedi ? '#cbb68c' : '#3a2228', skin = jedi ? '#d9a77c' : '#c9b9b0';
  x.fillStyle = robe; x.beginPath(); x.moveTo(-2.8, -11.8); x.lineTo(2.4, -11.8); x.lineTo(3.4 + step * 0.4, -0.4); x.lineTo(-3.6 - step * 0.4, -0.4); x.closePath(); x.fill();
  x.fillStyle = tunic; x.beginPath(); x.moveTo(-1.2, -11.6); x.lineTo(1.8, -11.6); x.lineTo(1.6, -5.2); x.lineTo(-1.0, -5.2); x.closePath(); x.fill();
  x.fillStyle = jedi ? '#3f2a1a' : '#8a1a1a'; x.fillRect(-1.3, -6.6, 3.2, 0.8);          // belt / sash
  x.fillStyle = skin; x.beginPath(); x.arc(0.4, -13.4, 1.8, 0, TAU); x.fill();
  x.fillStyle = jedi ? '#4a3222' : '#111'; x.beginPath(); x.arc(0.0, -14.1, 1.7, Math.PI * 0.95, Math.PI * 2.05); x.fill();
  if (!jedi) { x.fillStyle = '#111'; x.beginPath(); x.moveTo(-2.4, -15.4); x.lineTo(2.6, -15.4); x.lineTo(2.4, -12.2); x.lineTo(-2.6, -11.0); x.closePath(); x.globalAlpha = 0.85; x.fill(); x.globalAlpha = 1; }
}
function paintDroideka(x, f) {
  const B = '#8b6b44', Bs = '#5f472c', hi = '#b48d5c';
  if (f === 3) { // rolling
    x.fillStyle = B; x.beginPath(); x.arc(0, -4.2, 4, 0, TAU); x.fill();
    x.strokeStyle = Bs; x.lineWidth = 0.8; x.beginPath(); x.arc(0, -4.2, 4, 0, TAU); x.moveTo(-4, -4.2); x.lineTo(4, -4.2); x.moveTo(0, -8.2); x.lineTo(0, -0.2); x.stroke();
    x.fillStyle = hi; x.beginPath(); x.arc(-1.2, -5.6, 1.2, 0, TAU); x.fill();
    return;
  }
  x.strokeStyle = Bs; x.lineWidth = 1.1; x.beginPath(); x.moveTo(-1, -5); x.lineTo(-3.6, -0.2); x.moveTo(0.4, -5); x.lineTo(2.8, -0.2); x.moveTo(-0.2, -5); x.lineTo(-0.4, -0.2); x.stroke();
  x.fillStyle = B; x.beginPath(); x.ellipse(-0.6, -7.8, 2.6, 3.4, -0.3, 0, TAU); x.fill();
  x.fillStyle = hi; x.beginPath(); x.ellipse(-1.2, -8.8, 1.2, 1.6, -0.3, 0, TAU); x.fill();
  x.fillStyle = Bs; x.beginPath(); x.ellipse(1.0, -11.2, 1.6, 1.0, 0.4, 0, TAU); x.fill();
  x.strokeStyle = '#3b2c1c'; x.lineWidth = 1.0; x.beginPath(); x.moveTo(0.6, -8.6); x.lineTo(4.6, -8.2); x.moveTo(0.6, -7.6); x.lineTo(4.4, -6.8); x.stroke();
}
// ---- structures on the field ----
function structSprite(k) {
  const key = 'st' + k; if (USPR.inf[key]) return USPR.inf[key];
  const w = 44, h = 54, c = mkCanvas(w * ISC, h * ISC), x = c.getContext('2d'); x.scale(ISC, ISC); x.translate(w / 2, h - 8);
  x.fillStyle = 'rgba(15,10,6,0.35)'; x.beginPath(); x.ellipse(0, 1, 16, 6, 0, 0, TAU); x.fill();
  if (k === 'relay') {
    isoBox(x, 0, 0, 14, 14, 6, [70, 72, 78], 'scrap');
    x.strokeStyle = '#5a5f66'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-2, -6); x.lineTo(0, -38); x.lineTo(2, -6); x.moveTo(-1.4, -18); x.lineTo(1.4, -18); x.moveTo(-1, -28); x.lineTo(1, -28); x.stroke();
    x.fillStyle = '#8a8f96'; x.beginPath(); x.ellipse(0, -36, 8, 3, 0, 0, TAU); x.fill(); x.fillStyle = '#ff4a3a'; x.beginPath(); x.arc(0, -40, 1.4, 0, TAU); x.fill();
  } else if (k === 'mortarR' || k === 'mortarC') {
    // a shallow pit ringed with sandbags (clones) or bolted durasteel plates (droids)
    x.fillStyle = 'rgba(40,30,22,0.55)'; x.beginPath(); x.ellipse(0, 0, 11, 5.5, 0, 0, TAU); x.fill();
    x.fillStyle = 'rgba(20,14,10,0.45)'; x.beginPath(); x.ellipse(0, 0.6, 7.5, 3.6, 0, 0, TAU); x.fill();
    const N = 14;
    for (let j = 0; j < N; j++) {
      const a = j / N * TAU + 0.1, bx = Math.cos(a) * 12.5, by = Math.sin(a) * 6.2;
      if (k === 'mortarR') {
        const sh = 0.82 + 0.18 * Math.sin(a + 0.6);
        x.fillStyle = `rgb(${(176 * sh) | 0},${(156 * sh) | 0},${(112 * sh) | 0})`; x.beginPath(); x.ellipse(bx, by - 1.6, 3.4, 2.0, a + Math.PI / 2, 0, TAU); x.fill();
        x.fillStyle = `rgba(255,240,200,${(0.25 * sh).toFixed(2)})`; x.beginPath(); x.ellipse(bx - 0.6, by - 2.4, 1.6, 0.8, 0, 0, TAU); x.fill();
        if (j % 2 === 0) { x.fillStyle = `rgb(${(150 * sh) | 0},${(132 * sh) | 0},${(94 * sh) | 0})`; x.beginPath(); x.ellipse(bx * 0.97, by * 0.97 - 3.6, 3.0, 1.7, a + Math.PI / 2, 0, TAU); x.fill(); }
      } else {
        const sh = 0.75 + 0.25 * Math.sin(a + 0.6);
        x.fillStyle = `rgb(${(96 * sh) | 0},${(86 * sh) | 0},${(70 * sh) | 0})`; x.fillRect(bx - 2.4, by - 4.2, 4.8, 3.6);
        x.fillStyle = `rgba(230,200,150,${(0.22 * sh).toFixed(2)})`; x.fillRect(bx - 2.4, by - 4.2, 4.8, 0.8);
        x.fillStyle = 'rgba(30,24,18,0.7)'; x.fillRect(bx - 0.4, by - 3.2, 0.8, 0.8);
      }
    }
    // a stack of shell crates
    isoBox(x, -8, 1, 4, 3, 2.6, k === 'mortarR' ? [120, 128, 104] : [110, 92, 70], 'crate');
  } else if (k === 'cp') {
    isoBox(x, 0, 0, 16, 12, 9, [190, 196, 200], 'crate');
    x.fillStyle = '#3f6fd6'; x.fillRect(-3, -11, 6, 1.6);
    x.strokeStyle = '#7a8088'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(5, -9); x.lineTo(7, -24); x.stroke(); x.fillStyle = '#c9d2dc'; x.fillRect(6, -25, 3, 2);
  } else {
    isoBox(x, 0, 0, 14, 14, 5, [92, 96, 100], 'barr');
    x.strokeStyle = '#3a3e44'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-1, -8); x.lineTo(8, -20); x.moveTo(1, -8); x.lineTo(10, -19); x.stroke();
    x.fillStyle = '#6a7078'; x.beginPath(); x.arc(0, -8, 3.4, 0, TAU); x.fill();
  }
  return (USPR.inf[key] = { c, w, h, ax: w / 2, ay: h - 8 });
}

// ---- vehicles: small 3D models (x forward, y to the left, z up; in tiles) seen from 16 headings ----
const VSC = 3;
function vehModel(k) {
  const M = [];
  const box = (cx, cy, cz, lx, ly, lz, col, taper) => M.push({ t: 'box', cx, cy, cz, lx, ly, lz, col, taper: taper || 0 });
  const leg = (x0, y0, z0, x1, y1, z1, r, col) => M.push({ t: 'leg', a: [x0, y0, z0], b: [x1, y1, z1], r, col });
  const ball = (cx, cy, cz, r, col) => M.push({ t: 'ball', c: [cx, cy, cz], r, col });
  const disc = (cx, cy, cz, r, w, col) => M.push({ t: 'disc', c: [cx, cy, cz], r, w, col });
  const G = '#cfd4d8', Gs = '#9aa2aa', R = '#a83a32', T = '#a8875a', Td = '#7a6040', D = '#3d4148';
  if (k === 'atte') {
    for (const sy of [-1, 1]) for (const lx of [-0.9, 0, 0.9]) { leg(lx, sy * 0.45, 0.85, lx + 0.2, sy * 0.75, 0.45, 0.09, Gs); leg(lx + 0.2, sy * 0.75, 0.45, lx, sy * 0.7, 0, 0.08, Gs); }
    box(-0.55, 0, 0.75, 1.2, 0.95, 0.7, G); box(0.65, 0, 0.8, 1.1, 0.9, 0.62, G, 0.25); box(1.35, 0, 0.95, 0.4, 0.7, 0.4, G, 0.3);
    box(-0.1, 0, 1.45, 0.9, 0.4, 0.28, Gs); leg(0.2, 0, 1.6, 1.3, 0, 1.68, 0.07, D);
    box(1.48, 0, 1.08, 0.12, 0.5, 0.1, R);
  } else if (k === 'aat') {
    box(0, 0, 0.25, 1.9, 1.3, 0.42, T, 0.35); box(-0.2, 0, 0.67, 0.75, 0.8, 0.34, T, 0.15);
    leg(0.1, 0, 0.84, 1.35, 0, 0.9, 0.08, Td); box(0.95, 0.55, 0.28, 0.6, 0.22, 0.3, Td); box(0.95, -0.55, 0.28, 0.6, 0.22, 0.3, Td);
    box(-0.75, 0, 0.67, 0.3, 0.9, 0.12, Td);
  } else if (k === 'spider') {
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { leg(a * 0.25, b * 0.25, 0.85, a * 0.7, b * 0.7, 1.1, 0.06, Td); leg(a * 0.7, b * 0.7, 1.1, a * 0.85, b * 0.85, 0, 0.05, Td); }
    ball(0, 0, 0.85, 0.42, T); leg(0.2, 0, 0.95, 1.15, 0, 0.92, 0.07, D);
  } else if (k === 'atrt') {
    leg(0, 0.15, 0.75, 0.15, 0.2, 0.35, 0.06, Gs); leg(0.15, 0.2, 0.35, 0, 0.18, 0, 0.05, Gs); leg(0, -0.15, 0.75, -0.15, -0.2, 0.35, 0.06, Gs); leg(-0.15, -0.2, 0.35, 0, -0.18, 0, 0.05, Gs);
    box(0.05, 0, 0.72, 0.55, 0.4, 0.26, G); box(-0.08, 0, 0.98, 0.2, 0.22, 0.34, '#eef1f4'); ball(-0.06, 0, 1.4, 0.12, '#eef1f4'); leg(0.2, 0, 0.82, 0.7, 0, 0.84, 0.04, D);
  } else if (k === 'tx130') {
    box(0, 0, 0.3, 1.8, 1.0, 0.36, G, 0.3); box(-0.15, 0, 0.66, 0.7, 0.55, 0.24, Gs, 0.2);
    for (const sy of [-1, 1]) { box(0.2, sy * 0.68, 0.36, 1.2, 0.32, 0.26, G); leg(0.7, sy * 0.68, 0.5, 1.35, sy * 0.68, 0.52, 0.05, D); }
    box(0.85, 0, 0.6, 0.25, 0.4, 0.12, '#2c4a7a');
  } else if (k === 'atap') {
    leg(0.35, 0.35, 0.9, 0.55, 0.55, 0, 0.08, Gs); leg(0.35, -0.35, 0.9, 0.55, -0.55, 0, 0.08, Gs); leg(-0.4, 0, 0.9, -1.0, 0, 0, 0.08, Gs);
    box(0, 0, 0.9, 1.3, 0.8, 0.65, G, 0.2); box(0.75, 0, 1.0, 0.35, 0.55, 0.38, G, 0.3);
    leg(0.2, 0, 1.62, 1.6, 0, 1.66, 0.09, D); box(-0.3, 0, 1.55, 0.5, 0.4, 0.2, Gs);
  } else if (k === 'stap') {
    leg(0, 0, 0.25, 0, 0, 1.0, 0.05, '#7d7058'); box(0, 0, 0.18, 0.5, 0.18, 0.08, '#8a7a5e'); box(0.15, 0, 0.95, 0.25, 0.5, 0.1, '#8a7a5e');
    box(-0.05, 0, 1.0, 0.16, 0.18, 0.32, '#c9b17d'); box(0.08, 0, 1.36, 0.34, 0.1, 0.08, '#c9b17d');
  } else if (k === 'barc') {
    // a speeder bike: a long nose, side vanes, a clone in the saddle
    box(0.15, 0, 0.48, 1.25, 0.26, 0.16, '#d9dde1', 0.3); box(0.75, 0, 0.5, 0.35, 0.36, 0.1, '#c7ccd2'); box(-0.45, 0, 0.5, 0.35, 0.42, 0.14, '#b9bfc6');
    for (const sy of [-0.26, 0.26]) box(0.55, sy, 0.46, 0.5, 0.06, 0.12, '#9aa2aa');
    box(0.08, 0, 0.62, 0.18, 0.2, 0.32, '#eef1f3'); box(0.14, 0, 0.95, 0.15, 0.15, 0.14, '#f4f6f8'); box(0.18, 0, 0.96, 0.06, 0.16, 0.05, '#1d2228');
    box(0.12, 0, 0.72, 0.2, 0.22, 0.05, '#3f6fd6');
  } else if (k === 'hailfire') {
    disc(0, 0.62, 0.62, 0.62, 0.12, Td); disc(0, -0.62, 0.62, 0.62, 0.12, Td);
    ball(0, 0, 0.65, 0.34, T); box(-0.1, 0, 0.86, 0.5, 0.6, 0.3, T); for (const sy of [-0.2, 0.2]) box(-0.05, sy, 1.16, 0.4, 0.16, 0.16, '#5b4a34');
    leg(0.25, 0, 0.62, 0.62, 0, 0.5, 0.05, Td); ball(0.66, 0, 0.5, 0.1, '#5b4a34');
  } else if (k === 'og9') {
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { leg(a * 0.55, b * 0.55, 1.9, a * 1.35, b * 1.35, 2.3, 0.12, '#6e5a44'); leg(a * 1.35, b * 1.35, 2.3, a * 1.7, b * 1.7, 0, 0.1, '#6e5a44'); }
    ball(0, 0, 1.9, 0.85, '#8a7358'); box(0.55, 0, 2.15, 0.6, 0.45, 0.35, '#5e4c3a'); leg(0.9, 0, 2.35, 2.2, 0, 2.3, 0.11, D);
    ball(0.75, 0, 1.75, 0.18, '#ff6a3a');
  }
  return M;
}
function vehSprite(k, hd) {
  const key = k + hd; if (USPR.veh[key]) return USPR.veh[key];
  const M = vehModel(k), th = hd / 16 * TAU, ca = Math.cos(th), sa = Math.sin(th);
  const Lv = [-0.55, -0.25, 0.8], Ln = Math.hypot(...Lv), V3 = [0.58, 0.58, 0.58];
  const rot = p => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2]];
  const proj = p => [(p[0] - p[1]) * 16, (p[0] + p[1]) * 8 - p[2] * 16];
  const polys = [];
  const shadeCol = (col, n) => { const c = hexToRgb(col), l = clamp((n[0] * Lv[0] + n[1] * Lv[1] + n[2] * Lv[2]) / Ln, 0, 1), k2 = 0.5 + 0.62 * l; return rgbStr(c[0] * k2, c[1] * k2, c[2] * k2); };
  for (const m of M) {
    if (m.t === 'box') {
      const hx = m.lx / 2, hy = m.ly / 2, tp = m.taper;
      const v = [[-hx, -hy, 0], [hx, -hy, 0], [hx, hy, 0], [-hx, hy, 0], [-hx, -hy * (1 - tp * 0.3), m.lz], [hx * (1 - tp), -hy * (1 - tp), m.lz], [hx * (1 - tp), hy * (1 - tp), m.lz], [-hx, hy * (1 - tp * 0.3), m.lz]].map(p => rot([p[0] + m.cx, p[1] + m.cy, p[2] + m.cz]));
      const F = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
      for (const f of F) {
        const a = v[f[0]], b = v[f[1]], c = v[f[2]];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], nl = Math.hypot(...n) || 1; n[0] /= nl; n[1] /= nl; n[2] /= nl;
        if (n[0] * V3[0] + n[1] * V3[1] + n[2] * V3[2] <= 0.01) continue;
        const pts = f.map(i => v[i]), cz = pts.reduce((s2, p) => s2 + p[0] + p[1] + p[2] * 0.5, 0) / 4;
        polys.push({ d: cz, pts: pts.map(proj), col: shadeCol(m.col, n) });
      }
    } else if (m.t === 'leg') {
      const a = rot(m.a), b = rot(m.b);
      polys.push({ d: (a[0] + a[1] + b[0] + b[1]) / 2 + (a[2] + b[2]) * 0.25, line: [proj(a), proj(b)], w: m.r * 32, col: shadeCol(m.col, [0.3, 0.3, 0.9]) });
    } else if (m.t === 'ball') {
      const c = rot(m.c); polys.push({ d: c[0] + c[1] + c[2] * 0.5, ball: proj(c), r: m.r * 18, col: m.col });
    } else if (m.t === 'disc') {
      const c = m.c, pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; pts.push(rot([c[0] + Math.cos(a) * m.r, c[1], c[2] + Math.sin(a) * m.r])); }
      const cr = rot(c); polys.push({ d: cr[0] + cr[1] + c[2] * 0.5 - 0.01, pts: pts.map(proj), col: shadeCol(m.col, rot([0, Math.sign(c[1]) || 1, 0])), rim: true });
    }
  }
  polys.sort((a, b) => a.d - b.d);
  // bounds
  let x0 = -30, x1 = 30, y0 = -60, y1 = 12;
  for (const p of polys) { const P = p.pts || p.line || [p.ball]; for (const q of P) { x0 = Math.min(x0, q[0] - 6); x1 = Math.max(x1, q[0] + 6); y0 = Math.min(y0, q[1] - 6); y1 = Math.max(y1, q[1] + 6); } }
  const c = mkCanvas((x1 - x0) * VSC, (y1 - y0) * VSC), x = c.getContext('2d');
  x.scale(VSC, VSC); x.translate(-x0, -y0); x.lineCap = 'round'; x.lineJoin = 'round';
  // ground shadow (the sun is up-left, so it falls down-right)
  x.fillStyle = 'rgba(12,8,4,0.32)'; x.beginPath(); x.ellipse(6, 3, 26 * (k === 'og9' ? 1.6 : k === 'stap' || k === 'atrt' || k === 'barc' ? 0.5 : 1), 11 * (k === 'og9' ? 1.6 : k === 'stap' || k === 'atrt' || k === 'barc' ? 0.5 : 1), 0, 0, TAU); x.fill();
  for (const p of polys) {
    if (p.line) { x.strokeStyle = p.col; x.lineWidth = Math.max(0.8, p.w); x.beginPath(); x.moveTo(p.line[0][0], p.line[0][1]); x.lineTo(p.line[1][0], p.line[1][1]); x.stroke(); continue; }
    if (p.ball) { const g = x.createRadialGradient(p.ball[0] - p.r * 0.35, p.ball[1] - p.r * 0.4, p.r * 0.1, p.ball[0], p.ball[1], p.r); const cc = hexToRgb(p.col); g.addColorStop(0, rgbStr(cc[0] * 1.3, cc[1] * 1.3, cc[2] * 1.3)); g.addColorStop(1, rgbStr(cc[0] * 0.55, cc[1] * 0.55, cc[2] * 0.55)); x.fillStyle = g; x.beginPath(); x.arc(p.ball[0], p.ball[1], p.r, 0, TAU); x.fill(); continue; }
    x.fillStyle = p.col; x.beginPath(); x.moveTo(p.pts[0][0], p.pts[0][1]); for (const q of p.pts.slice(1)) x.lineTo(q[0], q[1]); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 0.5; x.stroke();
  }
  return (USPR.veh[key] = { c, ax: -x0, ay: -y0 });
}
// a heading for drawing (smoothed): where it's going, or where it's shooting
function visHeading(u) {
  if (u.px === undefined) return u.vh || (u.side === CIS ? Math.PI * 0.75 : -Math.PI * 0.25);
  let dx = u.x - u.px, dy = u.y - u.py;
  if (Math.abs(dx) + Math.abs(dy) < 0.002) { const t = u.tgt && u.tgt.st === ST_ALIVE ? u.tgt : null; if (t) { dx = t.x - u.x; dy = t.y - u.y; } }
  if (Math.abs(dx) + Math.abs(dy) > 0.0005) { const a = Math.atan2(dy, dx); if (u.vh === undefined) u.vh = a; else { let d2 = a - u.vh; while (d2 > Math.PI) d2 -= TAU; while (d2 < -Math.PI) d2 += TAU; u.vh += d2 * 0.12; } }
  return u.vh || 0;
}
// ---- drawing one unit (called from drawUnit at L0–L2); returns the screen y of its head for the overlays ----
function drawUnitGfx(ctx, tac, u, sx, sy, s, big, ghost, wx, wy) {
  const T = UT[u.k];   // (enemy pictures from older reports are plain records: kind and place only)
  if (!T.veh && !T.struct && !T.hero && wx !== undefined) { const top = drawTroop(ctx, tac, u, sx, sy, s, wx, wy, ghost); if (top !== null) return top; }
  if (T.hero && wx !== undefined) { const top = drawHero3(ctx, tac, u, sx, sy, s, wx, wy, ghost); if (top !== null) return top; }
  if (T.mortar) return drawMortarGfx(ctx, tac, u, sx, sy, s);
  if (T.struct) { const S = structSprite(u.k), k = s / ISC; ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s, S.c.width * k, S.c.height * k); return sy - 30 * s; }
  if (T.veh && VEH3[u.k] && wx !== undefined) { const top = drawVeh3(ctx, tac, u, sx, sy, s, wx, wy, ghost); if (top !== null) return top; }
  if (T.veh) {
    const hd = ((Math.round(visHeading(u) / TAU * 16) % 16) + 16) % 16, S = vehSprite(u.k, hd), k = s / VSC;
    const bob = T.hover ? Math.sin(performance.now() / 300 + u.id) * 0.8 * s : 0;
    ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s + bob, S.c.width * k, S.c.height * k);
    return sy - (u.k === 'og9' ? 52 : u.k === 'atte' || u.k === 'atap' ? 32 : 22) * s;
  }
  const a = visHeading(u), screenDx = Math.cos(a) - Math.sin(a), flip = screenDx < 0;
  const moving = u.px !== undefined && (Math.abs(u.x - u.px) + Math.abs(u.y - u.py) > 0.001 || u.mv);
  const frame = u.k === 'dk' ? (moving && !u.dep ? 3 : 0) : moving ? 1 + (((performance.now() / 140 + u.id * 3) | 0) % 2) : 0;
  const S = infSprite(T.look || u.k, frame, flip), k = s / ISC;
  if (ghost) ctx.globalAlpha *= 0.5;
  ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s, S.c.width * k, S.c.height * k);
  // reprogrammed droids fighting for the Republic wear its blue
  if (T.droid && u.side === REP) { ctx.fillStyle = 'rgba(60,125,235,0.9)'; ctx.fillRect(sx - 1.5 * s, sy - 10.5 * s, 3 * s, 1.4 * s); ctx.fillRect(sx - 0.5 * s, sy - 13.6 * s, 1 * s, 1.2 * s); }
  dkShield(ctx, u, sx, sy, s);
  return sy - 15 * s;
}
// a deployed droideka's shield: a bubble that shimmers, faint while it comes back on
function dkShield(ctx, u, sx, sy, s) {
  if (u.k !== 'dk' || !u.dep || !(u.sh === undefined || u.sh > 0)) return;
  const f = u.sh === undefined ? 1 : clamp(u.sh / (u.T.shield || 1), 0, 1), al = 0.15 + 0.85 * f, t = performance.now() / 1000;
  const cx = sx, cy = sy - 6.5 * s, rx = 8.2 * s, ry = 8.8 * s;
  const g = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.35, rx * 0.1, cx, cy, rx * 1.02);
  g.addColorStop(0, `rgba(170,230,255,${(0.05 * al).toFixed(3)})`); g.addColorStop(0.75, `rgba(120,200,255,${(0.1 * al).toFixed(3)})`); g.addColorStop(1, `rgba(150,225,255,${(0.32 * al).toFixed(3)})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(170,235,255,${(0.55 * al * (0.8 + 0.2 * Math.sin(t * 9 + u.id))).toFixed(3)})`; ctx.lineWidth = Math.max(1, 0.7 * s); ctx.stroke();
  // a glint that slides round the bubble
  const a = t * 1.7 + u.id; ctx.strokeStyle = `rgba(235,250,255,${(0.5 * al).toFixed(3)})`; ctx.lineWidth = Math.max(1, 1.1 * s);
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.86, ry * 0.86, 0, a, a + 0.6); ctx.stroke();
}

// ---- bolts that glow, smoke that billows, gunships overhead ----
// a mortar pit: the ring, the tube turned toward its last target (it kicks back when it fires) and the crew around it
function drawMortarGfx(ctx, tac, u, sx, sy, s) {
  const S = structSprite(u.k), k = s / ISC;
  ctx.drawImage(S.c, sx - S.ax * s, sy - S.ay * s, S.c.width * k, S.c.height * k);
  const rep = u.side === REP, a = u.mort ? u.mort.aim : (rep ? -Math.PI * 0.75 : Math.PI * 0.25);
  const kick = clamp(1 - (tac.t - u.firedT) / 0.35, 0, 1);
  const hx = (Math.cos(a) - Math.sin(a)), hy = (Math.cos(a) + Math.sin(a)) * 0.5, hl = Math.hypot(hx, hy) || 1;
  const bx = sx, by = sy - 1.5 * s, len = (8.5 - kick * 2) * s;
  const tx = bx + hx / hl * len * 0.45, ty = by - len * 0.88 + hy / hl * len * 0.3;
  // baseplate and bipod
  ctx.fillStyle = rep ? '#5d6066' : '#4a4038'; ctx.beginPath(); ctx.ellipse(bx, by + 0.6 * s, 3 * s, 1.4 * s, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rep ? '#3c4048' : '#3a3028'; ctx.lineWidth = Math.max(0.8, 0.7 * s);
  const mx = bx + (tx - bx) * 0.55, my = by + (ty - by) * 0.55;
  ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - 2.6 * s, by + 0.4 * s); ctx.moveTo(mx, my); ctx.lineTo(mx + 2.6 * s, by + 0.4 * s); ctx.stroke();
  // the tube
  ctx.lineCap = 'round'; ctx.strokeStyle = rep ? '#c9ced4' : '#8f7a5c'; ctx.lineWidth = Math.max(1.4, 1.9 * s);
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.strokeStyle = rep ? '#7f868e' : '#5d4c38'; ctx.lineWidth = Math.max(0.6, 0.6 * s); ctx.beginPath(); ctx.moveTo(bx + 0.5 * s, by); ctx.lineTo(tx + 0.5 * s, ty); ctx.stroke();
  if (rep) { ctx.strokeStyle = '#3f6fd6'; ctx.lineWidth = Math.max(0.8, 0.9 * s); const q = 0.72; ctx.beginPath(); ctx.moveTo(bx + (tx - bx) * q - 0.9 * s, by + (ty - by) * q); ctx.lineTo(bx + (tx - bx) * q + 0.9 * s, by + (ty - by) * q); ctx.stroke(); }
  if (kick > 0.4) { ctx.globalCompositeOperation = 'lighter'; const r = 4.5 * s * kick; ctx.drawImage(glowSprite('#ffd9a0'), tx - r, ty - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; }
  // the crew: kneeling around the tube (one fewer while the player is on it)
  const n = Math.max(0, mortarCrew(u) - (typeof PLC !== 'undefined' && PLC.mortar === u ? 1 : 0));
  const spots = [[-6.5, 1.2], [5.5, 2.4], [1, -3.6]];
  for (let j = 0; j < n; j++) {
    const [ox, oy] = spots[j], cx = sx + ox * s, cy = sy + oy * s, bob = j === 0 && kick > 0 ? -kick * 1.2 * s : 0;
    ctx.fillStyle = 'rgba(15,10,6,0.3)'; ctx.beginPath(); ctx.ellipse(cx, cy + 0.4 * s, 2.2 * s, 0.9 * s, 0, 0, TAU); ctx.fill();
    if (rep) {
      ctx.fillStyle = '#e8ecef'; ctx.beginPath(); ctx.ellipse(cx, cy - 2.4 * s + bob, 1.6 * s, 2.3 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4f6f8'; ctx.beginPath(); ctx.arc(cx, cy - 5.2 * s + bob, 1.3 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d2228'; ctx.fillRect(cx - 0.9 * s, cy - 5.4 * s + bob, 1.8 * s, 0.5 * s);
      ctx.fillStyle = '#3f6fd6'; ctx.fillRect(cx - 1.2 * s, cy - 3 * s + bob, 2.4 * s, 0.5 * s);
    } else {
      ctx.strokeStyle = '#cdb68a'; ctx.lineWidth = Math.max(0.8, 0.8 * s);
      ctx.beginPath(); ctx.moveTo(cx, cy - 0.2 * s); ctx.lineTo(cx, cy - 4.2 * s + bob); ctx.lineTo(cx + 1.8 * s, cy - 6 * s + bob); ctx.stroke();
      ctx.fillStyle = '#d9c398'; ctx.beginPath(); ctx.ellipse(cx + 2.2 * s, cy - 6.3 * s + bob, 1.4 * s, 0.6 * s, -0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b89c6a'; ctx.fillRect(cx - 1.1 * s, cy - 4.4 * s + bob, 2.2 * s, 1.6 * s);
    }
  }
  return sy - 14 * s;
}
// ---- surprises: a giant creature, a starship falling out of the sky --------------------------------------------
// the creature: six legs, a plated back with a crest, a long tail and a head that snaps when it strikes
function drawBeast(ctx, tac, B, x, y, s, L) {
  const map = tac.map, S = B.task, K = S.kind, z = groundH(map, x, y), dead = B.st !== ST_ALIVE;
  const [sx, sy] = isoToScreen(x, y, z);
  if (L >= 3 || s < 0.5) { drawCounter(ctx, sx, sy - 4, 18, { side: REP, sym: 'recon', flat: true, label: 'BEAST' }); return; }
  const ca = Math.cos(S.head), sa = Math.sin(S.head);
  const P = (f, sd, h) => { const mx = x + ca * f - sa * sd, my = y + sa * f + ca * sd; const [qx, qy] = isoToScreen(mx, my, groundH(map, mx, my) + h); return [qx, qy]; };
  const col = (c, k) => `rgb(${(c[0] * k) | 0},${(c[1] * k) | 0},${(c[2] * k) | 0})`;
  const walk = dead ? 0 : S.step * 2.2, swing = clamp(1 - (tac.t - S.swingT) / 0.45, 0, 1), roar = clamp(1 - (tac.t - S.roared) / 1.4, 0, 1);
  const H = dead ? 0.35 : 1.05;   // body height off the ground (tiles)
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // shadow
  ctx.fillStyle = 'rgba(15,10,6,0.32)'; ctx.beginPath(); ctx.ellipse(sx, sy, 58 * s * 0.5, 26 * s * 0.5, 0, 0, TAU); ctx.fill();
  // legs (three pairs, alternating)
  if (!dead) for (const [f, sd] of [[1.0, 1], [0, 1], [-1.0, 1], [1.0, -1], [0, -1], [-1.0, -1]]) {
    const ph = walk + (sd > 0 ? 0 : Math.PI) + f * 2.1, lift = Math.max(0, Math.sin(ph)) * 0.35, reach = Math.cos(ph) * 0.35;
    const [hx, hy] = P(f * 0.9, sd * 0.55, H * 0.9), [kx, ky] = P(f * 0.9 + reach * 0.5, sd * 1.25, H * 0.75 + lift), [fx, fy] = P(f * 0.9 + reach, sd * 1.35, lift * 0.6);
    ctx.strokeStyle = col(K.col, sd > 0 ? 0.62 : 0.8); ctx.lineWidth = Math.max(2, 4.2 * s);
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = col(K.col, 0.45); ctx.beginPath(); ctx.ellipse(fx, fy, 2.4 * s, 1.2 * s, 0, 0, TAU); ctx.fill();
  }
  // tail, body segments back to front
  const seg = [[-2.6, 0.32, 0.45], [-1.9, 0.48, 0.65], [-1.1, 0.72, 0.85], [-0.2, 0.9, 1], [0.7, 0.85, 1], [1.4, 0.62, 0.95]];
  const tailSw = Math.sin(walk * 0.5) * 0.35;
  for (const [f, r, hk] of seg) {
    const sd = f < -1.5 ? tailSw * (-1.5 - f) : 0, [bx, by] = P(f, sd, H * hk), rw = r * 18 * s, rh = r * 11 * s;
    ctx.fillStyle = col(K.belly, 0.75); ctx.beginPath(); ctx.ellipse(bx, by + rh * 0.45, rw * 0.9, rh * 0.75, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col(K.col, 1); ctx.beginPath(); ctx.ellipse(bx, by, rw, rh, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col(K.col, 1.18); ctx.beginPath(); ctx.ellipse(bx - rw * 0.15, by - rh * 0.35, rw * 0.6, rh * 0.4, 0, 0, TAU); ctx.fill();
    if (K.glow && !dead) { ctx.strokeStyle = 'rgba(255,120,40,0.75)'; ctx.lineWidth = Math.max(0.8, 0.9 * s); ctx.beginPath(); ctx.ellipse(bx, by, rw * 0.8, rh * 0.7, 0, 0.3, 2.6); ctx.stroke(); }
  }
  // the crest: plates along the spine
  ctx.fillStyle = K.crest;
  for (let k = 0; k < 7; k++) {
    const f = -2.2 + k * 0.55, [bx, by] = P(f, f < -1.5 ? tailSw * (-1.5 - f) : 0, H * 1.0 + 0.55), hgt = (k > 1 && k < 6 ? 7 : 4.5) * s;
    ctx.beginPath(); ctx.moveTo(bx - 3 * s, by + 4 * s); ctx.lineTo(bx, by + 4 * s - hgt); ctx.lineTo(bx + 3 * s, by + 4 * s); ctx.closePath(); ctx.fill();
  }
  // head and jaws
  const [nx, ny] = P(2.15, 0, H * 0.95), open = Math.max(swing, roar) * 5 * s;
  ctx.fillStyle = col(K.col, 0.9); ctx.beginPath(); ctx.ellipse(nx, ny + 2 * s + open * 0.5, 9 * s, 4 * s, 0, 0, TAU); ctx.fill();   // lower jaw
  ctx.fillStyle = col(K.col, 1.05); ctx.beginPath(); ctx.ellipse(nx, ny - open * 0.3, 10 * s, 6 * s, 0, 0, TAU); ctx.fill();
  if (open > 1) { ctx.fillStyle = '#3a1414'; ctx.beginPath(); ctx.ellipse(nx, ny + 2 * s, 7 * s, open * 0.45, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#efe6d2'; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(nx + k * 2.4 * s - 0.8 * s, ny + 2 * s - open * 0.4); ctx.lineTo(nx + k * 2.4 * s, ny + 2 * s - open * 0.4 + 2 * s); ctx.lineTo(nx + k * 2.4 * s + 0.8 * s, ny + 2 * s - open * 0.4); ctx.fill(); } }
  // horns and eyes
  ctx.strokeStyle = col(K.belly, 1.05); ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.beginPath(); ctx.moveTo(nx - 4 * s, ny - 4 * s); ctx.quadraticCurveTo(nx - 8 * s, ny - 12 * s, nx - 3 * s, ny - 15 * s); ctx.moveTo(nx + 4 * s, ny - 4 * s); ctx.quadraticCurveTo(nx + 8 * s, ny - 12 * s, nx + 3 * s, ny - 15 * s); ctx.stroke();
  if (!dead) { ctx.globalCompositeOperation = 'lighter'; for (const ex of [-3.2, 3.2]) { const r = 3.2 * s; ctx.drawImage(glowSprite(K.eye), nx + ex * s - r, ny - 2.5 * s - r, r * 2, r * 2); } ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
  // name and health, close up
  if (!dead && s > 0.8) {
    const f = B.hp / B.maxHp, bw = 46 * Math.min(1.6, s), ty = sy - 56 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - bw / 2, ty, bw, 4); ctx.fillStyle = f > 0.5 ? '#e8c34a' : f > 0.25 ? '#ff9a3a' : '#ff5a4a'; ctx.fillRect(sx - bw / 2, ty, bw * f, 4);
    textOutlined(ctx, K.name.toUpperCase(), sx, ty - 9, { font: `700 ${Math.round(clamp(5 * s, 10, 14))}px ${FONT_C}`, color: '#ffe0b0' });
  }
}
// a starship coming down: a fireball with a long smoke trail, its shadow racing across the ground
function drawCrashFall(ctx, tac, s) {
  const C = tac.crash; if (C.hit) return;
  const f = clamp((tac.t - C.t0) / (C.t1 - C.t0), 0, 1), map = tac.map, ca = Math.cos(C.ang), sa = Math.sin(C.ang);
  const at = q => { const back = (1 - q) * 46, x = C.x - ca * back, y = C.y - sa * back, h = 80 * Math.pow(1 - q, 1.15); return isoToScreen(x, y, groundH(map, clamp(x, 0, MW - 1), clamp(y, 0, MH - 1)) + h); };
  ctx.save();
  // the ground shadow, growing as it comes
  const [gx, gy] = isoToScreen(C.x - ca * (1 - f) * 46, C.y - sa * (1 - f) * 46, groundH(map, clamp(C.x - ca * (1 - f) * 46, 0, MW - 1), clamp(C.y - sa * (1 - f) * 46, 0, MH - 1)));
  ctx.fillStyle = `rgba(10,6,4,${(0.12 + 0.3 * f).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(gx, gy, (30 + 120 * f) * s * 0.5, (14 + 55 * f) * s * 0.5, 0, 0, TAU); ctx.fill();
  // the smoke trail
  ctx.lineCap = 'round';
  for (let k = 0; k < 14; k++) {
    const q0 = Math.max(0, f - (k + 1) * 0.045), q1 = Math.max(0, f - k * 0.045); if (q1 <= 0) break;
    const [ax, ay] = at(q0), [bx, by] = at(q1);
    ctx.strokeStyle = `rgba(${k < 3 ? '255,170,90' : '70,62,58'},${(0.55 * (1 - k / 14)).toFixed(2)})`; ctx.lineWidth = (6 + k * 2.2) * s * (0.6 + f);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // the burning hull
  const [hx, hy] = at(f), r = (10 + 26 * f) * s;
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glowSprite('#ffb060'), hx - r * 2, hy - r * 2, r * 4, r * 4); ctx.drawImage(glowSprite('#fff0c0'), hx - r * 0.8, hy - r * 0.8, r * 1.6, r * 1.6);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(40,36,34,0.9)'; ctx.beginPath(); ctx.ellipse(hx, hy, r * 0.9, r * 0.32, Math.atan2(sa, ca) * 0.5, 0, TAU); ctx.fill();
  ctx.restore();
}
// flares hanging over the field: a white-hot point drifting down under a little parachute, a smoke trail above it
function drawFlares(ctx, tac, s) {
  if (!tac.flares || !tac.flares.length) return;
  ctx.save();
  for (const f of tac.flares) {
    const a = clamp((tac.t - f.t0) / f.dur, 0, 1), z = groundH(tac.map, f.x, f.y) + 9 * (1 - a) + 2;
    const [fx, fy] = isoToScreen(f.x + Math.sin(tac.t * 0.7 + f.x) * 0.4, f.y, z), [tx, ty] = isoToScreen(f.x, f.y, z + 2.2);
    ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(220,214,204,0.35)'; ctx.lineWidth = Math.max(1, 1.4 * s); ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + 3 * s, (fy + ty) / 2, tx, ty); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,235,0.6)'; ctx.lineWidth = Math.max(0.7, 0.6 * s); ctx.beginPath(); ctx.arc(fx, fy - 3 * s, 2.6 * s, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; const fl = 0.85 + 0.15 * Math.sin(tac.t * 31 + f.y), r = 9 * s * fl * (a > 0.85 ? (1 - a) / 0.15 : 1);
    ctx.drawImage(glowSprite('#fff4d8'), fx - r, fy - r, r * 2, r * 2);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(fx, fy, Math.max(1, 1.2 * s), 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawBoltsGfx(ctx, tac, s, omni, side) {
  const t = tac.t;
  ctx.save(); ctx.lineCap = 'round';
  for (const b of tac.fx.bolts) {
    const p = (t - b.t0) / b.dur; if (p < 0 || p > 1.05) continue;
    if (!omni && side && b.side !== side) { const m2 = b.mortar && p > 0.55, vi = tac.vis[side][tIdx(clamp((m2 ? b.x1 : b.x0) | 0, 0, MW - 1), clamp((m2 ? b.y1 : b.y0) | 0, 0, MH - 1))]; if (vi !== 2) continue; }
    if (b.lob && b.mortar) {
      // a mortar round: a dark shell high in its arc (smoke and flare rounds trail a little smoke)
      const q = Math.min(1, p), z = lerp(b.z0, b.z1, q) + Math.sin(Math.PI * q) * b.arc;
      const [lx, ly] = isoToScreen(lerp(b.x0, b.x1, q), lerp(b.y0, b.y1, q), z);
      ctx.globalCompositeOperation = 'source-over';
      if (b.mortar !== 'he' && q > 0.04) { const q0 = Math.max(0, q - 0.08), z0 = lerp(b.z0, b.z1, q0) + Math.sin(Math.PI * q0) * b.arc, [tx2, ty2] = isoToScreen(lerp(b.x0, b.x1, q0), lerp(b.y0, b.y1, q0), z0); ctx.strokeStyle = 'rgba(210,206,200,0.35)'; ctx.lineWidth = Math.max(1, 1.2 * s); ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(lx, ly); ctx.stroke(); }
      ctx.fillStyle = '#26282b'; ctx.beginPath(); ctx.arc(lx, ly, Math.max(1, 1.05 * s), 0, TAU); ctx.fill();
      continue;
    }
    if (b.lob) {
      const q = Math.min(1, p), z = lerp(b.z0, b.z1, q) + Math.sin(Math.PI * q) * b.arc;
      const [lx, ly] = isoToScreen(lerp(b.x0, b.x1, q), lerp(b.y0, b.y1, q), z);
      const missile = b.w === 'hailfire';
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.1, (missile ? 1.5 : 1.1) * s), 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; const r = (missile ? 5 : 3) * s; ctx.drawImage(glowSprite(missile ? '#ffb050' : b.side === REP ? '#7fc4ff' : '#ff8a6a'), lx - r, ly - r, r * 2, r * 2);
      if (missile && q > 0.05) { const q0 = Math.max(0, q - 0.12), z0 = lerp(b.z0, b.z1, q0) + Math.sin(Math.PI * q0) * b.arc, [tx2, ty2] = isoToScreen(lerp(b.x0, b.x1, q0), lerp(b.y0, b.y1, q0), z0); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(200,196,190,0.45)'; ctx.lineWidth = Math.max(1, 1.6 * s); ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(lx, ly); ctx.stroke(); }
      continue;
    }
    const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1, heavy = b.heavy, snipe = b.w && WPN[b.w] && WPN[b.w].snipe;
    const p1 = Math.min(1, p), p0 = Math.max(0, p - (heavy ? 1.6 : snipe ? 2.4 : 0.85) / len);
    const [ax, ay] = isoToScreen(lerp(b.x0, b.x1, p0), lerp(b.y0, b.y1, p0), lerp(b.z0, b.z1, p0));
    const [bx, by] = isoToScreen(lerp(b.x0, b.x1, p1), lerp(b.y0, b.y1, p1), lerp(b.z0, b.z1, p1));
    const col = b.side === REP ? (heavy ? '#4fa8ff' : '#3fb8ff') : (heavy ? '#ff5a2f' : '#ff3b2f');
    const wd = clamp((heavy ? 1.5 : snipe ? 0.9 : 0.75) * s, 0.8, 3);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = col; ctx.globalAlpha = 0.3; ctx.lineWidth = wd * 3; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.globalAlpha = 0.95; ctx.lineWidth = wd; ctx.stroke();
    ctx.strokeStyle = b.side === REP ? '#e6f6ff' : '#fff0e8'; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(0.5, wd * 0.35); ctx.stroke(); ctx.globalAlpha = 1;
    // a muzzle flash as it leaves
    if (p < 0.18) { const [mx, my] = isoToScreen(b.x0, b.y0, b.z0); const r = (heavy ? 5 : 3) * s * (1 - p * 4); if (r > 0.5) ctx.drawImage(glowSprite(b.side === REP ? '#cfe8ff' : '#ffd2c0'), mx - r, my - r, r * 2, r * 2); }
  }
  ctx.restore();
}
function drawSmokeGfx(ctx, tac, s) {
  const t = tac.t, map = tac.map, now = performance.now() / 1000;
  for (const c of tac.fx.smoke) {
    const age = t - c.t0, life = c.until - t;
    const a = clamp(Math.min(age / 1.5, life / 5), 0, 1) * 0.62, grow = Math.min(1, age / 2 + 0.4);
    for (let k = 0; k < 11; k++) {
      const ang = k * 2.39 + c.t0, rr = c.r * grow * (k ? 0.25 + (k % 4) * 0.17 : 0.05);
      const px = c.x + Math.cos(ang + now * 0.05) * rr, py = c.y + Math.sin(ang + now * 0.05) * rr;
      const z = groundH(map, clamp(px, 0, MW - 1), clamp(py, 0, MH - 1)) + 0.6 + (k % 3) * 0.5 + Math.sin(now * 0.6 + k) * 0.2;
      const [sx, sy] = isoToScreen(px, py, z), r = c.r * grow * (14 + (k % 3) * 3) * s;
      ctx.globalAlpha = a * (k % 2 ? 0.85 : 1);
      ctx.drawImage(tintedPuff(k % 2 ? 196 : 176, 'smoke'), sx - r, sy - r * 0.7, r * 2, r * 1.4);
    }
  }
  ctx.globalAlpha = 1;
}
// gunships and fighters: a top-down silhouette turned to their heading, squashed into the iso view, with a shadow
function airSprite(kind, side) {
  const key = kind + side; if (USPR.air[key]) return USPR.air[key];
  const S = 96, c = mkCanvas(S, S), x = c.getContext('2d'); x.translate(S / 2, S / 2);
  const hull = side === REP ? '#d8dde2' : '#9c8a6a', dk = side === REP ? '#8f979f' : '#6a5c44', acc = side === REP ? '#b33a32' : '#4a3a28';
  x.lineJoin = 'round';
  if (kind === 'laat') {
    x.fillStyle = dk; x.beginPath(); x.moveTo(-14, -30); x.lineTo(4, -26); x.lineTo(4, 26); x.lineTo(-14, 30); x.closePath(); x.fill();          // wings
    x.fillStyle = hull; x.beginPath(); x.moveTo(30, 0); x.lineTo(16, -9); x.lineTo(-28, -8); x.lineTo(-32, 0); x.lineTo(-28, 8); x.lineTo(16, 9); x.closePath(); x.fill();
    x.fillStyle = acc; x.fillRect(4, -9, 6, 18);
    x.fillStyle = '#2f4f6f'; x.beginPath(); x.ellipse(22, 0, 5, 4, 0, 0, TAU); x.fill();
    x.fillStyle = hull; for (const sy of [-30, 30]) { x.beginPath(); x.ellipse(-6, sy, 5, 3, 0, 0, TAU); x.fill(); }
  } else if (kind === 'hmp') {
    x.fillStyle = dk; x.beginPath(); x.moveTo(-6, -32); x.lineTo(10, -30); x.lineTo(10, 30); x.lineTo(-6, 32); x.closePath(); x.fill();
    x.fillStyle = hull; x.beginPath(); x.moveTo(28, 0); x.lineTo(10, -8); x.lineTo(-26, -6); x.lineTo(-26, 6); x.lineTo(10, 8); x.closePath(); x.fill();
    x.fillStyle = '#ff5a3a'; x.beginPath(); x.arc(20, 0, 2, 0, TAU); x.fill();
  } else if (kind === 'vulture') {
    x.fillStyle = hull; x.beginPath(); x.moveTo(16, 0); x.lineTo(-8, -26); x.lineTo(-14, -22); x.lineTo(-4, 0); x.lineTo(-14, 22); x.lineTo(-8, 26); x.closePath(); x.fill();
    x.fillStyle = dk; x.beginPath(); x.ellipse(2, 0, 8, 5, 0, 0, TAU); x.fill();
  } else {
    x.fillStyle = hull; x.beginPath(); x.moveTo(24, 0); x.lineTo(-10, -6); x.lineTo(-18, -24); x.lineTo(-22, -24); x.lineTo(-18, 0); x.lineTo(-22, 24); x.lineTo(-18, 24); x.lineTo(-10, 6); x.closePath(); x.fill();
    x.fillStyle = acc; x.fillRect(-6, -2, 10, 4);
  }
  return (USPR.air[key] = c);
}
function airShadow(kind, side) {
  const key = 'sh' + kind + side; if (USPR.air[key]) return USPR.air[key];
  const c = mkCanvas(96, 96), x = c.getContext('2d'); x.drawImage(airSprite(kind, side), 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, 96, 96);
  return (USPR.air[key] = c);
}
// a wrecked vehicle: its sprite, burnt
function wreckSprite(k, hd) {
  const key = 'w' + k + hd; if (USPR.veh[key]) return USPR.veh[key];
  const S = vehSprite(k, hd), c = mkCanvas(S.c.width, S.c.height), x = c.getContext('2d');
  x.drawImage(S.c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(28,22,18,0.72)'; x.fillRect(0, 0, c.width, c.height);
  return (USPR.veh[key] = { c, ax: S.ax, ay: S.ay });
}
function drawAirGfx(ctx, tac, s) {
  const map = tac.map, now = performance.now();
  for (const a of tac.air) {
    const gz = groundH(map, clamp(a.x, 0, MW - 1), clamp(a.y, 0, MH - 1));
    const [gx, gy] = isoToScreen(a.x, a.y, gz), [ax, ay] = isoToScreen(a.x, a.y, gz + (a.z || 6) * 2.2);
    let hd = a.vx !== undefined && (a.vx || a.vy) ? Math.atan2(a.vy, a.vx) : (a.hd || 0);
    if (a.mode !== 'strike' && a.tx !== undefined) { const dx = a.tx - a.x, dy = a.ty - a.y; if (Math.abs(dx) + Math.abs(dy) > 0.3) hd = Math.atan2(dy, dx); }
    a.hd = hd;
    const sa = hd + Math.PI / 4;                     // world heading → screen angle in the iso view
    const sz = (a.kind === 'laat' || a.kind === 'hmp' ? 1.05 : 0.7) * s;
    // shadow on the ground
    ctx.save(); ctx.translate(gx, gy); ctx.scale(1, 0.5); ctx.rotate(sa); ctx.globalAlpha = 0.26;
    ctx.drawImage(airShadow(a.kind, a.side), -48 * sz, -48 * sz, 96 * sz, 96 * sz); ctx.restore();
    if (a.down) { ctx.globalAlpha = 0.6; for (let k = 1; k < 5; k++) { const r = (3 + k * 1.5) * s; ctx.drawImage(tintedPuff(60, 'smoke'), ax - a.vx * k * 6 * s - r, ay - k * 5 * s - r, r * 2, r * 2); } ctx.globalAlpha = 1; }
    if (drawAir3(ctx, tac, a, s, gx, gy, ax, ay)) continue;
    ctx.save(); ctx.translate(ax, ay); ctx.scale(1, 0.62); ctx.rotate(sa);
    ctx.drawImage(airSprite(a.kind, a.side), -48 * sz, -48 * sz, 96 * sz, 96 * sz);
    ctx.restore();
    // engine glow
    const er = 6 * s * (0.8 + 0.2 * Math.sin(now / 60 + a.x));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8;
    const ex = ax - Math.cos(sa) * 26 * sz, ey = ay - Math.sin(sa) * 16 * sz;
    ctx.drawImage(glowSprite(a.side === REP ? '#7fc8ff' : '#ffb060'), ex - er, ey - er, er * 2, er * 2); ctx.restore();
  }
}

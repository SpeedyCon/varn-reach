// ============================================================================
// 28_gfx_space.js — worlds and space: planets as lit globes (WebGL) with oceans that catch the sun, drifting
// clouds, a glowing atmosphere and city lights on the night side; a deeper starfield with nebulae; ship hulls
// with plating, stripes and engine glow; and on the planetary map, clouds, the day/night line and city lights.
// ============================================================================
const GLB = { gl: null, cv: null, prog: null, buf: null, loc: {}, ok: null, tex: {}, cache: new Map(), size: 0 };
const GLB_FS = `
precision highp float;
varying vec2 vP;
uniform sampler2D uCol, uNight, uCloud;
uniform float uRot, uCRot, uCloudAmt, uNightAmt;
uniform vec3 uSun, uAtm, uCloudTint;
const float PI = 3.14159265;
void main() {
  vec2 p = vP; float r = length(p);
  vec3 sun = normalize(uSun);
  if (r < 1.0) {
    float z = sqrt(1.0 - r * r); vec3 n = vec3(p.x, p.y, z);
    float lon = atan(n.x, n.z) + uRot, lat = asin(clamp(n.y, -1.0, 1.0));
    vec2 uv = vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
    vec4 c = texture2D(uCol, uv);
    float ndl = dot(n, sun), day = smoothstep(-0.12, 0.35, ndl), lit = max(ndl, 0.0);
    vec2 cuv = vec2(fract((atan(n.x, n.z) + uCRot) / (2.0 * PI) + 0.5), uv.y);
    float cl = texture2D(uCloud, cuv).r * uCloudAmt;
    float shadow = texture2D(uCloud, cuv + vec2(0.006, 0.004)).r * uCloudAmt;
    vec3 col = c.rgb * (0.05 + 0.95 * (0.25 + 0.75 * lit) * day) * (1.0 - 0.35 * shadow * day);
    vec3 h = normalize(sun + vec3(0.0, 0.0, 1.0));
    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, h), 0.0), 38.0) * texture2D(uCloud, uv).g * 0.65 * day;
    vec3 nl = texture2D(uNight, uv).rgb;
    col += nl * (1.0 - smoothstep(-0.25, 0.12, ndl)) * uNightAmt * 1.4;
    col = mix(col, uCloudTint * (0.08 + 0.92 * (0.3 + 0.7 * lit) * day), cl * 0.92);
    float fres = pow(1.0 - z, 2.6);
    col += uAtm * fres * (0.18 + 0.95 * smoothstep(-0.3, 0.6, ndl));
    col += vec3(1.0, 0.55, 0.25) * exp(-abs(ndl) * 9.0) * 0.12 * (1.0 - z * 0.4);
    float a = smoothstep(1.0, 0.985, r);
    gl_FragColor = vec4(col * a, a);
  } else {
    float hgl = clamp((1.13 - r) / 0.13, 0.0, 1.0);
    vec3 d = normalize(vec3(p, 0.0));
    float g = pow(hgl, 2.4) * (0.2 + 0.8 * smoothstep(-0.4, 0.7, dot(d, sun)));
    gl_FragColor = vec4(uAtm * g, g * 0.9);
  }
}`;
const GLB_VS = `attribute vec2 aP; varying vec2 vP; void main() { vP = aP * 1.13; gl_Position = vec4(aP, 0.0, 1.0); }`;
function glbInit() {
  if (GLB.ok !== null) return GLB.ok;
  try {
    const cv = mkCanvas(512, 512), gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return (GLB.ok = false);
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, GLB_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, GLB_FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    Object.assign(GLB, { gl, cv, prog: pr, buf });
    for (const n of ['uCol', 'uNight', 'uCloud', 'uRot', 'uCRot', 'uCloudAmt', 'uNightAmt', 'uSun', 'uAtm', 'uCloudTint']) GLB.loc[n] = gl.getUniformLocation(pr, n);
    GLB.loc.aP = gl.getAttribLocation(pr, 'aP');
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); GLB.ok = false; });
    return (GLB.ok = true);
  } catch (e) { console.warn('globe renderer unavailable', e); return (GLB.ok = false); }
}
function glTex(canvas) {
  const gl = GLB.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
// the textures for one world: its surface (from the planet map, with the seam blended and water marked for the
// sun's glint), its lights (cities at the campaign's sites, lava) and its clouds
const GLOBE_BIOME = { desert: { atm: [1.0, 0.72, 0.45], cloud: 0.32, tint: [1.0, 0.95, 0.88], night: 0.6 }, jungle: { atm: [0.42, 0.72, 1.0], cloud: 0.85, tint: [1, 1, 1], night: 0.7 }, industrial: { atm: [0.9, 0.62, 0.48], cloud: 0.6, tint: [0.78, 0.7, 0.62], night: 1.0 } };
function globeTextures(pid) {
  if (GLB.tex[pid]) return GLB.tex[pid];
  const src = PTEX['g_' + pid] || PTEX[pid];
  if (!src) return null;
  const W2 = 1024, H2 = 512, biome = planetBiome(pid);
  // surface: the map, its edges blended so the globe has no seam
  const col = mkCanvas(W2, H2), cx = col.getContext('2d');
  cx.drawImage(src, 0, 0, W2, H2);
  const img = cx.getImageData(0, 0, W2, H2), d = img.data, bw = Math.round(W2 * 0.08);
  for (let y = 0; y < H2; y++) for (let x = 0; x < bw; x++) {
    const f = 0.5 * (1 - x / bw), i = (y * W2 + x) * 4, j = (y * W2 + (W2 - 1 - x)) * 4;
    for (let k = 0; k < 3; k++) { const a = d[i + k], b = d[j + k]; d[i + k] = a * (1 - f) + b * f; d[j + k] = b * (1 - f) + a * f; }
  }
  // (canvas pixels keep full alpha: a transparent pixel loses its colour when uploaded; the water mask goes in the clouds' G)
  const wm = new Uint8Array(W2 * H2);
  for (let i = 0; i < W2 * H2; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; wm[i] = (b > r + 18 && b > g - 8) ? 255 : 0; d[i * 4 + 3] = 255; }
  // the poles: a touch of ice on cool worlds, haze on the rest
  for (let y = 0; y < H2; y++) { const pole = Math.max(0, 1 - Math.min(y, H2 - 1 - y) / (H2 * 0.09)); if (pole <= 0) continue; for (let x = 0; x < W2; x++) { const i = (y * W2 + x) * 4, c2 = biome === 'jungle' ? 235 : 210; for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - pole * 0.7) + c2 * pole * 0.7; wm[y * W2 + x] = 0; } }
  cx.putImageData(img, 0, 0);
  // night lights: the campaign's towns and works, and lava
  const night = mkCanvas(512, 256), nx = night.getContext('2d'); nx.fillStyle = '#000'; nx.fillRect(0, 0, 512, 256);
  nx.globalCompositeOperation = 'lighter';
  const R = mulberry32(hashStr(pid) % 9973 + 3);
  for (const n of Object.values(W.nodes)) {
    if (n.planetId !== pid) continue;
    const big = /city|spaceport|foundry|refinery|elevator|depot|fort|rail/.test(n.type || '') ? 1 : 0.45;
    const px = n.x / 1000 * 512, py = n.y / 500 * 256;
    for (let k = 0; k < 14 * big + 3; k++) { const a = R() * TAU, rr = R() * 9 * big + 1; nx.fillStyle = `rgba(255,${190 + R() * 40 | 0},${110 + R() * 60 | 0},${0.35 + R() * 0.5})`; nx.fillRect(px + Math.cos(a) * rr, py + Math.sin(a) * rr * 0.7, 1.2, 1.2); }
    const g = nx.createRadialGradient(px, py, 0, px, py, 10 * big + 3); g.addColorStop(0, 'rgba(255,200,120,0.5)'); g.addColorStop(1, 'rgba(255,200,120,0)'); nx.fillStyle = g; nx.fillRect(px - 14, py - 14, 28, 28);
  }
  if (biome === 'industrial') for (let k = 0; k < 900; k++) { nx.fillStyle = `rgba(255,${150 + R() * 80 | 0},90,${0.2 + R() * 0.5})`; nx.fillRect(R() * 512, 30 + R() * 196, 1, 1); }
  // clouds: seamless around the globe
  const cl = mkCanvas(512, 256), cc = cl.getContext('2d'), ci = cc.createImageData(512, 256), cd = ci.data, F = tileFbm(512, 6, hashStr(pid) % 777 + 11, 5);
  const cover = GLOBE_BIOME[biome] ? GLOBE_BIOME[biome].cloud : 0.5;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
    const lat = Math.abs(y - 128) / 128, band = Math.sin(y / 256 * Math.PI * 5) * 0.08;
    const v = F(x, y * 2) + band - (1 - cover) * 0.45 + 0.08, a = clamp((v - 0.02) * 3.2, 0, 1) * (1 - lat * 0.3), k = (y * 512 + x) * 4;
    cd[k] = a * 255; cd[k + 1] = wm[(y * 2) * W2 + x * 2]; cd[k + 2] = 0; cd[k + 3] = 255;
  }
  cc.putImageData(ci, 0, 0);
  const gl = GLB.gl;
  return (GLB.tex[pid] = { col: glTex(col), night: glTex(night), cloud: glTex(cl), biome });
}
// draw a world at (x, y) with radius R; falls back to the old painted sphere
function drawPlanetGfx(ctx, pid, x, y, R, biome, opt) {
  opt = opt || {};
  if (!GFX.on || !glbInit() || !W.planets[pid]) { ctx.drawImage(planetSphere(biome || planetBiome(pid)), x - R, y - R, R * 2, R * 2); return; }
  const T = globeTextures(pid);
  if (!T) { ctx.drawImage(planetSphere(biome || planetBiome(pid)), x - R, y - R, R * 2, R * 2); if (!PTEX[pid] && !PTEX.jobs[pid]) setTimeout(() => buildPlanetTexture(pid), 0); return; }
  const now = performance.now() / 1000, rot = (hashStr(pid) % 628) / 100 + now * (opt.spin || 0.02), crot = rot + now * 0.008;
  // small worlds are drawn into a cache now and then; big ones every frame
  const px = clamp(Math.ceil(R * 2.26 * (V.dpr || 1)), 32, 1024);
  if (R < 60) {
    const key = pid + ':' + Math.round(px / 8);
    let c = GLB.cache.get(key);
    if (!c || now - c.t > 0.5) { const img = renderGlobe(T, px, rot, crot, opt); if (!c) { c = { cv: mkCanvas(px, px), t: 0 }; GLB.cache.set(key, c); } const cx2 = c.cv.getContext('2d'); cx2.clearRect(0, 0, px, px); cx2.drawImage(img, 0, 0, px, px, 0, 0, px, px); c.t = now; }
    ctx.drawImage(c.cv, x - R * 1.13, y - R * 1.13, R * 2.26, R * 2.26);
    return;
  }
  const img = renderGlobe(T, px, rot, crot, opt);
  ctx.drawImage(img, 0, 0, px, px, x - R * 1.13, y - R * 1.13, R * 2.26, R * 2.26);
}
function renderGlobe(T, px, rot, crot, opt) {
  const gl = GLB.gl, cv = GLB.cv;
  if (cv.width < px || cv.height < px) { cv.width = cv.height = Math.max(px, 256); }
  gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.viewport(0, cv.height - px, px, px);       // (the top-left px×px of the canvas, as drawImage reads it)
  gl.useProgram(GLB.prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, GLB.buf); gl.enableVertexAttribArray(GLB.loc.aP); gl.vertexAttribPointer(GLB.loc.aP, 2, gl.FLOAT, false, 0, 0);
  const B = GLOBE_BIOME[T.biome] || GLOBE_BIOME.desert, L = GLB.loc;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.col); gl.uniform1i(L.uCol, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.night); gl.uniform1i(L.uNight, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.cloud); gl.uniform1i(L.uCloud, 2);
  gl.uniform1f(L.uRot, rot); gl.uniform1f(L.uCRot, crot); gl.uniform1f(L.uCloudAmt, B.cloud); gl.uniform1f(L.uNightAmt, B.night);
  const sun = opt.sun || [-0.72, 0.38, 0.58];
  gl.uniform3f(L.uSun, sun[0], sun[1], sun[2]); gl.uniform3f(L.uAtm, B.atm[0], B.atm[1], B.atm[2]); gl.uniform3f(L.uCloudTint, B.tint[0], B.tint[1], B.tint[2]);
  // (the canvas is drawn top-down: flip so +y is up)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return cv;
}

// ---- the starfield: three depths of stars and coloured nebulae, one seamless tile ----
function buildStarTile() {
  const S = 1024, c = mkCanvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
  const F = tileFbm(S, 4, 5151, 5), G = tileFbm(S, 8, 6262, 4), H = tileFbm(S, 3, 7373, 3);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const v = F(px, py), g = G(px, py), h = H(px, py), k = (py * S + px) * 4;
    const neb = clamp((v + 0.12) * 1.9, 0, 1) ** 2.2, dust = clamp(0.5 - Math.abs(g) * 4, 0, 1) * 0.35;
    const hue = clamp(h * 1.5 + 0.5, 0, 1);
    const r = 5 + neb * (40 + 50 * hue) - dust * 10, gg = 7 + neb * (22 + 30 * (1 - hue)) - dust * 8, b = 14 + neb * (70 - 20 * hue) - dust * 6;
    d[k] = clamp(r, 0, 255); d[k + 1] = clamp(gg, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const R = mulberry32(99);
  for (let i = 0; i < 2600; i++) {
    const b = R(), px = R() * S, py = R() * S, col = R() < 0.15 ? [255, 210, 170] : R() < 0.3 ? [180, 200, 255] : [235, 240, 255];
    x.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.25 + b * 0.7})`;
    const sz = b > 0.985 ? 2.2 : b > 0.93 ? 1.4 : 0.9; x.fillRect(px, py, sz, sz);
    if (b > 0.993) { const g = x.createRadialGradient(px, py, 0, px, py, 9); g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.5)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - 9, py - 9, 18, 18); x.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},0.35)`; x.lineWidth = 0.6; x.beginPath(); x.moveTo(px - 7, py); x.lineTo(px + 7, py); x.moveTo(px, py - 7); x.lineTo(px, py + 7); x.stroke(); }
  }
  return c;
}
function drawStarfieldGfx(ctx, par) {
  if (!SPACE.stars2) SPACE.stars2 = buildStarTile();
  const T = SPACE.stars2, now = performance.now() / 1000;
  const ox = (-(V.cam.star.x || 0) * par) % 1024, oy = (-(V.cam.star.y || 0) * par) % 1024;
  for (let x = ox - 1024; x < V.cw; x += 1024) for (let y = oy - 1024; y < V.ch; y += 1024) ctx.drawImage(T, x, y);
  // a nearer layer of sparse bright stars that drifts a little faster, twinkling
  if (!SPACE.near) { const R = mulberry32(4242); SPACE.near = []; for (let i = 0; i < 90; i++) SPACE.near.push({ x: R(), y: R(), b: R(), p: R() * TAU }); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const st of SPACE.near) {
    const x = ((st.x * V.cw - (V.cam.star.x || 0) * par * 1.8) % V.cw + V.cw) % V.cw, y = ((st.y * V.ch - (V.cam.star.y || 0) * par * 1.8) % V.ch + V.ch) % V.ch;
    const a = 0.35 + 0.35 * st.b + 0.25 * Math.sin(now * (1 + st.b * 2) + st.p), r = 1.5 + st.b * 2.5;
    ctx.globalAlpha = a; ctx.drawImage(glowSprite(st.b > 0.7 ? '#ffe0c0' : '#cfe0ff'), x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

// ---- ship hulls seen from above, facing right ----
function shipSprite(cls, side) {
  const key = 'ship' + cls + side; if (USPR.air[key]) return USPR.air[key];
  const L = 256, Hh = 128, c = mkCanvas(L, Hh), x = c.getContext('2d'), S = SHIP[cls] || {};
  x.translate(L / 2, Hh / 2);
  const rep = side === REP, hull = rep ? '#cdd2d7' : cls === 'lucrehulk' ? '#8c7c62' : cls === 'munificent' ? '#7f8892' : '#9a8a70';
  const hb = hexToRgb(hull), sh = k => rgbStr(hb[0] * k, hb[1] * k, hb[2] * k);
  const grad = (y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, sh(1.15)); g.addColorStop(0.5, sh(0.95)); g.addColorStop(1, sh(0.62)); return g; };
  const plating = (x0, x1, y0, y1, n) => { x.strokeStyle = 'rgba(0,0,0,0.16)'; x.lineWidth = 0.8; for (let k = 0; k < n; k++) { const px = x0 + (x1 - x0) * (k + 0.5) / n; x.beginPath(); x.moveTo(px, y0); x.lineTo(px, y1); x.stroke(); } };
  const L2 = L * 0.48;
  if (S.control) {                     // Lucrehulk: a ring with a core, open at the front
    x.fillStyle = grad(-58, 58); x.beginPath(); x.arc(-10, 0, 58, 0.5, TAU - 0.5); x.arc(-10, 0, 36, TAU - 0.58, 0.58, true); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; for (let k = 0; k < 18; k++) { const a = 0.6 + k / 18 * (TAU - 1.2); x.beginPath(); x.moveTo(-10 + Math.cos(a) * 37, Math.sin(a) * 37); x.lineTo(-10 + Math.cos(a) * 57, Math.sin(a) * 57); x.stroke(); }
    const g = x.createRadialGradient(-16, -6, 2, -10, 0, 20); g.addColorStop(0, sh(1.3)); g.addColorStop(1, sh(0.6)); x.fillStyle = g; x.beginPath(); x.arc(-10, 0, 20, 0, TAU); x.fill();
  } else if (rep && S.cls === 'capital') {     // Venator: a long arrowhead, the flight deck down the middle, two towers aft
    x.fillStyle = grad(-46, 46); x.beginPath(); x.moveTo(L2, 0); x.lineTo(-L2 * 0.9, -46); x.lineTo(-L2, -30); x.lineTo(-L2, 30); x.lineTo(-L2 * 0.9, 46); x.closePath(); x.fill();
    x.fillStyle = sh(0.7); x.beginPath(); x.moveTo(L2 * 0.82, 0); x.lineTo(-L2 * 0.4, -6); x.lineTo(-L2 * 0.4, 6); x.closePath(); x.fill();
    x.strokeStyle = '#a8362e'; x.lineWidth = 3; x.beginPath(); x.moveTo(L2 * 0.95, -1); x.lineTo(L2 * 0.2, -15); x.moveTo(L2 * 0.95, 1); x.lineTo(L2 * 0.2, 15); x.stroke();
    plating(-L2, L2 * 0.6, -36, 36, 14);
    for (const sy of [-12, 12]) { x.fillStyle = sh(1.2); x.fillRect(-L2 * 0.72, sy - 6, 24, 12); x.fillStyle = sh(0.5); x.fillRect(-L2 * 0.72 + 16, sy - 6, 8, 12); }
  } else if (rep && S.cls === 'transport') {   // Acclamator: a blunt wedge
    x.fillStyle = grad(-40, 40); x.beginPath(); x.moveTo(L2 * 0.85, 0); x.lineTo(-L2 * 0.5, -40); x.lineTo(-L2 * 0.9, -26); x.lineTo(-L2 * 0.9, 26); x.lineTo(-L2 * 0.5, 40); x.closePath(); x.fill();
    x.strokeStyle = '#a8362e'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(L2 * 0.6, 0); x.lineTo(-L2 * 0.3, 0); x.stroke();
    plating(-L2 * 0.9, L2 * 0.5, -28, 28, 9); x.fillStyle = sh(1.2); x.fillRect(-L2 * 0.6, -8, 22, 16);
  } else if (rep) {                            // Arquitens: slim with fins
    x.fillStyle = grad(-30, 30); x.beginPath(); x.moveTo(L2, 0); x.lineTo(L2 * 0.2, -12); x.lineTo(-L2 * 0.5, -30); x.lineTo(-L2, -12); x.lineTo(-L2, 12); x.lineTo(-L2 * 0.5, 30); x.lineTo(L2 * 0.2, 12); x.closePath(); x.fill();
    x.strokeStyle = '#a8362e'; x.lineWidth = 2; x.beginPath(); x.moveTo(L2 * 0.9, 0); x.lineTo(L2 * 0.1, 0); x.stroke(); plating(-L2, L2 * 0.5, -10, 10, 8);
  } else if (cls === 'munificent') {           // a long spine, a hammer bar forward, a bulb aft
    x.fillStyle = grad(-10, 10); x.fillRect(-L2 * 0.85, -10, L2 * 1.55, 20);
    x.fillStyle = grad(-52, 52); x.fillRect(L2 * 0.55, -52, 22, 104);
    const g = x.createRadialGradient(-L2 * 0.85 - 6, -8, 3, -L2 * 0.85, 0, 24); g.addColorStop(0, sh(1.25)); g.addColorStop(1, sh(0.55)); x.fillStyle = g; x.beginPath(); x.arc(-L2 * 0.85, 0, 24, 0, TAU); x.fill();
    plating(-L2 * 0.7, L2 * 0.5, -9, 9, 12);
    x.fillStyle = '#5a5246'; for (let k = 0; k < 5; k++) x.fillRect(L2 * 0.58, -46 + k * 22, 16, 6);
  } else {                                     // Recusant and others: a needle
    x.fillStyle = grad(-24, 24); x.beginPath(); x.moveTo(L2, 0); x.lineTo(-L2 * 0.6, -24); x.lineTo(-L2, -12); x.lineTo(-L2, 12); x.lineTo(-L2 * 0.6, 24); x.closePath(); x.fill();
    plating(-L2, L2 * 0.6, -14, 14, 12); x.fillStyle = sh(0.6); x.fillRect(-L2 * 0.2, -4, L2 * 0.9, 8);
  }
  return (USPR.air[key] = c);
}
function drawShipGfx(ctx, cls, side, x, y, sz, facing, o) {
  o = o || {};
  const S = SHIP[cls] || {}, spr = shipSprite(cls, side), L = sz;
  ctx.save(); ctx.translate(x, y); ctx.rotate(facing);
  if (o.sel) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, 0, L * 0.62, L * 0.4, 0, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = o.dead ? 0.55 : 1;
  ctx.drawImage(spr, -L / 2, -L / 4, L, L / 2);
  ctx.globalAlpha = 1;
  if (o.ion) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(performance.now() / 70); ctx.drawImage(glowSprite('#7fd4ff'), -L * 0.5, -L * 0.3, L, L * 0.6); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  if (!o.dead && !o.ion) {
    ctx.globalCompositeOperation = 'lighter';
    const col = side === REP ? '#8fd0ff' : '#ffb070', er = Math.max(3, L * (S.cls === 'capital' ? 0.09 : 0.07)) * (o.jump ? 2.4 : 1) * (0.9 + 0.1 * Math.sin(performance.now() / 90 + x));
    const ys = S.cls === 'capital' && !S.control ? [-0.12, 0, 0.12] : [0];
    for (const yy of ys) ctx.drawImage(glowSprite(col), -L * 0.5 - er, yy * L - er, er * 2, er * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

// ---- the planetary map: clouds drifting over it, the line between day and night, lights in the towns ----
function planetMapOverlay(ctx, P, ox, oy, s) {
  const w = 1000 * s, h = 500 * s, now = performance.now() / 1000, biome = P.biome || planetBiome(P.id);
  if (!SPACE.mapCloud) SPACE.mapCloud = {};
  let cl = SPACE.mapCloud[biome];
  if (!cl) {
    const cw = 512, chh = 256, c = mkCanvas(cw, chh), x = c.getContext('2d'), img = x.createImageData(cw, chh), d = img.data, F = tileFbm(cw, 5, 3131 + biome.length, 5);
    const cover = GLOBE_BIOME[biome] ? GLOBE_BIOME[biome].cloud : 0.5, tint = biome === 'industrial' ? [150, 130, 112] : [255, 255, 255];
    for (let y = 0; y < chh; y++) for (let xx = 0; xx < cw; xx++) { const v = F(xx, y * 2) - (1 - cover) * 0.42 + 0.06, a = clamp((v - 0.04) * 3, 0, 1), k = (y * cw + xx) * 4; d[k] = tint[0]; d[k + 1] = tint[1]; d[k + 2] = tint[2]; d[k + 3] = a * 200; }
    x.putImageData(img, 0, 0); cl = SPACE.mapCloud[biome] = c;
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(ox, oy, w, h); ctx.clip();
  // the night side: local time runs across the map (east is later)
  const H0 = hourOf(W.t), g = ctx.createLinearGradient(ox, 0, ox + w, 0);
  for (let k = 0; k <= 12; k++) { const f = k / 12, hr = (H0 + (f - 0.5) * 24 + 48) % 24, na = hr >= 21 || hr < 4 ? 1 : hr >= 19 ? (hr - 19) / 2 : hr < 6 ? (6 - hr) / 2 : 0; g.addColorStop(f, `rgba(6,12,36,${(na * 0.55).toFixed(3)})`); }
  ctx.fillStyle = g; ctx.fillRect(ox, oy, w, h);
  // lights in the towns where it's dark
  ctx.globalCompositeOperation = 'lighter';
  for (const n of Object.values(W.nodes)) {
    if (n.planetId !== P.id) continue;
    const f = n.x / 1000, hr = (H0 + (f - 0.5) * 24 + 48) % 24, na = hr >= 21 || hr < 4 ? 1 : hr >= 19 ? (hr - 19) / 2 : hr < 6 ? (6 - hr) / 2 : 0;
    if (na < 0.15) continue;
    const [sx, sy] = planetToScreen(n.x, n.y), r = (/city|spaceport|foundry|refinery/.test(n.type || '') ? 26 : 12) * Math.min(1.6, s);
    ctx.globalAlpha = na * 0.75; ctx.drawImage(glowSprite('#ffc070'), sx - r, sy - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  // cloud shadows, then the clouds, drifting east
  const drift = (now * 4) % 1000, cw = w, chh = h;
  for (const pass of [0, 1]) {
    ctx.globalAlpha = pass ? 0.6 : 0.16;
    if (!pass) ctx.globalCompositeOperation = 'multiply';
    for (const k of [-1, 0]) { const xx = ox + ((drift * s) % cw) + k * cw + (pass ? 0 : 10 * s), yy = oy + (pass ? 0 : 8 * s); ctx.drawImage(pass ? cl : tintedCloudShadow(cl, biome), xx, yy, cw, chh); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
  // a soft inner edge, as if seen through the atmosphere
  const e = ctx.createLinearGradient(0, oy, 0, oy + h); e.addColorStop(0, 'rgba(120,160,220,0.18)'); e.addColorStop(0.08, 'rgba(0,0,0,0)'); e.addColorStop(0.92, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(120,160,220,0.18)');
  ctx.fillStyle = e; ctx.fillRect(ox, oy, w, h);
  ctx.restore();
}
function tintedCloudShadow(cl, biome) {
  SPACE.mapShadow = SPACE.mapShadow || {};
  if (SPACE.mapShadow[biome]) return SPACE.mapShadow[biome];
  const c = mkCanvas(cl.width, cl.height), x = c.getContext('2d'); x.drawImage(cl, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#202838'; x.fillRect(0, 0, c.width, c.height);
  return (SPACE.mapShadow[biome] = c);
}

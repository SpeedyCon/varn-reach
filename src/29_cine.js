// ============================================================================
// 29_cine.js — the cinematic camera: a watch mode that finds the biggest action (strikes coming in, explosions,
// Jedi duels, tanks firing, the thickest firefight), glides there, holds the shot, cuts to a wide view now and
// then, and slows time for a moment when something big goes off. C toggles it; touching the camera ends it.
// ============================================================================
const CINE = { on: false, shot: null, shotT: 0, n: 0, last: null, slowUntil: 0, prevSpeed: 1, seenBoom: new WeakSet(), badge: null, pick: 0 };
function cineToggle() { if (CINE.on) cineStop('Cinematic camera off'); else cineStart(); }
function cineStart() {
  // it needs a battle to watch: the one in view, or the hottest one in this sector
  let hb = hotBattle();
  if (!hb) {
    const act = Object.values(W.battles).filter(b => b.status === 'active');
    if (!act.length) { toast('No battle to watch right now'); return; }
    act.sort((a, b) => (battleHeat(b) - battleHeat(a)));
    hb = act[0];
    gotoLevel(2, { battleId: hb.id });
  } else if (V.level === 0 || V.scene !== 'iso') gotoLevel(2, { battleId: hb.id });
  CINE.on = true; CINE.shot = null; CINE.shotT = 0; CINE.n = 0; CINE.last = null;
  if (UI.speed === 0) setSpeed(1);
  toast('Cinematic camera: C or a touch of the camera to stop');
  cineBadge(true);
}
function cineStop(msg) {
  if (!CINE.on) return;
  CINE.on = false; CINE.shot = null;
  if (CINE.slowUntil) { CINE.slowUntil = 0; if (UI.speed > 0 && UI.speed < 1) UI.speed = CINE.prevSpeed || 1; }
  cineBadge(false);
  if (msg) toast(msg);
}
function cineBadge(on) {
  if (!CINE.badge) { const b = document.createElement('div'); b.id = 'cinebadge'; b.innerHTML = '🎬 CINEMATIC <span>C to exit</span>'; document.body.appendChild(b); CINE.badge = b; }
  CINE.badge.style.display = on ? 'block' : 'none';
}
function battleHeat(b) { const t = b.tac; if (!t) return (b.losses ? b.losses.REP + b.losses.CIS : 0) * 0.01; return t.fx.bolts.length + t.fx.booms.length * 4 + t.air.length * 6; }
// where is the action? score 16×16-tile cells by what is happening in them (and what is about to)
function cineScore(tac) {
  const G = 16, nx = Math.ceil(MW / G), ny = Math.ceil(MH / G), S = new Float32Array(nx * ny), why = new Array(nx * ny);
  const add = (x, y, v, w) => { const i = clamp((y / G) | 0, 0, ny - 1) * nx + clamp((x / G) | 0, 0, nx - 1); S[i] += v; if (w && (!why[i] || v > why[i].v)) why[i] = { w, v }; };
  for (const b of tac.fx.bolts) add(b.x1, b.y1, b.heavy ? 1.5 : 0.5);
  for (const e of tac.fx.booms) add(e.x, e.y, e.kind === 'big' ? 12 : e.kind === 'med' ? 5 : e.kind === 'flame' ? 1.5 : 0.5, e.kind === 'big' ? 'boom' : null);
  for (const p of tac.pending) if (p.kind === 'orbital' || p.kind === 'bomb' || p.kind === 'shell') { const left = p.at - tac.t; if (left < 4) add(p.x, p.y, p.kind === 'orbital' ? 40 : 8, 'strike'); }
  for (const a of tac.air) if (a.mode === 'strike') add(a.tx, a.ty, 20, 'strike');
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE) continue;
    if (u.T.hero && u.tgt && u.tgt.st === ST_ALIVE && Math.hypot(u.tgt.x - u.x, u.tgt.y - u.y) < 4) add(u.x, u.y, u.tgt.T.hero ? 30 : 6, u.tgt.T.hero ? 'duel' : 'hero');
    if (u.T.veh && u.tgt && tac.t - (u.firedT || -9) < 2) add(u.x, u.y, 3, 'armor');
  }
  let best = -1, bs = 0;
  for (let i = 0; i < S.length; i++) if (S[i] > bs) { bs = S[i]; best = i; }
  if (best < 0) return null;
  // the centre of the action inside the cell: average of what scored there
  return { x: (best % nx + 0.5) * G, y: (((best / nx) | 0) + 0.5) * G, s: bs, why: why[best] ? why[best].w : 'fight', i: best };
}
function cineTick(dt) {
  if (!CINE.on) return;
  const hb = hotBattle();
  if (!hb || V.scene !== 'iso') { cineStop(); return; }
  const tac = hb.tac, c = V.cam.iso, now = performance.now() / 1000;
  // the player touched the camera: hand it back
  if (CINE.last && (Math.abs(c.x - CINE.last.x) > 2 || Math.abs(c.y - CINE.last.y) > 2 || Math.abs(c.ts - CINE.last.ts) > 0.02)) { cineStop('Cinematic camera off'); return; }
  // slow motion for a moment when something big goes off in frame
  if (CINE.slowUntil && now > CINE.slowUntil) { CINE.slowUntil = 0; if (UI.speed > 0 && UI.speed < 1) UI.speed = CINE.prevSpeed || 1; }
  for (const e of tac.fx.booms) {
    if (CINE.seenBoom.has(e)) continue; CINE.seenBoom.add(e);
    if (e.kind !== 'big' || e.r < 2.6 || CINE.slowUntil || UI.speed <= 0) continue;
    const [sx, sy] = isoToScreen(e.x, e.y, 0);
    if (sx > V.cw * 0.2 && sx < V.cw * 0.8 && sy > V.ch * 0.2 && sy < V.ch * 0.8) { CINE.prevSpeed = UI.speed; UI.speed = 0.3; CINE.slowUntil = now + 1.8; }
  }
  // choose the next shot every few seconds (sooner if something better turns up)
  CINE.pick -= dt;
  if (CINE.pick <= 0) {
    CINE.pick = 0.5;
    const sc = cineScore(tac), held = now - CINE.shotT;
    const better = sc && (!CINE.shot || (sc.i !== CINE.shot.i && (held > 6.5 || (sc.why === 'strike' || sc.why === 'duel') && held > 2.5 && sc.s > CINE.shot.s0 * 1.2)));
    if (!CINE.shot || better || held > 11) {
      CINE.n++;
      const wide = CINE.n % 4 === 0 || !sc;
      if (wide) { const fx = sc ? sc.x : MW / 2, fy = sc ? sc.y : MH / 2; CINE.shot = { x: fx, y: fy, s: 0.85, i: -1, s0: 0, why: 'wide' }; }
      else CINE.shot = { x: sc.x, y: sc.y, s: sc.why === 'duel' || sc.why === 'hero' ? 2.6 : sc.why === 'strike' ? 1.3 : sc.why === 'boom' ? 1.6 : 1.9, i: sc.i, s0: sc.s, why: sc.why };
      CINE.shotT = now;
    }
  }
  // glide: ease toward the shot, with a slow drift so a held shot still breathes
  const S = CINE.shot; if (!S) return;
  const drift = Math.sin(now * 0.25) * 6, z = groundH(tac.map, clamp(S.x, 0, MW - 1), clamp(S.y, 0, MH - 1));
  const tx = (S.x - S.y) * 16 + drift, ty = (S.x + S.y) * 8 - z * ISO_E + Math.cos(now * 0.21) * 3;
  const f = 1 - Math.pow(0.25, dt);
  c.x += (tx - c.x) * f; c.y += (ty - c.y) * f;
  c.ts += (S.s - c.ts) * (1 - Math.pow(0.35, dt));
  V.zoomAnchor = null;
  CINE.last = { x: c.x, y: c.y, ts: c.ts };
}

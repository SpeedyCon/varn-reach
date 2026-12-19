// ============================================================================
//  32_photo.js — photo mode and highlight replays.
//   · Photo mode (P): the battle freezes, the panels go away, the camera is free (fly anywhere, any zoom, every
//     unit drawn in full), with film bars, a few looks, and a button that saves the picture as a PNG.
//   · Highlights: the best moments of the battle you watched (04_replay.js records them), played back with the
//     battle's own renderer: a reel to watch after the fight, or any time from the photo bar.
// ============================================================================
const PHOTO = { on: false, bars: true, look: 'none', omni: false, prevSpeed: 1, hideBar: false };
const LOOKS = { none: ['Natural', ''], warm: ['Warm', 'sepia(0.35) saturate(1.25) contrast(1.05)'], cold: ['Holofilm', 'saturate(0.55) hue-rotate(185deg) brightness(1.05) contrast(1.1)'], mono: ['Black and white', 'grayscale(1) contrast(1.2)'], vivid: ['Vivid', 'saturate(1.45) contrast(1.12)'], night: ['Dusk', 'brightness(0.8) saturate(0.85) hue-rotate(-10deg) contrast(1.15)'] };
const REPLAY = { on: false, clip: null, i: 0, t: 0, speed: 1, playing: true, b: null, tac: null, keepTac: null, keepHot: null, pu: new Map(), prevSpeed: 1, ended: false };
function cleanView() { return PHOTO.on || REPLAY.on; }
function setClean(on) {
  V.clean = on; document.body.classList.toggle('clean', on);
  const cv = document.getElementById('cv'); if (cv) cv.style.filter = on && PHOTO.on ? LOOKS[PHOTO.look][1] : '';
}
// ---- photo mode ----
function togglePhoto() { if (PHOTO.on) photoOff(); else photoOn(); }
function photoOn() {
  if (V.scene !== 'iso' || !hotBattle() || REPLAY.on) { toast('Photo mode works on a battlefield'); return; }
  PHOTO.on = true; PHOTO.prevSpeed = UI.speed; setSpeed(0); V.mode = null;
  PHOTO.cam = { s: V.cam.iso.ts, x: V.cam.iso.x, y: V.cam.iso.y };
  setClean(true); photoBar();
}
function photoOff() {
  PHOTO.on = false; setClean(false);
  const el = document.getElementById('photobar'); if (el) el.remove();
  if (V.level === 0 || PL.lvl === 0) { /* (the soldier's camera takes over again) */ }
  setSpeed(PHOTO.prevSpeed || 0); uiDirty();
}
function photoBar() {
  let el = document.getElementById('photobar');
  if (!PHOTO.on || PHOTO.hideBar) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'photobar'; document.body.appendChild(el); }
  const n = REEL.clips.length;
  el.innerHTML = `<b>PHOTO MODE</b>
    <span class="pg">${Object.entries(LOOKS).map(([k, [nm]]) => `<button class="act ${PHOTO.look === k ? 'on' : ''}" data-act="ph-look" data-v="${k}">${nm}</button>`).join('')}</span>
    <button class="act ${PHOTO.bars ? 'on' : ''}" data-act="ph-bars">Film bars</button>
    <button class="act ${PHOTO.omni ? 'on' : ''}" data-act="ph-omni" title="Show both sides, no fog of war">Everything</button>
    <button class="act on" data-act="ph-save" title="Save this picture as a PNG">Save picture</button>
    <button class="act" data-act="ph-reel" ${n ? '' : 'disabled'} title="${n ? 'Watch the best moments of this battle' : 'Nothing worth a replay yet: big moments (a tank destroyed, a hero falling, a dozen caught in one blast) are kept as they happen'}">Highlights${n ? ' (' + n + ')' : ''}</button>
    <button class="act" data-act="ph-hide" title="Hide this bar (H brings it back)">Hide bar</button>
    <button class="act" data-act="ph-close">Done (P)</button>
    <span class="small">Wheel to zoom · drag (right button) or WASD to move · H hides this bar</span>`;
}
function photoAct(a, d) {
  if (a === 'ph-look') { PHOTO.look = d.v; setClean(true); }
  else if (a === 'ph-bars') PHOTO.bars = !PHOTO.bars;
  else if (a === 'ph-omni') PHOTO.omni = !PHOTO.omni;
  else if (a === 'ph-save') { photoSave(); return; }
  else if (a === 'ph-hide') PHOTO.hideBar = true;
  else if (a === 'ph-close') { photoOff(); return; }
  else if (a === 'ph-reel') { photoOff(); openReel(0); return; }
  photoBar();
}
// the picture as it looks: the canvas through the chosen look, with the film bars
async function photoSave() {
  const cv = document.getElementById('cv'); if (!cv) return;
  const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
  const x = o.getContext('2d');
  x.filter = LOOKS[PHOTO.look][1] || 'none'; x.drawImage(cv, 0, 0); x.filter = 'none';
  if (PHOTO.bars) { const h = Math.round(o.height * 0.09); x.fillStyle = '#000'; x.fillRect(0, 0, o.width, h); x.fillRect(0, o.height - h, o.width, h); }
  x.font = `600 ${Math.round(o.height * 0.018)}px ${FONT_C}`; x.fillStyle = 'rgba(255,255,255,0.55)'; x.textAlign = 'right'; x.textBaseline = 'bottom';
  const hb = hotBattle(); x.fillText(`VARN REACH · ${hb ? hb.name : ''} · ${fmtDate(W.t)}`, o.width - 14, o.height - 10);
  const blob = await new Promise(r => o.toBlob(r, 'image/png'));
  if (!blob) { toast('Could not make the picture', 'bad'); return; }
  const name = `varn-reach-${(hb ? hb.name : 'battle').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now() % 100000}.png`;
  if (typeof SAVE_DL !== 'undefined' && SAVE_DL) {
    try { await SAVE_DL.save({ filename: name, data: blob }); toast('Picture saved'); }
    catch (e) { if (!e || e.code !== 'declined') toast('The picture could not be saved here', 'bad'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast('Picture saved');
}
// film bars over the picture while in photo mode (and always in a replay)
function drawCleanOverlay(ctx) {
  if (!cleanView()) return;
  if ((PHOTO.on && PHOTO.bars) || REPLAY.on) { const h = Math.round(V.ch * 0.09); ctx.save(); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, V.cw, h); ctx.fillRect(0, V.ch - h, V.cw, h); ctx.restore(); }
  if (REPLAY.on && REPLAY.clip) {
    ctx.save(); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    const h = Math.round(V.ch * 0.09), C = REPLAY.clip, f = clamp((REPLAY.t - C.snaps[0].t) / (C.snaps[C.snaps.length - 1].t - C.snaps[0].t), 0, 1);
    textOutlined(ctx, 'REPLAY', 70, h / 2 + 2, { font: `800 18px ${FONT_C}`, color: '#ff5a4a' });
    if (Math.floor(performance.now() / 600) % 2) { ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.arc(22, h / 2, 6, 0, TAU); ctx.fill(); }
    textOutlined(ctx, C.label, V.cw / 2, h / 2 + 2, { font: `700 18px ${FONT_C}`, color: '#f3e7cf' });
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, h - 3, V.cw, 3); ctx.fillStyle = '#ffd36b'; ctx.fillRect(0, h - 3, V.cw * f, 3);
    ctx.restore();
  }
}
// ---- highlight replays ----
function openReel(i) {
  if (!REEL.clips.length) { toast('No highlights yet'); return; }
  const b = W.battles[REEL.bid]; if (!b || !(b.mapCache || b.tac)) { toast('That battle can no longer be shown'); return; }
  if (!REPLAY.on) {
    REPLAY.prevSpeed = UI.speed; setSpeed(0);
    REPLAY.keepTac = b.tac; REPLAY.keepHot = W.hotBattleId; REPLAY.keepScene = V.scene; REPLAY.keepLevel = V.level; REPLAY.keepBattle = V.battleId;
    REPLAY.keepCam = { x: V.cam.iso.x, y: V.cam.iso.y, s: V.cam.iso.s, ts: V.cam.iso.ts };
    const map = b.tac ? b.tac.map : b.mapCache, T = mkTac(b, map);
    if (b.tac) T.objs = b.tac.objs;
    else for (const o of b.objectives) { const p = map.obj.find(q => q.id === o.id); if (p) T.objs.push({ id: o.id, name: o.name, lane: o.lane, kind: o.kind, x: p.x + 0.5, y: p.y + 0.5, owner: o.owner, prog: o.owner === REP ? 1 : -1, ref: o }); }
    T.mortars = []; T.parked = []; T.charges = []; T.flares = []; T.wreck = b.tac ? b.tac.wreck : null; T.replay = true;
    for (let k = 0; k < MN; k++) { T.vis.REP[k] = 2; T.vis.CIS[k] = 2; }
    REPLAY.b = b; REPLAY.tac = T; REPLAY.on = true;
    b.tac = T; W.hotBattleId = b.id; V.battleId = b.id;
    if (V.scene !== 'iso') { V.scene = 'iso'; }
    setClean(true);
  }
  replayClip(i);
  reelBar();
}
function replayClip(i) {
  REPLAY.i = (i + REEL.clips.length) % REEL.clips.length; REPLAY.clip = REEL.clips[REPLAY.i];
  REPLAY.t = REPLAY.clip.snaps[0].t; REPLAY.playing = true; REPLAY.ended = false; REPLAY.pu.clear();
  REPLAY.tac.fx.bolts = []; REPLAY.tac.fx.booms = []; REPLAY.tac.fx.smoke = [];
  if (typeof GFX !== 'undefined' && GFX.parts) GFX.parts.length = 0;
  const C = REPLAY.clip, c = V.cam.iso;
  c.x = (C.x - C.y) * 16 + 30; c.y = (C.x + C.y) * 8 - 20; c.s = c.ts = 1.55; V.zoomAnchor = null;
  REPLAY.drift = { x: -0.9, y: 0.25 };
}
function closeReel() {
  if (!REPLAY.on) return;
  const b = REPLAY.b;
  b.tac = REPLAY.keepTac; W.hotBattleId = REPLAY.keepHot; V.battleId = REPLAY.keepBattle;
  REPLAY.on = false; REPLAY.clip = null; REPLAY.pu.clear(); REPLAY.tac = null;
  if (typeof GFX !== 'undefined' && GFX.parts) GFX.parts.length = 0;
  Object.assign(V.cam.iso, REPLAY.keepCam || {});
  if (!b.tac && REPLAY.keepScene === 'iso') gotoLevel(4, {});
  setClean(false);
  const el = document.getElementById('reelbar'); if (el) el.remove();
  setSpeed(REPLAY.prevSpeed || 0); uiDirty();
}
function reelBar() {
  let el = document.getElementById('reelbar');
  if (!REPLAY.on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'reelbar'; document.body.appendChild(el); }
  el.innerHTML = `<b>${esc(REEL.name)} — highlights</b><span class="rl">${REEL.clips.map((c, i) => `<button class="act ${i === REPLAY.i ? 'on' : ''}" data-act="rp-clip" data-i="${i}" title="${esc(c.label)}">${i + 1}. ${esc(c.label.length > 34 ? c.label.slice(0, 32) + '…' : c.label)}</button>`).join('')}</span>
    <span class="rc"><button class="act" data-act="rp-prev">◀◀</button><button class="act" data-act="rp-play">${REPLAY.playing && !REPLAY.ended ? '❚❚' : '▶'}</button><button class="act" data-act="rp-next">▶▶</button>
    <button class="act ${REPLAY.speed < 1 ? 'on' : ''}" data-act="rp-slow" title="Slow motion">½×</button><button class="act on" data-act="rp-close">Close (Esc)</button></span>`;
}
function replayAct(a, d) {
  if (a === 'rp-clip') replayClip(+d.i);
  else if (a === 'rp-prev') replayClip(REPLAY.i - 1);
  else if (a === 'rp-next') replayClip(REPLAY.i + 1);
  else if (a === 'rp-play') { if (REPLAY.ended) replayClip(REPLAY.i); else REPLAY.playing = !REPLAY.playing; }
  else if (a === 'rp-slow') REPLAY.speed = REPLAY.speed < 1 ? 1 : 0.5;
  else if (a === 'rp-close') { closeReel(); return; }
  reelBar();
}
// one frame of the replay: the units where the recording had them (in between two snapshots, smoothly), the blasts
// and bolts that were in the air, the smoke, the flares, a falling ship, the creature
function replayFrame(dt) {
  if (!REPLAY.on || !REPLAY.clip) return;
  const C = REPLAY.clip, S = C.snaps, T = REPLAY.tac;
  if (REPLAY.playing && !REPLAY.ended) {
    REPLAY.t += Math.min(0.1, dt) * REPLAY.speed;
    if (REPLAY.t >= S[S.length - 1].t) { REPLAY.t = S[S.length - 1].t; REPLAY.ended = true; reelBar(); }
    const c = V.cam.iso; c.x += REPLAY.drift.x * dt * 8; c.y += REPLAY.drift.y * dt * 8;
  }
  let i = 0; while (i < S.length - 2 && S[i + 1].t <= REPLAY.t) i++;
  const A = S[i], B = S[i + 1] || A, f = B.t > A.t ? clamp((REPLAY.t - A.t) / (B.t - A.t), 0, 1) : 0;
  T.t = REPLAY.t;
  // units
  const nb = new Map(); for (let j = 0; j < B.u.length; j += 7) nb.set(B.u[j], j);
  const live = [], seen = new Set();
  for (let j = 0; j < A.u.length; j += 7) {
    const id = A.u[j], k = REC_K[A.u[j + 1]], side = A.u[j + 2] ? CIS : REP, jb = nb.get(id);
    let x = A.u[j + 3], y = A.u[j + 4]; const st = jb !== undefined && f > 0.5 ? B.u[jb + 5] : A.u[j + 5], hp = A.u[j + 6];
    if (jb !== undefined) { x += (B.u[jb + 3] - x) * f; y += (B.u[jb + 4] - y) * f; }
    let u = REPLAY.pu.get(id);
    if (!u || u.k !== k) { u = replayUnit(id, k, side); REPLAY.pu.set(id, u); u.x = u.px = x; u.y = u.py = y; }
    u.mv = Math.abs(x - u.x) + Math.abs(y - u.y) > 0.002 ? 1 : 0; u.px = x; u.py = y; u.x = x; u.y = y;
    u.st = st; u.hp = hp * u.maxHp; if (st !== ST_ALIVE && !u.deadT) u.deadT = T.t;
    live.push(u); seen.add(id);
  }
  T.units = live;
  // effects: what went off in the last two seconds of the recording
  const booms = [], bolts = [];
  for (let k = i; k >= 0 && S[k].t > REPLAY.t - 2.2; k--) { for (const b of S[k].booms) if (b.t0 <= REPLAY.t && REPLAY.t - b.t0 < b.dur) booms.push(b); for (const b of S[k].bolts) if (b.t0 <= REPLAY.t && REPLAY.t - b.t0 < b.dur + 0.05) bolts.push(b); }
  if (B !== A) { for (const b of B.booms) if (b.t0 <= REPLAY.t && REPLAY.t - b.t0 < b.dur) booms.push(b); for (const b of B.bolts) if (b.t0 <= REPLAY.t && REPLAY.t - b.t0 < b.dur + 0.05) bolts.push(b); }
  T.fx.booms = booms; T.fx.bolts = bolts; T.fx.smoke = A.smoke; T.flares = A.flares;
  T.crash = A.crash && REPLAY.t < A.crash.t1 ? A.crash : null;
  // the creature, if it was there
  if (A.beast) {
    let Bst = T.beast; const q = A.beast;
    if (!Bst) { Bst = T.beast = replayUnit(-77, 'beast', 'BEAST'); Bst.task = { kind: q.kind, head: q.head, step: 0, swingT: -9, roared: -9 }; }
    Bst.px = Bst.x; Bst.py = Bst.y; Bst.x = q.x; Bst.y = q.y; Bst.hp = q.hp; Bst.maxHp = q.maxHp; Bst.st = q.st; Bst.deadT = q.deadT;
    Object.assign(Bst.task, { kind: q.kind, head: q.head, step: q.step, swingT: q.swingT, roared: q.roared });
  } else T.beast = null;
}
// a stand-in for a unit, with everything the renderer looks at
function replayUnit(id, k, side) {
  const T = UT[k] || UT.clone;
  return { id, k, T, side, g: null, ft: 0, x: 0, y: 0, px: 0, py: 0, hp: T.hp, maxHp: T.hp, sh: T.shield || 0, st: ST_ALIVE, sup: 0, mor: 80, sig: 1, cov: 0, mv: 0, brk: 0, dep: 0, nm: '',
    vet: 0, pc: false, deadT: 0, hitT: -99, shT: 0, aura: 0, guard: false, firedT: -99, inSmoke: false, stunUntil: 0, dodge: null, stam: -1, swingT: -9, deflT: -9, pushT: -99, ammo: 1,
    vetRec: null, hid: 0, markT: -99, markSide: '', downT: 0, task: null, jump: null, focus: 0, dug: false, mort: T.mortar ? { mq: [], adj: null, manned: false, aim: side === REP ? -2.3 : 0.8 } : null, trait: '', disg: false, cd: 0, cd2: 0, tgt: null, replay: true };
}

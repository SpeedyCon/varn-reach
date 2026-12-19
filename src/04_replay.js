// ============================================================================
//  04_replay.js — the battle remembers its last minute (where everyone stood, every few frames, and the blasts and
//  bolts), and notices the moments worth seeing again: a tank brewing up, a hero falling, a dozen droids caught in
//  one blast, a starship coming down. A few seconds either side of each such moment become a clip; the best six of
//  the battle make its highlight reel (kept for the last battle watched only, and never in a save).
// ============================================================================
const REEL = { bid: null, name: '', clips: [] };
const REC = { every: 0.25, keep: 40, before: 8, after: 6, boltsPer: 90 };
const REC_K = Object.keys(UT), REC_KI = Object.fromEntries(REC_K.map((k, i) => [k, i]));
// a moment: merged with one just before it nearby (the second tank in a burning column adds to the first)
function highlight(tac, x, y, score, label) {
  const H = tac.hl || (tac.hl = []);
  const near = H.find(h => !h.done && tac.t - h.t < 5 && Math.hypot(h.x - x, h.y - y) < 18);
  if (near) { near.score += score * 0.6; if (score > near.top) { near.top = score; near.label = label; near.x = x; near.y = y; } return; }
  H.push({ t: tac.t, x, y, score, top: score, label, done: false });
  if (H.length > 80) H.splice(0, H.length - 80);
}
// a few times a second: where everyone is, and what went off since last time
function recTick(tac) {
  const R = tac.rec || (tac.rec = { snaps: [], lastT: -1 });
  const us = tac.units, a = new Float32Array(us.length * 7);
  let j = 0;
  for (const u of us) {
    if (u.st === ST_GONE || (u.st !== ST_ALIVE && tac.t - (u.deadT || 0) > 8)) continue;
    a[j++] = u.id; a[j++] = REC_KI[u.k]; a[j++] = u.side === REP ? 0 : 1; a[j++] = u.x; a[j++] = u.y; a[j++] = u.st; a[j++] = u.hp / (u.maxHp || 1);
  }
  const t0 = R.lastT;
  let bolts = tac.fx.bolts.filter(b => b.t0 > t0);
  if (bolts.length > REC.boltsPer) bolts = bolts.filter((b, i) => b.lob || b.heavy || i % Math.ceil(bolts.length / REC.boltsPer) === 0);
  const B = tac.beast;
  R.snaps.push({
    t: tac.t, u: a.slice(0, j),
    booms: tac.fx.booms.filter(b => b.t0 > t0).map(b => ({ x: b.x, y: b.y, r: b.r, t0: b.t0, dur: b.dur, kind: b.kind })),
    bolts: bolts.map(b => ({ x0: b.x0, y0: b.y0, z0: b.z0, x1: b.x1, y1: b.y1, z1: b.z1, t0: b.t0, dur: b.dur, side: b.side, heavy: b.heavy, hit: b.hit, w: b.w, k: b.k, lob: b.lob, arc: b.arc, mortar: b.mortar, aa: b.aa })),
    smoke: tac.fx.smoke.map(s => Object.assign({}, s)),
    flares: (tac.flares || []).map(f => Object.assign({}, f)),
    crash: tac.crash && !tac.crash.hit ? Object.assign({}, tac.crash) : null,
    beast: B ? { x: B.x, y: B.y, hp: B.hp, maxHp: B.maxHp, st: B.st, deadT: B.deadT, head: B.task.head, step: B.task.step, swingT: B.task.swingT, roared: B.task.roared, kind: B.task.kind } : null,
  });
  R.lastT = tac.t;
  while (R.snaps.length && tac.t - R.snaps[0].t > REC.keep) R.snaps.shift();
  // moments whose "after" has now been recorded become clips
  if (tac.hl) for (const h of tac.hl) if (!h.done && tac.t >= h.t + REC.after) { h.done = true; reelAdd(tac, h); }
}
function reelAdd(tac, h) {
  const snaps = tac.rec.snaps.filter(s => s.t >= h.t - REC.before && s.t <= h.t + REC.after);
  if (snaps.length < 10 || h.score < 3) return;
  if (REEL.bid !== tac.b.id) { REEL.bid = tac.b.id; REEL.name = tac.b.name; REEL.clips = []; }
  REEL.clips.push({ t: h.t, x: h.x, y: h.y, score: h.score, label: h.label, snaps, at: W.t });
  REEL.clips.sort((a, b) => b.score - a.score);
  if (REEL.clips.length > 6) REEL.clips.length = 6;
}

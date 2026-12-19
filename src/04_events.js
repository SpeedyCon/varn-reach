// ============================================================================
//  04_events.js — surprises in a watched battle (at most one a battle, about one battle in three):
//   · a starship, burning, falls out of orbit onto the field: a huge blast, a wreck that is cover for the rest
//     of the fight, fires, and a few survivors who crawl out and join their side;
//   · a storm rolls in without warning (the world's own kind: sand, monsoon or ash);
//   · a giant native creature wanders in and attacks whatever is closest, clone or droid. Both sides shoot it.
// ============================================================================
const SURPRISE = { chance: 0.35, kinds: ['crash', 'storm', 'beast'] };
const OB_HULL = 14;
OBP[OB_HULL] = { h: 2.1, cov: 0.6, pass: 0, los: 1, col: '#5a5652' };
const WRECK_SHIPS = { REP: ['the frigate Valor\'s Edge', 'the cruiser Steadfast Dawn', 'the gunship tender Kessan', 'the frigate Bright Lance'], CIS: ['the frigate Iron Verdict', 'the destroyer Hollow Crown', 'the cruiser Mandate of Ash', 'the frigate Grim Tally'] };
const BEASTS = {
  desert: { name: 'dune ravager', col: [178, 132, 86], belly: [214, 186, 140], crest: '#6e3f22', eye: '#ffcf5a' },
  jungle: { name: 'mire titan', col: [84, 104, 70], belly: [140, 150, 104], crest: '#2f3d24', eye: '#d8ff6a' },
  industrial: { name: 'slag crawler', col: [76, 68, 66], belly: [120, 104, 96], crest: '#ff6a2a', eye: '#ffb04a', glow: true },
};
UT.beast = { side: null, name: 'Giant creature', short: 'BEAST', hp: 12000, armor: 'M', spd: 1.25, sight: 24, veh: 1, size: 3.4, beast: 1 };

// a battle's surprise is decided when it is first watched
function surpriseInit(tac) {
  const b = tac.b;
  if (b.surprise === undefined) b.surprise = rand() < SURPRISE.chance ? { kind: pick(SURPRISE.kinds), at: 70 + rand() * 170, done: false } : null;
  tac.crash = null; tac.wreck = null; tac.beast = null; tac.beastBody = null;
}
// for testing and for the curious: start one now
function forceSurprise(kind, inT) { const hb = typeof hotBattle === 'function' ? hotBattle() : null, tac = hb && hb.tac; if (!tac) return false; hb.surprise = { kind, at: tac.t + (inT || 0), done: false }; return true; }
function surpriseTick(tac, dt) {
  const S = tac.b.surprise;
  if (S && !S.done && tac.t >= S.at) {
    S.done = true;
    if (S.kind === 'storm' && weatherNow(tac.b.planetId)) S.kind = rand() < 0.5 ? 'crash' : 'beast';   // (already stormy: something else)
    if (S.kind === 'crash') startCrash(tac); else if (S.kind === 'storm') startStorm(tac); else startBeast(tac);
  }
  if (tac.crash && tac.t >= tac.crash.t1 && !tac.crash.hit) crashImpact(tac, tac.crash);
  if (tac.crash && tac.crash.hit && tac.t > tac.crash.t1 + 2) tac.crash = null;
  if (tac.wreck) wreckTick(tac);
  if (tac.beast) beastTick(tac, dt);
}
function surpriseNews(tac, txt, kind) {
  for (const s of SIDES) logEvent(s, 3, `${tac.b.name}: ${txt}`, { ceil: 8, kind: kind || 'major' });
  if (typeof toast === 'function' && typeof hotBattle === 'function' && hotBattle() === tac.b && (PL.observer || PL.lvl <= 4)) toast('⚠ ' + txt.charAt(0).toUpperCase() + txt.slice(1));
}

// ---- a starship falls ----------------------------------------------------------------------------
function startCrash(tac) {
  const b = tac.b, side = rand() < 0.5 ? REP : CIS;
  // somewhere near the fighting, off the objectives
  let x = 96, y = 96;
  for (let k = 0; k < 30; k++) {
    const lane = (rand() * 3) | 0; x = clamp(laneCX(lane) + rrange(-16, 16), 14, MW - 15); y = clamp(uToY(b.lanes[lane].p) + rrange(-10, 10), 14, MH - 15);
    if (!tac.objs.some(o => Math.hypot(o.x - x, o.y - y) < 12)) break;
  }
  const ang = rand() * TAU;
  tac.crash = { x, y, ang, side, t0: tac.t, t1: tac.t + 7, hit: false, name: pick(WRECK_SHIPS[side]) };
  surpriseNews(tac, `${tac.crash.name}, burning, is falling out of orbit — right onto the battlefield!`);
}
function crashImpact(tac, C) {
  C.hit = true;
  const map = tac.map, ca = Math.cos(C.ang), sa = Math.sin(C.ang), L = 7.5;
  // the ship ploughs in: blasts along its track, the biggest where it stops
  for (let k = 0; k < 5; k++) { const f = -1.2 + k * 0.55; tac.pending.push({ at: tac.t + k * 0.12, kind: 'crashBlast', side: null, x: C.x + ca * L * f, y: C.y + sa * L * f }); }
  explode(tac, C.x, C.y, 7.5, 460, 1, null, null, null, { atDmg: 1800 });
  for (let k = 0; k < 10; k++) addCrater(tac, C.x + gauss() * 4, C.y + gauss() * 4);
  flattenArea(tac, C.x, C.y, 7, true);
  // the wreck: the hull where it came to rest, torn plating strewn around it
  const x0 = C.x - ca * L, y0 = C.y - sa * L, x1 = C.x + ca * L, y1 = C.y + sa * L, fires = [];
  const near = (px, py) => { const dx = x1 - x0, dy = y1 - y0, t = clamp(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)); };
  const R = L + 5;
  for (let yy = Math.max(1, (C.y - R) | 0); yy <= Math.min(MH - 2, (C.y + R) | 0); yy++) for (let xx = Math.max(1, (C.x - R) | 0); xx <= Math.min(MW - 2, (C.x + R) | 0); xx++) {
    const i = tIdx(xx, yy), d = near(xx + 0.5, yy + 0.5);
    if (d > 4.6 || isLiquid(map.terr[i])) continue;
    if (tac.objs.some(o => Math.hypot(o.x - xx - 0.5, o.y - yy - 0.5) < 3)) continue;
    if (map.terr[i] !== T_FORD) map.terr[i] = T_RUBBLE;
    if (d < 1.35) { map.ob[i] = OB_HULL; if (rand() < 0.22) fires.push({ x: xx + 0.5, y: yy + 0.5 }); }
    else if (d < 3.8 && rand() < 0.3) map.ob[i] = OB_SCRAP;
    else map.scov[i] = Math.max(map.scov[i], 0.2);
  }
  recomputeMap(map);
  mapChanged(map, C.x - R - 1, C.y - R - 1, C.x + R + 1, C.y + R + 1);
  tac.flow.clear();
  for (const tg of tac.groups.values()) for (const o of tg.ftOrd) if (o) o.flow = null;
  for (const u of tac.units) u.nav = null;   // (paths found before the ground changed)
  // anyone left standing where the wreck now is gets out of the way; everyone near it is shaken
  for (const u of tac.units) {
    if (u.st !== ST_ALIVE || u.T.struct) continue;
    const d = Math.hypot(u.x - C.x, u.y - C.y);
    if (!map.pass[tIdx(u.x | 0, u.y | 0)]) { const p = findOpenTile(map, u.x, u.y); u.x = u.px = u.tx = p[0]; u.y = u.py = u.ty = p[1]; }
    if (d < 22 && u.T.inf) { u.mor -= 14; supUnit(u, 0.7, null, true); }
  }
  tac.wreck = { x: C.x, y: C.y, ang: C.ang, side: C.side, name: C.name, t0: tac.t, fires: fires.slice(0, 10), survT: tac.t + 7, surv: false };
  highlight(tac, C.x, C.y, 24, `${C.name.charAt(0).toUpperCase() + C.name.slice(1)} crashes onto the field`);
  surpriseNews(tac, `${C.name} has crashed into the field. The wreck is cover now — for whoever gets there first.`, 'bad');
}
function wreckTick(tac) {
  const Wk = tac.wreck;
  if (!Wk.surv && tac.t >= Wk.survT) {
    Wk.surv = true;
    // survivors crawl out and join the closest squad of their own side
    let best = null, bd = 50;
    for (const tg of tac.groups.values()) {
      if (tg.side !== Wk.side || tg.offmap || GK[tg.kind].veh || GK[tg.kind].hero) continue;
      const a = tg.members.filter(m => m.st === ST_ALIVE); if (!a.length) continue;
      const cx = sumOf(a, m => m.x) / a.length, cy = sumOf(a, m => m.y) / a.length, d = Math.hypot(cx - Wk.x, cy - Wk.y);
      if (d < bd) { bd = d; best = tg; }
    }
    if (best) {
      const n = 3 + ((rand() * 3) | 0), k = Wk.side === REP ? 'clone' : 'b1', fts = GK[best.kind].fts || 1;
      for (let j = 0; j < n; j++) {
        const p = findOpenTile(tac.map, Wk.x + gauss() * 3, Wk.y + gauss() * 3);
        const u = spawnUnit(tac, k, Wk.side, best, p[0], p[1]);
        u.ft = j % fts; u.hp = u.maxHp * (0.4 + rand() * 0.4); u.mor = 55; u.sup = 0.4;
        if (Wk.side === REP) u.nm = u.nm || 'Crewman';
        best.members.push(u);
      }
      rebuildCells(tac);
      for (const s of SIDES) logEvent(s, 2, `${tac.b.name}: ${n} ${Wk.side === REP ? 'clone' : 'droid'} survivors from ${Wk.name} crawl out of the wreck${s === Wk.side ? ` and join ${best.ag.name}` : ''}.`, { ceil: 6, kind: s === Wk.side ? 'good' : '' });
    }
  }
  if (tac.t - Wk.t0 > 240) Wk.fires = [];
}

// ---- a storm out of nowhere --------------------------------------------------------------------------
function startStorm(tac) {
  const pid = tac.b.planetId, P = W.planets[pid];
  const L = WEATHER[pid] || WEATHER[{ desert: 'tessaro', jungle: 'mirrin', industrial: 'kelvarek' }[P.biome] || 'tessaro'];
  const T = L[0];
  W.weather = W.weather || {};
  W.weather[pid] = { kind: T.kind, until: W.t + 150 + rand() * 90, mul: T.mul, slow: T.slow || 1, air: T.air === undefined ? 1 : T.air, sight: T.sight || 1, sudden: true };
  surpriseNews(tac, `a ${T.kind.toLowerCase()} rolls over the battlefield without warning: ${T.desc}.`);
}

// ---- a giant creature ---------------------------------------------------------------------------------
function beastKind(tac) { return BEASTS[(W.planets[tac.b.planetId] || {}).biome] || BEASTS[tac.map.biome] || BEASTS.desert; }
function startBeast(tac) {
  const K = beastKind(tac), left = rand() < 0.5, lane = left ? 0 : 2;
  const x = left ? 3 : MW - 4, y = clamp(uToY(tac.b.lanes[lane].p) + rrange(-10, 10), 8, MH - 9);
  const p = findOpenTile(tac.map, x, y);
  const B = spawnUnit(tac, 'beast', 'BEAST', null, p[0], p[1]);
  tac.units.splice(tac.units.indexOf(B), 1);    // (it belongs to neither side: it lives outside the armies' lists)
  B.nm = K.name; B.task = { kind: K, head: left ? 0 : Math.PI, atkT: tac.t + 2, roarT: tac.t + 1, leaveT: tac.t + 170, leaving: false, foe: null, tx: MW / 2, ty: y, step: 0, swingT: -9, roared: -9, trample: null };
  tac.beast = B;
  highlight(tac, B.x, B.y, 4, `A giant ${K.name} appears`);
  surpriseNews(tac, `a giant ${K.name} has come out of the wilds and is attacking everything in its path — clone and droid alike!`);
}
function beastTick(tac, dt) {
  const B = tac.beast, S = B.task, map = tac.map;
  if (B.st !== ST_ALIVE) { if (tac.t - B.deadT > 200) tac.beast = null; return; }
  if (!S.leaving && (tac.t > S.leaveT || B.hp < B.maxHp * 0.25)) { S.leaving = true; S.tx = B.x < MW / 2 ? -2 : MW + 1; S.ty = B.y; surpriseNews(tac, `the ${S.kind.name} has had enough and is heading back into the wilds.`, ''); }
  // what it's after: the closest troops (the side that hurt it most, a little more)
  let near = null, nd = 1e9;
  if (!S.leaving && ((tac.t * 10) | 0) % 5 === 0) {
    for (const u of tac.units) {
      if (u.st !== ST_ALIVE || u.T.struct || u.jump) continue;
      const d = Math.hypot(u.x - B.x, u.y - B.y) * (S.foe === u.side ? 0.8 : 1);
      if (d < nd) { nd = d; near = u; }
    }
    if (near && nd < 60) { S.tx = near.x; S.ty = near.y; }
    else { S.tx = MW / 2 + Math.sin(tac.t * 0.05) * 40; S.ty = B.y; }
  }
  // walk (it tramples small things in its way; walls, buildings, wrecks and water stop it)
  const dx = S.tx - B.x, dy = S.ty - B.y, d = Math.hypot(dx, dy);
  B.px = B.x; B.py = B.y; B.mv = 0;
  if (d > 2.2 || S.leaving) {
    const want = Math.atan2(dy, dx);
    S.head += clamp(angDiff(want, S.head), -1.6 * dt, 1.6 * dt);
    const sp = B.T.spd * (d < 16 && !S.leaving ? 1.35 : 1) * dt;
    for (const off of [0, 0.5, -0.5, 1.1, -1.1]) {
      const a = S.head + off, nx = B.x + Math.cos(a) * sp, ny = B.y + Math.sin(a) * sp;
      if (S.leaving && (nx < 0.5 || nx > MW - 0.5)) { tac.beast = null; return; }
      if (!inMap(nx | 0, ny | 0)) continue;
      const i = tIdx(nx | 0, ny | 0), ob = map.ob[i];
      if (isLiquid(map.terr[i]) || ob === OB_BLDG || ob === OB_WALL || ob === OB_HULL || ob === OB_SILO || ob === OB_TALLROCK || ob === OB_DISH) continue;
      B.x = nx; B.y = ny; B.mv = 1; S.step += sp; if (off) S.head = a;
      if (ob && rand() < 0.5) { map.ob[i] = OB_NONE; S.trample = S.trample ? [Math.min(S.trample[0], nx), Math.min(S.trample[1], ny), Math.max(S.trample[2], nx), Math.max(S.trample[3], ny)] : [nx, ny, nx, ny]; }
      break;
    }
  }
  if (S.trample && ((tac.t * 10) | 0) % 10 === 0) { recomputeMap(map); mapChanged(map, S.trample[0] - 2, S.trample[1] - 2, S.trample[2] + 2, S.trample[3] + 2); tac.flow.clear(); S.trample = null; }
  // a swipe at what's in front of it
  if (!S.leaving && tac.t >= S.atkT) {
    const hits = [];
    for (const s of SIDES) for (const u of unitsNear(tac, s, B.x, B.y, 3.6, [])) {
      if (u.st !== ST_ALIVE || u.T.struct || u.jump) continue;
      const a = Math.atan2(u.y - B.y, u.x - B.x);
      if (Math.abs(angDiff(a, S.head)) < 1.3 || Math.hypot(u.x - B.x, u.y - B.y) < 1.6) hits.push(u);
    }
    if (hits.length) {
      S.atkT = tac.t + 1.7; S.swingT = tac.t;
      if (hits.length >= 3) highlight(tac, B.x, B.y, 2 + hits.length * 0.5, `The ${S.kind.name} tears into a squad`);
      for (const u of hits) {
        damageUnit(tac, u, u.T.veh ? 420 : 150, !!u.T.veh, null);
        if (u.st === ST_ALIVE && u.T.inf) { const a = Math.atan2(u.y - B.y, u.x - B.x), nx = clamp(u.x + Math.cos(a) * 3.5, 1, MW - 2), ny = clamp(u.y + Math.sin(a) * 3.5, 1, MH - 2); if (map.pass[tIdx(nx | 0, ny | 0)]) { u.x = u.px = nx; u.y = u.py = ny; } supUnit(u, 0.8, null, true); }
      }
      addBoom(tac, B.x + Math.cos(S.head) * 2, B.y + Math.sin(S.head) * 2, 1.2, 'push');
    } else S.atkT = tac.t + 0.4;
  }
  // a roar now and then: everyone near it flinches
  if (tac.t >= S.roarT && (unitsNear(tac, REP, B.x, B.y, 12, []).length || unitsNear(tac, CIS, B.x, B.y, 12, []).length)) {
    S.roarT = tac.t + 9 + rand() * 6; S.roared = tac.t;
    for (const s of SIDES) for (const u of unitsNear(tac, s, B.x, B.y, 12, [])) if (u.T.inf && !u.T.hero) { supUnit(u, 0.55, null, true); u.mor -= 5; }
  }
}
// what the armies' fire does to it (called for every hit, blast and blade)
function beastHurt(tac, B, dmg, src) {
  if (B.st !== ST_ALIVE) return;
  B.hp -= dmg; B.hitT = tac.t;
  if (src && src.side && SIDES.includes(src.side)) { const S = B.task; S.dmg = S.dmg || { REP: 0, CIS: 0 }; S.dmg[src.side] += dmg; S.foe = S.dmg.REP > S.dmg.CIS ? REP : CIS; }
  if (B.hp <= 0) {
    B.hp = 0; B.st = ST_DEAD; B.deadT = tac.t;
    if (src && src.kills !== undefined) src.kills++;
    addBoom(tac, B.x, B.y, 2.5, 'big');
    highlight(tac, B.x, B.y, 10, `The ${B.task.kind.name} is brought down`);
    const who = src && SIDES.includes(src.side) ? src.side : null;
    for (const s of SIDES) for (const u of unitsNear(tac, s, B.x, B.y, 20, [])) u.mor = Math.min(100, u.mor + 10);
    surpriseNews(tac, `the ${B.task.kind.name} is dead${who ? ` — ${who === REP ? 'the clones' : 'the droids'} brought it down` : ''}.`, 'good');
  }
}
// troops turn their guns on it when it comes close (further off, only some do)
function beastTarget(tac, u, Wp) {
  const B = tac.beast; if (!B || B.st !== ST_ALIVE) return null;
  const d2 = (B.x - u.x) ** 2 + (B.y - u.y) ** 2;
  if (d2 > Wp.rng * Wp.rng || tac.vis[u.side][tIdx(B.x | 0, B.y | 0)] !== 2) return null;
  if (d2 > 256 && rand() < (Wp.at ? 0.3 : 0.65)) return null;
  return B;
}
function beastExplode(tac, x, y, r, dmg, opts, src) {
  const B = tac.beast; if (!B || B.st !== ST_ALIVE) return;
  const d = Math.hypot(B.x - x, B.y - y); if (d > r + 1.6) return;
  beastHurt(tac, B, (opts.atDmg || dmg * 1.2) * clamp(1 - (d - 1.6) / r, 0.2, 1) * 0.6, src);
}

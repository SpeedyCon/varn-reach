// ============================================================================
//  LEVEL 0 — ONE SOLDIER. The player is a single clone trooper or B1 inside the
//  live tactical battle: WASD to move, mouse to aim, click to fire. Everyone
//  else (including the rest of the squad) is still run by the AI.
// ============================================================================
const _hcNear = [];
const PC_ACC = 1;            // multiplier on the player's hit chance
const PC_BASE = { REP: 0.5, CIS: 0.3 }; // a human aiming one rifle (the AI's numbers are tuned for massed fire)
const PC_ROF = 0.55;         // the player fires faster than the AI's measured volleys
const PC_HP = 1.8;           // a little extra toughness, for fun
const PLC = { keys: new Set(), firing: false, aimX: 48, aimY: 48, goto: null, gotoFlow: null, auto: false, grenades: 2, lastHp: 0, hurtT: -99,
  dmgFlash: 0, kia: null, ref: null, shots: 0, hits: 0, vis: null, visT: -9, gren: 0 };

// the player drives the soldier only while looking through his eyes; zoomed out, he follows his fireteam
function pcControlled() { return !PL.observer && PL.lvl === 0 && !PL.delegate && !PLC.auto && PL.started && (typeof V === 'undefined' || (V.scene === 'iso' && V.level === 0)); }
function pcUnit(tac) { const u = PLC.ref; return u && tac && u.st === ST_ALIVE && tac.units.includes(u) ? u : null; }

// called after the battle is heated (and when the player takes over a new soldier)
// The player's own timers (class ability, Jedi leap, grenade recovery...) run on the battle clock, and every battle —
// or the same battle picked up again after a save — starts its clock at zero: carry them over, so a cooldown that had
// 5 seconds left still has 5 (and doesn't turn into the 290 the old clock had reached).
const PC_CLOCKS = ['abilT', 'leapT', 'gren', 'hurtT', 'mWarnT'];
function pcClockSync(tac) {
  if (PLC.tacId === tac.uid) return;
  if (PLC.tacId !== undefined) { const shift = tac.t - (PLC.tacT || 0); for (const k of PC_CLOCKS) if (typeof PLC[k] === 'number') PLC[k] += shift; }
  PLC.tacId = tac.uid; PLC.tacT = tac.t; PLC.killPop = null;
}
function pcAttach(tac) {
  pcClockSync(tac);
  PLC.ref = null;
  // (a new battle or a new soldier: nothing in hand, nothing to ride, a fresh pair of charges)
  PLC.ride = false; PLC.foot = null; PLC.drag = null; PLC.aa = null; PLC.mortar = null;
  if (PLC.chargeB !== tac.b.id) { PLC.chargeB = tac.b.id; PLC.charges = PCX.charges; }
  if (PL.observer || PL.lvl !== 0) return null;
  const tg = tac.groups.get(PL.grpId);
  if (tg && tg.reserve) bringReserve(tac, tg);   // your squad was waiting in reserve: it moves up now
  if (!tg || tg.offmap) return null;
  let u = tg.members.find(m => m.pc && m.st === ST_ALIVE);
  if (!u && PL.soldier && PL.soldier.nm) u = tg.members.find(m => m.nm === PL.soldier.nm && m.st === ST_ALIVE);
  if (!u) u = pickPC(tg);
  if (!u) return null;
  for (const m of tac.units) if (m.pc && m !== u) m.pc = false;
  makePC(u);
  return u;
}
function pickPC(tg) {
  if (tg.ag && GK[tg.ag.kind].hero) return tg.members.find(m => m.st === ST_ALIVE) || null;
  const pref = PL.cls && UT[PL.cls] && UT[PL.cls].side === tg.side ? PL.cls : tg.side === REP ? 'clone' : 'b1';
  const alive = tg.members.filter(m => m.st === ST_ALIVE);
  let u = alive.find(m => m.k === pref);
  if (!u) {
    // nobody of that class left in the squad: you take a rifleman's place and his kit is swapped for yours
    u = alive.find(m => m.T.inf && !m.T.leader && !m.T.medic && !m.T.repair) || alive[0] || null;
    if (u && pref !== u.k && UT[pref] && UT[pref].side === u.side) setUnitKind(u, pref);
  }
  return u;
}
function setUnitKind(u, k) {
  const T = UT[k], f = u.hp / u.maxHp;
  u.k = k; u.T = T; u.maxHp = T.hp; u.hp = T.hp * f; u.sh = T.shield || 0; u.cd = 0.5; u.cd2 = 0.5;
}
function makePC(u) {
  u.pc = true;
  if (!u.nm) u.nm = (u.side === CIS ? (u.T.short || 'B1').replace(/-.*/, '') + '-' : 'CT-') + (1000 + Math.floor(rand() * 8999));   // (droids go by model: B1-, B2-, BX-…)
  if (!u.pcBoost) { const m = u.T.hero ? 1.1 : PC_HP; u.pcBoost = 1; u.maxHp *= m; u.hp *= m; }  // heroes get almost nothing extra: they can die
  PL.soldier = { grpId: u.g.id, nm: u.nm };
  PLC.ref = u; PLC.lastHp = u.hp; PLC.kia = null; PLC.goto = null; PLC.gotoFlow = null;
}
function soldierName(u) { return u ? (u.nm || UT[u.k].short) : '—'; }
// ---- your own record: kills in this battle (whichever trooper you were when you got them) and over the whole war ----
function pcCareer() { return PL.career || (PL.career = { kills: 0, vehK: 0, heroK: 0, battles: 0, best: 0, deaths: 0, side: PL.side }); }
function pcBattleKills(tac) { return tac && PLC.bkB === tac.b.id ? PLC.bk || 0 : 0; }
function playerKill(tac, e) {
  if (PLC.bkB !== tac.b.id) { PLC.bkB = tac.b.id; PLC.bk = 0; PLC.bvk = 0; PLC.bhk = 0; }
  PLC.bk++; if (e.T.veh) PLC.bvk++; if (e.T.hero) PLC.bhk++;
  const C = pcCareer(); C.kills++; if (e.T.veh) C.vehK++; if (e.T.hero) C.heroK++; if (PLC.bk > C.best) C.best = PLC.bk;
  PLC.killPop = { t: tac.t, n: PLC.bk, what: e.T.veh || e.T.hero || e.T.leader ? e.T.name : null };
}

// ---- simulation tick for the player's soldier (replaces orders/move/acquire/fire) ----
function pcTick(tac, u, dt) {
  pcClockSync(tac); PLC.tacT = tac.t;
  u.px = u.x; u.py = u.y;
  const T = u.T;
  if (u.hp < PLC.lastHp - 0.01) { PLC.hurtT = tac.t; PLC.dmgFlash = 1; }
  PLC.lastHp = u.hp;
  if (tac.t - PLC.hurtT > 6 && u.hp < u.maxHp * 0.6) u.hp = Math.min(u.maxHp * 0.6, u.hp + u.maxHp * 0.03 * dt); // patch yourself up behind cover
  u.brk = 0;
  if (PLC.mortar) { pcMortarTick(tac, u, dt); return; }
  pcExtraTick(tac, u, dt);
  if (PLC.aa) return;
  // movement: keys are screen directions on the isometric map
  let dx = 0, dy = 0;
  const K = PLC.keys;
  if (K.has('w')) { dx -= 1; dy -= 1; } if (K.has('s')) { dx += 1; dy += 1; }
  if (K.has('d')) { dx += 1; dy -= 1; } if (K.has('a')) { dx -= 1; dy += 1; }
  let spd = T.spd * (1 - 0.35 * u.sup) * (u.guard ? 0.5 : 1) * (PLC.drag ? PCX.dragSpeed : 1) / tac.map.cost[tIdx(u.x | 0, u.y | 0)];
  if (T.droid) { const s = T.sigRes ? Math.min(1, u.sig * 1.8) : u.sig; spd *= s >= 0.5 ? 1 : s >= 0.25 ? 0.65 : 0.25; }
  u.mv = 0;
  if (dx || dy) { PLC.goto = null; const l = Math.hypot(dx, dy); pcStep(tac, u, dx / l, dy / l, spd * dt); }
  else if (PLC.goto) {
    const g = PLC.goto, d = Math.hypot(g.x - u.x, g.y - u.y);
    if (d < 0.25) PLC.goto = null;
    else {
      let vx = g.x - u.x, vy = g.y - u.y;
      if (d > 2.5) {
        if (!PLC.gotoFlow) PLC.gotoFlow = getFlow(tac, g.x, g.y);
        const f = PLC.gotoFlow && PLC.gotoFlow.dist;
        if (f) { const ti = tIdx(u.x | 0, u.y | 0), x0 = u.x | 0, y0 = u.y | 0; let best = f[ti], bi = -1; for (let k = 0; k < 8; k++) { const xx = x0 + N8[k][0], yy = y0 + N8[k][1]; if (!inMap(xx, yy)) continue; const j = yy * MW + xx; if (f[j] < best) { best = f[j]; bi = j; } } if (bi >= 0) { vx = (bi % MW) + 0.5 - u.x; vy = ((bi / MW) | 0) + 0.5 - u.y; } }
      }
      const l = Math.hypot(vx, vy) || 1;
      pcStep(tac, u, vx / l, vy / l, Math.min(spd * dt, d));
    }
  }
  // cover toward the nearest known threat
  const th = threatToward(tac, u);
  u.cov = !u.mv && T.inf ? coverAt(tac.map, u.x, u.y, th.x, th.y) : 0;
  // weapon
  u.cd -= dt;
  if (PLC.firing && u.cd <= 0 && !PLC.drag) {
    if (T.hero) pcSaber(tac, u);
    else if (T.droid && sigAcc(u) <= 0.3 && rand() < 0.5) u.cd = WPN[T.w].rof;
    else pcShoot(tac, u);
  }
}
// ---- the Jedi: strike what is in reach, leap at what is not ----
function pcSaber(tac, u) {
  const Wp = WPN[u.T.w] || WPN.saber, foe = enemyOf(u.side);
  let best = null, bd = 9;
  for (const e of unitsNear(tac, foe, PLC.aimX, PLC.aimY, 2.6, [])) { if (e.st !== ST_ALIVE) continue; const d = Math.hypot(e.x - PLC.aimX, e.y - PLC.aimY); if (d < bd) { bd = d; best = e; } }
  // nothing under the cursor: the nearest enemy in reach
  if (!best) for (const e of unitsNear(tac, foe, u.x, u.y, Wp.rng + 0.4, [])) if (e.st === ST_ALIVE) { best = e; break; }
  PLC.shots++;
  if (best) {
    const d = Math.hypot(best.x - u.x, best.y - u.y);
    if (d <= Wp.rng + 0.4) {
      const before = best.hp;
      fireAt(tac, u, Wp, best, 1, best.T.veh ? 0.6 : 0.9);
      if (best.T.veh && best.st === ST_ALIVE && rand() < 0.5) damageUnit(tac, best, 180, true, u);   // a lightsaber cuts armour, slowly
      if (best.hp < before || best.st !== ST_ALIVE) PLC.hits++;
      u.cd = Wp.rof * 0.8;
      return;
    }
    // Force leap: close the distance in one bound
    if (d <= 8 && tac.t - (PLC.leapT === undefined ? -99 : PLC.leapT) > 3 && pcSees(tac, best) && (u.stam < 0 || u.stam >= 15)) {
      const k = (d - 1.2) / d; const nx = u.x + (best.x - u.x) * k, ny = u.y + (best.y - u.y) * k;
      if (tac.map.pass[tIdx(nx | 0, ny | 0)]) { u.x = nx; u.y = ny; u.px = nx; u.py = ny; PLC.leapT = tac.t; addBoom(tac, nx, ny, 1.2, 'push'); if (u.stam >= 0) u.stam -= 15; }
      u.cd = 0.3; return;
    }
  }
  u.cd = 0.25;
}
function pcForcePush(tac, u) {
  if (tac.t - (u.pushT || -99) < 8) return `The Force needs ${Math.ceil(8 - (tac.t - u.pushT))} s more.`;
  if (u.stam >= 0 && u.stam < 30) return 'Too exhausted — stop blocking for a moment to get your breath back (needs 30 stamina).';
  const n = u.k === 'acolyte' ? forceLightning(tac, u, PLC.aimX, PLC.aimY) : forcePush(tac, u);
  if (n && u.stam >= 0) u.stam -= 30;
  return n ? null : 'Nothing close enough to push.';
}
function pcStep(tac, u, vx, vy, s) {
  const ti = tIdx(u.x | 0, u.y | 0);
  let nx = clamp(u.x + vx * s, 0.05, MW - 0.05), ny = clamp(u.y + vy * s, 0.05, MH - 0.05);
  const ni = tIdx(nx | 0, ny | 0);
  if (ni !== ti && !stepOK(tac.map, ti, ni)) {
    const ax = clamp(u.x + vx * s, 0.05, MW - 0.05), ai = tIdx(ax | 0, u.y | 0);
    const ay = clamp(u.y + vy * s, 0.05, MH - 0.05), aj = tIdx(u.x | 0, ay | 0);
    if (Math.abs(vx) > 0.05 && (ai === ti || stepOK(tac.map, ti, ai))) { nx = ax; ny = u.y; }
    else if (Math.abs(vy) > 0.05 && (aj === ti || stepOK(tac.map, ti, aj))) { nx = u.x; ny = ay; }
    else return;
  }
  u.x = nx; u.y = ny; u.mv = 1;
}
function threatToward(tac, u) {
  let best = null, bd = 1e9;
  for (const e of tac.spotted[u.side]) { if (e.st !== ST_ALIVE) continue; const d = (e.x - u.x) ** 2 + (e.y - u.y) ** 2; if (d < bd) { bd = d; best = e; } }
  if (best && bd < 40 * 40) return { x: best.x - u.x, y: best.y - u.y };
  return { x: 0, y: u.side === REP ? -1 : 1 };
}

// ---- aiming and shooting -------------------------------------------------------------
function pcTargetAt(tac, u, ax, ay) {
  const Wp = WPN[u.T.w], foe = enemyOf(u.side);
  let best = null, bd = 1.7;
  for (const e of unitsNear(tac, foe, ax, ay, 2.2, [])) {
    if (e.st !== ST_ALIVE || e.disg) continue;
    const r = e.T.veh || e.T.struct ? 1.4 + (e.T.size || 1) * 0.4 : 0;
    const d = Math.hypot(e.x - ax, e.y - ay) - r;
    if (d < bd && Math.hypot(e.x - u.x, e.y - u.y) <= Wp.rng && pcSees(tac, e) && unitLOS(tac, u, e)) { bd = d; best = e; }
  }
  return best;
}
function pcSees(tac, e) { const v = PLC.vis; return v ? v[tIdx(e.x | 0, e.y | 0)] === 2 : spottedBy(tac, PL.side, e); }
// where a shot toward (bx,by) first strikes terrain or an obstacle, or null if the line is clear
function shotBlock(map, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d * 1.5);
  const sx = ax | 0, sy = ay | 0;
  for (let k = 1; k < n; k++) {
    const f = k / n, x = ax + dx * f, y = ay + dy * f, xi = x | 0, yi = y | 0;
    if (xi === sx && yi === sy) continue;
    const i = yi * MW + xi, z = az + (bz - az) * f, P = OBP[map.ob[i]];
    if (map.h[i] + (P.los || P.h > 0.5 ? P.h : 0) > z) return { x, y };
  }
  return null;
}
function pcShoot(tac, u) {
  const Wp = WPN[u.T.w];
  // a commando droid with an enemy within reach uses the blade
  if (u.T.w2 === 'vibro') { const e = unitsNear(tac, enemyOf(u.side), u.x, u.y, WPN.vibro.rng + 0.3, [])[0]; if (e) { if (fireAt(tac, u, WPN.vibro, e, 1, 0.8)) PLC.hits++; PLC.shots++; u.cd = WPN.vibro.rof * 0.8; return; } }
  if (Wp.flame) { flameFire(tac, u, Wp, PLC.aimX, PLC.aimY); PLC.shots++; u.cd = Wp.rof; return; }
  if (Wp.lob) {
    let x = PLC.aimX, y = PLC.aimY; const d = Math.hypot(x - u.x, y - u.y);
    if (d > Wp.rng) { x = u.x + (x - u.x) / d * Wp.rng; y = u.y + (y - u.y) / d * Wp.rng; }
    lobFire(tac, u, Wp, x, y, true); PLC.shots++; u.cd = Wp.rof * 0.7; return;
  }
  const t = pcTargetAt(tac, u, PLC.aimX, PLC.aimY);
  PLC.shots++;
  if (t) {
    if (fireAt(tac, u, Wp, t, PC_ACC, Wp.at ? null : Wp.snipe ? (u.side === REP ? 0.5 : 0.42) : PC_BASE[u.side])) PLC.hits++;   // (it lands when the bolt gets there)
  } else {
    // aimed fire at a spot: suppresses whoever is there and may still hit something unseen
    let ax = PLC.aimX, ay = PLC.aimY;
    const d = Math.hypot(ax - u.x, ay - u.y);
    if (d > Wp.rng) { ax = u.x + (ax - u.x) / d * Wp.rng; ay = u.y + (ay - u.y) / d * Wp.rng; }
    const a = rand() * TAU, m = rand() * Math.min(1.4, d * 0.06 + 0.3);
    let ix = clamp(ax + Math.cos(a) * m, 0, MW - 0.01), iy = clamp(ay + Math.sin(a) * m, 0, MH - 0.01);
    const blk = shotBlock(tac.map, u.x, u.y, eyeZ(u, tac.map), ix, iy, groundH(tac.map, ix, iy) + 0.5);
    if (blk) { ix = blk.x; iy = blk.y; }
    const v = !Wp.splash && !blk ? unitsNear(tac, enemyOf(u.side), ix, iy, 0.75, [])[0] : null, lucky = v && rand() < 0.3;
    const fl = addBolt(tac, u, ix, iy, Wp, !!lucky, !!(Wp.splash || lucky));
    if (Wp.splash) tac.pending.push({ at: tac.t + fl, kind: 'blast', side: u.side, src: u, x: ix, y: iy, Wp });
    else {
      supNear(tac, u.side, ix, iy, 1.6, Wp.sup, u, !!Wp.heavy);
      if (lucky) { boltHit(tac, u, v, Wp.dmg, false, fl); PLC.hits++; }
    }
  }
  u.cd = Wp.rof * (Wp.snipe ? 0.9 : PC_ROF) * rrange(0.9, 1.1);   // (a sniper works the bolt: no quicker than the AI's)
}
function pcIonGrenade(tac, u) {
  if (u.side !== REP || u.T.hero) return 'Only clone troopers carry ion grenades.';
  if (PLC.ionUsed) return 'You have used your ion grenade.';
  let x = PLC.aimX, y = PLC.aimY, d = Math.hypot(x - u.x, y - u.y);
  if (d > 11) { x = u.x + (x - u.x) / d * 11; y = u.y + (y - u.y) / d * 11; d = 11; }
  tac.pending.push({ at: tac.t + 0.6 + d * 0.06, kind: 'iongren', side: u.side, x, y, src: u, sx: u.x, sy: u.y, t0: tac.t });
  PLC.ionUsed = true;
  return null;
}
function pcGrenade(tac, u) {
  if (u.side !== REP) return 'B1 droids don\'t carry grenades.';
  if (PLC.grenades <= 0) return 'Out of thermal detonators.';
  if (tac.t < PLC.gren) return 'Still recovering from the last throw.';
  let x = PLC.aimX, y = PLC.aimY, d = Math.hypot(x - u.x, y - u.y);
  if (d > 11) { x = u.x + (x - u.x) / d * 11; y = u.y + (y - u.y) / d * 11; d = 11; }
  const a = rand() * TAU, m = rand() * d * 0.08;
  tac.pending.push({ at: tac.t + 0.6 + d * 0.06, kind: 'grenade', side: u.side, x: x + Math.cos(a) * m, y: y + Math.sin(a) * m, src: u, sx: u.x, sy: u.y, t0: tac.t });
  PLC.grenades--; PLC.gren = tac.t + 2; u.throwT = tac.t; u.throwA = Math.atan2(PLC.aimY - u.y, PLC.aimX - u.x);
  return null;
}
// the class ability (E)
function pcAbility(tac, u) {
  const A = PC_ABILITY[u.k];
  if (!A) return u.T.hero ? null : `${UT[u.k].name}s have no special ability — the weapon is the point.`;
  const left = (PLC.abilT === undefined ? -99 : PLC.abilT) + A.cd - tac.t;
  if (left > 0) return `${A.name} is ready in ${Math.ceil(left)} s.`;
  let ok = true;
  if (u.k === 'cloneSniper' || u.k === 'b1Sniper') u.focus = tac.t + 6;
  else if (u.k === 'cloneScout') { let n = 0; for (const e of unitsNear(tac, enemyOf(u.side), PLC.aimX, PLC.aimY, 8, [])) { if (!pcSees(tac, e)) continue; e.markT = tac.t + 10; e.markSide = u.side; n++; } if (!n) { ok = false; return 'Nothing you can see within 8 tiles of the cursor.'; } toast(`${n} target${n > 1 ? 's' : ''} marked`); }
  else if (u.k === 'bx') u.abilT = tac.t + 6;
  else if (u.k === 'cloneMedic' || u.k === 'repair') {
    const down = tac.units.find(e => e.side === u.side && e.st === ST_OFF && e.downT > 0 && revivable(u, e) && Math.hypot(e.x - u.x, e.y - u.y) < 2.5);
    if (down) { reviveUnit(tac, down, u); toast(u.k === 'repair' ? 'Droid reactivated' : 'Trooper back on his feet'); }
    else {
      let best = null, worst = 0.95;
      for (const e of unitsNear(tac, u.side, u.x, u.y, 4, [])) { if (e === u || e.T.struct || e.T.hero || (u.k === 'cloneMedic' ? !(e.T.inf && !e.T.droid) : !(e.T.droid || e.T.veh))) continue; const f = e.hp / e.maxHp; if (f < worst) { worst = f; best = e; } }
      if (!best) return u.k === 'repair' ? 'No damaged droid or tank within 4 tiles.' : 'Nobody hurt or down close by.';
      best.hp = Math.min(best.maxHp, best.hp + (best.T.veh ? 160 : 45)); addBoom(tac, best.x, best.y, 0.6, u.k === 'repair' ? 'repair' : 'heal');
    }
  }
  else if (u.k === 'cloneJet' || u.k === 'b2rp') { if (!jetStart(tac, u, PLC.aimX, PLC.aimY)) return 'Too close to jump.'; PLC.goto = null; }
  if (ok) PLC.abilT = tac.t;
  return null;
}
// a sniper's F: the nearest spot that sees the known enemy, out of their reach, on high ground or in cover
function pcPerch(tac, u) {
  const map = tac.map, look = knownFoes(tac, u.side, u.x, u.y, 56, 8);
  if (!look.length) return 'No enemy known to watch yet: move up, or wait for a scout to spot them.';
  const rng = WPN[u.T.w].rng, near = look[0];
  let best = null, bs = -1e9, bn = 0;
  for (let k = 0; k < 70; k++) {
    const a = rand() * TAU, r = k ? 1 + rand() * 13 : 0;
    const px = clamp(u.x + Math.cos(a) * r, 2, MW - 3), py = clamp(u.y + Math.sin(a) * r, 2, MH - 3), i = tIdx(px | 0, py | 0);
    if (!map.pass[i]) continue;
    let n = 0, dmin = 1e9; const z = groundH(map, px, py) + 0.85;
    for (const e of look) { const d = Math.hypot(e.x - px, e.y - py); dmin = Math.min(dmin, d); if (d <= rng && los(map, px, py, z, e.x, e.y, groundH(map, e.x, e.y) + 0.6)) n++; }
    if (!n) continue;
    const s = Math.min(4, n) * 2 + map.h[i] * 0.8 + coverAt(map, px, py, near.x - px, near.y - py) * 1.6 + (OBP[map.ob[i]].conceal ? 0.6 : 0) - r * 0.08 - (dmin < 16 ? 4 : 0);
    if (s > bs) { bs = s; best = { x: px, y: py }; bn = n; }
  }
  if (!best) return 'No spot within reach sees the enemy: work closer, or round the flank.';
  PLC.goto = best; PLC.gotoFlow = null;
  return `Moving to a firing position that sees ${bn} ${bn === 1 ? 'enemy' : 'enemies'}. Stop there: the scope reaches farther when you stand still.`;
}
function pcCover(tac, u) {
  // best cover within a few tiles against the nearest threat
  const th = threatToward(tac, u), map = tac.map;
  let best = null, bs = coverAt(map, u.x, u.y, th.x, th.y) + 0.05;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = (u.x | 0) + dx, y = (u.y | 0) + dy;
    if (!inMap(x, y) || !map.pass[tIdx(x, y)]) continue;
    const d = Math.hypot(dx, dy); if (d > 4.2) continue;
    const c = coverAt(map, x + 0.5, y + 0.5, th.x, th.y) - d * 0.03 - (unitsNear(tac, u.side, x + 0.5, y + 0.5, 0.6, []).some(m => m !== u) ? 0.3 : 0);
    if (c > bs) { bs = c; best = { x: x + 0.5, y: y + 0.5 }; }
  }
  if (best) { PLC.goto = best; PLC.gotoFlow = null; return true; }
  return false;
}
// the soldier's own eyes (fog of war at level 0)
function pcVisTick(tac, u) {
  if (!PLC.vis) PLC.vis = new Uint8Array(MN);
  const v = PLC.vis;
  for (let i = 0; i < MN; i++) if (v[i] === 2) v[i] = 1;
  viewshed(tac.map, v, u.x, u.y, eyeZ(u, tac.map), u.T.sight * (scoped(u) ? SCOPE : 1) * sightMul(W.t, tac.b.planetId), droidEyes(u));
  if (u.T.force) forceSense(tac, u, v);
  // on the mortar he works from what the spotters call in over the radio: everything his side can see
  if (PLC.mortar) { const sv = tac.vis[u.side]; for (let i = 0; i < MN; i++) if (sv[i] === 2) v[i] = 2; }
  PLC.visT = tac.t; PLC.visVer = (PLC.visVer || 0) + 1;
}
// which battlefield factors apply to a shot (also used to explain results after the battle)
const HM = { open: 0, cross: 0, high: 0, armor: 0, cover: 0, flank: 0 };
function hitChance(tac, u, Wp, e, accMul, base) {
  const map = tac.map, dx = e.x - u.x, dy = e.y - u.y, d = Math.sqrt(dx * dx + dy * dy);
  let p = (base || Wp.base || (((Wp.at && (e.T.veh || e.T.struct)) ? ACC_SCALE_AT : ACC_SCALE) * Wp.acc)) * (1.15 - 0.55 * d / Wp.rng);
  let cov = e.T.inf ? coverAt(map, e.x, e.y, -dx, -dy) : 0;
  // dug in: cover toward the way they faced when they dug (not from the side or behind)
  if (e.dug && cov < 0.3 && d > 0) { const dot = (-dx * e.dfx - dy * e.dfy) / d; if (dot > -0.2) cov = e.side === REP ? 0.3 : 0.2; }
  // cover facing another way doesn't help: flanked
  const covFront = e.T.inf && e.cov > 0.3 && cov < 0.12;
  HM.cover = cov > 0.3 ? 1 : 0; HM.flank = covFront ? 1 : 0;
  p *= 1 - cov * (Wp.splash ? 0.5 : 1);
  if (covFront) p *= 1.2;
  p *= 1 - 0.55 * u.sup;
  if (u.trait) p *= u.trait === 'sharp' ? 1.25 : u.trait === 'hothead' ? 0.94 : 1;   // (a veteran's trait)
  if (u.mv) p *= Wp.snipe ? 0.3 : u.T.droid ? 0.8 : 0.62;
  else if (Wp.snipe) p *= 1.35 + (u.focus > tac.t ? 0.5 : 0);   // a sniper standing still (steadied: better still)
  if (e.markT > tac.t && e.markSide === u.side) p *= 1.25;     // a scout has this one marked
  // caught moving in the open
  HM.open = e.mv && e.T.inf && cov < 0.15 ? 1 : 0;
  if (HM.open) p *= 1.3;
  // crossfire: under fire from two directions at once
  const ang = Math.atan2(u.y - e.y, u.x - e.x);
  HM.cross = e.fireDirT !== undefined && tac.t - e.fireDirT < 3 && Math.abs(angDiff(e.fireDir, ang)) > 1.2 ? 1 : 0;
  if (HM.cross) p *= 1.3;
  // high ground counts for more
  const dh = groundH(map, u.x, u.y) - groundH(map, e.x, e.y);
  HM.high = dh >= 1 ? 1 : 0;
  p *= clamp(1 + 0.2 * dh, 0.7, 1.5);
  // tanks without infantry around them are easy prey for rockets
  HM.armor = 0;
  if (Wp.at && e.T.veh && !e.T.beast) { let escort = false; for (const m of unitsNear(tac, e.side, e.x, e.y, 7, _hcNear)) if (m.T.inf && m.st === ST_ALIVE) { escort = true; break; } if (!escort) { HM.armor = 1; p *= 1.35; } }
  p *= diffMul(u.side) * (1 + 0.06 * (u.vet || 0)) * (u.aura > tac.t ? 1.08 : 1) * (1 - 0.1 * nightAmt(W.t)) * (tac.b && typeof weatherMul === 'function' ? weatherMul(tac.b.planetId) : 1);
  p *= sigAcc(u);
  if (u.side === REP && u.T.inf && u.mor < 35) p *= 0.75;
  if (e.T.veh || e.T.struct) p *= 1.5;
  if (e.k === 'dk' && e.dep) p *= 0.85;
  if (e.T.hero && d < 6) p *= 1 + (6 - d) * 0.9;
  else if (e.T.w2 === 'vibro' && d < 6) p *= 1 + (6 - d) * 0.7;   // a commando droid that closes in is easy to hit
  p *= u.specMul;
  if (tac.b && tac.b.ambush && tac.b.ambush.until > W.t) p *= u.side === tac.b.ambush.side ? 1.25 : 0.85;
  if (e.inSmoke && !u.inSmoke) p *= droidEyes(u) ? 0.85 : 0.45;   // (droid sensors see through smoke, a little blurred)
  return clamp(p * (accMul || 1), 0, 0.97);
}

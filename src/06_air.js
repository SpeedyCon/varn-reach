// ============================================================================
//  AIR WAR — every ground battle has a fight in the sky above it.
//  Fighters come down from the carriers in orbit (the side holding orbit gets
//  more of them through), the Separatists also fly vultures from their
//  airbases, and the Republic's LAAT/i gunships belong to its battalions.
//  Fighters fight fighters; anti-air emplacements on the ground shoot down
//  whatever comes low; whoever owns the sky gets strikes, insertions and
//  ground attack. Losses carry over: shot-down gunships and fighters are gone
//  until they are replaced.
// ============================================================================
const AIR = { dogfight: 0.006, aaAtk: 0.0035, aaFtr: 0.0009, intercept: 0.0025, cas: 1.25, sead: 0.004, smooth: 0.12, vultBase: 3, atkBase: 2.5 };
const AIR_MISSIONS = {
  cover: { name: 'Cover', tip: 'Fighters hunt enemy fighters: win the sky, no ground attack.' },
  escort: { name: 'Escort', tip: 'Fighters stay with the gunships: fewer of our gunships lost on strikes and insertions.' },
  cas: { name: 'Ground attack', tip: 'Everything that flies strafes enemy troops. Strong — but exposed to anti-air and enemy fighters.' },
  sead: { name: 'Hunt AA', tip: 'Go after the enemy anti-air emplacements first. Opens the sky for everything else.' },
};
function orbitAirShare(sysId, side) { const c = sideOrbit(sysId, side); return c >= 0.6 ? 0.7 : c > -0.6 ? 0.35 : 0.05; }
function airbases(pid, side) { let n = 0; for (const id of W.planets[pid].nodes) { const nd = W.nodes[id]; if (nd.owner === side && AIRBASE.includes(nd.type) && !nd.battleId) n++; } return n; }
// what can fly over this world right now
function planetAirPool(pid, side) {
  const P = W.planets[pid], sys = P.systemId, sh = orbitAirShare(sys, side);
  let ftr = 0, atk = 0;
  for (const f of fleetsAt(sys, side)) { ftr += f.fighters * sh; atk += (f.bombers || 0) * sh * (side === CIS ? 0.8 : 0.5); }
  if (side === CIS) { const ab = airbases(pid, CIS); ftr += AIR.vultBase * ab; atk += AIR.atkBase * ab; }
  else { let g = 0; for (const bn of bnsOnPlanet(pid, REP)) g += bn.gunships || 0; atk += g * 0.5; ftr += g * 0.15; } // half the LAAT/is fly logistics; they can look after themselves a little
  const wx = weatherAir(pid); ftr *= wx; atk *= wx;
  return { ftr, atk, sh };
}
function battleAir(b) {
  if (!b.air) b.air = { REP: { ftr: 0, atk: 0 }, CIS: { ftr: 0, atk: 0 }, sup: 0, mission: { REP: 'cover', CIS: 'cover' }, lost: { REP: { ftr: 0, atk: 0 }, CIS: { ftr: 0, atk: 0 } }, kills: { REP: 0, CIS: 0 }, aaKilled: { REP: 0, CIS: 0 } };
  return b.air;
}
// the defender's anti-air over this battle
function battleAA(b, side) { const n = W.nodes[b.nodeId]; return n.owner === side ? (b.hot && b.tac ? b.tac.units.filter(u => u.k === 'aagun' && u.st === ST_ALIVE && u.side === side).length : n.aa || 0) : 0; }
// air superiority from one side's point of view: -1 the enemy owns the sky … +1 we do
function airSup(b, side) { const a = b.air; if (!a) return 0; return side === REP ? a.sup : -a.sup; }
// why a strike can't fly (null if it can)
function airCanStrike(b, side) {
  const a = battleAir(b), wx = weatherNow(b.planetId);
  if (wx && wx.air < 0.3) return `aircraft are grounded by the ${wx.kind.toLowerCase()}`;
  if ((a[side].atk || 0) < 0.6) return side === REP ? 'no gunships left over this battle' : 'no bombers or gunships over this battle';
  if (airSup(b, side) <= -0.5) return 'the enemy owns the sky — win it back with fighters first';
  return null;
}
function airLiftOK(b, side) { return airSup(b, side) > -0.5; }

// once a second, for every world with fighting on it
function airWarTick(dt) {
  const byPlanet = {};
  for (const k in W.battles) { const b = W.battles[k]; if (b.status === 'active' && !b.abstractOnly) (byPlanet[b.planetId] = byPlanet[b.planetId] || []).push(b); }
  for (const pid in byPlanet) planetAirTick(pid, byPlanet[pid], dt);
}
function planetAirTick(pid, battles, dt) {
  const lostT = { REP: { ftr: 0, atk: 0 }, CIS: { ftr: 0, atk: 0 } };
  for (const side of SIDES) {
    const pool = planetAirPool(pid, side);
    const w = battles.map(b => battleBns(b, side).length ? battleInf(b, side) + 50 : 0), tot = sumOf(w) || 1;
    battles.forEach((b, i) => { const a = battleAir(b); a[side].ftr = pool.ftr * w[i] / tot; a[side].atk = pool.atk * w[i] / tot; });
  }
  for (const b of battles) {
    const a = battleAir(b);
    if (!b.hot) for (const side of SIDES) if (!playerHolds(side, 3, b.id)) a.mission[side] = aiAirMission(b, side);
    for (const side of SIDES) {
      const foe = enemyOf(side), my = a[side], th = a[foe], mis = a.mission[side], fmis = a.mission[foe];
      const aaFoe = battleAA(b, foe);
      // fighters fight fighters (cover mission fights hardest; ground attack and escort less)
      const engage = mis === 'cover' ? 1.25 : mis === 'escort' ? 0.85 : 0.7;
      const engageFoe = fmis === 'cover' ? 1.25 : fmis === 'escort' ? 0.85 : 0.7;
      let lf = AIR.dogfight * th.ftr * engageFoe * dt;
      // anti-air: hits what comes low
      const low = mis === 'cas' || mis === 'sead';
      lf += AIR.aaFtr * aaFoe * (low ? 2 : 0.5) * my.ftr * dt;
      let la = my.atk > 0 ? (AIR.aaAtk * aaFoe + AIR.intercept * Math.max(0, th.ftr - (mis === 'escort' ? my.ftr * 1.5 : my.ftr * 0.4))) * (mis === 'escort' ? 0.5 : 1) * (low ? 1 : 0.35) * dt * Math.min(1, my.atk) : 0;
      lf = Math.min(lf, my.ftr * 0.2); la = Math.min(la, my.atk * 0.2);
      lostT[side].ftr += lf; lostT[side].atk += la; a.lost[side].ftr += lf; a.lost[side].atk += la; a.kills[foe] += lf + la;
    }
    // who owns the sky
    const f = a.REP.ftr, c = a.CIS.ftr;
    const target = clamp((f - c) / (f + c + 2) - 0.07 * (battleAA(b, CIS) - battleAA(b, REP)), -1, 1);
    a.sup += (target - a.sup) * AIR.smooth * dt;
    // ground attack and AA hunting (the watched battle flies real sorties instead: see tacAirTick)
    if (!b.hot) for (const side of SIDES) {
      const foe = enemyOf(side), my = a[side], mis = a.mission[side], s = airSup(b, side);
      if ((mis === 'cas' || mis === 'sead') && my.atk + my.ftr > 0.5 && s > -0.5) {
        if (mis === 'sead' && battleAA(b, foe) > 0) { if (rand() < AIR.sead * (my.atk + my.ftr * 0.3) * dt) { W.nodes[b.nodeId].aa = Math.max(0, (W.nodes[b.nodeId].aa || 0) - 1); a.aaKilled[side]++; logEvent(side, 3, `${b.name}: our aircraft knock out an anti-air emplacement.`, { ceil: 4, kind: 'good' }); } }
        else {
          const dmg = (my.atk + (mis === 'cas' ? my.ftr * 0.35 : 0)) * AIR.cas * clamp(0.5 + s * 0.5, 0.15, 1) * dt;
          const recs = []; for (const co of battleCompanies(b, foe)) if (!isReserve(co)) for (const g of co.groups) if (!GK[g.kind].veh && !GK[g.kind].hero && g.strength > 0) recs.push({ g });
          applyLosses(b, recs, dmg, foe);
          b.airDmg = b.airDmg || { REP: 0, CIS: 0 }; b.airDmg[side] += dmg;
        }
      }
    }
  }
  // shot-down aircraft are gone: take them out of the carriers and battalions that sent them
  for (const side of SIDES) airLosses(pid, side, lostT[side], battles);
}
function airLosses(pid, side, L, battles) {
  const sys = W.planets[pid].systemId;
  if (L.ftr > 0) {
    const fl = fleetsAt(sys, side), tot = sumOf(fl, f => f.fighters);
    if (tot > 0) for (const f of fl) f.fighters = Math.max(0, f.fighters - L.ftr * f.fighters / tot * (side === CIS ? 0.6 : 1));
  }
  if (L.atk > 0) {
    if (side === REP) {
      const bns = []; for (const b of battles) for (const bn of battleBns(b, REP)) if (bn.gunships > 0) bns.push(bn);
      const tot = sumOf(bns, bn => bn.gunships);
      for (const bn of bns) bn.gunships = Math.max(0, bn.gunships - L.atk * bn.gunships / tot);
    } else {
      const fl = fleetsAt(sys, side), tot = sumOf(fl, f => f.bombers || 0);
      if (tot > 0) for (const f of fl) f.bombers = Math.max(0, (f.bombers || 0) - L.atk * 0.5 * (f.bombers || 0) / tot);
    }
  }
}
// the AI's choice of mission for its aircraft over a battle
function aiAirMission(b, side) {
  const a = battleAir(b), foe = enemyOf(side), my = a[side], th = a[foe], s = airSup(b, side), aa = battleAA(b, foe);
  if (my.ftr + my.atk < 0.5) return 'cover';
  if (th.ftr > my.ftr * 1.15) return my.atk > 1 ? 'escort' : 'cover';
  if (aa >= 2 && my.atk + my.ftr > 2.5) return 'sead';
  if (s > 0.15) return 'cas';
  return 'cover';
}

// ---------------------------------------------------------------------------
// Tactical side: anti-air guns on the map, real sorties, dogfight visuals
// ---------------------------------------------------------------------------
function tacSpawnAA(tac) {
  const b = tac.b, node = W.nodes[b.nodeId], side = node.owner;
  if (!side) return;
  const n = node.aa || 0;
  tac.aaGuns = [];
  for (let i = 0; i < n; i++) {
    const lane = [1, 0, 2, 1][i % 4], u = side === CIS ? 0.78 + 0.06 * (i % 2) : 0.2 - 0.06 * (i % 2);
    const p = findOpenTile(tac.map, laneCX(lane) + (i > 2 ? 8 : 0) + rrange(-5, 5), uToY(u));
    const g = spawnUnit(tac, 'aagun', side, null, p[0], p[1]);
    g.nm = `AA emplacement ${i + 1}`; g.cd = rand() * 2;
    tac.aaGuns.push(g);
  }
}
function tacAATick(tac, dt) {
  if (!tac.aaGuns || !tac.aaGuns.length) return;
  for (const g of tac.aaGuns) {
    if (g.st !== ST_ALIVE || g.manned) continue;
    g.cd -= dt; if (g.cd > 0) continue;
    let tgt = null, bd = 32;
    for (const a of tac.air) { if (a.side === g.side || a.down || a.state === 'land') continue; const d = Math.hypot(a.x - g.x, a.y - g.y); if (d < bd) { bd = d; tgt = a; } }
    if (!tgt) { g.cd = 0.5; continue; }
    g.cd = 1.0 + rand() * 0.4;
    tac.fx.bolts.push({ x0: g.x, y0: g.y, z0: groundH(tac.map, g.x, g.y) + 1, x1: tgt.x + gauss() * 0.6, y1: tgt.y + gauss() * 0.6, z1: groundH(tac.map, clamp(tgt.x, 0, MW - 1), clamp(tgt.y, 0, MH - 1)) + (tgt.z || 6) * 2.2, t0: tac.t, dur: 0.25, side: g.side, heavy: true, hit: false, aa: true });
    if (rand() < 0.24) { tgt.hp = (tgt.hp || 1) - 1; if (tgt.hp <= 0) shootDown(tac, tgt, g); }
  }
}
function shootDown(tac, a, by) {
  a.down = true; a.downT = tac.t;
  const A = battleAir(tac.b), kind = a.kind === 'laat' || a.kind === 'hmp' ? 'atk' : 'ftr';
  A.lost[a.side][kind] += 1; A.kills[enemyOf(a.side)] += 1;
  // the loss carries over
  airLosses(tac.b.planetId, a.side, { ftr: kind === 'ftr' ? 1 : 0, atk: kind === 'atk' ? 1 : 0 }, [tac.b]);
  tac.stats.airDown = tac.stats.airDown || { REP: 0, CIS: 0 }; tac.stats.airDown[a.side]++;
  logEvent(a.side, 2, `${tac.b.name}: ${a.kind === 'laat' ? 'LAAT/i gunship' : a.kind === 'vulture' ? 'vulture droid' : a.kind === 'hmp' ? 'droid gunship' : 'fighter'} shot down by anti-air!`, { ceil: 4, kind: 'bad' });
  // a gunship carrying troops takes them down with it
  if (a.mode === 'insert' && !a.dropped && a.g) { a.g.ag.strength = Math.max(0, a.g.ag.strength * 0.35); a.g.inbound = false; logEvent(REP, 2, `${a.g.ag.name}'s gunship went down — heavy losses.`, { ceil: 4, kind: 'bad' }); }
  if (a.mode === 'extract' && a.g) { for (const u of a.g.members) if (u.st === ST_GONE && rand() < 0.6) { u.st = ST_DEAD; u.deadT = tac.t; } }
}
// sorties flown by the air mission over the watched battle (strafing passes, AA hunting)
function tacAirTick(tac, dt) {
  const b = tac.b, A = battleAir(b);
  for (const side of SIDES) {
    if (!playerHolds(side, 3, b.id)) A.mission[side] = aiAirMission(b, side);
    const mis = A.mission[side], my = A[side], s = airSup(b, side);
    if (mis !== 'cas' && mis !== 'sead') continue;
    if (my.atk + my.ftr * 0.5 < 0.8 || s <= -0.5) continue;
    if (!tEvery(tac, 'sortie' + side, mis === 'cas' ? 11 : 14, dt)) continue;
    let t = null;
    if (mis === 'sead') { const g = (tac.aaGuns || []).find(u => u.st === ST_ALIVE && u.side !== side && spottedBy(tac, side, u)); if (g) t = { x: g.x, y: g.y, aa: g }; }
    if (!t) t = bestCluster(tac, side, 9, 6);
    if (t) airSortie(tac, side, t.x, t.y, my.atk >= 1 ? (side === REP ? 'laat' : 'hmp') : (side === REP ? 'fighter' : 'vulture'), t.aa);
  }
  tacAATick(tac, dt);
  // the dogfight overhead, for the eye
  if (tEvery(tac, 'dog', 0.5, dt)) {
    tac.dog = tac.dog || [];
    const want = { REP: Math.min(6, Math.round(A.REP.ftr)), CIS: Math.min(8, Math.round(A.CIS.ftr)) };
    for (const side of SIDES) { let have = tac.dog.filter(d => d.side === side).length; while (have < want[side]) { tac.dog.push({ side, a: rand() * TAU, r: 18 + rand() * 26, w: (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.2), cx: MW / 2 + gauss() * 10, cy: MH / 2 + gauss() * 10 }); have++; } while (have > want[side]) { tac.dog.splice(tac.dog.findIndex(d => d.side === side), 1); have--; } }
  }
}
function airSortie(tac, side, x, y, kind, aaTarget) {
  const sy = side === REP ? MH + 10 : -10;
  const ang = Math.atan2(y - sy, (x + (rand() - 0.5) * 20) - x);
  const dir = { x: Math.cos(ang), y: Math.sin(ang) };
  const heavy = kind === 'laat' || kind === 'hmp';
  tac.air.push({ kind, side, mode: 'strike', sortie: true, x: x - dir.x * 60, y: y - dir.y * 60, vx: dir.x, vy: dir.y, spd: heavy ? 14 : 20, tx: x, ty: y, t0: tac.t, fireT: 0, z: heavy ? 5 : 7, hp: heavy ? 2 : 1, bombs: heavy ? 2 : 0, aaTarget });
  tac.fx.marks.push({ x, y, r: 2.5, side, kind: 'air', until: tac.t + 5 });
}

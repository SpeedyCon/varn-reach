// Checks that results are right, not just that nothing crashes. Fails (exit code 1) on the first broken check.
// Covers: the five live sectors and switching between them, orders reaching their own sector, the generated galaxy,
// soldiers' pathfinding, a battle where both sides fight, the orbital ion strike, and a few days of war with sane numbers.
// Usage: node test/checks.js
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
let failed = 0, passed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail) : '')); }
}
const t0 = Date.now();

console.log('the galaxy');
{
  const a = r('JSON.stringify(genFrontDefs(4242))'), b = r('JSON.stringify(genFrontDefs(4242))'), c = r('JSON.stringify(genFrontDefs(4243))');
  check('the same seed gives the same galaxy', a === b);
  check('another seed gives another galaxy', a !== c);
  for (const seed of [1, 2, 3, 4242, 99991]) {
    const D = JSON.parse(r(`JSON.stringify(genFrontDefs(${seed}))`));
    const ids = D.flatMap(F => F.planets.map(p => p[0])), names = D.flatMap(F => F.planets.map(p => p[1].toLowerCase()));
    check(`seed ${seed}: four fronts of three worlds`, D.length === 4 && D.every(F => F.planets.length === 3));
    check(`seed ${seed}: world ids unique and not Varn Reach's`, new Set(ids).size === ids.length && !ids.some(i => ['tessaro', 'mirrin', 'kelvarek'].includes(i)), ids);
    check(`seed ${seed}: no real Star Wars planet names`, !names.some(n => r(`GX_CANON.has(${JSON.stringify(n.split(' ')[0])})`)), names);
    check(`seed ${seed}: exactly one hard front`, D.filter(F => F.fleets.CIS[0][1].includes('lucrehulk')).length === 1);
    check(`seed ${seed}: every lane joins two of its worlds`, D.every(F => F.lanes.every(([x, y]) => F.planets.some(p => p[0] === x) && F.planets.some(p => p[0] === y))));
    check(`seed ${seed}: fronts apart from each other and from Varn Reach`, D.every((F, i) => Math.hypot(F.x - 0.71, F.y - 0.64) >= 0.23 && D.every((G, j) => i === j || Math.hypot(F.x - G.x, F.y - G.y) >= 0.19)));
  }
}

console.log('five sectors, all live');
r('createWorld(777); PL.started = true; PL.observer = true;');
{
  const live = r('liveSectorIds()');
  check('all five sectors are built and live', live.length === 5 && live[0] === 'varn', live);
  for (const id of live) {
    const s = r(`withSector('${id}', () => ({ id: activeSec(), planets: Object.keys(W.planets).length, rep: liveBns(REP).length, cis: liveBns(CIS).length, fleets: liveFleets(REP).length + liveFleets(CIS).length }))`);
    check(`${id}: worlds, both armies and fleets`, s.id === id && s.planets >= 3 && s.rep > 0 && s.cis > 0 && s.fleets > 0, s);
  }
  check('back in Varn Reach after looking into the others', r('activeSec()') === 'varn' && !!r("W.planets.tessaro"));
  const f2planets = r("withSector('f2', () => Object.keys(W.planets).join(','))");
  r("activateSector('f2')");
  check('switching the view swaps the whole sector in', r('activeSec()') === 'f2' && r("Object.keys(W.planets).join(',')") === f2planets);
  r("activateSector('varn')");
  check('and back', r('activeSec()') === 'varn' && !!r('W.planets.tessaro') && !r('secHolder("varn").detail'));
  // an order sent inside a sector is carried out in that sector, wherever the player is looking
  r(`globalThis.__ran = null; withSector('f3', () => sendOrder(REP, 3, 'test order', () => { __ran = activeSec(); }));`);
  r('W.t += 30; processMessages();');
  check('an order runs in the sector it was given in', r('__ran') === 'f3', r('__ran'));
}

console.log('a few days of war');
{
  for (let i = 0; i < 2400; i++) r('W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();');
  const bad = r(`(() => { const out = [];
    for (const s of SIDES) { const S = W.sides[s]; for (const k of ['approval', 'credits']) if (!Number.isFinite(S[k]) || (k === 'approval' && (S[k] < 0 || S[k] > 100))) out.push(s + ' ' + k + ' ' + S[k]); }
    for (const id of liveSectorIds()) withSector(id, () => { for (const P of Object.values(W.planets)) if (!(P.control >= 0 && P.control <= 1)) out.push(id + ' ' + P.id + ' control ' + P.control);
      for (const bn of Object.values(W.battalions)) if (bn.status !== 'destroyed' && !Number.isFinite(bnInf(bn))) out.push(id + ' battalion ' + bn.id); });
    return out; })()`);
  check('approval, credits and control stay sane in every sector', bad.length === 0, bad.slice(0, 5));
  const secs = r(`[...new Set(W.events.filter(e => e.t > 60).map(e => e.sec))].filter(Boolean)`);
  check('the war goes on in every sector (news from each)', ['varn', 'f1', 'f2', 'f3', 'f4'].every(id => secs.includes(id)), secs);
  const battles = r(`liveSectorIds().reduce((n, id) => n + withSector(id, () => Object.values(W.battles).length), 0)`);
  check('battles have been fought', battles >= 5, battles);
}

console.log('pathfinding');
{
  // (the biggest fight going in Varn Reach)
  r(`var B = Object.values(W.battles).filter(b => b.status === 'active' && !b.abstractOnly).sort((a, b) => (battleBns(b, REP).length + battleBns(b, CIS).length) - (battleBns(a, REP).length + battleBns(a, CIS).length))[0]; heatBattle(B); var T = B.tac;`);
  // find a wall: a blocked tile with open ground on both sides of it
  const res = r(`(() => { const m = T.map;
    for (let y = 20; y < MH - 20; y++) for (let x = 20; x < MW - 20; x++) { const i = tIdx(x, y);
      if (!m.pass[i] && m.pass[tIdx(x - 3, y)] && m.pass[tIdx(x + 3, y)]) {
        const p = navAStar(m, x - 3 + 0.5, y + 0.5, x + 3 + 0.5, y + 0.5, 9);
        return { clear: navLineClear(m, x - 2.5, y + 0.5, x + 3.5, y + 0.5), path: p ? p.length : null, ends: p && p.length ? p[p.length - 1] === tIdx(x + 3, y) : false, through: p ? p.some(j => !m.pass[j]) : null };
      } }
    return null; })()`);
  check('a straight line through a wall is not clear', res && res.clear === false, res);
  check('a path goes around it, to the spot, over open ground only', res && res.path > 0 && res.ends && res.through === false, res);
}

console.log('a battle');
{
  r(`globalThis.__shots = { REP: 0, CIS: 0 }; const ff = fireAt; globalThis.fireAt = function (tac, u) { __shots[u.side]++; return ff.apply(this, arguments); };`);
  const before = r(`({ REP: T.units.filter(u => u.side === REP && u.st === ST_ALIVE).length, CIS: T.units.filter(u => u.side === CIS && u.st === ST_ALIVE).length })`);
  for (let i = 0; i < 450 && r('!!B.tac'); i++) r('simAdvance(TAC_DT)');
  const after = r(`B.tac ? ({ REP: T.units.filter(u => u.side === REP && u.st === ST_ALIVE).length, CIS: T.units.filter(u => u.side === CIS && u.st === ST_ALIVE).length }) : null`);
  const shots = r('__shots');
  check('both sides fire', shots.REP > 50 && shots.CIS > 50, shots);
  check('soldiers fall on at least one side', !after || after.REP < before.REP || after.CIS < before.CIS, { before, after });
  if (!r('!!B.tac')) r(`B = Object.values(W.battles).find(b => b.status === 'active' && !b.abstractOnly); if (B) { heatBattle(B); T = B.tac; }`);
  if (r('!!(B && B.tac)')) {
    const nanPos = r(`T.units.filter(u => u.st === ST_ALIVE && !(Number.isFinite(u.x) && Number.isFinite(u.y))).length`);
    check('nobody is lost off the map', nanPos === 0, nanPos);
    // the orbital ion strike shuts down droids and vehicles where they are thickest
    const droids = r(`T.units.filter(u => u.side === CIS && u.st === ST_ALIVE && (u.T.droid || u.T.veh) && !u.T.struct && !u.T.air).length`);
    if (droids >= 20) {
      r(`tacOrbitalStrike(T, REP, true)`);
      for (let i = 0; i < 75; i++) r('simAdvance(TAC_DT)');
      const stunned = r(`B.tac ? T.units.filter(u => u.side === CIS && u.st === ST_ALIVE && u.stunUntil > T.t).length : -1`);
      check('an orbital ion strike shuts down droids', stunned >= 10, { droids, stunned });
    } else console.log('  (skipped the ion check: too few droids left)');
  }
}

console.log(`${passed} passed, ${failed} failed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(failed ? 1 : 0);

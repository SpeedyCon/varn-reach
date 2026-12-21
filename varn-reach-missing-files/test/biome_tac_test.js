// Tactical runs on a jungle and a foundry-world battlefield, plus a level-0 soldier smoke test.
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
r('createWorld(1977);');
// a Kelvarek battle: land a Republic battalion next to the Slag Fields and attack
r(`(() => { const bn = mkBattalion(REP, null, 'kelvarek', 'ke_cinder', 1); bn.status = 'idle'; W.nodes.ke_cinder.owner = REP; orderBattalionMove(bn, 'ke_elev'); })()`);
for (let i = 0; i < 300; i++) r('W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();');
const ids = r(`JSON.stringify(Object.values(W.battles).filter(b => b.status === 'active').map(b => [b.id, b.nodeId, b.planetId]))`);
console.log('active battles', ids);
for (const pl of ['mirrin', 'kelvarek']) {
  const bid = r(`(Object.values(W.battles).find(b => b.status === 'active' && b.planetId === '${pl}') || {}).id`);
  const node = r(`(W.battles[${bid || 0}] || {}).nodeId`);
  if (!bid) { console.log('no battle at', node); continue; }
  r(`heatBattle(W.battles[${bid}]);`);
  const t0 = Date.now(); let worst = 0;
  for (let s = 0; s < 1800; s++) {
    const a = Date.now();
    r(`(() => { const b = W.battles[${bid}]; if (b.status !== 'active' || !b.hot) return; tacticalStep(b.tac, TAC_DT); W.t += TAC_DT; if (Math.round(W.t * 10) % 5 === 0) { strategicStep(STRAT_DT); processMessages(); } })()`);
    worst = Math.max(worst, Date.now() - a);
    if (s % 600 === 0) console.log(node, r(`(() => { const b = W.battles[${bid}]; if (!b.tac) return 'cooled/over ' + b.status + ' ' + b.winner; return 'T' + b.tac.t.toFixed(0) + ' REP ' + b.tac.units.filter(u => u.side === 'REP' && u.st === 0).length + ' CIS ' + b.tac.units.filter(u => u.side === 'CIS' && u.st === 0).length + ' lanes ' + b.lanes.map(l => l.p.toFixed(2)) + ' shots ' + b.tac.stats.shots + ' biome ' + b.tac.map.biome; })()`));
  }
  console.log(node, 'ms per sim second', ((Date.now() - t0) / 180).toFixed(1), 'worst step', worst, r(`W.battles[${bid}].status + ' ' + (W.battles[${bid}].winner || '')`));
  r(`(() => { const b = W.battles[${bid}]; if (b.hot) coolBattle(b); })()`);
}
// ---- level 0: a clone trooper on Mirrin ----
const bid = r(`(Object.values(W.battles).find(b => b.status === 'active' && b.planetId === 'mirrin') || {}).id`);
if (bid) {
  r(`(() => { const b = W.battles[${bid}]; const bn = battleBns(b, REP)[0]; const co = bn.companies.find(c => !c.armor); const g = co.groups.find(x => x.kind === 'clone_squad' && x.strength > 5);
     PL.side = REP; PL.lvl = 0; PL.observer = false; PL.started = true; PL.delegate = false; PL.bnId = bn.id; PL.coId = co.id; PL.grpId = g.id; PL.planetId = 'mirrin'; PL.soldier = null; })()`);
  r(`heatBattle(W.battles[${bid}]);`);
  console.log('pc attached:', r(`PLC.ref ? PLC.ref.nm + ' hp ' + PLC.ref.hp.toFixed(0) + '/' + PLC.ref.maxHp.toFixed(0) + ' at ' + PLC.ref.x.toFixed(1) + ',' + PLC.ref.y.toFixed(1) : 'none'`), 'controlled', r('pcControlled()'));
  const p0 = r('[PLC.ref.x, PLC.ref.y]');
  r(`PLC.keys.add('w');`);
  for (let s = 0; s < 20; s++) r(`tacticalStep(W.battles[${bid}].tac, TAC_DT);`);
  r(`PLC.keys.clear();`);
  console.log('moved from', p0.map(v => v.toFixed(1)).join(','), 'to', r('PLC.ref.x.toFixed(1) + "," + PLC.ref.y.toFixed(1)'), '(W = up-screen: x and y both decrease)');
  // aim at the nearest visible enemy and fire for 6 s
  const tgt = r(`(() => { const u = PLC.ref, tac = W.battles[${bid}].tac; let best = null, bd = 1e9; for (const e of tac.units) { if (e.side === 'CIS' && e.st === 0) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } } } if (best) { PLC.aimX = best.x; PLC.aimY = best.y; } return best ? best.k + ' at ' + bd.toFixed(1) + ' tiles, visible to pc ' + pcSees(tac, best) + ', LOS ' + unitLOS(tac, u, best) : 'none'; })()`);
  console.log('nearest enemy:', tgt);
  r('PLC.firing = true;');
  for (let s = 0; s < 60; s++) r(`tacticalStep(W.battles[${bid}].tac, TAC_DT);`);
  r('PLC.firing = false;');
  console.log('shots', r('PLC.shots'), 'hits', r('PLC.hits'), 'kills', r('PLC.ref.kills'), 'pc hp', r('PLC.ref.hp.toFixed(0)'), 'st', r('PLC.ref.st'));
  r(`(() => { const tac = W.battles[${bid}].tac; const u = PLC.ref; console.log('cover search:', pcCover(tac, u), JSON.stringify(PLC.goto)); console.log('grenade:', pcGrenade(tac, u) || 'thrown', 'left', PLC.grenades); })()`);
  // persistence through cool / heat
  const nm = r('PLC.ref.nm');
  r(`coolBattle(W.battles[${bid}]); heatBattle(W.battles[${bid}]);`);
  console.log('after cool/heat, pc:', r('PLC.ref ? PLC.ref.nm : "none"'), 'same soldier', r('PLC.ref && PLC.ref.nm') === nm, 'boost', r('PLC.ref && PLC.ref.maxHp'));
}

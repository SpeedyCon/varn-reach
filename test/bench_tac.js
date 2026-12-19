// Watched (hot) battle benchmark: speed per tactical step, pinning, breaking, length, who wins.
// usage: node test/bench_tac.js [node=meret] [seed=1977] [maxSteps=6000]
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
const node = process.argv[2] || 'meret', seed = +process.argv[3] || 1977, maxSteps = +process.argv[4] || 6000;
r(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
let bid = r(`(Object.values(W.battles).find(b => b.nodeId === '${node}' && b.status === 'active') || {}).id`);
if (!bid) { r(`(() => { const n = W.nodes['${node}']; const own = n.owner; const foe = enemyOf(own); const bn = liveBns(foe).find(b => b.planetId === n.planetId && b.nodeId && !W.nodes[b.nodeId].battleId) || liveBns(foe).find(b => b.planetId === n.planetId); if (bn) { bn.nodeId = '${node}'; bn.status = 'idle'; bn.move = null; } startBattle('${node}', foe); })()`); bid = r(`W.nodes['${node}'].battleId`); }
r(`heatBattle(W.battles[${bid}])`);
const samples = []; let tacMs = 0, steps = 0, worst = 0;
for (let s = 0; s < maxSteps; s++) {
  const a = process.hrtime.bigint();
  const st = r(`(() => { const b = W.battles[${bid}]; if (!b || b.status !== 'active') return 0; if (!b.hot) heatBattle(b); tacticalStep(b.tac, TAC_DT); W.t += TAC_DT; if (Math.round(W.t * 10) % 5 === 0) { strategicStep(STRAT_DT); processMessages(); } return 1; })()`);
  const d = Number(process.hrtime.bigint() - a) / 1e6; tacMs += d; steps++; if (d > worst) worst = d;
  if (!st) break;
  if (s % 50 === 49) samples.push(r(`(() => { const t = W.battles[${bid}].tac; if (!t) return null; const o = {}; for (const side of SIDES) { const us = t.units.filter(u => u.side === side && u.st === ST_ALIVE && u.T.inf); o[side] = { n: us.length, pinned: us.filter(u => u.sup > (side === 'CIS' ? 0.5 : 0.68) && (side === 'REP' || u.k === 'b1')).length / Math.max(1, us.length), sup2: us.filter(u => u.sup > 0.35).length / Math.max(1, us.length), brk: us.filter(u => u.brk).length / Math.max(1, us.length), sup: us.reduce((a, u) => a + u.sup, 0) / Math.max(1, us.length) }; } return o; })()`));
}
const b = r(`(() => { const b = W.battles[${bid}]; return { status: b.status, winner: b.winner, reason: b.reason, lossR: Math.round(b.losses.REP), lossC: Math.round(b.losses.CIS), tacT: b.tac ? b.tac.t : b.hotTime } })()`);
const S = samples.filter(Boolean), avg = (side, k) => S.reduce((a, x) => a + x[side][k], 0) / Math.max(1, S.length), mx = (side, k) => Math.max(0, ...S.map(x => x[side][k]));
console.log(`${node} seed ${seed}: ${b.status === 'over' ? (b.winner + ' won (' + b.reason + ')') : 'still going'} after ${(steps * 0.1 / 60).toFixed(1)} min | losses REP ${b.lossR} CIS ${b.lossC}`);
console.log(`  REP pinned avg ${(avg('REP', 'pinned') * 100).toFixed(0)}% max ${(mx('REP', 'pinned') * 100).toFixed(0)}% · broken avg ${(avg('REP', 'brk') * 100).toFixed(0)}% max ${(mx('REP', 'brk') * 100).toFixed(0)}% · sup ${avg('REP', 'sup').toFixed(2)}`);
console.log(`  REP under fire (sup>0.35) avg ${(avg('REP', 'sup2') * 100).toFixed(0)}%`);
console.log(`  CIS B1 halted avg ${(avg('CIS', 'pinned') * 100).toFixed(0)}% max ${(mx('CIS', 'pinned') * 100).toFixed(0)}% · sup ${avg('CIS', 'sup').toFixed(2)}`);
console.log(`  speed: ${(tacMs / steps).toFixed(2)} ms per tactical step (worst ${worst.toFixed(1)} ms) — ${(1000 / (tacMs / steps) * 0.1).toFixed(0)}× real time possible`);

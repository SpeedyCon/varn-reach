// Watch one battle in full detail: performance, casualties and outcome.
const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
const node = process.argv[2] || 'ridge', secs = +process.argv[3] || 300, seed = +process.argv[4] || 1977;
run(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
run(`var B = W.battles[W.nodes['${node}'].battleId]; heatBattle(B);`);
console.log(run(`'units: ' + B.tac.units.length + ' REP ' + B.tac.units.filter(u=>u.side==='REP').length + ' CIS ' + B.tac.units.filter(u=>u.side==='CIS').length`));
const t0 = Date.now(); let worst = 0, last = Date.now();
for (let i = 0; i < secs * 10; i++) {
  const a = Date.now();
  run('simAdvance(TAC_DT)');
  const d = Date.now() - a; if (d > worst) worst = d;
  if (i % 300 === 0 || !run('!!(B.tac)')) {
    console.log(run(`fmtT(W.t) + ' ' + (B.tac ? 'REP ' + B.tac.units.filter(u=>u.side==='REP'&&u.st===0).length + ' CIS ' + B.tac.units.filter(u=>u.side==='CIS'&&u.st===0).length + ' shut ' + B.tac.units.filter(u=>u.st===2).length + ' lanes ' + B.lanes.map(l=>l.p.toFixed(2)).join(',') + ' objs ' + B.objectives.filter(o=>o.kind==='cp').map(o=>o.owner[0]).join('') + ' relay ' + B.relayAlive + ' shots ' + B.tac.stats.shots + ' bolts ' + B.tac.fx.bolts.length + ' flow ' + B.tac.flow.size : 'ENDED ' + B.status + ' ' + B.winner + ' ' + B.reason)`));
  }
  if (!run('!!(B.tac)')) break;
}
const ms = Date.now() - t0;
console.log('real ms', ms, 'per sim second', (ms / secs).toFixed(1), 'worst step ms', worst);
console.log(run(`'losses REP ' + B.losses.REP.toFixed(0) + ' CIS ' + B.losses.CIS.toFixed(0)`));

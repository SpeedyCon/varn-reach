const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
run(`createWorld(1977); PL.started = true; PL.observer = true; var B = W.battles[W.nodes['ridge'].battleId]; heatBattle(B);`);
// time individual pieces
const time = (label, code, n) => { const a = process.hrtime.bigint(); for (let i = 0; i < (n||1); i++) run(code); const ms = Number(process.hrtime.bigint() - a) / 1e6 / (n||1); console.log(label.padEnd(20), ms.toFixed(2), 'ms'); };
time('rebuildCells', 'rebuildCells(B.tac)', 20);
time('computeVis REP', 'computeVis(B.tac, "REP")', 5);
time('computeVis CIS', 'computeVis(B.tac, "CIS")', 5);
time('dijkstra', 'dijkstra(B.tac.map, 4000)', 5);
time('tacticalStep x10', 'tacticalStep(B.tac, 0.1)', 10);
time('tacticalStep x10', 'tacticalStep(B.tac, 0.1)', 10);
console.log('flow fields', run('B.tac.flow.size'));

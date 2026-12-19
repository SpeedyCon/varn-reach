// Compare detailed vs statistical resolution of the same battle from the same start state.
const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
const node = process.argv[2] || 'ridge', secs = +process.argv[3] || 120, seed = +process.argv[4] || 1977;
function snap(label) { return run(`(() => { const b = W.battles[W.nodes['${node}'].battleId] || Object.values(W.battles).find(x => x.nodeId === '${node}'); return { label: '${label}', t: W.t, rep: b ? battleInf(b,'REP') : -1, cis: b ? battleInf(b,'CIS') : -1, lanes: b ? b.lanes.map(l => +l.p.toFixed(2)) : [], status: b && b.status, winner: b && b.winner }; })()`); }
// detailed
run(`createWorld(${seed}); PL.started = true; PL.observer = true; W.calib = true; var B = W.battles[W.nodes['${node}'].battleId]; heatBattle(B);`);
const a0 = snap('tac start');
for (let i = 0; i < secs * 10 && run('!!B.tac'); i++) run('simAdvance(TAC_DT)');
run('if (B.tac) syncAbstract(B.tac, true)');
const a1 = snap('tac end');
// statistical
run(`createWorld(${seed}); PL.started = true; PL.observer = true; W.calib = true; var B = W.battles[W.nodes['${node}'].battleId];`);
for (let i = 0; i < secs * 2; i++) run('simAdvance(STRAT_DT)');
const b1 = snap('abs end');
for (const s of [a0, a1, b1]) console.log(JSON.stringify(s));
console.log('tac losses  REP', (a0.rep - a1.rep).toFixed(0), 'CIS', (a0.cis - a1.cis).toFixed(0));
console.log('abs losses  REP', (a0.rep - b1.rep).toFixed(0), 'CIS', (a0.cis - b1.cis).toFixed(0));

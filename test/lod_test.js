// Heat -> cool -> heat round trips must preserve the battle state and never throw.
const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
run(`createWorld(7); PL.started = true; PL.observer = true; var B = W.battles[W.nodes['ridge'].battleId];`);
const st = () => run(`'t=' + fmtT(W.t) + ' hot=' + B.hot + ' status=' + B.status + ' REP=' + battleInf(B,'REP').toFixed(0) + ' CIS=' + battleInf(B,'CIS').toFixed(0) + ' lanes=' + B.lanes.map(l=>l.p.toFixed(2)) + ' objs=' + B.objectives.filter(o=>o.kind==='cp').map(o=>o.owner[0]).join('') + ' relay=' + B.relayAlive + (B.tac ? ' units=' + B.tac.units.filter(u=>u.st===0).length : '')`);
for (let cycle = 0; cycle < 4 && run(`B.status==='active'`); cycle++) {
  run('heatBattle(B)'); console.log('heat  ', st());
  for (let i = 0; i < 600 && run('!!B.tac'); i++) run('simAdvance(TAC_DT)');
  console.log('run60 ', st());
  run('if (B.tac) coolBattle(B)'); console.log('cool  ', st());
  for (let i = 0; i < 120; i++) run('simAdvance(STRAT_DT)');
  console.log('abs60 ', st());
}
// heat every other battle once
console.log(run(`Object.values(W.battles).filter(b=>b.status==='active'&&!b.abstractOnly).map(b=>{ heatBattle(b); for(let i=0;i<100&&b.tac;i++) simAdvance(TAC_DT); if (b.tac) coolBattle(b); return b.name+':ok'; }).join(' ')`));
for (const type of ['ridge','city','oasis','canyon','fort','foundry','array','outpost','lz','depot']) { run(`var mm = genBattleMap(123, '${type}', null)`); console.log(type, 'passable', run('mm.pass.reduce((a,b)=>a+b,0)'), 'objs', run('mm.obj.length')); }

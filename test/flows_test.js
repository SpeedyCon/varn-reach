// Exercise rarely-hit tactical paths: withdrawal while watched, gunship extract/insert, droideka rush, battle end while hot.
const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
run(`createWorld(5); PL.started = true; PL.observer = true; var B = W.battles[W.nodes['ridge'].battleId]; heatBattle(B); var T = B.tac;`);
const step = n => { for (let i = 0; i < n; i++) run('simAdvance(TAC_DT)'); };
step(50);
// gunship extraction of a REP squad
run(`var G = [...T.groups.values()].find(g => g.side === 'REP' && g.kind === 'clone_squad'); var ok1 = gunshipExtract(T, G);`);
step(250);
console.log('extract ok', run('ok1'), 'offmap', run('G.offmap'), 'aboard', run(`G.members.filter(u=>u.st===ST_GONE).length`), 'alive on map', run(`G.members.filter(u=>u.st===ST_ALIVE).length`));
run(`var ok2 = gunshipInsert(T, G, 40, 80);`);
step(200);
console.log('insert ok', run('ok2'), 'offmap', run('G.offmap'), 'on map', run(`G.members.filter(u=>u.st===ST_ALIVE).length`));
// droideka rush
run(`var CO = [...T.cos.values()].find(c => c.side === 'CIS' && c.groups.some(g => g.kind === 'dk_squad')); var ok3 = droidekaRush(T, CO, 48, 60);`);
step(60);
console.log('droideka rush', run('ok3'), run(`CO.groups.find(g=>g.kind==='dk_squad').members.map(u => u.x.toFixed(0)+','+u.y.toFixed(0)+(u.dep?' dep':'')).join(' ')`));
// artillery, air, orbital (force superiority)
run(`W.systems.tessaro.orbit.control = 1; W.systems.tessaro.orbit.cd.REP = 0; B.support.REP.arty = 0; B.support.REP.air = 0;`);
console.log('support calls', run(`[callArtillery(T,'REP',48,40), callAirStrike(T,'REP',48,40), callOrbital(T,'REP',48,10)].join(',')`));
step(150);
console.log('relay alive after orbital on relay area?', run('B.relayAlive'), 'craters', run('T.map.craters.length'));
// withdrawal of a battalion while the battle is watched
run(`var BN = battleBns(B, 'REP')[0]; orderBattalionMove(BN, 'anvil');`);
console.log('pending move', run('JSON.stringify(BN.pendingMove)'));
step(400);
console.log('after withdraw: status', run('BN.status'), 'move', run('JSON.stringify(BN.move && {to: BN.move.to})'), 'battle status', run('B.status'), 'hot', run('B.hot'));
// a fresh battle that ends while hot
run(`createWorld(9); PL.started = true; PL.observer = true; var B2 = W.battles[W.nodes['meret'].battleId]; for (const bn of battleBns(B2,'CIS')) for (const g of allGroups(bn)) g.strength = Math.min(g.strength, 2); heatBattle(B2);`);
for (let i = 0; i < 1200 && run('B2.status === "active"'); i++) run('simAdvance(TAC_DT)');
console.log('battle end while hot:', run('B2.status'), run('B2.winner'), run('B2.reason'), 'hot', run('B2.hot'), 'hotBattleId', run('W.hotBattleId'), 'node owner', run('W.nodes.meret.owner'));

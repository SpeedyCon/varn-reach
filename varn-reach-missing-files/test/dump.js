const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
const seed = +process.argv[2] || 1977, mins = +process.argv[3] || 30;
run(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
for (let i = 0; i < mins * 120; i++) run(`W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();`);
console.log(run(`(() => {
  let o = fmtT(W.t) + '\\n';
  for (const id in W.nodes) { const n = W.nodes[id]; o += id.padEnd(8) + (n.owner||'-') + ' ' + W.theaters[n.theaterId].name.padEnd(10) + ' R:' + bnsAt(id,'REP').map(b=>b.name.split(' ')[0]+'('+b.status+','+Math.round(bnInf(b))+')').join(',') + '  C:' + bnsAt(id,'CIS').map(b=>b.status[0]+Math.round(bnInf(b))).join(',') + '\\n'; }
  for (const th in W.theaters) o += th + ' posture ' + JSON.stringify(W.theaters[th].posture) + '\\n';
  o += 'moving: ' + liveBns().filter(b=>b.move).map(b=>b.side+':'+b.move.from+'>'+b.move.to).join(' ') + '\\n';
  o += 'embarked: ' + liveBns().filter(b=>b.status==='embarked').map(b=>b.side+':'+b.name).join(' ') + '\\n';
  o += 'planets: ' + Object.values(W.planets).map(p=>p.id+' R'+bnsOnPlanet(p.id,'REP').length+' C'+bnsOnPlanet(p.id,'CIS').length).join(' ') + '\\n';
  o += 'fleets: ' + liveFleets().map(f=>f.side+':'+f.name+'@'+(f.loc.sys||('>'+f.loc.to))+'['+f.ships.map(s=>SHIP[s.cls].short).join(',')+'] troops'+f.troops.length+' '+f.stance).join('\\n  ') + '\\n';
  o += 'siege ' + JSON.stringify(W.planets.tessaro.siege) + ' lz ' + JSON.stringify(W.planets.tessaro.lz);
  return o; })()`));

// Headless run of the whole war at the strategic level (no battle is watched).
const load = require('./load');
const files = load();
const vm = require('vm');
const run = s => vm.runInThisContext(s);
const seed = +process.argv[2] || 1977;
const mins = +process.argv[3] || 40;
run(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
const t0 = Date.now();
function summary() {
  return run(`(() => {
    const s = {};
    s.t = (typeof fmtDate === 'function' ? fmtDate(W.t) + ' ' : '') + fmtT(W.t);
    s.ctl = Object.keys(W.planets).map(k => k.slice(0,4) + ':' + W.planets[k].control.toFixed(2) + '/o' + W.systems[k].orbit.control.toFixed(2)).join(' ');
    s.bns = SIDES.map(x => x + ':' + liveBns(x).length + '(' + Math.round(sumOf(liveBns(x), bnInf)) + ')').join(' ');
    s.ships = SIDES.map(x => x + ':' + sumOf(liveFleets(x), f => f.ships.length)).join(' ');
    s.battles = Object.values(W.battles).filter(b => b.status === 'active').map(b => (b.nodeId || b.planetId) + '[' + b.lanes.map(l => l.p.toFixed(2)).join(',') + '] ' + Math.round(battleInf(b,'REP')) + 'v' + Math.round(battleInf(b,'CIS'))).join(' | ');
    s.pol = SIDES.map(x => x + ' ap' + W.sides[x].approval.toFixed(0) + ' cr' + Math.round(W.sides[x].credits) + ' q' + W.sides[x].queue.length).join(' ');
    s.own = Object.values(W.nodes).map(n => n.id.replace('mi_','m.').replace('ke_','k.').slice(0,5) + (n.owner === 'REP' ? 'R' : 'C')).join(' ');
    return s;
  })()`);
}
let lastPrint = -1;
const steps = mins * 60 / 0.5;
for (let i = 0; i < steps; i++) {
  run(`W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();`);
  const t = run('W.t');
  if (Math.floor(t / 120) !== lastPrint) {
    lastPrint = Math.floor(t / 120);
    const s = summary();
    console.log(`${s.t} | ${s.ctl} | bns ${s.bns} | ships ${s.ships} | ${s.pol}`);
    console.log(`        nodes: ${s.own}`);
    if (s.battles) console.log(`        battles: ${s.battles}`);
  }
  if (run('!!W.over')) { console.log('OVER:', run('JSON.stringify(W.over)')); break; }
}
console.log('real ms', Date.now() - t0);
const evs = run(`W.events.filter(e => e.kind === 'major').map(e => fmtDate(e.t) + ' ' + (e.side||'--') + ' ' + e.text).join('\\n')`);
console.log(evs);

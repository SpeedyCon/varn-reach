// Campaign-level summary for several seeds: control per day, approvals, phase results, verdict.
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
const seeds = (process.argv[2] || '1977,42,7').split(',').map(Number), mins = +process.argv[3] || 125;
for (const seed of seeds) {
  r(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
  const t0 = Date.now(); let lastDay = 0, out = [];
  for (let i = 0; i < mins * 120; i++) {
    r('W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();');
    const d = Math.floor(r('dayOf(W.t)'));
    if (d !== lastDay) { lastDay = d; out.push(r(`'D' + ${d} + ' T' + W.planets.tessaro.control.toFixed(2) + ' M' + W.planets.mirrin.control.toFixed(2) + ' K' + W.planets.kelvarek.control.toFixed(2) + ' ap' + W.sides.REP.approval.toFixed(0) + '/' + W.sides.CIS.approval.toFixed(0) + ' bn' + liveBns('REP').length + '/' + liveBns('CIS').length + ' sh' + sumOf(liveFleets('REP'), f=>f.ships.length) + '/' + sumOf(liveFleets('CIS'), f=>f.ships.length)`)); }
    if (r('!!W.over')) { out.push('OVER ' + r('fmtDate(W.t) + " " + W.over.winner')); break; }
  }
  console.log(`== seed ${seed} (${Date.now() - t0} ms)`);
  console.log(out.join('\n'));
  console.log(r(`W.campaign.results.map(x => x.name + ': R ' + x.met.REP.map(b => b ? 'Y' : 'n').join('') + ' C ' + x.met.CIS.map(b => b ? 'Y' : 'n').join('')).join(' | ')`));
  console.log(r(`W.campaign.verdict ? W.campaign.verdict.title + ' (' + W.campaign.verdict.score.toFixed(1) + ')' : 'no verdict'`));
}

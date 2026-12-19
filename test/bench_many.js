// Runs bench_one.js for many seeds, two at a time, and summarises.
// usage: node test/bench_many.js [nSeeds=12] [minutes=125] [firstSeed=1]
const { spawn } = require('child_process'), path = require('path');
const n = +process.argv[2] || 12, mins = +process.argv[3] || 125, first = +process.argv[4] || 1;
const seeds = Array.from({ length: n }, (_, i) => first + i * 37);
const res = [];
let next = 0, running = 0;
function launch() {
  while (running < (+process.env.PAR || 2) && next < seeds.length) {
    const seed = seeds[next++]; running++;
    const p = spawn('node', [path.join(__dirname, 'bench_one.js'), String(seed), String(mins)]);
    let out = '', err = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('close', () => {
      running--;
      try { const j = JSON.parse(out.trim().split('\n').pop()); res.push(j); console.log(`seed ${j.seed}: ${j.verdict || (j.over ? 'OVER ' + j.over : '?')} (${j.score}) day ${j.day} T${j.ctl.T} M${j.ctl.M} K${j.ctl.K} ap ${j.ap.REP}/${j.ap.CIS} obj ${j.obj.REP} vs ${j.obj.CIS} | fleet moves ${j.fleetMoves} rev ${j.fleetReversals} cross ${j.crossings} icpt ${j.intercepts} | jedi ${j.jedi.alive} alive, ${j.jedi.fallen} fell, in battle ${j.jedi.inBattlePct}% idle ${j.jedi.idlePct}% | battles ${j.battles} avg ${j.avgBattleMin}m | ${j.ms} ms (worst step ${j.worstStepMs} ms)${j.extra ? ' | ' + JSON.stringify(j.extra) : ''}`); }
      catch (e) { console.log('seed', seed, 'FAILED', err.slice(-1500) || out.slice(-500)); }
      if (next < seeds.length) launch(); else if (!running) summary();
    });
  }
}
function summary() {
  const ok = res.filter(j => j.score !== null || j.over);
  const rep = ok.filter(j => (j.over === 'REP') || (j.score !== null && j.score >= 2)).length;
  const cis = ok.filter(j => (j.over === 'CIS') || (j.score !== null && j.score <= -2)).length;
  const stale = ok.length - rep - cis;
  const avg = k => (ok.reduce((s, j) => s + (typeof k === 'function' ? k(j) : j[k]), 0) / Math.max(1, ok.length));
  console.log(`\n== ${ok.length} campaigns: Republic ${rep} · Stalemate ${stale} · Separatist ${cis} | mean score ${avg(j => j.score || 0).toFixed(2)} | mean |score| ${avg(j => Math.abs(j.score || 0)).toFixed(2)}`);
  console.log(`   fleet reversals ${avg('fleetReversals').toFixed(1)} · crossings ${avg('crossings').toFixed(1)} · jedi in battle ${avg(j => j.jedi.inBattlePct).toFixed(0)}% idle ${avg(j => j.jedi.idlePct).toFixed(0)}% fallen ${avg(j => j.jedi.fallen).toFixed(1)} · battles ${avg('battles').toFixed(0)} avg ${avg('avgBattleMin').toFixed(1)} min`);
  console.log(`   ms per campaign ${avg('ms').toFixed(0)} · worst step ${Math.max(...ok.map(j => j.worstStepMs))} ms · events ${avg('events').toFixed(1)}`);
}
launch();

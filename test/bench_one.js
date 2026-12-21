// One headless AI-vs-AI campaign with metrics. Prints one JSON line.
// usage: node test/bench_one.js <seed> [minutes=125]
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
const seed = +process.argv[2] || 1977, mins = +process.argv[3] || 125;
r(`createWorld(${seed}); PL.started = true; PL.observer = true; W.flags = ${process.env.FLAGS || '{}'}; if (W.flags.noAco) for (const bn of Object.values(W.battalions)) for (const c of bn.companies) c.groups = c.groups.filter(g => g.kind !== 'acolyte');
var __M = { moves: [], cross: {}, crossN: 0, jediSamples: 0, jediInBattle: 0, jediIdle: 0, battles: 0, stepMs: [] };
const __sf = sendFleet; sendFleet = function(f, to) { const from = f.loc.sys; const ok = __sf.apply(this, arguments); if (ok) __M.moves.push({ t: W.t, id: f.id, from, to }); return ok; };`);
const t0 = Date.now();
let worst = 0;
for (let i = 0; i < mins * 120; i++) {
  const a = Date.now();
  r('W.t += STRAT_DT; strategicStep(STRAT_DT); processMessages();');
  const d = Date.now() - a; if (d > worst) worst = d;
  if (i % 4 === 0) r(`(() => { const tr = Object.values(W.fleets).filter(f => !f.destroyed && !f.loc.sys && f.loc.from !== 'entry' && W.systems[f.loc.from]);
    for (const a of tr) for (const b of tr) if (a.side === 'REP' && b.side === 'CIS' && a.loc.from === b.loc.to && a.loc.to === b.loc.from && !a.loc.knock && !b.loc.knock && (W.t - a.loc.t0) / (a.loc.t1 - a.loc.t0) + (W.t - b.loc.t0) / (b.loc.t1 - b.loc.t0) > 1.02) { const k = a.id + ':' + b.id; if (!__M.cross[k]) { __M.cross[k] = 1; __M.crossN++; } } })()`);
  if (i % 60 === 0) r(`(() => { for (const bn of Object.values(W.battalions)) { if (bn.destroyed) continue; for (const g of allGroups(bn)) if (g.kind === 'jedi' && g.strength >= 0.5) { __M.jediSamples++; if (bn.status === 'battle') __M.jediInBattle++; else if (bn.status === 'idle' || bn.status === 'reserve') __M.jediIdle++; } } })()`);
  if (i % 20 === 0) r(`(() => { const per = {}; for (const b of Object.values(W.battles)) if (b.status === 'active') per[b.planetId] = (per[b.planetId] || 0) + 1; const m = Math.max(0, ...Object.values(per)); if (m > (__M.maxB || 0)) __M.maxB = m; __M.sumB = (__M.sumB || 0) + Object.values(per).reduce((a, x) => a + x, 0); __M.nB = (__M.nB || 0) + 1; })()`);
  if (r('!!W.over')) break;
}
const ms = Date.now() - t0;
const out = r(`(() => {
  // fleet reversals: a fleet jumping back to where it came from within 6 minutes
  let rev = 0; const last = {};
  for (const m of __M.moves) { const L = last[m.id]; if (L && L.from === m.to && m.t - L.t < 360) rev++; last[m.id] = m; }
  const C = W.campaign;
  const bs = Object.values(W.battles);
  const done = bs.filter(b => b.status === 'over');
  return {
    seed: W.seed, day: +dayOf(W.t).toFixed(2), over: W.over ? W.over.winner : null,
    verdict: C.verdict ? C.verdict.title : null, score: C.verdict ? +C.verdict.score.toFixed(2) : null,
    ctl: { T: +W.planets.tessaro.control.toFixed(2), M: +W.planets.mirrin.control.toFixed(2), K: +W.planets.kelvarek.control.toFixed(2) },
    ap: { REP: Math.round(W.sides.REP.approval), CIS: Math.round(W.sides.CIS.approval) },
    obj: { REP: C.score.REP + '/' + C.due.REP, CIS: C.score.CIS + '/' + C.due.CIS },
    bn: { REP: liveBns('REP').length, CIS: liveBns('CIS').length },
    ships: { REP: sumOf(liveFleets('REP'), f => f.ships.length), CIS: sumOf(liveFleets('CIS'), f => f.ships.length) },
    fleetMoves: __M.moves.length, fleetReversals: rev, crossings: __M.crossN, intercepts: W.intercepts || 0,
    jedi: { alive: Object.values(W.battalions).filter(b => !b.destroyed).reduce((n, b) => n + allGroups(b).filter(g => g.kind === 'jedi' && g.strength >= 0.5).length, 0), fallen: (W.fallen || []).length, wounded: (W.jediWoundCount || 0), inBattlePct: Math.round(100 * __M.jediInBattle / Math.max(1, __M.jediSamples)), idlePct: Math.round(100 * __M.jediIdle / Math.max(1, __M.jediSamples)) },
    battles: bs.length, avgBattleMin: +(done.reduce((s, b) => s + (b.endT - b.startT), 0) / Math.max(1, done.length) / 60).toFixed(1),
    lossesInf: { REP: Math.round(W.stats.REP.infLost), CIS: Math.round(W.stats.CIS.infLost) },
    events: Object.keys(C.fired || {}).length,
    xfer: W.events.filter(e => /redeployed/.test(e.text)).length, clashes: W.roadClashes || 0, maxBattles: __M.maxB || 0, avgBattles: +((__M.sumB || 0) / Math.max(1, __M.nB || 1)).toFixed(1), fronts: W.galaxy.fronts.map(F => +F.b.toFixed(2)),
    phases: C.results.map(x => x ? x.met.REP.filter(Boolean).length + '-' + x.met.CIS.filter(Boolean).length : '?').join(' '),
    extra: { reinf: W.reinfSent || null, votes: SIDES.map(s => (W.sides[s].pol.reinfHist || []).map(h => h.res[0] + h.n).join('')).join('|'), phaseEnd: (C.span || []).map(x => x && x.to ? dayOf(x.to).toFixed(1) : '-').join(' ') },
  };
})()`);
out.ms = ms; out.worstStepMs = worst;
console.log(JSON.stringify(out));

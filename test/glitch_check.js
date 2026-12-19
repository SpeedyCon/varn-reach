// Glitch checker: watches battles in full detail and counts soldiers that misbehave.
//   oscillating — walking back and forth on the spot (lots of steps, almost no ground covered)
//   stuck       — trying to walk but not getting anywhere
//   silent      — an enemy in plain sight and in range for a long time, and no shot fired
// Usage: node test/glitch_check.js [secondsPerBattle=240] [battles=4] [seed=1977] [--detail]
const load = require('./load'); load();
const vm = require('vm'); const run = s => vm.runInThisContext(s);
const secs = +process.argv[2] || 240, nBattles = +process.argv[3] || 4, seed = +process.argv[4] || 1977, detail = process.argv.includes('--detail');
run(`createWorld(${seed}); PL.started = true; PL.observer = true;`);
// give the war a moment so a few fights are going
for (let i = 0; i < 40; i++) run('simAdvance(STRAT_DT)');
const ids = run(`Object.values(W.battles).filter(b => b.status === 'active' && battleBns(b, REP).length && battleBns(b, CIS).length).map(b => b.id)`).slice(0, nBattles);
const WIN = 50;   // 5 s of samples at TAC_DT = 0.1
const tot = { unitSec: 0, osc: 0, stuck: 0, silent: 0, oscSilent: 0 };
const cases = [];
globalThis.__G = { WIN };
for (const id of ids) {
  run(`var B = W.battles[${id}]; heatBattle(B); var T = B.tac;`);
  const name = run('B.name');
  const per = { osc: 0, stuck: 0, silent: 0, oscSilent: 0, unitSec: 0 };
  run(`globalThis.__H = new Map();`);
  for (let i = 0; i < secs * 10; i++) {
    run('simAdvance(TAC_DT)');
    if (!run('!!B.tac')) break;
    // sample every soldier; judge each one once a second over the last five seconds
    const judge = i % 10 === 0 && i >= WIN;
    const r = run(`(() => {
      const out = [], H = __H, t = T.t;
      for (const u of T.units) {
        if (u.st !== ST_ALIVE || u.T.struct || u.T.air || !u.T.spd) continue;
        let h = H.get(u); if (!h) { h = { p: [], mv: [], tgt: [], fired: [], blk: [] }; H.set(u, h); }
        h.p.push(u.x, u.y); h.mv.push(u.mv ? 1 : 0); h.tgt.push(u.tgt && u.tgt.st === ST_ALIVE ? 1 : 0); h.fired.push(u.firedT); h.blk.push(u.blk ? 1 : 0);
        if (h.mv.length > __G.WIN) { h.p.splice(0, 2); h.mv.shift(); h.tgt.shift(); h.fired.shift(); h.blk.shift(); }
        if (!${judge} || h.mv.length < __G.WIN || u.stunUntil > t || u.jump) continue;
        let path = 0, rev = 0, px = 0, py = 0;
        for (let k = 2; k < h.p.length; k += 2) {
          const dx = h.p[k] - h.p[k - 2], dy = h.p[k + 1] - h.p[k - 1], d = Math.hypot(dx, dy);
          path += d;
          if (d > 0.02) { if (px * dx + py * dy < -0.3 * Math.hypot(px, py) * d) rev++; px = dx; py = dy; }
        }
        let net = 0; for (let k = 0; k < h.p.length; k += 2) net = Math.max(net, Math.hypot(h.p[k] - h.p[0], h.p[k + 1] - h.p[1]));
        const mvFrac = h.mv.reduce((a, b) => a + b, 0) / h.mv.length;
        const tgtFrac = h.tgt.reduce((a, b) => a + b, 0) / h.tgt.length;
        const firedIn = h.fired[h.fired.length - 1] > t - 5;
        const osc = mvFrac > 0.5 && path > 1.6 && net < 0.9 && rev >= 3;
        const stuck = mvFrac > 0.6 && path < 0.4 && !osc && !(u.k === 'b1' && tgtFrac > 0.5);   // (B1s shooting edge forward slowly on purpose)
        // silent: ready to fire, an enemy he can see within reach of his gun, and nothing fired in five seconds
        let seen = null;
        if (!firedIn && (u.cd || 0) <= 0.3 && !u.T.medic && !u.T.repair && !u.disg && !u.brk && !(u.g && u.g.ftOrd && u.g.ftOrd[u.ft] && u.g.ftOrd[u.ft].type === 'retreat') && !(u.T.droid && u.sig < 0.5) && !(WPN[u.T.w].deploy && u.mv)) {
          const Wp = WPN[u.T.w], R = Wp.rng;
          for (const e of T.units) { if (e.side === u.side || e.st !== ST_ALIVE || e.T.air || (e.T.struct && !e.T.w)) continue; const dd = Math.hypot(e.x - u.x, e.y - u.y); if (dd > R || (Wp.min && dd < Wp.min)) continue; if (unitLOS(T, u, e)) { seen = e; break; } }
        }
        const silent = !!seen && h.tgt.slice(-30).reduce((a, b) => a + b, 0) < 3;
        if (osc || stuck || silent) {
          const o = u.g && u.g.ftOrd ? u.g.ftOrd[u.ft] : null;
          out.push({ k: u.k, side: u.side, osc, stuck, silent, path: +path.toFixed(2), net: +net.toFixed(2), rev, mvFrac: +mvFrac.toFixed(2), tgtFrac: +tgtFrac.toFixed(2),
            order: o ? o.type : null, src: o ? o.src : null, d: +Math.hypot(u.tx - u.x, u.ty - u.y).toFixed(2), blk: h.blk.reduce((a, b) => a + b, 0), sup: +u.sup.toFixed(2), brk: !!u.brk,
            dodge: !!u.dodge, task: !!u.task, x: +u.x.toFixed(1), y: +u.y.toFixed(1), tx: +u.tx.toFixed(1), ty: +u.ty.toFixed(1), flow: !!(o && o.flow), stuckN: u.stuck || 0,
            cd: +(u.cd || 0).toFixed(2), sig: u.sig, gAI: u.g ? u.g.plan && u.g.plan.kind : null });
        }
      }
      return out;
    })()`);
    if (judge) per.unitSec += run(`T.units.filter(u => u.st === ST_ALIVE && !u.T.struct && !u.T.air && u.T.spd).length`);
    for (const c of r) { if (c.osc) per.osc++; if (c.stuck) per.stuck++; if (c.silent) per.silent++; if (c.osc && c.silent) per.oscSilent++; if (cases.length < 400) cases.push(Object.assign({ battle: name, t: i / 10 }, c)); }
  }
  for (const k in per) tot[k] += per[k];
  console.log(`${name}: unit-seconds ${per.unitSec} | oscillating ${per.osc} (${(per.osc / per.unitSec * 1000).toFixed(1)}‰) · stuck ${per.stuck} · silent ${per.silent} · oscillating and silent ${per.oscSilent}`);
  run('if (B.tac) coolBattle(B);');
}
console.log(`TOTAL unit-seconds ${tot.unitSec} | oscillating ${tot.osc} (${(tot.osc / tot.unitSec * 1000).toFixed(1)}‰) · stuck ${tot.stuck} (${(tot.stuck / tot.unitSec * 1000).toFixed(1)}‰) · silent ${tot.silent} (${(tot.silent / tot.unitSec * 1000).toFixed(1)}‰) · both ${tot.oscSilent}`);
if (detail) {
  const by = (f) => { const m = {}; for (const c of cases) { const k = f(c); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12); };
  const osc = cases.filter(c => c.osc);
  console.log('oscillating by kind', JSON.stringify(by.call(null, c => c.osc ? c.k : '-').filter(e => e[0] !== '-')));
  console.log('oscillating by order', JSON.stringify(Object.entries(osc.reduce((m, c) => (m[c.order + '/' + c.src] = (m[c.order + '/' + c.src] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1])));
  console.log('oscillating: blocked share', (osc.filter(c => c.blk > 10).length / (osc.length || 1)).toFixed(2), '· dodging', osc.filter(c => c.dodge).length, '· d<0.6', osc.filter(c => c.d < 0.6).length, '· has target', osc.filter(c => c.tgtFrac > 0.5).length);
  for (const c of osc.slice(0, 14)) console.log(JSON.stringify(c));
  const st = cases.filter(c => c.stuck); for (const c of st.slice(0, 6)) console.log('STUCK', JSON.stringify(c));
  const si = cases.filter(c => c.silent && !c.osc); for (const c of si.slice(0, 8)) console.log('SILENT', JSON.stringify(c));
}
// fail (for CI) when soldiers misbehave more than a little
const per = k => tot[k] / Math.max(1, tot.unitSec) * 1000;
const bad = [['oscillating', per('osc'), 1], ['stuck', per('stuck'), 2], ['silent', per('silent'), 12]].filter(([, v, lim]) => v > lim);
if (bad.length) { console.log('FAIL: ' + bad.map(([k, v, lim]) => `${k} ${v.toFixed(1)}‰ > ${lim}‰`).join(', ')); process.exit(1); }
console.log('OK');

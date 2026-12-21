// Fleet engagement calibration: duration and outcome of set-piece fights.
const load = require('./load'); load();
const vm = require('vm');
const run = s => vm.runInThisContext(s);
const fights = [
  ['TF Varn vs Tessaro Defense', ['venator', 'venator', 'arquitens', 'arquitens', 'acclamator', 'acclamator'], ['lucrehulk', 'munificent', 'munificent', 'munificent', 'recusant'], 'kelvarek'],
  ['Picket vs Raiders', ['venator', 'arquitens'], ['munificent', 'munificent'], 'kelvarek'],
  ['=Ven+Arq 660 vs Luc 620', ['venator', 'arquitens'], ['lucrehulk'], 'kelvarek'],
  ['=Ven+2Arq 820 vs Luc+Mun 810', ['venator', 'arquitens', 'arquitens'], ['lucrehulk', 'munificent'], 'kelvarek'],
  ['=4Arq 640 vs 2Mun+Rec 590', ['arquitens', 'arquitens', 'arquitens', 'arquitens'], ['munificent', 'munificent', 'recusant'], 'kelvarek'],
  ['=Ven 500 vs Mun+Rec 400', ['venator'], ['munificent', 'recusant'], 'kelvarek'],
  ['=Ven+Arq 660 vs 2Mun+Rec 590', ['venator', 'arquitens'], ['munificent', 'munificent', 'recusant'], 'kelvarek'],
  ['=2Ven 1000 vs HomeFleet 1230', ['venator', 'venator'], ['lucrehulk', 'recusant', 'recusant', 'munificent'], 'kelvarek'],
  ['=2Ven+2Arq 1320 vs Luc+2Mun+Rec 1210', ['venator', 'venator', 'arquitens', 'arquitens'], ['lucrehulk', 'munificent', 'munificent', 'recusant'], 'kelvarek'],
  ['TF Varn+Picket vs TessDef+Home', ['venator', 'venator', 'arquitens', 'arquitens', 'acclamator', 'acclamator', 'venator', 'arquitens'], ['lucrehulk', 'munificent', 'munificent', 'munificent', 'recusant', 'lucrehulk', 'recusant', 'recusant', 'munificent'], 'kelvarek'],
  ['TF Varn vs TessDef+Home', ['venator', 'venator', 'arquitens', 'arquitens', 'acclamator', 'acclamator'], ['lucrehulk', 'munificent', 'munificent', 'munificent', 'recusant', 'lucrehulk', 'recusant', 'recusant', 'munificent'], 'kelvarek'],
  ['Kamino group vs Strike Group Vesh', ['venator', 'acclamator', 'acclamator'], ['munificent', 'munificent', 'recusant', 'recusant', 'recusant'], 'kelvarek'],
];
const stances = process.argv[2] ? process.argv[2].split(',') : ['engage/engage', 'hold/engage', 'engage/hold'];
for (const [name, rc, cc, sysId] of fights) {
  for (const st of stances) {
    const [sr, sc] = st.split('/');
    const res = [];
    for (let seed = 1; seed <= 6; seed++) {
      run(`createWorld(${seed}); for (const k in W.fleets) W.fleets[k].destroyed = true; for (const k in W.battalions) W.battalions[k].destroyed = true; ${process.env.TERRAIN ? '' : "delete SPACE_TERRAIN['" + sysId + "'];"}`);
      globalThis.__rc = rc; globalThis.__cc = cc;
      const out = run(`(() => {
        const sys = W.systems['${sysId}'];
        // neutralise the planet's ground defenses for a clean test
        for (const id of W.planets['${sysId}'].nodes) W.nodes[id].owner = null;
        const R = mkFleet(REP, 'R', { sys: '${sysId}' }, __rc), C = mkFleet(CIS, 'C', { sys: '${sysId}' }, __cc);
        const ai = { R: '${sr}' === 'ai', C: '${sc}' === 'ai' };
        if (!ai.R) { R.stance = '${sr}'; R.order = { player: true, t: 1e9 }; }
        if (!ai.C) { C.stance = '${sc}'; C.order = { player: true, t: 1e9 }; }
        let t = 0, brawlT = null;
        globalThis.__stances = globalThis.__stances || [];
        while (t < 3600 && fleetsAt('${sysId}', REP).length && fleetsAt('${sysId}', CIS).length) {
          W.t += 1; t += 1; intelTick(1); orbitTick(sys, 1);
          if (t % 4 === 0) { if (ai.R) aiOrbit(REP, '${sysId}'); if (ai.C) aiOrbit(CIS, '${sysId}'); }
          if (sys.orbit.eng && sys.orbit.eng.phase === 'brawl' && brawlT === null) brawlT = t;
        }
        const Rs = fleetsAt('${sysId}', REP), Cs = fleetsAt('${sysId}', CIS);
        const rsh = [].concat(...Rs.map(f => f.ships)), csh = [].concat(...Cs.map(f => f.ships));
        const fled = Object.values(W.fleets).filter(f => !f.destroyed && !f.loc.sys).map(f => f.side[0]).join('');
        return { t, win: !rsh.length && !csh.length ? '-' : !csh.length ? (fled.includes('C') ? 'r' : 'R') : !rsh.length ? (fled.includes('R') ? 'c' : 'C') : '-', rl: rsh.length, cl: csh.length, rh: Math.round(rsh.reduce((a, s) => a + s.hull / s.maxHull, 0) * 100 / Math.max(1, rsh.length)), ch: Math.round(csh.reduce((a, s) => a + s.hull / s.maxHull, 0) * 100 / Math.max(1, csh.length)), brawlT, rf: 0, cf: 0 };
      })()`);
      res.push(out);
    }
    const avgT = res.reduce((a, r) => a + r.t, 0) / res.length;
    const wins = res.map(r => r.win).join('');
    console.log(`${name.padEnd(36)} ${st.padEnd(14)} avg ${(avgT / 60).toFixed(1)} min  winners ${wins}  brawl@${res.map(r => r.brawlT === null ? '-' : Math.round(r.brawlT / 60)).join(',')}  survivors R${res.map(r => r.rl + '/' + r.rh + '%').join(' ')} C${res.map(r => r.cl + '/' + r.ch + '%').join(' ')}`);
  }
}
